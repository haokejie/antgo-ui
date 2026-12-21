import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs, promisify } from "node:util";
import {
  additionalSupplementFiles,
  executionPlan,
  inventory,
  makePlan,
  quickCoverage,
  requireSelectedTests,
  requireSupplementSource,
  reviewScope,
  scopeConflicts,
  supplementList,
} from "./qa-plan.mjs";
import { firefoxFiles } from "./qa-policy.mjs";
import { recoverReport } from "./qa-reporter.mjs";

const exec = promisify(execFile);
const toolsDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(toolsDir, "../..");
const git = async (...args) =>
  (await exec("git", args, { cwd: root, maxBuffer: 32 * 1024 * 1024 })).stdout;
const json = async (file) => JSON.parse(await readFile(file, "utf8"));
let interrupted = false;

// A fresh runner releases the previous engine's retained test steps and large
// protocol results. Keep each engine's exact projects, dependencies and limits.
export function browserRuns(options) {
  return options.browsers
    .filter(
      (browser) => browser === "chromium" || options.files.some((file) => firefoxFiles.has(file)),
    )
    .map((browser) => {
      const output = path.join(options.output, "engines", browser);
      const report = path.join(output, "browser-results.json");
      return {
        browser,
        report,
        options: {
          ...options,
          browsers: [browser],
          output,
          reporter: [["dot"], [path.join(toolsDir, "qa-reporter.mjs"), { output: report }]],
        },
      };
    });
}

export function mergeBrowserReports(reports, unstartedBrowsers = []) {
  const first = reports[0];
  const tests = [];
  const ids = new Set();
  const errors = [];
  for (const report of reports) {
    if (report.rootDir !== first.rootDir || report.sourceRoot !== first.sourceRoot)
      throw Error("Browser reports belong to different test roots");
    for (const test of report.tests) {
      const identity = `${test.project}/${test.id}`;
      if (ids.has(identity)) throw Error(`Duplicate browser test identity: ${identity}`);
      ids.add(identity);
      tests.push(test);
    }
    errors.push(...report.errors);
  }
  const counts = {};
  for (const test of tests) counts[test.status] = (counts[test.status] ?? 0) + 1;
  if (unstartedBrowsers.length) errors.push("Some browser processes were not started.");
  let status = "failed";
  if (unstartedBrowsers.length || reports.some((report) => report.status === "interrupted"))
    status = "interrupted";
  else if (reports.length && reports.every((report) => report.status === "passed"))
    status = "passed";
  return {
    status,
    rootDir: first?.rootDir ?? path.join(root, "tests/browser"),
    sourceRoot: first?.sourceRoot ?? path.join(root, "tests/browser"),
    startedAt: first?.startedAt ?? new Date().toISOString(),
    wallMs: reports.reduce((total, report) => total + report.wallMs, 0),
    counts,
    tests,
    errors,
    unstartedBrowsers,
  };
}

export async function outsideOutput(repository, requested) {
  const repositoryPath = await realpath(repository);
  let parent = path.resolve(requested);
  const tail = [];
  for (;;) {
    try {
      parent = await realpath(parent);
      break;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      tail.unshift(path.basename(parent));
      const next = path.dirname(parent);
      if (next === parent) throw error;
      parent = next;
    }
  }
  const output = path.join(parent, ...tail);
  const relative = path.relative(repositoryPath, output);
  if (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative))
    throw Error("Acceptance artifacts must be outside the repository");
  return output;
}

function runProcess(command, args, cwd, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: "inherit", env });
    const stop = (signal) => {
      interrupted = true;
      child.kill(signal);
    };
    const onINT = () => stop("SIGINT"),
      onTERM = () => stop("SIGTERM");
    process.on("SIGINT", onINT);
    process.on("SIGTERM", onTERM);
    const cleanup = () => {
      process.off("SIGINT", onINT);
      process.off("SIGTERM", onTERM);
    };
    child.on("error", (error) => {
      cleanup();
      reject(error);
    });
    child.on("exit", (code) => {
      cleanup();
      resolve(code ?? 130);
    });
  });
}

async function configuredGo() {
  const versions = await readFile(path.join(root, ".tool-versions"), "utf8");
  const expected = /^golang\s+(\S+)$/m.exec(versions)?.[1];
  if (!expected) throw Error("Missing asdf golang version");
  const current = (await exec("asdf", ["current", "golang"], { cwd: root })).stdout;
  const actual = (await exec("go", ["version"], { cwd: root })).stdout.trim();
  if (!current.includes(expected) || !actual.startsWith(`go version go${expected} `))
    throw Error("Active Go/asdf version does not match .tool-versions");
  const binary = (await exec("asdf", ["which", "go"], { cwd: root })).stdout.trim();
  if (!path.isAbsolute(binary)) throw Error("asdf did not resolve an absolute Go binary");
  return { binary, version: actual };
}

async function workingTree() {
  const diff = await git("diff", "--binary", "HEAD");
  const untracked = (await git("ls-files", "--others", "--exclude-standard", "-z"))
    .split("\0")
    .filter(Boolean);
  const hash = createHash("sha256")
    .update(await git("rev-parse", "HEAD"))
    .update(diff);
  for (const file of untracked.sort()) {
    const info = await stat(path.join(root, file));
    hash.update(JSON.stringify([file, info.size, info.mtimeMs]));
  }
  return hash.digest("hex");
}

export async function verifyServer(baseURL, build) {
  const url = new URL(baseURL);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password)
    throw Error("Invalid base URL");
  const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw Error(`Existing server returned ${response.status}`);
  const html = await response.text();
  const config = /<script\b[^>]*\bid="antgo-config"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (!config || JSON.parse(config).build !== build)
    throw Error("Existing server build does not match local generated assets");
}

export async function main(argv, { quick = false } = {}) {
  interrupted = false;
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      all: { type: "boolean" },
      "record-coverage": { type: "boolean" },
      plan: { type: "boolean" },
      list: { type: "boolean" },
      smoke: { type: "boolean" },
      browsers: { type: "string", default: quick ? "chromium" : "chromium,firefox" },
      workers: { type: "string", default: "2" },
      output: { type: "string" },
      "base-url": { type: "string" },
      "failed-from": { type: "string" },
      also: { type: "string", multiple: true, default: [] },
      file: { type: "string", multiple: true, default: [] },
      help: { type: "boolean" },
    },
  });
  if (values.help) {
    console.log(
      "qa.mjs component NAME... | shared GROUP... | full [--plan|--list|--smoke] [--browsers chromium,firefox] [--workers 2] [--output DIR] [--base-url URL] [--failed-from summary.json --also FILE.spec.ts]; qa:quick NAME... defaults to Chromium smoke; qa:quick --all [--record-coverage] selects all components; component --file FILE.spec.ts (repeatable) is development-only targeted regression",
    );
    return 0;
  }
  const [scope, ...targets] = positionals;
  const input = await inventory(root);
  if (values.all) {
    if (!quick || targets.length || values.file.length)
      throw Error("--all requires qa:quick without names or files");
    targets.push(...input.components.map((component) => component.upstream));
  }
  if (
    values["record-coverage"] &&
    (!values.all ||
      values.list ||
      values.plan ||
      values.browsers !== "chromium" ||
      values["base-url"])
  )
    throw Error("--record-coverage requires a local Chromium qa:quick --all execution");
  const { plan: selection, smokeOnly } = executionPlan(
    makePlan(input, scope, targets, values.browsers.split(",")),
    {
      quick,
      files: values.file,
      smokeOnly: Boolean(values.smoke),
      failedFrom: values["failed-from"],
      also: values.also,
    },
  );
  const changed = [
    ...new Set(
      (await git("diff", "--name-only", "HEAD"))
        .split("\n")
        .filter(Boolean)
        .concat(
          (await git("ls-files", "--others", "--exclude-standard")).split("\n").filter(Boolean),
        ),
    ),
  ];
  let dependencyChanged = false;
  if (changed.includes("tools/web/package.json")) {
    const priorPackage = JSON.parse(await git("show", "HEAD:tools/web/package.json"));
    const currentPackage = await json(path.join(toolsDir, "package.json"));
    dependencyChanged = [
      "dependencies",
      "devDependencies",
      "peerDependencies",
      "optionalDependencies",
      "overrides",
      "engines",
    ].some((key) => JSON.stringify(priorPackage[key]) !== JSON.stringify(currentPackage[key]));
  }
  const plan = reviewScope(selection, scopeConflicts(selection, changed, { dependencyChanged }));
  if (plan.needsBroaderRegression)
    console.warn(
      `Development selection does not cover changed sources: ${plan.uncoveredChanges.join(", ")}; wider regression is still required.`,
    );
  const workers = Number(values.workers);
  if (!Number.isSafeInteger(workers) || workers < 1 || workers > 32)
    throw Error("workers must be an integer from 1 to 32");
  if (values.also.length && !values["failed-from"]) throw Error("--also requires --failed-from");
  if (values.smoke && values["failed-from"])
    throw Error("--smoke cannot be combined with --failed-from");
  if (values.plan) {
    console.log(JSON.stringify(plan, null, 2));
    return 0;
  }
  const output = await outsideOutput(
    root,
    values.output ?? path.join(os.tmpdir(), "antgo-acceptance", `${Date.now()}-${process.pid}`),
  );
  await mkdir(output, { recursive: true });
  const summaryFile = path.join(output, "summary.json");
  // Refuse to replace evidence from an earlier execution, including failures.
  await writeFile(summaryFile, "{}\n", { flag: "wx" });
  const browserReport = path.join(output, "browser-results.json");
  let kind = "scoped-browser-run";
  if (plan.evidenceLevel === "development") kind = plan.mode;
  if (values["failed-from"]) kind = "supplemental";
  if (values.smoke && plan.evidenceLevel !== "development") kind = "smoke";
  if (values.list) kind = "collection";
  const summary = {
    kind,
    plan,
    ...(plan.evidenceLevel === "development"
      ? {
          evidenceLevel: "development",
          mode: plan.mode,
          uncoveredChanges: plan.uncoveredChanges,
          needsBroaderRegression: plan.needsBroaderRegression,
        }
      : {}),
    startedAt: new Date().toISOString(),
    status: "running",
    browserReport,
    head: (await git("rev-parse", "HEAD")).trim(),
    environment: {
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      browserPath: "repository headless Playwright",
    },
    acceptanceComplete: false,
  };
  const started = Date.now();
  let serverDir, coverageResult;
  try {
    const options = {
      files: plan.files,
      browsers: plan.browsers,
      workers,
      output,
      smokeOnly,
      baseURL: values["base-url"],
      reporter: [["dot"], [path.join(toolsDir, "qa-reporter.mjs"), { output: browserReport }]],
    };
    const args = [
      path.join(toolsDir, "node_modules/@playwright/test/cli.js"),
      "test",
      "--config",
      path.join(toolsDir, "qa.playwright.config.ts"),
    ];
    if (values.list) args.push("--list");
    if (values["failed-from"]) {
      const prior = await json(path.resolve(values["failed-from"]));
      requireSupplementSource(prior);
      for (const key of ["scope", "targets", "browsers"])
        if (JSON.stringify(prior.plan[key]) !== JSON.stringify(plan[key]))
          throw Error(`Supplement scope mismatch: ${key}`);
      const priorBrowser = await json(prior.browserReport);
      if (
        (await realpath(priorBrowser.sourceRoot)) !==
        (await realpath(path.join(root, "tests/browser")))
      )
        throw Error("Supplement report belongs to a different test root");
      for (const run of priorBrowser.unstartedBrowsers ?? [])
        for (const file of run.files)
          if (!plan.files.includes(file) || (run.browser === "firefox" && !firefoxFiles.has(file)))
            throw Error(
              "An unstarted browser file was removed from the current scope/applicability",
            );
      const lines = supplementList(priorBrowser);
      for (const test of priorBrowser.tests.filter((t) =>
        ["failed", "timedOut", "interrupted", "notExecuted", "flaky"].includes(t.status),
      )) {
        if (
          !plan.files.includes(test.file) ||
          (test.project.startsWith("firefox") && !firefoxFiles.has(test.file))
        )
          throw Error(
            "An unresolved test was removed from the current scope/applicability; review it explicitly",
          );
      }
      const additions = additionalSupplementFiles(plan, prior.plan, changed, values.also);
      for (const file of additions) {
        if (!plan.files.includes(file)) {
          if (values.also.includes(file))
            throw Error(`Supplement spec is outside the selected scope: ${file}`);
          continue;
        }
        for (const browser of plan.browsers)
          if (browser === "chromium" || firefoxFiles.has(file))
            lines.push(`[${browser}] > ${file}`, `[${browser}-smoke] > ${file}`);
      }
      const selector = path.join(output, "supplement.txt");
      await writeFile(selector, `${[...new Set(lines)].join("\n")}\n`);
      args.push("--test-list", selector);
      summary.supplements = path.resolve(values["failed-from"]);
    }
    const env = { ...process.env };
    if (!values.list) {
      const generationStart = Date.now();
      const go = await configuredGo();
      summary.environment.go = go.version;
      env.PATH = [path.dirname(go.binary), path.dirname(process.execPath), env.PATH].join(
        path.delimiter,
      );
      let exitCode = await runProcess(go.binary, ["run", "./tools/generate", "-check"], root, env);
      for (const check of ["typecheck", "lint"]) {
        if (exitCode !== 0) break;
        exitCode = await runProcess("npm", ["run", check], toolsDir, env);
      }
      summary.generationMs = Date.now() - generationStart;
      summary.generationExitCode = exitCode;
      if (exitCode !== 0) {
        summary.exitCode = exitCode;
        throw Error(
          "Generated assets/typecheck/lint check failed; browser checks were not started",
        );
      }
      const manifest = await json(path.join(root, "internal/assets/antgo_assets/manifest.json"));
      summary.build = manifest.build;
    }
    if (values["base-url"] && !values.list) {
      if (changed.some((file) => /^(?:internal\/docsite\/|cmd\/docs\/)/.test(file)))
        throw Error(
          "Docs/fixture source changed; use the owned server so stale fixtures cannot share the same asset build",
        );
      await verifyServer(values["base-url"], summary.build);
    }
    const before = await workingTree();
    summary.workingTreeToken = before;
    // Cold Go compilation may take longer than the server readiness window.
    // Build once for both engines without changing the startup or test limits.
    if (!values.list && !options.baseURL) {
      serverDir = await mkdtemp(path.join(output, "server-"));
      const binary = path.join(serverDir, process.platform === "win32" ? "docs.exe" : "docs");
      const buildStart = Date.now();
      const exitCode = await runProcess(
        "go",
        ["build", "-mod=readonly", "-o", binary, "./cmd/docs"],
        root,
        env,
      );
      summary.serverBuildMs = Date.now() - buildStart;
      summary.serverBuildExitCode = exitCode;
      if (exitCode !== 0) throw Error("Documentation server build failed before browser checks");
      options.serverDir = serverDir;
    }
    const executionStart = Date.now();
    const runs = browserRuns(options);
    const reports = [];
    summary.browserRuns = [];
    summary.exitCode = 0;
    let result;
    for (const [index, run] of runs.entries()) {
      if (interrupted) break;
      await mkdir(run.options.output, { recursive: true });
      const exitCode = await runProcess(process.execPath, args, toolsDir, {
        ...env,
        ANTGO_QA_OPTIONS: JSON.stringify(run.options),
      });
      if (exitCode !== 0) summary.exitCode = exitCode;
      const report = await recoverReport(run.report);
      if (report.status === "interrupted") interrupted = true;
      reports.push(report);
      summary.browserRuns.push({ browser: run.browser, report: run.report, exitCode });
      const remaining = runs.slice(index + 1).map((next) => ({
        browser: next.browser,
        files: next.options.files.filter(
          (file) => next.browser === "chromium" || firefoxFiles.has(file),
        ),
      }));
      result = mergeBrowserReports(reports, remaining);
      await writeFile(browserReport, `${JSON.stringify(result, null, 2)}\n`);
      summary.executionMs = Date.now() - executionStart;
      await writeFile(summaryFile, `${JSON.stringify(summary, null, 2)}\n`);
    }
    if (!result) throw Error("No browser process completed");
    summary.executionMs = Date.now() - executionStart;
    summary.counts = result.counts;
    summary.testCount = result.tests.length;
    summary.componentSmokeFiles = [
      ...new Set(
        result.tests
          .filter((test) => test.smoke && test.file !== "foundation.spec.ts")
          .map((test) => test.file),
      ),
    ];
    summary.firefoxTaggedOut = plan.browsers.includes("firefox")
      ? result.tests
          .filter(
            (test) =>
              test.project.startsWith("chromium") &&
              test.tags.some((tag) => /^@chromium-/.test(tag)),
          )
          .map(({ file, title, tags }) => ({ file, title, tags }))
      : [];
    if (result.errors.length)
      throw Error(`Playwright infrastructure errors: ${result.errors.join("; ")}`);
    requireSelectedTests(result, smokeOnly, plan.mode === "development-smoke");
    if ((await workingTree()) !== before)
      throw Error("Working tree changed during validation; results are not a fixed candidate");
    summary.status = summary.exitCode === 0 ? "passed" : "failed";
    if (values.list && summary.exitCode === 0) summary.status = "collected";
    if (!values.list && result.tests.some((test) => test.attempts > 1 || test.status === "flaky"))
      throw Error("Retries/flaky outcomes cannot be accepted as a passing run");
    if (values["record-coverage"] && summary.status === "passed") coverageResult = result;
  } catch (error) {
    summary.status = "failed";
    summary.error = error.message;
    summary.exitCode = 1;
  } finally {
    await finalizeReport(summaryFile, summary, { started, serverDir, coverageResult });
    const label = plan.evidenceLevel === "development" ? "Development" : "Acceptance";
    console.log(`${label} ${summary.status}; summary: ${summaryFile}`);
  }
  return summary.exitCode ?? 1;
}

// Publish coverage only after teardown succeeds. Even when cleanup fails,
// retain the browser results and the original error in the final summary.
export async function finalizeReport(summaryFile, summary, { started, serverDir, coverageResult }) {
  try {
    if (serverDir) await rm(serverDir, { recursive: true, force: true });
    if (coverageResult && summary.status === "passed") {
      const file = path.join(root, "tests/conformance/coverage.json");
      const updated = quickCoverage(await json(file), coverageResult, summary.build);
      await writeFile(file, `${JSON.stringify(updated, null, 2)}\n`);
      summary.quickCoverageCount = updated.components.length;
    }
  } catch (error) {
    summary.status = "failed";
    summary.exitCode = 1;
    summary.error = summary.error ? `${summary.error}\n${error.message}` : error.message;
  }
  summary.totalMs = Date.now() - started;
  summary.runnerOverheadMs =
    summary.totalMs -
    (summary.executionMs ?? 0) -
    (summary.generationMs ?? 0) -
    (summary.serverBuildMs ?? 0);
  await writeFile(summaryFile, `${JSON.stringify(summary, null, 2)}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.error(error.message);
      process.exitCode = 1;
    },
  );
