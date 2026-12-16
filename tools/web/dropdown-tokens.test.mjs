import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
const { theme } = require("antd");
const dropdown = require("antd/lib/dropdown/style").prepareComponentToken;
const tooltip = require("antd/lib/tooltip/style").prepareComponentToken;
const rawArrow = require("antd/lib/style/roundedArrow").getArrowToken;
const output = await build({
  alias: {
    "@ant-design/fast-color": fileURLToPath(
      new URL("../../internal/schema/theme/source/primitives/color.ts", import.meta.url),
    ),
  },
  stdin: {
    contents: `export {prepareComponentToken as dropdown} from "./dropdown";
      export {prepareComponentToken as tooltip, prepareArrowToken} from "./tooltip";`,
    resolveDir: fileURLToPath(
      new URL("../../internal/schema/theme/source/components", import.meta.url),
    ),
    loader: "ts",
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const candidate = await import(
  `data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString("base64")}`
);
const vectors = [
  theme.getDesignToken(),
  theme.getDesignToken({ algorithm: [theme.darkAlgorithm, theme.compactAlgorithm] }),
  {
    ...theme.getDesignToken(),
    borderRadiusOuter: 12.5,
    borderRadiusLG: 17,
    borderRadiusXS: 1.25,
    sizePopupArrow: 22.5,
    controlHeight: 0,
    fontSize: 17,
    lineHeight: 1.7,
    zIndexPopupBase: 0,
  },
];

test("Dropdown defaults retain native padding, offsets and unclamped rounded-arrow tokens", () => {
  for (const token of vectors) {
    assert.deepEqual(candidate.dropdown(token), dropdown(token));
    assert.deepEqual(candidate.prepareArrowToken(token), rawArrow(token));
    assert.deepEqual(Object.keys(candidate.dropdown(token)), [
      "zIndexPopup",
      "paddingBlock",
      "arrowOffsetHorizontal",
      "arrowOffsetVertical",
      "arrowShadowWidth",
      "arrowPath",
      "arrowPolygon",
    ]);
  }
  const custom = candidate.dropdown(vectors[2]);
  assert.equal(custom.zIndexPopup, 50);
  assert.equal(custom.arrowOffsetHorizontal, 19);
  assert.equal(custom.arrowOffsetVertical, 8);
  assert.ok(custom.paddingBlock < 0, "raw native padding is not clamped");
});

test("extracting the shared arrow authority preserves Tooltip's native clamp and key order", () => {
  for (const token of vectors) {
    const actual = candidate.tooltip(token);
    const expected = tooltip(token);
    assert.deepEqual(actual, expected);
    assert.deepEqual(Object.keys(actual), Object.keys(expected));
  }
  assert.notEqual(
    candidate.dropdown(vectors[2]).arrowPath,
    candidate.tooltip(vectors[2]).arrowPath,
    "Dropdown and Tooltip intentionally use different outer-radius bounds",
  );
});
