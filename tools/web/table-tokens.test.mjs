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
  { theme, ConfigProvider, Table } = require("antd"),
  native = require("antd/lib/table/style").prepareComponentToken,
  { token2CSSVar } = require("@ant-design/cssinjs/lib/util/css-variables");
const built = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/table.ts", import.meta.url),
    ),
  ],
  nodePaths: [path.resolve(path.dirname(require.resolve("antd/package.json")), "..")],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const { prepareComponentToken } = await import(
  `data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString("base64")}`
);
const publicNumbers = [
    "cellPaddingBlock",
    "cellPaddingInline",
    "cellPaddingBlockMD",
    "cellPaddingInlineMD",
    "cellPaddingBlockSM",
    "cellPaddingInlineSM",
    "headerBorderRadius",
    "cellFontSize",
    "cellFontSizeMD",
    "cellFontSizeSM",
    "stickyScrollBarBorderRadius",
  ],
  publicColors = [
    "headerBg",
    "headerColor",
    "headerSortActiveBg",
    "headerSortHoverBg",
    "bodySortBg",
    "rowHoverBg",
    "rowSelectedBg",
    "rowSelectedHoverBg",
    "rowExpandedBg",
    "borderColor",
    "footerBg",
    "footerColor",
    "headerSplitColor",
    "fixedHeaderSortActiveBg",
    "headerFilterHoverBg",
    "filterDropdownMenuBg",
    "filterDropdownBg",
    "expandIconBg",
    "stickyScrollBarBg",
  ],
  internalNumbers = [
    "expandIconMarginTop",
    "expandIconHalfInner",
    "expandIconSize",
    "expandIconScale",
  ],
  internalColors = ["headerIconColor", "headerIconHoverColor"],
  keys = [
    ...publicNumbers,
    ...publicColors,
    ...internalNumbers,
    ...internalColors,
    "selectionColumnWidth",
  ];

test("Table 31 public and six internal defaults match fixed native algorithms", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const changes of [
      {},
      { padding: 0, paddingSM: 0, paddingXS: 0, controlHeight: 0, lineWidth: 0 },
      {
        padding: 13.125,
        paddingSM: 7.25,
        paddingXS: 3.375,
        lineWidth: 1.125,
        fontSize: 15.5,
        fontSizeSM: 11.25,
        lineHeight: 1.375,
        controlInteractiveSize: 13.125,
      },
      {
        controlInteractiveSize: 0,
        lineWidth: 1,
        colorIcon: "rgba(12,34,56,0.37)",
        colorIconHover: "rgba(78,90,123,0.81)",
        opacityLoading: 0.625,
      },
      {
        colorBgContainer: "#132435",
        colorFillAlter: "rgba(30,70,110,0.125)",
        colorFillSecondary: "rgba(110,70,30,0.25)",
        colorFillContent: "rgba(20,80,60,0.5)",
      },
    ]) {
      const input = { ...token, ...changes },
        actual = prepareComponentToken(input);
      assert.deepEqual(actual, native(input));
      assert.deepEqual(Object.keys(actual).sort(), [...keys].sort());
      for (const key of keys) assert.notEqual(actual[key], undefined, key);
      for (const key of [...publicNumbers, ...internalNumbers, "selectionColumnWidth"])
        assert.equal(typeof actual[key], "number", key);
      for (const key of [...publicColors, ...internalColors])
        assert.equal(typeof actual[key], "string", key);
    }
  }
});

function variables(overrides) {
  const cache = createCache(),
    key = "table-token-source",
    prefix = "sample-table";
  const html = renderToString(
    React.createElement(
      StyleProvider,
      { cache },
      React.createElement(
        ConfigProvider,
        {
          theme: {
            hashed: false,
            cssVar: { prefix: "source-vars", key },
            components: { Table: overrides },
          },
        },
        React.createElement(Table, {
          prefixCls: prefix,
          dataSource: [{ key: "a", name: "Alpha" }],
          columns: [{ key: "name", title: "Name", dataIndex: "name" }],
          pagination: false,
        }),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    block = blocks.find(
      ([, attrs, css]) =>
        attrs.includes("data-token-hash") && css.includes("--source-vars-table-header-bg:"),
    );
  assert.ok(block);
  assert.ok(block[2].startsWith(`.${key}.${prefix}-css-var{`));
  const carriers = [...html.matchAll(/class="([^"]*)"/g)]
    .map((match) => match[1].split(/\s+/))
    .filter((classes) => classes.includes(`${prefix}-css-var`) && classes.includes(key));
  assert.equal(carriers.length, 2, "wrapper and inner rc-table both carry native variables");
  const values = new Map(
    [...block[2].matchAll(/(--source-vars-table-[\w-]+):([^;}]*)(?:;|})/g)].map((match) => [
      match[1],
      match[2],
    ]),
  );
  return values;
}

test("Table selection width preserves number or CSS string and scale is unitless", () => {
  for (const width of [0, 28.375, "4.5em", "calc(2em + 3px)"]) {
    const overrides = Object.fromEntries(
      [...publicNumbers, ...internalNumbers].map((key, index) => [key, index + 0.375]),
    );
    for (const key of [...publicColors, ...internalColors]) overrides[key] = "rgb(19,43,67)";
    overrides.selectionColumnWidth = width;
    const css = variables(overrides);
    for (const key of keys) {
      const raw = overrides[key],
        expected = typeof raw === "number" && key !== "expandIconScale" ? `${raw}px` : String(raw);
      assert.equal(css.get(token2CSSVar(key, "source-vars-table")), expected, key);
    }
  }
});

test("Table zero interactive size with zero line width retains native NaN derivation", () => {
  const input = { ...theme.getDesignToken(), controlInteractiveSize: 0, lineWidth: 0 },
    actual = prepareComponentToken(input),
    expected = native(input);
  assert.deepEqual(actual, expected);
  assert.ok(Number.isNaN(actual.expandIconScale));
  assert.equal(actual.expandIconSize, 0);
});
