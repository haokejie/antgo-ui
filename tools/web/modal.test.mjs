import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
assert.equal(require("@rc-component/dialog/package.json").version, "1.10.0");
const output = await build({
  entryPoints: [fileURLToPath(new URL("../../components/modal/logic.ts", import.meta.url))],
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
});
const logic = await import(
  `data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString("base64")}`
);
const source = await readFile(require.resolve("antd/lib/modal/Modal"), "utf8");
function arrow(name) {
  const match = new RegExp(`const ${name} = e => \\{([\\s\\S]*?)\\n  \\};`).exec(source);
  assert.ok(match, `${name} original closure`);
  return `e=>{${match[1]}}`;
}
const cancel = await readFile(require.resolve("antd/lib/modal/components/NormalCancelBtn"), "utf8");
const cancelArrow = /const onInternalClick = event => \{([\s\S]*?)\n {2}\};/.exec(cancel);
assert.ok(cancelArrow);
const awaitSource = `event=>{${cancelArrow[1]}}`;
test("ordinary Modal actions retain native confirmLoading, closable and user Button callback order", () => {
  const cancelSource = awaitSource;
  for (const loading of [false, true])
    for (const kind of ["ok", "cancel"]) {
      const expected = [],
        actual = [],
        event = { type: "click" };
      const native = new Function(
        "confirmLoading",
        "onCancel",
        "onOk",
        "onClose",
        `return (${arrow(kind === "ok" ? "handleOk" : "handleCancel")});`,
      )(
        loading,
        () => expected.push("cancel"),
        () => expected.push("ok"),
        () => expected.push("close"),
      );
      native(event);
      logic.normalAction(
        kind,
        loading,
        () => actual.push(kind),
        () => actual.push("close"),
      );
      assert.deepEqual(actual, expected);
      if (kind === "cancel") {
        const nativeCancel = new Function(
          "onCancel",
          "cancelButtonProps",
          `return (${cancelSource});`,
        )(native, { onClick: () => expected.push("user") });
        expected.length = 0;
        actual.length = 0;
        nativeCancel(event);
        logic.normalAction(
          kind,
          loading,
          () => actual.push(kind),
          () => actual.push("close"),
        );
        actual.push("user");
        assert.deepEqual(actual, expected);
      }
    }
  const calls = [];
  assert.throws(
    () =>
      logic.normalAction(
        "ok",
        false,
        () => {
          throw Error("business");
        },
        () => calls.push("close"),
      ),
    /business/,
  );
  assert.deepEqual(calls, []);
});
test("native prepare transformOrigin preserves fractional document offsets and the zero-position guard", () => {
  const native = require("@rc-component/dialog/lib/util").offset;
  for (const position of [null, { x: 0, y: 0 }, { x: 0, y: 10.5 }, { x: 123.75, y: 67.125 }])
    for (const rect of [
      { left: 0, top: 0 },
      { left: 23.125, top: -17.75 },
    ])
      for (const scroll of [
        { x: 0, y: 0 },
        { x: 31.5, y: 79.25 },
      ]) {
        const point = native({
          getBoundingClientRect: () => rect,
          ownerDocument: { defaultView: { pageXOffset: scroll.x, pageYOffset: scroll.y } },
        });
        const expected =
          position && (position.x || position.y)
            ? `${position.x - point.left}px ${position.y - point.top}px`
            : "";
        assert.equal(logic.transformOrigin(position, rect, scroll), expected);
      }
  assert.deepEqual(logic.breakpoints, ["xs", "sm", "md", "lg", "xl", "xxl", "xxxl"]);
  for (const value of [0, -0, 1.125, "0", "50vw", null, undefined])
    assert.ok(Object.is(logic.dimension(value), value));
  for (const value of [Infinity, NaN, {}, [], true, Number.MAX_SAFE_INTEGER + 1])
    assert.throws(() => logic.dimension(value), /dimension/);
});
