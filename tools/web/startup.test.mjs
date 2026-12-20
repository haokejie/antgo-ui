import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const bundle = await build({
  stdin: {
    contents: `
      export { Runtime } from "./internal/browser/runtime/lifecycle";
      export { ThemeGraph } from "./internal/browser/theme/scopes";
      export { ThemeComputer } from "./internal/browser/theme/computer";
      export { resolve } from "./internal/browser/theme/index";
    `,
    resolveDir: fileURLToPath(new URL("../..", import.meta.url)),
    loader: "ts",
  },
  nodePaths: [fileURLToPath(new URL("node_modules", import.meta.url))],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const { Runtime, ThemeGraph, ThemeComputer, resolve } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
);

test("startup loads independent modules concurrently and shares in-flight requests", async () => {
  const calls = [];
  const gate = Promise.withResolvers();
  const loader = (name) => () => {
    calls.push(name);
    return gate.promise;
  };
  const runtime = new Runtime(
    { themes: { development: false } },
    { a: loader("a"), b: loader("b") },
    new Set(["base"]),
  );
  await assert.rejects(runtime.load(["a", "unknown"]), /unknown component/);
  assert.deepEqual(calls, []);
  const first = runtime.load(["base", "a", "b", "a"]);
  const second = runtime.load(["b"]);
  assert.deepEqual(calls, ["a", "b"]);
  gate.resolve({});
  await Promise.all([first, second]);
  await runtime.load(["a", "b"]);
  assert.deepEqual(calls, ["a", "b"]);
});

test("failed imports can be retried without reloading successful siblings", async () => {
  let attempts = 0;
  let stable = 0;
  const runtime = new Runtime(
    { themes: { development: false } },
    {
      flaky: async () => {
        if (++attempts === 1) throw Error("offline");
        return {};
      },
      stable: async () => {
        stable++;
        return {};
      },
    },
    new Set(),
  );
  await assert.rejects(runtime.load(["flaky", "stable"]), /offline/);
  await runtime.load(["flaky", "stable"]);
  assert.equal(attempts, 2);
  assert.equal(stable, 1);
});

test("theme result references stay local and cannot override inheritance", () => {
  const root = "antgo-theme-root";
  const definition = (id, parent) => ({ id, parent, owner: "", config: {}, spec: {} });
  const first = { definition: definition(root, ""), result: resolve({}) };
  const next = { definition: definition("next", root), resultFrom: root };
  const graph = (child) =>
    ThemeGraph.initial(
      [first, child],
      new ThemeComputer({ themeRuntime: { stamp: "0".repeat(64), algorithms: [] } }),
    );
  const tree = graph(next);
  assert.equal(tree.require(root).result, tree.require("next").result);
  assert.notEqual(tree.require(root).definition, tree.require("next").definition);
  assert.throws(() => graph({ ...next, resultFrom: "unknown" }), /invalid SSR result reference/);
  assert.throws(() => graph({ ...next, result: first.result }), /invalid SSR result reference/);
  assert.throws(
    () =>
      graph({ ...next, definition: { ...next.definition, spec: { token: { borderRadius: 20 } } } }),
    /inheritance mismatch/,
  );
});
