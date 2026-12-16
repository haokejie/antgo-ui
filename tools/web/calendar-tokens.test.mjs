import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { build } = require("esbuild"),
  { theme, ConfigProvider, Calendar } = require("antd"),
  dayjs = require("dayjs"),
  native = require("antd/lib/calendar/style").prepareComponentToken,
  { token2CSSVar } = require("@ant-design/cssinjs/lib/util/css-variables");
const result = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/calendar.ts", import.meta.url),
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
const dimensions = ["yearControlWidth", "monthControlWidth", "miniContentHeight"],
  colors = ["fullBg", "fullPanelBg", "itemActiveBg"],
  shared = [
    "INTERNAL_FIXED_ITEM_MARGIN",
    "cellHoverBg",
    "cellActiveWithRangeBg",
    "cellHoverWithRangeBg",
    "cellRangeBorderColor",
    "cellBgDisabled",
    "timeColumnWidth",
    "timeColumnHeight",
    "timeCellHeight",
    "cellWidth",
    "cellHeight",
    "textHeight",
    "withoutTimeCellHeight",
    "multipleItemBg",
    "multipleItemBorderColor",
    "multipleItemHeight",
    "multipleItemHeightSM",
    "multipleItemHeightLG",
    "multipleSelectorBgDisabled",
    "multipleItemColorDisabled",
    "multipleItemBorderColorDisabled",
  ],
  keys = [...dimensions, ...colors, ...shared];

test("Calendar six public and twenty-one shared panel defaults match native", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const changes of [
      {},
      { paddingXXS: 0, lineWidth: 0, controlHeight: 0, controlHeightSM: 0, controlHeightLG: 0 },
      {
        paddingXXS: 3.125,
        lineWidth: 1.375,
        controlHeight: 31.25,
        controlHeightSM: 23.125,
        controlHeightLG: 41.5,
        colorPrimary: "#7843a1",
      },
      { paddingXXS: 9, lineWidth: 0, controlHeight: 4, controlHeightSM: 0, controlHeightLG: 6 },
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
    key = "calendar-token-source",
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
            components: { Calendar: overrides },
          },
        },
        React.createElement(Calendar, {
          prefixCls: prefix,
          value: dayjs("2026-11-12"),
          fullscreen: false,
        }),
      ),
    ),
  );
  const root = /^<div\b([^>]*)>/.exec(html)?.[1];
  assert.ok(root?.includes(`${prefix}-calendar`));
  assert.ok(!root.includes(`${prefix}-calendar-css-var`));
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    vars = blocks.filter(
      ([, attrs, css]) =>
        attrs.includes("data-token-hash") && css.startsWith(`.${key}.${prefix}-calendar{`),
    );
  assert.equal(vars.length, 1);
  return vars[0][2];
}

test("Calendar public dimensions retain zero, fractional pixels and CSS string unions", () => {
  for (const value of [0, 9.125]) {
    const css = variables(Object.fromEntries(dimensions.map((name) => [name, value])));
    for (const name of dimensions)
      assert.ok(css.includes(`${token2CSSVar(name, "sample-vars-calendar")}:${value}px;`), name);
  }
  const overrides = {
      yearControlWidth: "40%",
      monthControlWidth: "8rem",
      miniContentHeight: "20vh",
      fullBg: "#fffbe6",
      fullPanelBg: "rgba(1,2,3,0.5)",
      itemActiveBg: "#123abc",
    },
    css = variables(overrides);
  for (const [name, value] of Object.entries(overrides))
    assert.ok(css.includes(`${token2CSSVar(name, "sample-vars-calendar")}:${value};`), name);
});

test("Calendar preserves all twenty-seven native variables on its actual root scope", () => {
  const expected = native(theme.getDesignToken()),
    css = variables({});
  for (const name of keys) {
    const value = expected[name],
      serialized = typeof value === "number" ? `${value}px` : value;
    assert.ok(css.includes(`${token2CSSVar(name, "sample-vars-calendar")}:${serialized};`), name);
  }
  assert.ok(css.includes("--sample-vars-calendar-internal_fixed_item_margin:"));
});
