import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { fingerprint, planVisual } from "./qa-visual.mjs";

const exec = promisify(execFile);
const dir = path.dirname(fileURLToPath(import.meta.url));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const requirement = () => ({
  id: "button/default/desktop",
  inputScope: "Fixture includes renderer, styles, shared configuration and scene data",
  inputPaths: ["rendering"],
  scene: { route: "/components/button", selector: "#demo", state: "default", theme: "default" },
  environment: {
    browser: "chromium",
    browserVersion: "fixed-engine",
    platform: "test-os",
    viewport: { width: 1440, height: 900, dpr: 1 },
    touch: false,
    fonts: ["test-font-sha256"],
    locale: "zh-CN",
    direction: "ltr",
    timeZone: "Asia/Shanghai",
    colorScheme: "light",
    reducedMotion: "no-preference",
  },
});
async function fixture(t) {
  const temp = await mkdtemp(path.join(os.tmpdir(), "antgo-visual-contract-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  await mkdir(path.join(temp, "rendering"));
  await writeFile(path.join(temp, "rendering/component.ts"), "renderer");
  await writeFile(path.join(temp, "rendering/theme.css"), "styles");
  const artifact = path.join(temp, "capture.png");
  await writeFile(artifact, "opaque capture bytes for integrity contract");
  const req = requirement();
  const record = {
    ...(await fingerprint(temp, req)),
    kind: "screenshot",
    capturedBuild: "actual-old-build",
    capturedRevision: "actual-old-candidate",
    capturedAt: "2026-10-31T10:00:00Z",
    artifact: { path: artifact, sha256: sha(await readFile(artifact)) },
    review: {
      by: "qa",
      at: "2026-10-31T10:01:00Z",
      decision: "accepted",
      note: "Actually reviewed this scene",
    },
  };
  const source = {
    file: path.join(temp, "old-qa.json"),
    summary: { visual: { evidence: [record] } },
  };
  const current = { build: "new-name-only-build", visual: { requirements: [req] } };
  const plan = () => planVisual(temp, current, [source]);
  return { temp, req, record, source, current, plan, artifact };
}

test("unchanged inputs reuse one reviewed image across roles/build names and preserve capture identity", async (t) => {
  const f = await fixture(t);
  f.record.scene = Object.fromEntries(Object.entries(f.record.scene).reverse());
  f.record.source = "original-qa.json";
  f.record.notes = "Report metadata is not a rendering input";
  const result = await planVisual(f.temp, f.current, [f.source, f.source]);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].action, "reuse");
  assert.equal(result.items[0].evidence.capturedBuild, "actual-old-build");
  assert.equal(result.items[0].evidence.review.by, "qa");
  assert.equal(result.items[0].evidence.source, f.source.file);
  assert.equal(result.acceptanceComplete, false);
});

test("changed, added and removed rendering files invalidate reuse even with the same build", async (t) => {
  const f = await fixture(t);
  f.current.build = f.record.capturedBuild;
  await writeFile(path.join(f.temp, "rendering/theme.css"), "changed");
  assert.equal((await f.plan()).items[0].action, "capture-and-review");
  await writeFile(path.join(f.temp, "rendering/theme.css"), "styles");
  await writeFile(path.join(f.temp, "rendering/font.woff2"), "new-font");
  assert.equal((await f.plan()).items[0].action, "capture-and-review");
  await rm(path.join(f.temp, "rendering/font.woff2"));
  await rm(path.join(f.temp, "rendering/theme.css"));
  assert.equal((await f.plan()).items[0].action, "capture-and-review");
});

test("batch environment and shared inputs are declared once and retained when scenes add their own inputs", async (t) => {
  const f = await fixture(t);
  const { environment, inputScope, ...scene } = f.req;
  delete scene.inputPaths;
  f.current.visual.defaults = { environment, inputScope, inputPaths: ["rendering"] };
  f.current.visual.requirements = [scene];
  assert.equal((await f.plan()).items[0].action, "reuse");
  await writeFile(path.join(f.temp, "scene.json"), "scene input");
  scene.inputPaths = ["scene.json"];
  const result = await f.plan();
  assert.equal(result.items[0].action, "capture-and-review");
  assert.deepEqual(Object.keys(result.items[0].fingerprint.inputs).sort(), [
    "rendering/component.ts",
    "rendering/theme.css",
    "scene.json",
  ]);
});

test("scene, state, theme, environment and input scope changes all require fresh evidence", async (t) => {
  const f = await fixture(t);
  const mutations = [
    (r) => {
      r.scene.state = "loading";
    },
    (r) => {
      r.scene.theme = "dark";
    },
    (r) => {
      r.scene.selector = "#other";
    },
    (r) => {
      r.environment.viewport.width = 390;
    },
    (r) => {
      r.environment.viewport.dpr = 2;
    },
    (r) => {
      r.environment.fonts = ["other-font"];
    },
    (r) => {
      r.environment.locale = "en-US";
    },
    (r) => {
      r.environment.direction = "rtl";
    },
    (r) => {
      r.environment.browserVersion = "other-engine";
    },
    (r) => {
      r.environment.platform = "other-os";
    },
    (r) => {
      r.environment.touch = true;
    },
    (r) => {
      r.inputScope = "new scope";
    },
  ];
  for (const mutate of mutations) {
    const req = structuredClone(f.req);
    mutate(req);
    const result = await planVisual(f.temp, { visual: { requirements: [req] } }, [f.source]);
    assert.equal(result.items[0].action, "capture-and-review");
  }
});

test("intact unreviewed evidence requires viewing, not another screenshot; rejection cannot be hidden by an accepted duplicate", async (t) => {
  const f = await fixture(t);
  const accepted = structuredClone(f.record);
  delete f.record.review;
  assert.equal((await f.plan()).items[0].action, "review-existing");
  f.record.review = { ...accepted.review, decision: "rejected", note: "Clipping unresolved" };
  f.source.summary.visual.evidence.push(accepted);
  const result = await f.plan();
  assert.equal(result.items[0].action, "review-existing");
  assert.match(result.items[0].reason, /rejection/);
});

test("missing or overwritten artifacts cannot inherit an earlier accepted review", async (t) => {
  const f = await fixture(t);
  await writeFile(f.artifact, "replaced screenshot");
  assert.equal((await f.plan()).items[0].action, "capture-and-review");
  await rm(f.artifact);
  assert.equal((await f.plan()).items[0].action, "capture-and-review");
});

test("missing scope, incomplete environment, duplicate requirements and malformed capture/review metadata fail closed", async (t) => {
  const f = await fixture(t);
  for (const mutate of [
    (r) => {
      r.inputScope = "";
    },
    (r) => {
      r.inputPaths = [];
    },
    (r) => {
      delete r.environment.fonts;
    },
    (r) => {
      delete r.environment.touch;
    },
    (r) => {
      r.environment.viewport.dpr = 0;
    },
  ]) {
    const req = structuredClone(f.req);
    mutate(req);
    await assert.rejects(planVisual(f.temp, { visual: { requirements: [req] } }));
  }
  f.current.visual.requirements.push(f.req);
  await assert.rejects(f.plan(), /Duplicate/);
  f.current.visual.requirements.pop();
  for (const field of ["capturedAt", "capturedBuild", "capturedRevision"]) {
    const copy = structuredClone(f.source);
    delete copy.summary.visual.evidence[0][field];
    await assert.rejects(planVisual(f.temp, f.current, [copy]), /incomplete captured/);
  }
  f.record.review.by = "";
  await assert.rejects(f.plan(), /invalid visual review/);
});

test("input paths reject traversal, symlinks, missing files and empty directories", async (t) => {
  const f = await fixture(t);
  await mkdir(path.join(f.temp, "empty"));
  await symlink(path.join(f.temp, "rendering"), path.join(f.temp, "linked"));
  for (const input of [
    "../outside",
    "/absolute",
    ".",
    "linked",
    "linked/component.ts",
    "missing",
    "empty",
    "node_modules",
  ])
    await assert.rejects(fingerprint(f.temp, { ...f.req, inputPaths: [input] }));
});

test("CLI plans without browser/generation, keeps output outside the repository and never overwrites evidence", async (t) => {
  const f = await fixture(t);
  const current = path.join(f.temp, "current.json");
  await writeFile(
    current,
    JSON.stringify({ visual: { requirements: [{ ...f.req, inputPaths: ["AGENTS.md"] }] } }),
  );
  const output = path.join(f.temp, "plan.json");
  const args = [path.join(dir, "qa-visual.mjs"), "--current", current, "--output", output];
  await exec(process.execPath, args);
  const result = JSON.parse(await readFile(output, "utf8"));
  assert.equal(result.items[0].action, "capture-and-review");
  assert.deepEqual(Object.keys(result.items[0].fingerprint.inputs), ["AGENTS.md"]);
  await assert.rejects(exec(process.execPath, args), /EEXIST/);
  await assert.rejects(
    exec(process.execPath, [...args.slice(0, -1), path.join(dir, "forbidden.json")]),
    /outside the repository/,
  );
  assert.match((await exec(process.execPath, [args[0], "--help"])).stdout, /No browser/);
});
