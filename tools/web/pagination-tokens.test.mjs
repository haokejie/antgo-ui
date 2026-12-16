import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createCache, extractStyle, StyleProvider } from "@ant-design/cssinjs";
import { build } from "esbuild";
import React from "react";
import { renderToString } from "react-dom/server";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
const { token2CSSVar } = require("@ant-design/cssinjs/lib/util/css-variables");
const { theme, Pagination, ConfigProvider } = require("antd"),
  native = require("antd/lib/pagination/style").prepareComponentToken;
const output = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/pagination.ts", import.meta.url),
    ),
  ],
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
});
const { prepareComponentToken } = await import(
  `data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString("base64")}`
);
test("Pagination preserves all 30 native defaults and shared Input truthiness across algorithms", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const base = theme.getDesignToken({ algorithm });
    for (const overrides of [
      {},
      {
        controlHeight: 0,
        controlHeightSM: 0,
        controlHeightLG: 0,
        lineWidth: 0,
        lineWidthFocus: 0,
        inputFontSize: 0,
        inputFontSizeSM: 0,
        inputFontSizeLG: 0,
      },
      {
        controlHeight: 35.25,
        controlHeightSM: 20.75,
        controlHeightLG: 48.125,
        lineWidth: 1.25,
        inputFontSize: 15.125,
        inputFontSizeSM: 10.25,
        inputFontSizeLG: 21.5,
      },
      { inputFontSize: false, inputFontSizeSM: false, inputFontSizeLG: false },
      { colorBgContainer: "", colorPrimary: "", controlItemBgActiveDisabled: "" },
    ]) {
      const input = { ...base, ...overrides },
        actual = prepareComponentToken(input);
      assert.deepEqual(actual, native(input));
      assert.equal(Object.keys(actual).length, 30);
      for (const styleOnly of [
        "quickJumperInputWidth",
        "inputOutlineOffset",
        "inputAffixPadding",
        "paginationMiniOptionsMarginInlineStart",
      ])
        assert.equal(Object.hasOwn(actual, styleOnly), false, styleOnly);
    }
  }
});
test("Pagination registers numeric component variables as px and keeps own namespace", () => {
  for (const numeric of [0, 7.125]) {
    const values = {
        itemSize: numeric,
        itemSizeSM: numeric,
        itemSizeLG: numeric,
        miniOptionsSizeChangerTop: numeric,
        paddingInline: numeric,
        inputFontSize: numeric,
        lineWidthFocus: numeric,
      },
      cache = createCache();
    renderToString(
      React.createElement(
        StyleProvider,
        { cache },
        React.createElement(
          ConfigProvider,
          {
            theme: {
              hashed: false,
              cssVar: { key: "pagination-token-source", prefix: "sample-vars" },
              components: { Pagination: values },
            },
          },
          React.createElement(Pagination, { total: 20, showSizeChanger: false }),
        ),
      ),
    );
    const css = extractStyle(cache);
    assert.ok(css.includes(".pagination-token-source.ant-pagination{"));
    for (const [name, value] of Object.entries(values))
      assert.ok(css.includes(`${token2CSSVar(name, "sample-vars-pagination")}:${value}px;`), name);
  }
});
