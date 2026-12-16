import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const require = createRequire(new URL("../../tools/web/package.json", import.meta.url)),
  { build } = require("esbuild"),
  ts = require("typescript-ast");
async function load(name) {
  const r = await build({
    entryPoints: [new URL(name, import.meta.url).pathname],
    bundle: true,
    format: "esm",
    write: false,
    platform: "node",
  });
  return import(
    `data:text/javascript;base64,${Buffer.from(r.outputFiles[0].text).toString("base64")}`
  );
}
const { clockValue } = await load("logic.ts"),
  { orderChildren } = await load("dom.ts");
test("clock projects an explicit UTC/fixed-offset domain without changing the epoch", () => {
  const ms = Date.UTC(2024, 1, 29, 23, 45, 30, 123),
    utc = clockValue(ms, { domain: "utc", offsetSeconds: 0 }),
    fixed = clockValue(ms, { domain: "fixed-offset", offsetSeconds: 19800 });
  assert.equal(utc.kind, "local-datetime");
  assert.equal(utc.epochMs, undefined);
  assert.deepEqual(utc.civil, {
    year: 2024,
    month: 2,
    day: 29,
    hour: 23,
    minute: 45,
    second: 30,
    millisecond: 123,
  });
  assert.equal(fixed.epochMs, ms);
  assert.equal(fixed.offsetSeconds, 19800);
  assert.equal(fixed.civil.day, 1);
  assert.equal(fixed.civil.month, 3);
  assert.equal(fixed.civil.hour, 5);
  assert.throws(() => clockValue(ms, { domain: "snapshot", offsetSeconds: 0 }), /snapshot/);
  assert.throws(() => clockValue(ms, { domain: "fixed-offset", offsetSeconds: 13 }), /clock/);
});
test("unchanged rows and cells perform no DOM moves that would detach an Input", () => {
  const a = { name: "input-cell" },
    b = { name: "plain-cell" },
    c = { name: "third" },
    moves = [];
  const parent = {
    childNodes: [a, b],
    insertBefore(node, before) {
      moves.push([node, before]);
      const old = this.childNodes.indexOf(node);
      if (old >= 0) this.childNodes.splice(old, 1);
      const index = before === null ? this.childNodes.length : this.childNodes.indexOf(before);
      this.childNodes.splice(index, 0, node);
    },
    removeChild(node) {
      moves.push(["remove", node]);
      this.childNodes.splice(this.childNodes.indexOf(node), 1);
    },
  };
  orderChildren(parent, [a, b]);
  assert.equal(moves.length, 0);
  orderChildren(parent, [b, a, c]);
  assert.deepEqual(parent.childNodes, [b, a, c]);
  moves.length = 0;
  orderChildren(parent, [b, a, c]);
  assert.equal(moves.length, 0);
  orderChildren(parent, [a]);
  assert.deepEqual(parent.childNodes, [a]);
});

test("theme installation preserves child native boundaries without syncing retiring header scopes", async () => {
  const source = async (path) =>
    ts.createSourceFile(
      path,
      await readFile(new URL(path, import.meta.url), "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
  const client = await source("client.ts"),
    runtime = await source("../../internal/browser/runtime/lifecycle.ts");
  let native, changeNative;
  const visitClient = (node) => {
    if (ts.isPropertyAssignment(node) && node.name.getText(client) === "native")
      native = node.initializer.getText(client);
    ts.forEachChild(node, visitClient);
  };
  const visitRuntime = (node) => {
    if (ts.isMethodDeclaration(node) && node.name.getText(runtime) === "changeNative")
      changeNative = node.getText(runtime);
    ts.forEachChild(node, visitRuntime);
  };
  visitClient(client);
  visitRuntime(runtime);
  assert.ok(native);
  assert.ok(changeNative);
  const transpile = (text) =>
    ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  let scopes = new Set(["year", "month"]),
    paints = 0;
  const calendar = runInNewContext(transpile(`(${native})`), {
    snapshot: () => null,
    restore: () => {},
    checkpoint: () => () => {},
    transaction: (action) => {
      action();
      paints++;
      if (!scopes.has("year")) throw Error("theme: unknown scope year");
    },
  });
  const Harness = runInNewContext(transpile(`class Harness { ${changeNative} }; Harness`)),
    harness = new Harness(),
    effects = [];
  harness.instances = new Map([
    [{ isConnected: true }, { native: calendar }],
    [
      { isConnected: true },
      {
        native: {
          change(action) {
            effects.push("capture Select");
            action();
            effects.push("retarget Select");
          },
        },
      },
    ],
  ]);
  assert.doesNotThrow(() =>
    harness.changeNative(() => {
      scopes = new Set();
    }),
  );
  assert.deepEqual(effects, ["capture Select", "retarget Select"]);
  assert.equal(paints, 0);
  assert.equal(typeof calendar.checkpoint, "function");
  assert.equal(typeof calendar.restore, "function");
});

test("header parent sync follows changed derived inputs and preserves real changes", async () => {
  const { headerSynchronizer } = await load("header-sync.ts"),
    sync = headerSynchronizer(),
    calls = [];
  const parents = {
    year: { sync: () => calls.push("year") },
    month: { sync: () => calls.push("month") },
    mode: { sync: () => calls.push("mode") },
  };
  const data = {
    year: { value: 2026, options: [{ value: 2026, label: "2026" }] },
    month: {
      value: 10,
      options: [
        { value: 10, label: "Nov" },
        { value: 11, label: "Dec" },
      ],
    },
    mode: "month",
  };
  sync(parents, data);
  sync(parents, structuredClone(data));
  assert.deepEqual(calls, []);
  data.month.value = 11;
  sync(parents, data);
  assert.deepEqual(calls, ["month"]);
  data.year.value = 2027;
  data.year.options = [{ value: 2027, label: "2027" }];
  sync(parents, data);
  assert.deepEqual(calls, ["month", "year"]);
  data.mode = "year";
  sync({ ...parents, month: undefined }, data);
  assert.deepEqual(calls, ["month", "year", "mode"]);
  data.mode = "month";
  sync({ ...parents, month: { sync: () => calls.push("new month") } }, data);
  assert.deepEqual(calls, ["month", "year", "mode", "mode"]);
});
