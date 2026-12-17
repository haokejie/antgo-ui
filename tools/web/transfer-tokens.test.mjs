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
  { theme, ConfigProvider, Transfer } = require("antd"),
  native = require("antd/lib/transfer/style").prepareComponentToken,
  { token2CSSVar } = require("@ant-design/cssinjs/lib/util/css-variables");
const output = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/transfer.ts", import.meta.url),
    ),
  ],
  nodePaths: [path.resolve(path.dirname(require.resolve("antd/package.json")), "..")],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const { prepareComponentToken } = await import(
  `data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString("base64")}`
);
const publicKeys = [
  "listWidth",
  "listWidthLG",
  "listHeight",
  "headerHeight",
  "itemHeight",
  "itemPaddingBlock",
];
test("Transfer preserves all six public defaults and the internal rounded header padding", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const changes of [
      {},
      { fontSize: 0, lineHeight: 0, controlHeight: 0, controlHeightLG: 0, lineWidth: 0 },
      {
        fontSize: 13.25,
        lineHeight: 1.5,
        controlHeight: 31.125,
        controlHeightLG: 41.25,
        lineWidth: 1.125,
      },
      { fontSize: 5, lineHeight: 1.5, controlHeight: 3.5, controlHeightLG: 5.125, lineWidth: 1.25 },
      {
        fontSize: -5,
        lineHeight: 1.5,
        controlHeight: -3.5,
        controlHeightLG: -5.125,
        lineWidth: 0.25,
      },
    ]) {
      const input = { ...token, ...changes },
        actual = prepareComponentToken(input);
      assert.deepEqual(actual, native(input));
      assert.equal(Object.keys(actual).length, 7);
      assert.deepEqual(
        Object.keys(actual).filter((name) => !publicKeys.includes(name)),
        ["transferHeaderVerticalPadding"],
      );
      assert.equal(Number.isInteger(actual.transferHeaderVerticalPadding), true);
    }
  }
});

function variables(overrides) {
  const cache = createCache(),
    key = "transfer-token-source",
    prefix = "sample-transfer";
  const html = renderToString(
    React.createElement(
      StyleProvider,
      { cache },
      React.createElement(
        ConfigProvider,
        {
          prefixCls: "sample-root",
          theme: {
            hashed: false,
            cssVar: { key, prefix: "sample-vars" },
            components: { Transfer: overrides },
          },
        },
        React.createElement(Transfer, { prefixCls: prefix, dataSource: [], targetKeys: [] }),
      ),
    ),
  );
  const classes = /<div[^>]*class="([^"]*)"/.exec(html)?.[1].split(/\s+/) ?? [];
  assert.ok(classes.includes(prefix) && classes.includes(key));
  assert.equal(classes.includes(`${prefix}-css-var`), false);
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    vars = blocks.filter(
      ([, attrs, css]) => attrs.includes("data-token-hash") && css.startsWith(`.${key}.${prefix}{`),
    );
  assert.equal(vars.length, 1);
  return vars[0][2];
}

test("Transfer numeric dimension tokens retain pixel units, including explicit zero and fractional values", () => {
  for (const value of [0, 9.125]) {
    const overrides = Object.fromEntries(
        [...publicKeys, "transferHeaderVerticalPadding"].map((name) => [name, value]),
      ),
      css = variables(overrides);
    for (const name of Object.keys(overrides))
      assert.ok(css.includes(`${token2CSSVar(name, "sample-vars-transfer")}:${value}px;`), name);
  }
});

test("Transfer all six public dimension tokens retain native CSS string values on the actual root", () => {
  const overrides = {
      listWidth: "12rem",
      listWidthLG: "23vw",
      listHeight: "50vh",
      headerHeight: "2rem",
      itemHeight: "3em",
      itemPaddingBlock: "0.25em",
    },
    css = variables(overrides);
  for (const [name, value] of Object.entries(overrides))
    assert.ok(css.includes(`${token2CSSVar(name, "sample-vars-transfer")}:${value};`), name);
  assert.ok(css.includes("--sample-vars-transfer-transfer-header-vertical-padding:9px;"));
});
