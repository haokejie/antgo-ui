import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast");
assert.equal(require("antd/package.json").version, "6.7.4");
assert.equal(require("@rc-component/drawer/package.json").version, "1.4.4");
const dir = await mkdtemp(path.join(os.tmpdir(), "antgo-drawer-")),
  output = path.join(dir, "logic.mjs");
after(() => rm(dir, { recursive: true, force: true }));
await build({
  entryPoints: [fileURLToPath(new URL("../../components/drawer/logic.ts", import.meta.url))],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: output,
});
const actual = await import(pathToFileURL(output).href);
async function tree(module) {
  const source = await readFile(require.resolve(module), "utf8");
  return ts.createSourceFile("native.js", source, ts.ScriptTarget.Latest, true);
}
function callback(tree, name) {
  let found;
  function visit(node) {
    if (
      ts.isVariableDeclaration(node) &&
      node.name.getText(tree) === name &&
      node.initializer &&
      ts.isCallExpression(node.initializer)
    )
      found = node.initializer.arguments[0]?.getText(tree);
    ts.forEachChild(node, visit);
  }
  visit(tree);
  assert.ok(found, `missing native callback ${name}`);
  return found;
}
const util = await tree("@rc-component/drawer/es/util"),
  parse = util.statements.find(
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "parseWidthHeight",
  );
assert.ok(parse);
const nativeParse = new Function(
    "warning",
    `${parse.getText(util).replace(/^export /, "")};return parseWidthHeight`,
  )(() => {}),
  antd = await tree("antd/es/drawer/Drawer"),
  popup = await tree("@rc-component/drawer/es/DrawerPopup"),
  drag = await tree("@rc-component/drawer/es/hooks/useDrag");
const declared = new Function(
    "size",
    "placement",
    "width",
    "height",
    "isNumber",
    `const DEFAULT_SIZE = 378; return (${callback(antd, "drawerSize")})()`,
  ),
  merged = new Function(
    "size",
    "width",
    "height",
    "currentSize",
    "defaultSize",
    "isHorizontal",
    "parseWidthHeight",
    `return (${callback(popup, "mergedSize")})()`,
  ),
  wrapper = new Function(
    "pushed",
    "pushDistance",
    "placement",
    "isHorizontal",
    "mergedSize",
    "parseWidthHeight",
    `return (${callback(popup, "wrapperStyle")})()`,
  );
test("Drawer尺寸优先级与固定原生一致，保数字字符串、百分比、null和四向", () => {
  const values = [
    undefined,
    null,
    0,
    12.5,
    "",
    "  ",
    "default",
    "large",
    "320",
    "320.5",
    "20%",
    "calc(100% - 24px)",
  ];
  for (const placement of ["left", "right", "top", "bottom"])
    for (const value of values) {
      const outer = declared(
          value,
          placement,
          400,
          240,
          (v) => typeof v === "number" && !Number.isNaN(v),
        ),
        expected = merged(
          outer,
          400,
          240,
          320,
          378,
          placement === "left" || placement === "right",
          nativeParse,
        );
      assert.equal(actual.size(value, 400, 240, 378, 320, placement), expected);
    }
  for (const value of [undefined, null, 0, "", " 12 ", "12PX", "12.5px", "2em", "50%", "Infinity"])
    assert.equal(actual.parseSize(value), nativeParse(value));
});
test("Drawer push保原生字符串和方向计算，不根据RTL交换placement", () => {
  for (const placement of ["left", "right", "top", "bottom"])
    for (const distance of [0, 180, -40, 12.5, "20", "50%"]) {
      const expected = wrapper(
        true,
        distance,
        placement,
        placement === "left" || placement === "right",
        378,
        nativeParse,
      );
      assert.equal(actual.pushTransform(placement, distance), expected.transform ?? "");
    }
});
test("Drawer拖拽使用固定useDrag的方向及maxSize，doubleclick无重置", () => {
  const code = callback(drag, "handleMouseMove");
  for (const placement of ["left", "right", "top", "bottom"])
    for (const start of [0, 378, 500])
      for (const position of [-800, 0, 120, 800])
        for (const max of [undefined, 0, 420]) {
          let result;
          const native = new Function(
            "isDragging",
            "isHorizontal",
            "startPos",
            "startSize",
            "direction",
            "maxSize",
            "onResize",
            `return (${code})`,
          )(
            true,
            placement === "left" || placement === "right",
            100,
            start,
            placement,
            max,
            (value) => {
              result = value;
            },
          );
          native({ clientX: position, clientY: position });
          assert.equal(actual.resized(start, 100, position, placement, max), result);
        }
});
