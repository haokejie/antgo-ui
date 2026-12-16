import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(new URL("../../tools/web/package.json", import.meta.url)),
  { build } = require("esbuild"),
  ts = require("typescript-ast"),
  sourcePlacements = require("antd/lib/_util/placements").default;
const bundle = await build({
  entryPoints: [new URL("logic.ts", import.meta.url).pathname],
  bundle: true,
  format: "esm",
  write: false,
  platform: "node",
});
const { prepareRules, stylePlan } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
);
test("normalized rules preserve source nullish/default distinctions", () => {
  const out = prepareRules({
    props: {
      scrollIntoViewOptions: false,
      closeIcon: false,
      mask: { color: "purple", style: { opacity: 0.4 } },
    },
    step: {},
  });
  assert.equal(out.closable, false);
  assert.deepEqual(out.scroll, { block: "center", inline: "center" });
  assert.equal(out.arrow, true);
  assert.equal(out.pointAtCenter, false);
  assert.equal(out.maskColor, "purple");
  const override = prepareRules({
    props: { closeIcon: false },
    step: {
      closable: { closeIcon: "@icon" },
      scrollIntoViewOptions: false,
      arrow: { pointAtCenter: true },
    },
  });
  assert.equal(override.closable, true);
  assert.equal(override.icon, "@icon");
  assert.equal(override.scroll, false);
  assert.equal(override.pointAtCenter, true);
});
test("panel and mask declarations use separate real physical roles", () => {
  const state = {
      key: "step-0",
      classNames: {},
      styles: [
        { part: "title", properties: { color: "red" } },
        { part: "root", properties: { color: "blue" } },
      ],
    },
    c = {
      steps: [
        {
          semantics: state,
          maskSemantics: { ...state, styles: [{ part: "mask", properties: { opacity: "0.8" } }] },
          popupStyle: { part: "root", properties: { width: "320px" } },
          maskStyle: { part: "mask", properties: { opacity: "0.7" } },
        },
      ],
    };
  const css = stylePlan("tour", c).css;
  assert.match(css, /data-antgo-tour-part="title"/);
  assert.match(css, /width:320px/);
  assert.doesNotMatch(css, /color:blue/);
  assert.ok(css.indexOf("opacity:0.7") < css.indexOf("opacity:0.8"));
});

test("actual target presence gates the client's placement centering", async () => {
  const file = ts.createSourceFile(
    "client.ts",
    await readFile(new URL("client.ts", import.meta.url), "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
  const calls = [];
  const visit = (node) => {
    if (ts.isCallExpression(node) && node.expression.getText(file) === "nativePlacements")
      calls.push(node.getText(file));
    ts.forEachChild(node, visit);
  };
  visit(file);
  assert.equal(calls.length, 1);
  const placementsBundle = await build({
    entryPoints: [
      new URL("../../internal/browser/floating/placements.ts", import.meta.url).pathname,
    ],
    bundle: true,
    format: "esm",
    write: false,
    platform: "node",
  });
  const { nativePlacements } = await import(
    `data:text/javascript;base64,${Buffer.from(placementsBundle.outputFiles[0].text).toString("base64")}`
  );
  const actualCall = new Function(
    "number",
    "actual",
    "s",
    "nativePlacements",
    `return ${calls[0]}`,
  );
  const tokens = { sizePopupArrow: 8, borderRadius: 6, marginXXS: 4 };
  for (const actual of [null, {}]) {
    const actualPlacement = actualCall(
      (name) => tokens[name],
      actual,
      { pointAtCenter: true },
      nativePlacements,
    ).bottomLeft;
    const expected = sourcePlacements({
      arrowPointAtCenter: actual !== null,
      autoAdjustOverflow: true,
      offset: tokens.marginXXS,
      arrowWidth: tokens.sizePopupArrow,
      borderRadius: tokens.borderRadius,
    }).bottomLeft;
    assert.deepEqual(actualPlacement.points, expected.points);
    assert.deepEqual(actualPlacement.offset, expected.offset);
  }
});
