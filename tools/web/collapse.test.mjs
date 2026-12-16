import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast");
assert.equal(require("antd/package.json").version, "6.6.7");
assert.equal(require("@rc-component/collapse/package.json").version, "1.2.0");
const nativeItems = require("@rc-component/collapse/lib/hooks/useItems").default;
const source = await readFile(require.resolve("@rc-component/collapse/es/Collapse.js"), "utf8"),
  tree = ts.createSourceFile("Collapse.js", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
let nativeNormalize, nativeClick;
function visit(node) {
  if (ts.isFunctionDeclaration(node) && node.name?.text === "getActiveKeysArray")
    nativeNormalize = new Function(`${node.getText(tree)};return getActiveKeysArray;`)();
  if (ts.isVariableDeclaration(node) && node.name.getText(tree) === "onItemClick")
    nativeClick = new Function(
      "activeKey",
      "accordion",
      "triggerActiveKey",
      `return (${node.initializer.getText(tree)});`,
    );
  ts.forEachChild(node, visit);
}
visit(tree);
assert.equal(typeof nativeNormalize, "function");
assert.equal(typeof nativeClick, "function");
let directory, candidate;
before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "antgo-collapse-"));
  const output = path.join(directory, "logic.mjs");
  await build({
    absWorkingDir: fileURLToPath(new URL("../..", import.meta.url)),
    entryPoints: ["components/collapse/logic.ts"],
    bundle: true,
    format: "esm",
    platform: "node",
    outfile: output,
  });
  candidate = await import(pathToFileURL(output).href);
});
after(async () => {
  if (directory) await rm(directory, { recursive: true, force: true });
});
test("Collapse normalization and toggles use the locked native array rules", () => {
  for (const value of [
    undefined,
    null,
    false,
    "",
    0,
    -0,
    1.25,
    ["unknown", "a", "a"],
    [0, "0", -0],
    [],
    [null, undefined, false, {}],
  ])
    assert.deepEqual(candidate.normalizeKeys(value), nativeNormalize(value));
  for (const accordion of [false, true])
    for (const keys of [[], ["unknown", "a"], ["a", "a", "b"], ["0", ""]])
      for (const key of ["a", "unknown", "", "0"]) {
        let expected;
        nativeClick(keys, accordion, (keys) => {
          expected = nativeNormalize(keys);
        })(key);
        assert.deepEqual(candidate.nextKeys(keys, key, accordion), expected);
      }
});
test("Collapse active states match actual useItems, including unknown accordion head", () => {
  const items = [{ key: "a" }, { key: "b", forceRender: true }, { key: 0 }];
  for (const accordion of [false, true])
    for (const keys of [[], ["unknown", "a"], ["a", "b"], ["0", "a"], ["a", "a"]]) {
      const children = nativeItems(items, null, {
        prefixCls: "ant-collapse",
        accordion,
        activeKey: keys,
      });
      assert.deepEqual(
        items.map((item) => candidate.isActive(keys, String(item.key), accordion)),
        children.map((child) => child.props.isActive),
      );
    }
});
