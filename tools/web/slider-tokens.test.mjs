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
assert.equal(require("@rc-component/slider/package.json").version, "1.1.1");
const { theme, Slider, ConfigProvider } = require("antd"),
  native = require("antd/lib/slider/style").prepareComponentToken,
  { token2CSSVar } = require("@ant-design/cssinjs/lib/util/css-variables");
const output = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/slider.ts", import.meta.url),
    ),
  ],
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
  nodePaths: [fileURLToPath(new URL("./node_modules", import.meta.url))],
});
const { prepareComponentToken } = await import(
  `data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString("base64")}`
);

test("Slider all 18 native defaults preserve fractional sizing and exact active/disabled color derivation", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const overrides of [
      {},
      { controlHeightLG: 0, controlHeightSM: 0, lineWidth: 0 },
      { controlHeightLG: 47.125, controlHeightSM: 23.5, lineWidth: 1.25 },
      { controlHeightLG: -5, controlHeightSM: -2, lineWidth: -0.25 },
      { controlSize: 99, handleSize: 123, handleLineWidth: "2em", handleActiveOutlineColor: "red" },
      {
        colorPrimary: "rgba(10,20,30,0.375)",
        colorTextDisabled: "rgba(44,66,88,0.25)",
        colorBgContainer: "#5476ab",
      },
      {
        colorPrimary: "#abc",
        colorTextDisabled: "transparent",
        colorBgContainer: "rgba(15,25,35,0.5)",
      },
    ]) {
      const input = { ...token, ...overrides },
        actual = prepareComponentToken(input);
      assert.deepEqual(actual, native(input));
      assert.equal(Object.keys(actual).length, 18);
      assert.equal(actual.handleSize, input.controlHeightLG / 4);
      assert.equal(actual.handleSizeHover, input.controlHeightSM / 2);
      assert.equal(actual.handleLineWidthHover, input.lineWidth + 1.5);
      for (const privateStyle of ["marginFull", "marginPart", "marginPartWithMark"])
        assert.equal(Object.hasOwn(actual, privateStyle), false);
    }
  }
});

test("Slider variables use its actual root, dimensional numbers and both string/number line widths", () => {
  const defaults = prepareComponentToken(theme.getDesignToken());
  for (const override of [
    {},
    { controlSize: 0, railSize: 0, handleSize: 0, handleLineWidth: 0, handleLineWidthHover: 0 },
    { handleSize: 12.25, handleLineWidth: "0.125rem", handleLineWidthHover: "calc(2px + 1em)" },
  ]) {
    const values = { ...defaults, ...override },
      cache = createCache(),
      key = "slider-token-source";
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
              components: { Slider: values },
            },
          },
          React.createElement(Slider, { defaultValue: 20 }),
        ),
      ),
    );
    const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
      vars = blocks.find(
        ([, attrs, css]) =>
          attrs.includes("data-token-hash") && css.startsWith(`.${key}.ant-slider{`),
      );
    assert.ok(vars);
    assert.ok(html.includes(`class="ant-slider ${key} ant-slider-horizontal"`));
    for (const [name, value] of Object.entries(values)) {
      const variable = token2CSSVar(name, "sample-vars-slider"),
        cssValue = typeof value === "number" ? `${value}px` : value;
      assert.ok(vars[2].includes(`${variable}:${cssValue};`), `${name} retains its native unit`);
    }
  }
});
