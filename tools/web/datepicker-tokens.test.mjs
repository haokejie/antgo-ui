import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { build } = require("esbuild"),
  { theme, ConfigProvider, DatePicker } = require("antd"),
  dayjs = require("dayjs"),
  native = require("antd/lib/date-picker/style/token").prepareComponentToken,
  { token2CSSVar } = require("@ant-design/cssinjs/lib/util/css-variables");
const result = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/datepicker.ts", import.meta.url),
    ),
  ],
  nodePaths: [path.resolve(path.dirname(require.resolve("antd/package.json")), "..")],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const { prepareComponentToken } = await import(
  `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
);
const dimensions = [
    "paddingBlock",
    "paddingBlockSM",
    "paddingBlockLG",
    "paddingInline",
    "paddingInlineSM",
    "paddingInlineLG",
    "inputFontSize",
    "inputFontSizeLG",
    "inputFontSizeSM",
    "timeColumnWidth",
    "timeColumnHeight",
    "timeCellHeight",
    "cellWidth",
    "cellHeight",
    "textHeight",
    "withoutTimeCellHeight",
    "multipleItemHeight",
    "multipleItemHeightSM",
    "multipleItemHeightLG",
    "presetsWidth",
    "presetsMaxWidth",
  ],
  colors = [
    "addonBg",
    "activeBorderColor",
    "hoverBorderColor",
    "hoverBg",
    "activeBg",
    "cellHoverBg",
    "cellActiveWithRangeBg",
    "cellHoverWithRangeBg",
    "cellRangeBorderColor",
    "cellBgDisabled",
    "multipleItemBg",
    "multipleItemBorderColor",
    "multipleSelectorBgDisabled",
    "multipleItemColorDisabled",
    "multipleItemBorderColorDisabled",
  ],
  shadows = ["activeShadow", "errorActiveShadow", "warningActiveShadow"],
  internal = [
    "lineWidthFocus",
    "INTERNAL_FIXED_ITEM_MARGIN",
    "arrowShadowWidth",
    "arrowPath",
    "arrowPolygon",
  ],
  keys = [...dimensions, ...colors, ...shadows, "zIndexPopup", ...internal];

test("DatePicker forty public and five internal defaults match the fixed native preparation", () => {
  assert.equal(keys.length, 45);
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const changes of [
      {},
      {
        paddingXXS: 0,
        lineWidth: 0,
        lineWidthFocus: 0,
        controlHeight: 0,
        controlHeightSM: 0,
        controlHeightLG: 0,
        inputFontSize: 0,
        borderRadiusOuter: 0,
      },
      {
        paddingXXS: 3.125,
        lineWidth: 1.375,
        controlHeight: 31.25,
        controlHeightSM: 23.125,
        controlHeightLG: 41.5,
        inputFontSize: 15.125,
        sizePopupArrow: 17.5,
        borderRadiusOuter: 8.25,
        colorPrimary: "#7843a1",
      },
      {
        paddingXXS: 9,
        lineWidth: 0,
        controlHeight: 4,
        controlHeightSM: 0,
        controlHeightLG: 6,
        zIndexPopupBase: 2017,
      },
    ]) {
      const input = { ...token, ...changes },
        actual = prepareComponentToken(input);
      assert.deepEqual(actual, native(input));
      assert.deepEqual(Object.keys(actual).sort(), [...keys].sort());
    }
  }
});

function variables(overrides) {
  const cache = createCache(),
    key = "datepicker-token-source",
    prefix = "sample-picker";
  const html = renderToString(
    React.createElement(
      StyleProvider,
      { cache },
      React.createElement(
        ConfigProvider,
        {
          theme: {
            hashed: false,
            cssVar: { key, prefix: "sample-vars" },
            components: { DatePicker: overrides },
          },
        },
        React.createElement(DatePicker, { prefixCls: prefix, value: dayjs("2026-11-12") }),
      ),
    ),
  );
  const root = /^<div\b([^>]*)>/.exec(html)?.[1];
  assert.ok(root?.includes(`${prefix}-css-var`) && root.includes(key));
  const vars = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)].filter(
    ([, attrs, css]) =>
      attrs.includes("data-token-hash") && css.startsWith(`.${key}.${prefix}-css-var{`),
  );
  assert.equal(vars.length, 1);
  return vars[0][2];
}

test("DatePicker numeric sizes use pixels while zIndexPopup remains unitless", () => {
  for (const value of [0, 9.125]) {
    const css = variables(
      Object.fromEntries([...dimensions, "zIndexPopup"].map((name) => [name, value])),
    );
    for (const name of dimensions)
      assert.ok(css.includes(`${token2CSSVar(name, "sample-vars-date-picker")}:${value}px;`), name);
    assert.ok(css.includes(`--sample-vars-date-picker-z-index-popup:${value};`));
  }
  const overrides = {
      addonBg: "#fffbe6",
      activeBorderColor: "#123abc",
      activeShadow: "0 0 2px rgba(1,2,3,0.5)",
    },
    css = variables(overrides);
  for (const [name, value] of Object.entries(overrides))
    assert.ok(css.includes(`${token2CSSVar(name, "sample-vars-date-picker")}:${value};`), name);
});

test("DatePicker retains every native variable including raw arrow fields and addonBg", () => {
  const expected = native(theme.getDesignToken()),
    css = variables({});
  for (const name of keys) {
    const value = expected[name],
      serialized = typeof value === "number" && name !== "zIndexPopup" ? `${value}px` : value;
    assert.ok(
      css.includes(`${token2CSSVar(name, "sample-vars-date-picker")}:${serialized};`),
      name,
    );
  }
  assert.ok(css.includes("--sample-vars-date-picker-internal_fixed_item_margin:"));
});
