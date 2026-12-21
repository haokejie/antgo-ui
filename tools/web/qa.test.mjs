import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  browserRuns,
  finalizeReport,
  mergeBrowserReports,
  outsideOutput,
  verifyServer,
} from "./qa.mjs";
import { acceptanceConfig } from "./qa-config.mjs";
import {
  additionalSupplementFiles,
  inventory,
  makePlan,
  requireSelectedTests,
  scopeConflicts,
  supplementList,
} from "./qa-plan.mjs";
import AcceptanceReporter, { recoverReport } from "./qa-reporter.mjs";

const exec = promisify(execFile);
const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, "../..");
const catalog = await inventory(root);

test("component QA includes its template, metadata and examples", () => {
  const plan = makePlan(catalog, "component", ["Button"]);
  for (const file of ["index.templ", "reference.json", "basic.go", "page.css"]) {
    assert.deepEqual(scopeConflicts(plan, [`internal/docsite/components/button/${file}`]), []);
  }
  assert.ok(scopeConflicts(plan, ["internal/docsite/components/table/index.templ"]).length);
  assert.ok(scopeConflicts(plan, ["internal/docsite/shared/gallery.templ"]).length);
});

test("acceptance releases passed step data but preserves failure diagnostics and attachments", async (t) => {
  const out = await mkdtemp(path.join(os.tmpdir(), "antgo-steps-"));
  t.after(() => rm(out, { recursive: true, force: true }));
  const output = path.join(out, "results.json");
  const reporter = new AcceptanceReporter({ output });
  const cases = ["passed", "failed"].map((status) => ({
    id: status,
    location: { file: path.join(out, "sample.spec.ts") },
    parent: { project: () => ({ name: "chromium" }) },
    titlePath: () => ["", "chromium", "sample.spec.ts", status],
    outcome: () => (status === "passed" ? "expected" : "unexpected"),
    tags: [],
    annotations: [],
    results: [],
  }));
  reporter.onBegin({ rootDir: out }, { allTests: () => cases });
  for (const item of cases) {
    const result = {
      status: item.id,
      steps: [{ title: "compare styles" }],
      attachments: [{ path: "styles.json" }],
      errors: item.id === "failed" ? [{ message: "style mismatch" }] : [],
      duration: 1,
    };
    item.results.push(result);
    reporter.onTestEnd(item, result);
    assert.equal(result.steps.length, item.id === "passed" ? 0 : 1);
    assert.deepEqual(result.attachments, [{ path: "styles.json" }]);
  }
  await reporter.onEnd({ status: "failed" });
  const report = await recoverReport(output);
  assert.deepEqual(report.counts, { passed: 1, failed: 1 });
  assert.deepEqual(report.tests[1].errors, ["style mismatch"]);
});

test("full scope discovers every existing spec, including shared and component files", () => {
  const full = makePlan(catalog, "full", []);
  assert.deepEqual(full.files, catalog.files);
  for (const file of ["configuration.spec.ts", "protocol.spec.ts", "tabs-extra.spec.ts"])
    assert.ok(full.files.includes(file));
  const future = makePlan({ ...catalog, files: [...catalog.files, "future.spec.ts"] }, "full", []);
  assert.ok(future.files.includes("future.spec.ts"));
  assert.deepEqual(future.unmappedFiles, ["future.spec.ts"]);
});

test("component scope includes declared integrations, normalizes short names and refuses unknown/planned/empty scopes", () => {
  const button = makePlan(catalog, "component", ["Button"]);
  for (const file of ["foundation.spec.ts", "button-loading.spec.ts", "input-search-clone.spec.ts"])
    assert.ok(button.files.includes(file));
  assert.equal(button.componentStatus.Button, "verified");
  assert.ok(!button.files.includes("form-submit.spec.ts"));
  assert.ok(makePlan(catalog, "component", ["Tabs"]).files.includes("tabs-extra.spec.ts"));
  assert.deepEqual(
    makePlan(catalog, "component", ["Row", "Col"]).files,
    makePlan(catalog, "component", ["Grid"]).files,
  );
  assert.deepEqual(makePlan(catalog, "component", ["Row"]).componentPaths, ["components/grid/"]);
  assert.deepEqual(makePlan(catalog, "component", ["Col"]).componentPaths, ["components/grid/"]);
  assert.deepEqual(
    scopeConflicts(makePlan(catalog, "component", ["Row"]), ["internal/docsite/demos/grid.go"]),
    [],
  );
  assert.throws(() => makePlan(catalog, "component", ["not-a-component"]), /Unknown component/);
  assert.ok(makePlan(catalog, "component", ["Select"]).files.includes("select.spec.ts"));
  const empty = {
    ...catalog,
    components: [
      ...catalog.components,
      {
        upstream: "QAEmptyFixture",
        package: "qa-empty-fixture",
        status: "planned",
        browserTests: [],
      },
    ],
  };
  assert.throws(
    () => makePlan(empty, "component", ["QAEmptyFixture"]),
    /no declared browser tests/,
  );
  assert.throws(() => makePlan(catalog, "component", []));
  assert.throws(() => makePlan(catalog, "shared", ["unknown"]));
});

test("invalid and missing test paths cannot silently reduce acceptance", () => {
  const components = structuredClone(catalog.components);
  components[0].browserTests.push("../../runtime.spec.ts");
  assert.throws(
    () => makePlan({ ...catalog, components }, "full", []),
    /Invalid browser test path/,
  );
  assert.throws(
    () =>
      makePlan(
        { ...catalog, files: catalog.files.filter((f) => f !== "regions.spec.ts") },
        "full",
        [],
      ),
    /missing=/,
  );
  assert.throws(
    () =>
      makePlan({ ...catalog, files: [...catalog.files, "unmapped.spec.ts"] }, "component", [
        "Button",
      ]),
    /unmapped=/,
  );
  assert.throws(() => makePlan(catalog, "full", [], ["unknown"]));
});

test("narrow scope refuses unrelated components, shared sources and standalone generated/dependency changes", () => {
  const button = makePlan(catalog, "component", ["Button"]);
  assert.deepEqual(
    scopeConflicts(button, [
      "components/button/client.ts",
      "internal/assets/antgo_assets/chunk-new.js",
    ]),
    [],
  );
  for (const file of [
    "components/input/client.ts",
    "internal/browser/shared/dom-events.ts",
    "go.mod",
    "internal/assets/antgo_assets/runtime.js",
    "tools/web/package-lock.json",
    "internal/webdeps/lock.json",
  ])
    assert.ok(scopeConflicts(button, [file]).includes(file));
  assert.deepEqual(
    scopeConflicts(makePlan(catalog, "shared", ["runtime"]), [
      "internal/browser/runtime/events.ts",
    ]),
    [],
  );
});

test("Firefox applicability never filters Chromium and reports unclassified scopes", () => {
  const full = makePlan(catalog, "full", []);
  assert.ok(full.firefoxUnclassified.includes("input-otp.spec.ts"));
  assert.ok(!full.firefoxUnclassified.includes("input-search-clone.spec.ts"));
  const config = acceptanceConfig({ files: full.files, browsers: full.browsers });
  const chromium = config.projects.find((p) => p.name === "chromium");
  assert.deepEqual(chromium.testMatch, full.files);
  assert.ok(!String(chromium.grepInvert).includes("chromium-fixture"));
  const firefox = config.projects.find((p) => p.name === "firefox");
  assert.ok(!firefox.testMatch.includes("input-otp.spec.ts"));
  for (const file of [
    "anchor.spec.ts",
    "affix.spec.ts",
    "affix-lifecycle.spec.ts",
    "table-overflow.spec.ts",
    "table-advanced-normal.spec.ts",
    "timepicker.spec.ts",
    "timepicker-normal.spec.ts",
  ])
    assert.ok(firefox.testMatch.includes(file));
  assert.ok(firefox.grepInvert.some((r) => r.test("@chromium-fixture")));
  assert.ok(makePlan(catalog, "component", ["Flex"], ["firefox"]).files.includes("flex.spec.ts"));
  assert.throws(
    () => acceptanceConfig({ files: ["input-otp.spec.ts"], browsers: ["firefox"] }),
    /No browser project/,
  );
  const qrCode = makePlan(catalog, "component", ["QRCode"], ["firefox"]);
  assert.ok(qrCode.files.includes("qrcode.spec.ts"));
  const unclassified = {
    ...catalog,
    components: [
      ...catalog.components,
      {
        upstream: "QAUnclassified",
        package: "qa-unclassified",
        status: "partial",
        browserTests: ["input-otp.spec.ts"],
      },
    ],
  };
  const plan = makePlan(unclassified, "component", ["QAUnclassified"], ["chromium"]);
  assert.equal(plan.componentStatus.QAUnclassified, "partial");
  assert.throws(
    () => makePlan(unclassified, "component", ["QAUnclassified"], ["firefox"]),
    /No classified Firefox tests/,
  );
  assert.equal(config.retries, 0);
  assert.equal(config.forbidOnly, true);
});

test("supplements include interrupted/unexecuted files, siblings and smoke without title regexes", () => {
  const lines = supplementList({
    tests: [
      { project: "chromium-smoke", file: "foundation.spec.ts", smoke: true, status: "passed" },
      { project: "chromium", file: "input.spec.ts", status: "notExecuted" },
      { project: "firefox", file: "wave.spec.ts", status: "interrupted" },
      { project: "firefox", file: "wave.spec.ts", status: "failed" },
    ],
  });
  assert.deepEqual(lines, [
    "[chromium-smoke] > foundation.spec.ts",
    "[chromium] > input.spec.ts",
    "[firefox] > wave.spec.ts",
  ]);
  assert.throws(() =>
    supplementList({ tests: [{ project: "firefox", file: "../bad.spec.ts", status: "failed" }] }),
  );
  assert.throws(() => supplementList({ tests: [] }), /no unresolved/);
});

test("coverage inventory changes preserve narrow supplementation and include new test membership", () => {
  const plan = makePlan(catalog, "full", []);
  const previous = structuredClone(plan);
  assert.deepEqual(
    additionalSupplementFiles(plan, previous, ["tests/conformance/coverage.json"]),
    [],
  );
  previous.files = previous.files.filter((file) => file !== "grid-ordered.spec.ts");
  assert.deepEqual(additionalSupplementFiles(plan, previous, ["tests/conformance/coverage.json"]), [
    "grid-ordered.spec.ts",
  ]);
  assert.deepEqual(
    additionalSupplementFiles(plan, plan, ["tests/browser/affix.spec.ts"], ["wave.spec.ts"]),
    ["affix.spec.ts", "wave.spec.ts"],
  );
});

test("new Firefox applicability and real oracle/fixture changes cannot be missed by supplementation", () => {
  const plan = makePlan(catalog, "full", []);
  const previous = structuredClone(plan);
  previous.firefoxUnclassified.push("grid-ordered.spec.ts");
  assert.deepEqual(additionalSupplementFiles(plan, previous, []), ["grid-ordered.spec.ts"]);
  for (const file of [
    "tests/conformance/upstream.json",
    "tests/conformance/input-textarea.json",
    "internal/docsite/demos/grid-audit.json",
  ])
    assert.deepEqual(additionalSupplementFiles(plan, plan, [file]), plan.files);
  assert.throws(() => additionalSupplementFiles(plan, {}, []), /missing its test inventory/);
});

test("QA preserves the browser summary when the server directory cannot be removed", async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "antgo qa "));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, "summary.json");
  const serverDir = await mkdtemp(path.join(dir, "server-"));
  await writeFile(path.join(serverDir, "docs"), "test");
  const result = { status: "passed", exitCode: 0, counts: { passed: 3 }, serverBuildMs: 10 };
  await finalizeReport(file, result, { started: Date.now() - 100, serverDir });
  await assert.rejects(readFile(path.join(serverDir, "docs")), { code: "ENOENT" });
  assert.equal(result.runnerOverheadMs, result.totalMs - 10);
  for (const previous of [undefined, "original failure"]) {
    const summary = { ...result, error: previous };
    // An invalid path fails before any filesystem operation, on all hosts.
    await finalizeReport(file, summary, { started: Date.now(), serverDir: "invalid\0dir" });
    const saved = JSON.parse(await readFile(file, "utf8"));
    assert.equal(saved.status, "failed");
    assert.equal(saved.exitCode, 1);
    assert.deepEqual(saved.counts, { passed: 3 });
    assert.ok(saved.error.length > (previous?.length ?? 0));
    if (previous) assert.ok(saved.error.startsWith(previous));
  }
});

test("owned server and browser share an isolated loopback port", () => {
  const previous = process.env.ANTGO_QA_PORT;
  try {
    delete process.env.ANTGO_QA_PORT;
    assert.equal(acceptanceConfig().use.baseURL, "http://127.0.0.1:8090");
    process.env.ANTGO_QA_PORT = "8095";
    const config = acceptanceConfig();
    assert.equal(config.use.baseURL, "http://127.0.0.1:8095");
    assert.equal(config.webServer.url, config.use.baseURL);
    assert.match(config.webServer.command, /-addr 127\.0\.0\.1:8095$/);
    assert.equal(config.webServer.reuseExistingServer, false);
    const serverDir = path.join(os.tmpdir(), "qa build with spaces");
    const compiled = acceptanceConfig({ serverDir });
    const binary = process.platform === "win32" ? ".\\docs.exe" : "./docs";
    assert.equal(compiled.webServer.command, `${binary} -addr 127.0.0.1:8095`);
    assert.equal(compiled.webServer.cwd, serverDir);
    assert.equal(compiled.webServer.reuseExistingServer, false);
    assert.equal(compiled.webServer.url, config.use.baseURL);
    const reused = acceptanceConfig({ baseURL: "http://127.0.0.1:8080" });
    assert.equal(reused.use.baseURL, "http://127.0.0.1:8080");
    assert.equal(reused.webServer, undefined);
    for (const value of ["", "0", "65536", "-3", "8090 extra"]) {
      process.env.ANTGO_QA_PORT = value;
      assert.throws(() => acceptanceConfig(), /ANTGO_QA_PORT/);
    }
  } finally {
    if (previous === undefined) delete process.env.ANTGO_QA_PORT;
    else process.env.ANTGO_QA_PORT = previous;
  }
});

test("an explicitly reused server must serve the actual local build", async (t) => {
  const server = http.createServer((_req, res) =>
    res.end('<script id="antgo-config">{"build":"fixed"}</script>'),
  );
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}`;
  await verifyServer(url, "fixed");
  await assert.rejects(verifyServer(url, "old"), /build does not match/);
});

test("actual Playwright dependencies block regressions after smoke failure and supplementation discovers new sibling tests", async (t) => {
  const temp = await realpath(await mkdtemp(path.join(os.tmpdir(), "antgo-qa-contract-")));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const spec = path.join(temp, "fixture.spec.ts");
  const source = `import {test,expect} from ${JSON.stringify(path.join(dir, "node_modules/@playwright/test/index.mjs"))};
test('bootstrap',{tag:'@smoke'},()=>{expect(process.env.SMOKE_FIXED).toBe('yes')});
test('regression',()=>{expect(process.env.MAIN_FIXED).toBe('yes')});
test('explicit boundary',()=>{test.skip(true,'known boundary')});\n`;
  await writeFile(spec, source);
  const run = async (name, env, list) => {
    const output = path.join(temp, name);
    await mkdir(output);
    const report = path.join(output, "results.json");
    const config = acceptanceConfig({
      files: ["fixture.spec.ts"],
      output,
      reporter: [[path.join(dir, "qa-reporter.mjs"), { output: report }]],
    });
    config.testDir = temp;
    config.webServer = undefined;
    // RegExp values cannot pass through JSON; import the real factory instead.
    const configFile = path.join(output, "playwright.config.mjs");
    await writeFile(
      configFile,
      `import {acceptanceConfig} from ${JSON.stringify(pathToModule("qa-config.mjs"))};export default {...acceptanceConfig(${JSON.stringify({ files: ["fixture.spec.ts"], output, reporter: config.reporter })}),testDir:${JSON.stringify(temp)},webServer:undefined};`,
    );
    const args = [
      path.join(dir, "node_modules/@playwright/test/cli.js"),
      "test",
      "--config",
      configFile,
    ];
    if (list) args.push("--test-list", list);
    let code = 0;
    try {
      await exec(process.execPath, args, {
        env: { ...process.env, SMOKE_FIXED: "no", MAIN_FIXED: "no", ...env },
        maxBuffer: 1024 * 1024,
      });
    } catch (error) {
      code = error.code;
    }
    return { code, report: JSON.parse(await readFile(report, "utf8")) };
  };
  const first = await run("first", {});
  assert.notEqual(first.code, 0);
  assert.equal(first.report.counts.failed, 1);
  assert.equal(first.report.counts.notExecuted, 2);
  const second = await run("second", { SMOKE_FIXED: "yes" });
  assert.equal(second.report.counts.skipped, 1);
  assert.equal(second.report.counts.failed, 1);
  const list = path.join(temp, "supplement.txt");
  await writeFile(list, `${supplementList(second.report).join("\n")}\n`);
  const sentinel = path.join(temp, "sibling-ran.txt");
  await writeFile(
    spec,
    `${source}import fs from 'node:fs';test('new sibling regression',()=>{fs.writeFileSync(${JSON.stringify(sentinel)},'executed')});\n`,
  );
  const third = await run("third", { SMOKE_FIXED: "yes", MAIN_FIXED: "yes" }, list);
  assert.equal(third.code, 0);
  assert.equal(third.report.counts.passed, 3);
  assert.equal(third.report.counts.skipped, 1);
  assert.equal(await readFile(sentinel, "utf8"), "executed");
  assert.equal(second.report.counts.failed, 1);
  const emptyList = path.join(temp, "empty.txt");
  await writeFile(emptyList, "[chromium] > not-present.spec.ts\n");
  const empty = await run("empty", { SMOKE_FIXED: "yes", MAIN_FIXED: "yes" }, emptyList);
  assert.equal(empty.report.tests.length, 0);
  assert.throws(() => requireSelectedTests(empty.report), /Zero tests/);
  assert.throws(
    () => requireSelectedTests({ tests: third.report.tests.filter((item) => item.smoke) }),
    /Only bootstrap/,
  );
});

async function journalFixture(t, source, file = "fixture.spec.ts") {
  const temp = await realpath(await mkdtemp(path.join(os.tmpdir(), "antgo-qa-journal-")));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const report = path.join(temp, "results.json");
  const marker = path.join(temp, "inflight.txt");
  await writeFile(
    path.join(temp, file),
    `import {test,expect} from ${JSON.stringify(path.join(dir, "node_modules/@playwright/test/index.mjs"))};
import {writeFileSync} from 'node:fs';
const marker=${JSON.stringify(marker)};
${source}\n`,
  );
  const config = path.join(temp, "playwright.config.mjs");
  await writeFile(
    config,
    `export default ${JSON.stringify({
      testDir: temp,
      outputDir: path.join(temp, "artifacts"),
      testMatch: file,
      workers: 1,
      fullyParallel: false,
      retries: 0,
      timeout: 30000,
      projects: [{ name: "journal" }],
      reporter: [[path.join(dir, "qa-reporter.mjs"), { output: report }]],
    })};\n`,
  );
  return {
    temp,
    report,
    marker,
    args: [path.join(dir, "node_modules/@playwright/test/cli.js"), "test", "--config", config],
  };
}

test("a killed real Playwright runner recovers completed results, explicit skips and unexecuted tests separately", async (t) => {
  const fixture = await journalFixture(
    t,
    `test('completed',{tag:'@smoke'},()=>{expect(1).toBe(1)});
test.skip('explicit boundary',()=>{});
test('inflight',async()=>{writeFileSync(marker,'entered');await new Promise(()=>{})});
test('not started',()=>{});`,
  );
  const child = spawn(process.execPath, fixture.args, { detached: true, stdio: "pipe" });
  let closed = false;
  let output = "";
  child.stdout.on("data", (chunk) => {
    output += chunk;
  });
  child.stderr.on("data", (chunk) => {
    output += chunk;
  });
  const exit = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code, signal) => {
      closed = true;
      resolve({ code, signal });
    });
  });
  t.after(async () => {
    if (!closed) {
      process.kill(-child.pid, "SIGKILL");
      await exit;
    }
  });
  let entered = false;
  for (let attempt = 0; attempt < 400; attempt++) {
    if (closed) throw Error(`Playwright exited before the interruption point: ${output}`);
    try {
      entered = (await readFile(fixture.marker, "utf8")) === "entered";
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    if (entered) break;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.ok(entered, `Playwright did not reach the real pending test: ${output}`);
  process.kill(-child.pid, "SIGKILL");
  assert.equal((await exit).signal, "SIGKILL");
  await assert.rejects(readFile(fixture.report), { code: "ENOENT" });
  const recovered = await recoverReport(fixture.report);
  assert.equal(recovered.status, "interrupted");
  assert.deepEqual(recovered.counts, { passed: 1, skipped: 1, notExecuted: 2 });
  assert.deepEqual(
    recovered.tests.map(({ status }) => status),
    ["passed", "skipped", "notExecuted", "notExecuted"],
  );
  assert.equal(recovered.tests[0].smoke, true);
  assert.deepEqual(recovered.tests[0].tags, ["@smoke"]);
  assert.ok(recovered.tests[1].annotations.some(({ type }) => type === "skip"));
  assert.ok(recovered.tests.slice(2).every(({ attempts }) => attempts === 0));
  assert.match(recovered.errors.join("\n"), /did not produce a complete final report/);
  assert.deepEqual(supplementList(recovered), ["[journal] > fixture.spec.ts"]);
  assert.deepEqual(JSON.parse(await readFile(fixture.report, "utf8")), recovered);
});

test("sequential real Playwright engine processes preserve all identities and interrupted scopes remain supplementable", async (t) => {
  const fixture = await journalFixture(
    t,
    `test('bootstrap',{tag:'@smoke'},({},info)=>{
  if(process.env.FAIL_FF==='yes'&&info.project.name==='firefox-smoke')throw Error('intentional FF smoke failure');
});
test('regression',()=>{});
test('explicit boundary',()=>{test.skip(true,'known boundary')});
test('sibling regression',()=>{});`,
    "runtime.spec.ts",
  );
  const options = {
    files: ["runtime.spec.ts"],
    browsers: ["chromium", "firefox"],
    workers: 2,
    output: path.join(fixture.temp, "split"),
    smokeOnly: false,
  };
  const run = async (settings, env = {}, list) => {
    await mkdir(settings.output, { recursive: true });
    const configFile = path.join(settings.output, "playwright.config.mjs");
    await writeFile(
      configFile,
      `import {acceptanceConfig} from ${JSON.stringify(pathToModule("qa-config.mjs"))};export default {...acceptanceConfig(${JSON.stringify(settings)}),testDir:${JSON.stringify(fixture.temp)},webServer:undefined};`,
    );
    let code = 0;
    const args = [
      path.join(dir, "node_modules/@playwright/test/cli.js"),
      "test",
      "--config",
      configFile,
    ];
    if (list) args.push("--test-list", list);
    try {
      await exec(process.execPath, args, {
        env: { ...process.env, FAIL_FF: "no", ...env },
        maxBuffer: 1024 * 1024,
      });
    } catch (error) {
      code = error.code;
    }
    const outputPath = settings.reporter.at(-1)[1].output;
    return { code, report: JSON.parse(await readFile(outputPath, "utf8")) };
  };
  const combinedOutput = path.join(fixture.temp, "combined");
  const combined = await run({
    ...options,
    output: combinedOutput,
    reporter: [
      [path.join(dir, "qa-reporter.mjs"), { output: path.join(combinedOutput, "results.json") }],
    ],
  });
  assert.equal(combined.code, 0);
  const runs = browserRuns(options);
  assert.deepEqual(
    runs.map(({ browser }) => browser),
    ["chromium", "firefox"],
  );
  const reports = [];
  for (const item of runs) {
    const config = acceptanceConfig(item.options);
    assert.equal(config.workers, 2);
    assert.equal(config.retries, 0);
    assert.deepEqual(
      config.projects.map(({ name }) => name),
      [`${item.browser}-smoke`, item.browser],
    );
    assert.deepEqual(config.projects[1].dependencies, [`${item.browser}-smoke`]);
    assert.deepEqual(config.projects[1].testMatch, options.files);
    const actual = await run(item.options);
    assert.equal(actual.code, 0);
    reports.push(actual.report);
  }
  const merged = mergeBrowserReports(reports);
  assert.equal(merged.status, "passed");
  assert.equal(merged.tests.length, 8);
  assert.deepEqual(merged.counts, { passed: 6, skipped: 2 });
  const rows = (report) =>
    report.tests
      .map(({ durationMs: _, ...record }) => record)
      .sort((a, b) => `${a.project}/${a.id}`.localeCompare(`${b.project}/${b.id}`));
  assert.deepEqual(rows(merged), rows(combined.report));

  const unstarted = [{ browser: "firefox", files: options.files }];
  const stopped = mergeBrowserReports([reports[0]], unstarted);
  assert.equal(stopped.status, "interrupted");
  assert.equal(stopped.tests.length, 4);
  assert.deepEqual(stopped.counts, { passed: 3, skipped: 1 });
  assert.deepEqual(stopped.unstartedBrowsers, unstarted);
  assert.match(stopped.errors.join("\n"), /not started/);
  const supplement = supplementList(stopped);
  for (const file of ["foundation.spec.ts", "runtime.spec.ts"])
    for (const project of ["firefox", "firefox-smoke"])
      assert.ok(supplement.includes(`[${project}] > ${file}`));
  const list = path.join(fixture.temp, "interrupted-supplement.txt");
  await writeFile(list, `${supplement.join("\n")}\n`);

  const blocked = await run(
    browserRuns({
      ...options,
      browsers: ["firefox"],
      output: path.join(fixture.temp, "blocked"),
    })[0].options,
    { FAIL_FF: "yes" },
    list,
  );
  assert.notEqual(blocked.code, 0);
  const failed = mergeBrowserReports([reports[0], blocked.report]);
  assert.equal(failed.status, "failed");
  assert.equal(failed.tests.length, 8);
  assert.deepEqual(failed.counts, { passed: 3, skipped: 1, failed: 1, notExecuted: 3 });

  const differentRoot = structuredClone(reports[1]);
  differentRoot.rootDir = path.join(fixture.temp, "other-root");
  assert.throws(() => mergeBrowserReports([reports[0], differentRoot]), /different test roots/);
  differentRoot.rootDir = reports[0].rootDir;
  differentRoot.sourceRoot = path.join(fixture.temp, "other-source");
  assert.throws(() => mergeBrowserReports([reports[0], differentRoot]), /different test roots/);
  assert.throws(
    () => mergeBrowserReports([reports[0], structuredClone(reports[0])]),
    /Duplicate browser test identity/,
  );
  assert.notEqual(mergeBrowserReports([]).status, "passed");
  assert.throws(() => requireSelectedTests(mergeBrowserReports([])), /Zero tests/);
  const neverStarted = mergeBrowserReports([], unstarted);
  assert.equal(neverStarted.status, "interrupted");
  assert.equal(neverStarted.tests.length, 0);
  assert.ok(supplementList(neverStarted).includes("[firefox] > runtime.spec.ts"));
  assert.throws(
    () => supplementList({ ...stopped, unstartedBrowsers: [{ browser: "webkit", files: [] }] }),
    /Invalid unstarted browser scope/,
  );
  assert.throws(
    () =>
      supplementList({
        ...stopped,
        unstartedBrowsers: [{ browser: "firefox", files: ["../outside.spec.ts"] }],
      }),
    /Invalid unstarted browser file/,
  );
});

test("normal reports keep their schema and recovery never converts a missing final report into a full pass", async (t) => {
  const fixture = await journalFixture(
    t,
    `test('completed',()=>{});
test('expected failure',()=>{test.fail();throw Error('journal error sentinel\\nsecond line')});`,
  );
  await exec(process.execPath, fixture.args, { maxBuffer: 1024 * 1024 });
  const normal = JSON.parse(await readFile(fixture.report, "utf8"));
  assert.equal(normal.status, "passed");
  assert.deepEqual(normal.counts, { passed: 1, expectedFailure: 1 });
  assert.deepEqual(Object.keys(normal).sort(), [
    "counts",
    "errors",
    "rootDir",
    "sourceRoot",
    "startedAt",
    "status",
    "tests",
    "wallMs",
  ]);
  assert.match(normal.tests[1].errors.join("\n"), /journal error sentinel\nsecond line/);
  assert.deepEqual(await recoverReport(fixture.report), normal);
  const journalPath = `${fixture.report}.journal.jsonl`;
  const journal = await readFile(journalPath, "utf8");
  const failure = journal
    .trimEnd()
    .split("\n")
    .map((line) => JSON.parse(line))
    .find((entry) => entry.kind === "testEnd" && entry.test.status === "expectedFailure");
  assert.match(failure.errorDetails[0].stack, /journal error sentinel\nsecond line/);
  await rm(fixture.report);
  await writeFile(journalPath, `${journal}{"kind":"testEnd"`);
  const recovered = await recoverReport(fixture.report);
  assert.equal(recovered.status, "interrupted");
  assert.deepEqual(recovered.counts, normal.counts);
  assert.deepEqual(recovered.tests, normal.tests);
  assert.match(recovered.errors.join("\n"), /Truncated final journal record/);
  assert.match(recovered.errors.join("\n"), /did not produce a complete final report/);
});

test("every browserTests entry is validated, including invalid non-spec extensions", () => {
  const components = structuredClone(catalog.components);
  components[0].browserTests.push("../../outside.ts");
  assert.throws(
    () => makePlan({ ...catalog, components }, "full", []),
    /Invalid browser test path/,
  );
});

test("own declared demos and explicit embedded fixtures remain component scoped; routers and dependencies widen", () => {
  const button = makePlan(catalog, "component", ["Button"]);
  assert.deepEqual(
    scopeConflicts(button, [
      "internal/docsite/demos/button_loading.go",
      "internal/docsite/demos/button_loading.templ",
      "internal/docsite/demos/button-loading.json",
    ]),
    [],
  );
  assert.ok(scopeConflicts(button, ["internal/docsite/routes.go"]).length);
  assert.ok(scopeConflicts(button, ["internal/docsite/demos/form_feedback.go"]).length);
  assert.deepEqual(scopeConflicts(button, ["tools/web/package.json"]), []);
  assert.ok(scopeConflicts(button, ["tools/web/package.json"], { dependencyChanged: true }).length);
});

test("artifact paths remain outside the repository after resolving symlink parents", async (t) => {
  const temp = await realpath(await mkdtemp(path.join(os.tmpdir(), "antgo-qa-output-")));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const repo = path.join(temp, "repo");
  await mkdir(path.join(repo, "inside"), { recursive: true });
  await symlink(path.join(repo, "inside"), path.join(temp, "outside-link"), "dir");
  await assert.rejects(
    outsideOutput(repo, path.join(temp, "outside-link", "new-run")),
    /outside the repository/,
  );
  await assert.rejects(outsideOutput(repo, path.join(repo, "new-run")), /outside the repository/);
  assert.equal(
    await outsideOutput(repo, path.join(temp, "valid", "new-run")),
    path.join(temp, "valid", "new-run"),
  );
});

function pathToModule(file) {
  return new URL(file, import.meta.url).href;
}
