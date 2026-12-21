import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { extraSpecs, firefoxFiles, sharedGroups } from "./qa-policy.mjs";

function normalizeSpec(file) {
  if (typeof file !== "string" || !/^(?:tests\/browser\/)?[\w-]+\.spec\.ts$/.test(file))
    throw Error(`Invalid browser test path: ${file}`);
  return path.basename(file);
}

export async function inventory(root) {
  const coverage = JSON.parse(
    await readFile(path.join(root, "tests/conformance/coverage.json"), "utf8"),
  );
  const files = (await readdir(path.join(root, "tests/browser")))
    .filter((name) => name.endsWith(".spec.ts"))
    .sort();
  const demoDir = "internal/docsite/demos";
  const demoNames = new Set(await readdir(path.join(root, demoDir)));
  const demoOwners = {};
  const own = (file, name) => {
    if (!demoOwners[file]) demoOwners[file] = [];
    if (!demoOwners[file].includes(name)) demoOwners[file].push(name);
  };
  for (const component of coverage.components)
    for (const declared of component.demos) {
      if (!/^internal\/docsite\/demos\/[\w-]+\.(?:go|templ)$/.test(declared)) continue;
      const base = path.basename(declared);
      if (!demoNames.has(base)) throw Error(`Missing declared demo: ${declared}`);
      own(declared, component.upstream);
      const stem = base.replace(/\.(?:go|templ)$/, "");
      for (const sibling of [`${stem}.go`, `${stem}.templ`, `${stem}_templ.go`])
        if (demoNames.has(sibling)) own(`${demoDir}/${sibling}`, component.upstream);
      const source = await readFile(path.join(root, declared), "utf8");
      for (const match of source.matchAll(/^\/\/go:embed\s+(.+)$/gm))
        for (const embedded of match[1].split(/\s+/))
          if (/^[\w-]+\.[\w]+$/.test(embedded)) own(`${demoDir}/${embedded}`, component.upstream);
    }
  const docs = "internal/docsite/components";
  for (const entry of await readdir(path.join(root, docs), { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const slug = entry.name;
    const dir = path.join(root, docs, slug);
    const metadata = JSON.parse(await readFile(path.join(dir, "reference.json"), "utf8"));
    const owners = coverage.components.filter(
      (entry) => entry.package === metadata.Package || entry.upstream === metadata.Name,
    );
    for (const file of await readdir(dir)) {
      for (const owner of owners) own(`${docs}/${slug}/${file}`, owner.upstream);
    }
  }
  return { components: coverage.components, files, demoOwners };
}

export function makePlan(input, scope, targets, browsers = ["chromium", "firefox"]) {
  if (!["component", "shared", "full"].includes(scope)) throw Error(`Unknown scope: ${scope}`);
  if (
    !browsers.length ||
    new Set(browsers).size !== browsers.length ||
    browsers.some((b) => !["chromium", "firefox"].includes(b))
  )
    throw Error("Browsers must be distinct chromium/firefox entries");
  if ((scope === "full") !== (targets.length === 0))
    throw Error("component/shared require targets; full accepts none");
  const files = new Set(input.files);
  const componentFiles = new Map(
    input.components.map((c) => [c.upstream, [...new Set(c.browserTests.map(normalizeSpec))]]),
  );
  const declared = new Set(
    [...componentFiles.values()].flat().concat(Object.values(extraSpecs).flat()),
  );
  const missing = [...declared].filter((f) => !files.has(f));
  const unmapped = input.files.filter((f) => !declared.has(f));
  if (missing.length || (unmapped.length && scope !== "full"))
    throw Error(
      `Test inventory mismatch: missing=${missing.join(",")}; unmapped=${unmapped.join(",")}`,
    );
  const selected = new Set();
  const addComponent = (name) => {
    const list = componentFiles.get(name);
    if (!list) throw Error(`Unknown component: ${name}`);
    if (!list.length)
      throw Error(`Component ${name} has no declared browser tests; cannot claim acceptance`);
    for (const file of [...list, ...(extraSpecs[name] ?? [])]) selected.add(file);
  };
  if (scope === "full") for (const f of files) selected.add(f);
  if (scope === "component") for (const name of targets) addComponent(name);
  if (scope === "shared")
    for (const name of targets) {
      const group = sharedGroups[name];
      if (!group) throw Error(`Unknown shared group: ${name}`);
      if (group.all) for (const f of files) selected.add(f);
      for (const component of group.components ?? []) addComponent(component);
      for (const f of group.files ?? []) selected.add(f);
      if (group.core)
        for (const f of [...extraSpecs.runtime, ...extraSpecs.configuration, "regions.spec.ts"])
          selected.add(f);
    }
  const selectedFiles = [...selected].sort();
  if (!selectedFiles.length) throw Error("Empty acceptance scope");
  if (!browsers.includes("chromium") && !selectedFiles.some((file) => firefoxFiles.has(file)))
    throw Error(
      "No classified Firefox tests in this scope; cannot use an implicit default browser",
    );
  for (const f of selectedFiles) if (!files.has(f)) throw Error(`Missing selected spec: ${f}`);
  const selectedComponents = input.components.filter((c) =>
    scope === "component"
      ? targets.includes(c.upstream)
      : targets.some((g) => sharedGroups[g]?.components?.includes(c.upstream)),
  );
  const selectedPackages = new Set(selectedComponents.map((c) => c.package));
  const packageOf = new Map(input.components.map((c) => [c.upstream, c.package]));
  return {
    scope,
    targets: [...targets],
    browsers,
    files: selectedFiles,
    unmappedFiles: unmapped,
    componentPaths: [...selectedPackages].map((name) => `components/${name}/`),
    demoFiles: Object.entries(input.demoOwners ?? {})
      .filter(([, owners]) =>
        owners.every((owner) => packageOf.has(owner) && selectedPackages.has(packageOf.get(owner))),
      )
      .map(([file]) => file),
    componentStatus: Object.fromEntries(
      input.components
        .filter((c) => scope === "full" || targets.includes(c.upstream))
        .map((c) => [c.upstream, c.status]),
    ),
    firefoxUnclassified: browsers.includes("firefox")
      ? selectedFiles.filter((f) => !firefoxFiles.has(f))
      : [],
    evidenceBoundary:
      "Generated assets/typecheck/lint plus scoped browser checks. Go race/vet, theme/locale oracle, no-Node, visual and component completeness remain separate required evidence according to impact; no coverage status is changed.",
  };
}

export function executionPlan(
  plan,
  { quick = false, files = [], smokeOnly = false, failedFrom, also = [] } = {},
) {
  if (!quick && !files.length) return { plan, smokeOnly };
  if (plan.scope !== "component")
    throw Error("Development quick/file selection requires component scope");
  if (failedFrom || also.length)
    throw Error("Development quick/file selection cannot be combined with supplements");
  if (files.length && smokeOnly) throw Error("--file cannot be combined with --smoke");
  const selected = files.map(normalizeSpec);
  if (new Set(selected).size !== selected.length) throw Error("Duplicate selected spec");
  for (const file of selected)
    if (!plan.files.includes(file))
      throw Error(`Spec is outside the selected component scope: ${file}`);
  const targeted = selected.length > 0;
  const selectedFiles = targeted ? selected.sort() : plan.files;
  if (!selectedFiles.length) throw Error("Empty development selection");
  if (!plan.browsers.includes("chromium") && !selectedFiles.some((file) => firefoxFiles.has(file)))
    throw Error("No classified Firefox tests in the development selection");
  return {
    smokeOnly: !targeted,
    plan: {
      ...plan,
      files: selectedFiles,
      mode: targeted ? "development-targeted" : "development-smoke",
      evidenceLevel: "development",
      firefoxUnclassified: plan.browsers.includes("firefox")
        ? selectedFiles.filter((file) => !firefoxFiles.has(file))
        : [],
      evidenceBoundary:
        "Development selection only; not complete component/shared/full acceptance or a supplement source. " +
        plan.evidenceBoundary,
    },
  };
}

export function requireSupplementSource(previous) {
  if (
    ["collection", "smoke", "development-smoke", "development-targeted"].includes(previous.kind) ||
    previous.plan?.evidenceLevel === "development"
  )
    throw Error("Supplement requires a regression run, not collection/smoke/development evidence");
}

export function reviewScope(plan, conflicts) {
  if (plan.evidenceLevel === "development")
    return {
      ...plan,
      uncoveredChanges: [...new Set(conflicts)],
      needsBroaderRegression: conflicts.length > 0,
    };
  if (conflicts.length)
    throw Error(`Shared source changes require a wider scope: ${conflicts.join(", ")}`);
  return plan;
}

export function supplementList(previous) {
  const unresolved = previous.tests.filter((t) =>
    ["failed", "timedOut", "interrupted", "notExecuted", "flaky"].includes(t.status),
  );
  const unstarted = previous.unstartedBrowsers ?? [];
  if (!unresolved.length && !unstarted.length)
    throw Error("Previous report has no unresolved tests");
  // File selectors deliberately include siblings and new regression cases in
  // the failed file. This avoids fragile title regexes and missed new test IDs.
  const files = new Map();
  for (const test of previous.tests.filter((t) => t.smoke).concat(unresolved)) {
    if (!/^[\w-]+$/.test(test.project) || !/^[\w-]+\.spec\.ts$/.test(test.file))
      throw Error(`Invalid previous test identity: ${test.project}/${test.file}`);
    const selector = test.selectorFile ?? test.file;
    if (
      test.selectorFile &&
      (!previous.rootDir ||
        !previous.sourceRoot ||
        path.resolve(previous.rootDir, selector) !== path.resolve(previous.sourceRoot, test.file))
    )
      throw Error("Previous selector does not refer to its declared test file");
    files.set(`${test.project}/${test.file}`, `[${test.project}] > ${selector}`);
  }
  for (const run of unstarted) {
    if (!["chromium", "firefox"].includes(run.browser) || !Array.isArray(run.files))
      throw Error("Invalid unstarted browser scope");
    for (const file of ["foundation.spec.ts", ...run.files]) {
      if (!/^[\w-]+\.spec\.ts$/.test(file)) throw Error("Invalid unstarted browser file");
      files.set(`${run.browser}/${file}`, `[${run.browser}] > ${file}`);
      files.set(`${run.browser}-smoke/${file}`, `[${run.browser}-smoke] > ${file}`);
    }
  }
  return [...files.values()].sort();
}

export function additionalSupplementFiles(plan, previous, changes, explicit = []) {
  if (!Array.isArray(previous.files) || !Array.isArray(previous.firefoxUnclassified))
    throw Error("Previous plan is missing its test inventory/applicability");
  const additions = new Set(explicit);
  for (const file of changes)
    if (file.startsWith("tests/browser/") && file.endsWith(".spec.ts"))
      additions.add(path.basename(file));
  // Coverage is an inventory, not a native expectation fixture. Membership
  // changes still add newly selected or newly applicable tests explicitly.
  for (const file of plan.files)
    if (
      !previous.files.includes(file) ||
      (previous.firefoxUnclassified.includes(file) && !plan.firefoxUnclassified.includes(file))
    )
      additions.add(file);
  if (
    changes.some(
      (file) =>
        (file.startsWith("tests/conformance/") && file !== "tests/conformance/coverage.json") ||
        /^internal\/docsite\/demos\/.*\.json$/.test(file),
    )
  )
    for (const file of plan.files) additions.add(file);
  return [...additions].sort();
}

export function requireSelectedTests(report, smokeOnly = false, requireComponentSmoke = false) {
  if (!report.tests.length) throw Error("Zero tests collected; no acceptance result");
  if (
    requireComponentSmoke &&
    !report.tests.some((test) => test.smoke && test.file !== "foundation.spec.ts")
  )
    throw Error("No component @smoke tests were collected; use --file for targeted regression");
  if (!smokeOnly && !report.tests.some((test) => !test.smoke))
    throw Error("Only bootstrap smoke was collected; selected regression scope is empty");
}

export function scopeConflicts(plan, changes, { dependencyChanged = false } = {}) {
  if (
    plan.scope === "full" ||
    (plan.scope === "shared" && plan.targets.some((target) => sharedGroups[target]?.all))
  )
    return [];
  const components = changes.filter((f) => f.startsWith("components/"));
  const shared = changes.filter(
    (f) =>
      !plan.demoFiles.includes(f) &&
      /^(?:internal\/(?!assets\/antgo_assets\/)|config\/|theme\/|locale\/|state\/|event\/|expr\/|value\/|option\/|element\/|semantic\/|[^/]+\.go$|go\.(?:mod|sum)$|cmd\/antgo\/|tools\/web\/package-lock\.json$)/.test(
        f,
      ),
  );
  if (dependencyChanged) shared.push("tools/web/package.json");
  for (const file of components)
    if (!plan.componentPaths.some((prefix) => file.startsWith(prefix))) shared.push(file);
  if (!components.length)
    shared.push(...changes.filter((f) => f.startsWith("internal/assets/antgo_assets/")));
  if (plan.scope === "component") return shared;
  const permitted = {
    theme: /^(?:theme\/|internal\/schema\/theme\/)/,
    configuration: /^config\//,
    locale: /^(?:locale\/|internal\/schema\/locale\/)/,
    styles: /^internal\/(?:browser\/base\.css|schema\/)/,
    assets: /^(?:internal\/(?:assets|assetbuild)\/|cmd\/antgo\/|assets\.go$)/,
  };
  return shared.filter((f) => !plan.targets.some((target) => permitted[target]?.test(f)));
}

// Quick checks and compatibility status are independent. A shared foundation
// test alone gives no component-specific evidence.
export function quickCoverage(catalog, report, build) {
  if (
    report.status !== "passed" ||
    report.errors.length ||
    report.tests.some(
      (t) =>
        t.project !== "chromium-smoke" || !t.smoke || t.status !== "passed" || t.attempts !== 1,
    )
  )
    throw Error("Quick coverage requires a complete Chromium smoke run without retries");
  const checks = new Map();
  for (const test of report.tests) {
    if (test.file === "foundation.spec.ts" || checks.has(test.file)) continue;
    const title = test.title
      .join(" › ")
      .replace(/\s*@smoke\b/g, "")
      .trim();
    if (!title) throw Error("Missing smoke test title");
    checks.set(test.file, { file: test.file, title });
  }
  const components = catalog.components.map((component) => {
    const files = component.browserTests.map(normalizeSpec);
    const check = files.map((file) => checks.get(file)).find(Boolean);
    if (!check) throw Error(`Missing component smoke evidence for ${component.upstream}`);
    return { ...component, quickCheck: check };
  });
  return { ...catalog, quickBuild: build, components };
}
