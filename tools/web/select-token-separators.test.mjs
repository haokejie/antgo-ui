import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
const ts = require("typescript-ast");
const valueUtil = require("@rc-component/select/lib/utils/valueUtil");
const root = fileURLToPath(new URL("../../", import.meta.url));
const literal = (value) => ({ op: "literal", value });
const call = (op, ...args) => ({ op, args });
let temporary, splitSearchTokens, nativeSplit;

before(async () => {
  assert.equal(require("@rc-component/select/package.json").version, "1.12.1");
  const nativePath = require.resolve("@rc-component/select/lib/BaseSelect/index");
  const source = ts.createSourceFile(
    nativePath,
    await readFile(nativePath, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  const matches = [];
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === "splitByTokenSeparators")
      matches.push(node.initializer);
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.equal(matches.length, 1);
  const memo = matches[0];
  assert.ok(ts.isCallExpression(memo));
  assert.equal(memo.expression.getText(source), "React.useMemo");
  assert.ok(ts.isArrowFunction(memo.arguments[0]));
  nativeSplit = new Function(
    "tokenSeparators",
    "_valueUtil",
    `return (${memo.arguments[0].getText(source)})();`,
  );
  temporary = await mkdtemp(path.join(os.tmpdir(), "antgo-select-tokens-"));
  const output = path.join(temporary, "search.mjs");
  await build({
    entryPoints: [path.join(root, "components/selectbox/search.ts")],
    outfile: output,
    bundle: true,
    platform: "node",
    format: "esm",
    logLevel: "silent",
  });
  ({ splitSearchTokens } = await import(pathToFileURL(output).href));
});
after(async () => {
  if (temporary) await rm(temporary, { recursive: true, force: true });
});

test("legacy separators preserve the locked native empty, duplicate and cap behavior", () => {
  for (const separators of [[], [","], [",", ";"], ["", ","], ["\r\n", "😀"]])
    for (const text of ["same", "a,,b;", "a\r\nb😀c"])
      for (const cap of [undefined, 0, 2])
        assert.deepEqual(
          splitSearchTokens(text, separators, undefined, cap),
          nativeSplit(separators, valueUtil)(text, cap),
        );
});

test("function no-split guards run before cap; empty and duplicate tokens remain intact", () => {
  for (const result of [false, "a", null, [], ["x"], [""], ["a", "a", "b"], ["x", "b"]])
    for (const cap of [undefined, 0, 1, 2])
      assert.deepEqual(
        splitSearchTokens("x", [], literal(result), cap),
        nativeSplit(() => result, valueUtil)("x", cap),
      );
});

test("Value-scoped split/map expressions match a native synchronous callback", () => {
  const expression = call(
    "map",
    call("split", { op: "value" }, literal(",")),
    call("trim", { op: "item" }),
  );
  const callback = (text) => text.split(",").map((token) => token.trim());
  for (const text of [" a, ,b,a ", "x", "\r\n,b"])
    assert.deepEqual(
      splitSearchTokens(text, [], expression, 3),
      nativeSplit(callback, valueUtil)(text, 3),
    );
});

test("the complete expression executes before cap and invalid token types are rejected", () => {
  assert.throws(
    () => splitSearchTokens("x", [], call("join", { op: "value" }, literal(",")), 0),
    /expected array/,
  );
  assert.throws(() => splitSearchTokens("x", [], literal(["a", 1]), 1), /items must be strings/);
  assert.throws(() => splitSearchTokens("x", [], { op: "previous" }), /unavailable in this scope/);
});
