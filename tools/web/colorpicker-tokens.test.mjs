import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { build } = require("esbuild"),
  { theme, ColorPicker, ConfigProvider } = require("antd"),
  native = require("antd/lib/color-picker/style"),
  getDefaultComponentToken =
    require("@ant-design/cssinjs-utils/lib/util/getDefaultComponentToken").default;
const output = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/colorpicker.ts", import.meta.url),
    ),
  ],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const { prepareComponentToken } = await import(
  `data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString("base64")}`
);

test("ColorPicker has no public default tokens; nine style-local values stay private", () => {
  assert.equal(Object.hasOwn(native, "prepareComponentToken"), false);
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const overrides of [
      {},
      { controlHeight: 38.5, marginSM: 9.125 },
      { lineWidth: 0, colorPrimary: "red" },
    ]) {
      const input = { ...token, ColorPicker: overrides },
        actual = prepareComponentToken(input);
      assert.deepEqual(actual, getDefaultComponentToken("ColorPicker", input));
      assert.deepEqual(actual, {});
      assert.notEqual(actual, prepareComponentToken(input));
    }
  }
});

test("ColorPicker alias overrides use the real trigger carrier without component-derived variables", () => {
  const cache = createCache(),
    key = "colorpicker-token-source",
    prefix = "sample-color",
    html = renderToString(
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
              components: {
                ColorPicker: {
                  lineWidth: 2.75,
                  controlHeight: 38.5,
                  marginSM: 9.125,
                  colorPrimary: "rgb(12, 34, 56)",
                },
              },
            },
          },
          React.createElement(ColorPicker, {
            prefixCls: prefix,
            defaultValue: "#1677ff",
            showText: true,
          }),
        ),
      ),
    ),
    blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    variables = blocks.filter(
      ([, attrs, css]) =>
        attrs.includes("data-token-hash") && css.startsWith(`.${key}.${prefix}-css-var{`),
    );
  assert.equal(variables.length, 1);
  const declarations = Object.fromEntries(
    [...variables[0][2].matchAll(/(--[\w-]+):([^;]+);/g)].map(([, name, value]) => [name, value]),
  );
  assert.deepEqual(declarations, {
    "--sample-vars-line-width": "2.75px",
    "--sample-vars-control-height": "38.5px",
    "--sample-vars-margin-sm": "9.125px",
    "--sample-vars-color-primary": "rgb(12, 34, 56)",
  });
  const classes = /^<div class="([^"]*)"/.exec(html)?.[1].split(/\s+/);
  assert.ok(classes);
  for (const name of [`${prefix}-trigger`, key, `${prefix}-css-var`])
    assert.ok(classes.includes(name), name);
  const structural = blocks.find(
    ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}-trigger{`),
  )?.[2];
  assert.ok(structural);
  assert.ok(structural.includes("width:234px"));
  assert.ok(structural.includes("var(--sample-vars-margin-sm)"));
  assert.ok(!variables[0][2].includes("--sample-vars-color-picker-"));
});
