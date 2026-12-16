import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript-ast";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
const source = await readFile(
  new URL("../../components/breadcrumb/logic.js", import.meta.url),
  "utf8",
);
const sandbox = {};
vm.runInNewContext(source, sandbox);
const candidate = sandbox.AntgoBreadcrumb;
const pathFile = require.resolve("antd/lib/breadcrumb/Breadcrumb");
const nameFile = require.resolve("antd/lib/breadcrumb/useItemRender");
function extract(file, name) {
  return readFile(file, "utf8").then((code) => {
    const tree = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    let result;
    function visit(node) {
      if (ts.isVariableDeclaration(node) && node.name.getText(tree) === name)
        result = node.initializer.getText(tree);
      if (ts.isFunctionDeclaration(node) && node.name?.text === name)
        result = `(${node.getText(tree)})`;
      ts.forEachChild(node, visit);
    }
    visit(tree);
    assert.ok(result);
    return vm.runInNewContext(result, {
      _util: require("@rc-component/util"),
      _is: require("antd/lib/_util/is"),
    });
  });
}
const nativePath = await extract(pathFile, "getPath");
const nativeName = await extract(nameFile, "getBreadcrumbName");

test("Breadcrumb path uses native first replacement, dollar substitutions and Object.keys order", () => {
  for (const params of [
    {},
    { id: "next", name: 0 },
    { id: "$&/$`/$'", name: false },
    { 2: "two", 1: "one", id: [1, null, 3] },
  ])
    for (const path of [undefined, "", "/:id/:id/:name", "//:1/:2/:id", "/literal"])
      assert.equal(candidate.path(params, path), nativePath(params, path));
});
test("Breadcrumb scalar/array names use native truthiness, coercion and regex parameter keys", () => {
  for (const params of [{}, { id: "new", zero: 0, no: false }, { "i.": "match", id: "other" }])
    for (const title of [
      undefined,
      null,
      false,
      true,
      0,
      "",
      ":id/:zero/:no/:id",
      [":id", null, true],
      [0, false],
    ])
      assert.equal(candidate.name(params, title), nativeName({ title }, params));
  assert.throws(() => candidate.name({ "[": 1 }, ":x"));
  assert.throws(() => nativeName({ title: ":x" }, { "[": 1 }));
});
