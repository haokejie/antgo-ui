import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { acceptanceConfig } from "./qa-config.mjs";
import {
  executionPlan,
  inventory,
  makePlan,
  quickCoverage,
  requireSelectedTests,
  requireSupplementSource,
  reviewScope,
  scopeConflicts,
} from "./qa-plan.mjs";

const exec = promisify(execFile);
const tools = path.dirname(fileURLToPath(import.meta.url));
const catalog = await inventory(path.resolve(tools, "../.."));
const select = makePlan(catalog, "component", ["Select"], ["chromium"]);

test("quick selection uses the existing foundation/component smoke project and preserves full plans", () => {
  const before = structuredClone(select);
  const quick = executionPlan(select, { quick: true });
  assert.equal(quick.smokeOnly, true);
  assert.equal(quick.plan.mode, "development-smoke");
  assert.equal(quick.plan.evidenceLevel, "development");
  const config = acceptanceConfig({ ...quick.plan, smokeOnly: quick.smokeOnly });
  assert.deepEqual(
    config.projects.map((project) => project.name),
    ["chromium-smoke"],
  );
  assert.ok(config.projects[0].testMatch.includes("foundation.spec.ts"));
  assert.ok(config.projects[0].testMatch.includes("select.spec.ts"));
  assert.ok(config.projects[0].grep.test("@smoke"));
  assert.equal(config.retries, 0);
  assert.equal(config.forbidOnly, true);
  assert.deepEqual(select, before);
  for (const plan of [
    select,
    makePlan(catalog, "shared", ["runtime"]),
    makePlan(catalog, "full", []),
  ])
    assert.equal(executionPlan(plan).plan, plan);
});

test("one or several declared component files retain full regression plus required smoke", () => {
  const { plan, smokeOnly } = executionPlan(select, {
    quick: true,
    files: ["tests/browser/select-search.spec.ts", "select-content-entry.spec.ts"],
  });
  assert.equal(plan.mode, "development-targeted");
  assert.equal(smokeOnly, false);
  assert.deepEqual(plan.files, ["select-content-entry.spec.ts", "select-search.spec.ts"]);
  assert.ok(!plan.files.includes("select-rendered.spec.ts"));
  const config = acceptanceConfig({ ...plan, smokeOnly });
  assert.deepEqual(
    config.projects.map((project) => project.name),
    ["chromium-smoke", "chromium"],
  );
  assert.deepEqual(config.projects[1].dependencies, ["chromium-smoke"]);
  assert.deepEqual(config.projects[1].testMatch, plan.files);
  assert.ok(config.projects[0].testMatch.includes("foundation.spec.ts"));
  assert.deepEqual(executionPlan(select, { files: ["select-search.spec.ts"] }).plan.files, [
    "select-search.spec.ts",
  ]);
});

test("quick smoke rejects foundation-only collection while legacy smoke remains valid", () => {
  const foundation = { tests: [{ file: "foundation.spec.ts", smoke: true }] };
  assert.throws(() => requireSelectedTests(foundation, true, true), /component @smoke.*--file/);
  assert.doesNotThrow(() => requireSelectedTests(foundation, true));
  assert.doesNotThrow(() =>
    requireSelectedTests(
      {
        tests: [...foundation.tests, { file: "select.spec.ts", smoke: true }],
      },
      true,
      true,
    ),
  );
});

test("targeted paths and incompatible supplement/smoke selections fail before execution", () => {
  for (const file of [
    "",
    "../select.spec.ts",
    "/tmp/select.spec.ts",
    "select*.spec.ts",
    "select.ts",
  ])
    assert.throws(() => executionPlan(select, { files: [file] }), /Invalid browser test path/);
  for (const file of ["missing.spec.ts", "input.spec.ts"])
    assert.throws(() => executionPlan(select, { files: [file] }), /outside the selected component/);
  assert.throws(
    () => executionPlan(select, { files: ["select.spec.ts", "tests/browser/select.spec.ts"] }),
    /Duplicate/,
  );
  assert.throws(
    () => executionPlan(makePlan(catalog, "full", []), { files: ["select.spec.ts"] }),
    /requires component/,
  );
  assert.throws(
    () => executionPlan(makePlan(catalog, "shared", ["runtime"]), { quick: true }),
    /requires component/,
  );
  assert.throws(() => executionPlan({ ...select, files: [] }, { quick: true }), /Empty/);
  assert.throws(
    () => executionPlan(select, { files: ["select.spec.ts"], smokeOnly: true }),
    /cannot be combined with --smoke/,
  );
  for (const options of [
    { quick: true, failedFrom: "summary.json" },
    { files: ["select.spec.ts"], failedFrom: "summary.json" },
    { quick: true, also: ["select.spec.ts"] },
  ])
    assert.throws(() => executionPlan(select, options), /cannot be combined with supplements/);
});

test("development collections and results cannot become complete acceptance supplements", () => {
  for (const prior of [
    { kind: "collection" },
    { kind: "smoke" },
    { kind: "development-smoke" },
    { kind: "development-targeted" },
    { kind: "scoped-browser-run", plan: { evidenceLevel: "development" } },
  ])
    assert.throws(() => requireSupplementSource(prior), /not collection\/smoke\/development/);
  assert.doesNotThrow(() => requireSupplementSource({ kind: "scoped-browser-run" }));
  assert.doesNotThrow(() => requireSupplementSource({ kind: "supplemental" }));
});

test("development records uncovered shared edits while the original acceptance guard stays hard", () => {
  const changes = ["internal/schema/protocol.json", "internal/browser/shared/dom-events.ts"];
  const conflicts = scopeConflicts(select, changes);
  assert.deepEqual(conflicts, changes);
  assert.throws(() => reviewScope(select, conflicts), /require a wider scope/);
  for (const options of [{ quick: true }, { files: ["select-search.spec.ts"] }]) {
    const development = reviewScope(executionPlan(select, options).plan, conflicts);
    assert.equal(development.evidenceLevel, "development");
    assert.equal(development.needsBroaderRegression, true);
    assert.deepEqual(development.uncoveredChanges, changes);
    assert.throws(() => requireSupplementSource({ plan: development }), /development/);
  }
  const clean = reviewScope(executionPlan(select, { quick: true }).plan, []);
  assert.equal(clean.needsBroaderRegression, false);
  assert.deepEqual(clean.uncoveredChanges, []);
});

test("quick CLI plans default to Chromium and explicitly distinguish smoke from targeted mode", async () => {
  const run = async (...args) =>
    JSON.parse(
      (
        await exec(process.execPath, [
          path.join(tools, "qa-quick.mjs"),
          "Select",
          "--plan",
          ...args,
        ])
      ).stdout,
    );
  const smoke = await run();
  assert.deepEqual(smoke.browsers, ["chromium"]);
  assert.equal(smoke.mode, "development-smoke");
  assert.equal(smoke.evidenceLevel, "development");
  const targeted = await run("--file", "select-search.spec.ts");
  assert.equal(targeted.mode, "development-targeted");
  assert.deepEqual(targeted.files, ["select-search.spec.ts"]);
  const firefox = await run("--browsers", "firefox", "--file", "select-search.spec.ts");
  assert.deepEqual(firefox.browsers, ["firefox"]);
});

test("only clean component checks supply quick coverage and never promote compatibility", () => {
  const input = {
    components: [
      {
        upstream: "Example",
        browserTests: ["foundation.spec.ts", "tests/browser/example.spec.ts"],
        status: "partial",
        gaps: ["not covered"],
      },
      { upstream: "Other", browserTests: ["shared.spec.ts"], status: "verified" },
    ],
  };
  const checked = {
    project: "chromium-smoke",
    smoke: true,
    status: "passed",
    attempts: 1,
    file: "example.spec.ts",
    title: ["Example @smoke keyboard"],
  };
  const shared = { ...checked, file: "shared.spec.ts" };
  const report = { status: "passed", errors: [], tests: [checked, shared] };
  const next = quickCoverage(input, report, "build");
  assert.equal(next.quickBuild, "build");
  assert.deepEqual(next.components[0], {
    ...input.components[0],
    quickCheck: { file: "example.spec.ts", title: "Example keyboard" },
  });
  assert.equal(next.components[1].status, "verified");
  assert.equal(input.components[0].quickCheck, undefined);
  assert.throws(
    () =>
      quickCoverage(
        input,
        { ...report, tests: [{ ...checked, file: "foundation.spec.ts" }, shared] },
        "build",
      ),
    /Example/,
  );
  for (const change of [
    { attempts: 2 },
    { status: "skipped" },
    { status: "failed" },
    { smoke: false },
    { project: "chromium" },
  ])
    assert.throws(() =>
      quickCoverage(input, { ...report, tests: [{ ...checked, ...change }, shared] }, "build"),
    );
  assert.throws(() => quickCoverage(input, { ...report, status: "interrupted" }, "build"));
});
