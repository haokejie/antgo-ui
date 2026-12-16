import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
assert.equal(require("@rc-component/mentions/package.json").version, "1.12.0");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { build } = require("esbuild"),
  { theme, ConfigProvider, Mentions } = require("antd"),
  native = require("antd/lib/mentions/style").prepareComponentToken,
  { token2CSSVar } = require("@ant-design/cssinjs/lib/util/css-variables");
const output = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/mentions.ts", import.meta.url),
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
const dimensions = [
    "paddingBlock",
    "paddingBlockSM",
    "paddingBlockLG",
    "paddingInline",
    "paddingInlineSM",
    "paddingInlineLG",
    "inputFontSize",
    "inputFontSizeSM",
    "inputFontSizeLG",
    "dropdownHeight",
    "controlItemWidth",
  ],
  colors = ["addonBg", "activeBorderColor", "hoverBorderColor", "hoverBg", "activeBg"],
  shadows = ["activeShadow", "errorActiveShadow", "warningActiveShadow"],
  publicKeys = [...dimensions, ...colors, ...shadows, "zIndexPopup"],
  internalKeys = ["lineWidthFocus", "itemPaddingVertical"];

test("Mentions preserves all 20 public defaults and two native internal input/menu fields", () => {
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
        fontSize: 0,
        fontSizeLG: 0,
        lineHeight: 0,
        lineHeightLG: 0,
        fontHeight: 0,
        controlHeight: 0,
        controlHeightSM: 0,
        controlHeightLG: 0,
        lineWidth: 0,
        lineWidthFocus: 0,
      },
      {
        inputFontSize: 13.25,
        inputFontSizeSM: 11.125,
        inputFontSizeLG: 17.5,
        controlHeight: 31.125,
        fontHeight: 20.75,
        lineWidth: 1.125,
        zIndexPopupBase: 1300,
      },
      {
        inputFontSize: 0,
        inputFontSizeSM: 0,
        inputFontSizeLG: 0,
        controlHeight: 3.5,
        controlHeightSM: -2,
        fontHeight: 10.5,
        lineWidth: 1.25,
      },
    ]) {
      const input = { ...token, ...changes },
        actual = prepareComponentToken(input);
      assert.deepEqual(actual, native(input));
      assert.deepEqual(Object.keys(actual).sort(), [...publicKeys, ...internalKeys].sort());
      assert.equal(actual.itemPaddingVertical, (input.controlHeight - input.fontHeight) / 2);
    }
  }
});

function variables(overrides, clear) {
  const cache = createCache(),
    key = "mentions-token-source",
    prefix = "sample-mentions";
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
            components: { Mentions: overrides },
          },
        },
        React.createElement(Mentions, {
          prefixCls: prefix,
          defaultValue: "@Alpha",
          allowClear: clear,
          options: [{ value: "Alpha", label: "Alpha" }],
        }),
      ),
    ),
  );
  const root = /^<(div|span)\b([^>]*)>/.exec(html);
  assert.equal(root[1], clear ? "span" : "div");
  const classes = /class="([^"]*)"/.exec(root[2])[1].split(/\s+/);
  for (const name of [prefix, key, `${prefix}-css-var`]) assert.ok(classes.includes(name));
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    vars = blocks.filter(
      ([, attrs, css]) =>
        attrs.includes("data-token-hash") && css.startsWith(`.${key}.${prefix}-css-var{`),
    );
  assert.equal(vars.length, 1);
  assert.ok(
    !html.includes("sample-root-input"),
    "the real Mentions textarea does not get an Input hook",
  );
  return vars[0][2];
}

test("Mentions numeric dimensions and private padding use px while zIndex remains unitless on both real root shapes", () => {
  for (const clear of [false, true])
    for (const value of [0, 9.125]) {
      const overrides = Object.fromEntries(
          [...dimensions, ...internalKeys, "zIndexPopup"].map((name) => [name, value]),
        ),
        css = variables(overrides, clear);
      for (const name of [...dimensions, ...internalKeys])
        assert.ok(css.includes(`${token2CSSVar(name, "sample-vars-mentions")}:${value}px;`), name);
      assert.ok(css.includes(`--sample-vars-mentions-z-index-popup:${value};`));
      assert.ok(!css.includes(`--sample-vars-mentions-z-index-popup:${value}px;`));
    }
});

test("Mentions two public dimension unions and inherited colors/shadows preserve native CSS strings", () => {
  const overrides = {
      dropdownHeight: "50vh",
      controlItemWidth: "12ch",
      addonBg: "#abc",
      activeBorderColor: "#123456",
      hoverBorderColor: "#654321",
      hoverBg: "rgb(1, 2, 3)",
      activeBg: "rgb(4, 5, 6)",
      activeShadow: "0 0 1px #123",
      errorActiveShadow: "0 0 2px #456",
      warningActiveShadow: "0 0 3px #789",
    },
    css = variables(overrides, true);
  for (const [name, value] of Object.entries(overrides))
    assert.ok(css.includes(`${token2CSSVar(name, "sample-vars-mentions")}:${value};`), name);
  assert.equal(publicKeys.length, 20);
});
