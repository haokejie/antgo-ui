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
  { ConfigProvider, theme } = require("antd"),
  {
    prepareComponentToken: nativePrepare,
    default: useNativeStyle,
  } = require("antd/lib/form/style"),
  { token2CSSVar } = require("@ant-design/cssinjs/lib/util/css-variables");
const output = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/form.ts", import.meta.url),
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
const names = [
  "labelRequiredMarkColor",
  "labelColor",
  "labelFontSize",
  "labelHeight",
  "verticalLabelHeight",
  "labelColonMarginInlineStart",
  "labelColonMarginInlineEnd",
  "itemMarginBottom",
  "verticalLabelPadding",
  "verticalLabelMargin",
  "inlineItemMarginBottom",
];

test("Form 十一个默认 token 与原 prepareComponentToken 在四种算法下完全一致", () => {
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
        controlHeight: 0,
        fontSize: 0,
        marginXXS: 0,
        marginXS: 0,
        marginLG: 0,
        paddingXS: 0,
        labelHeight: 0,
      },
      {
        controlHeight: 41.25,
        fontSize: 17.5,
        marginXXS: 3.5,
        marginXS: 9.25,
        marginLG: 37.5,
        paddingXS: 6.125,
        labelHeight: "3.5em",
        colorError: "transparent",
        colorTextHeading: "#123456",
      },
    ]) {
      const input = { ...token, ...changes },
        actual = prepareComponentToken(input);
      assert.deepEqual(Object.keys(actual), names);
      assert.deepEqual(actual, nativePrepare(input));
      assert.notEqual(actual, prepareComponentToken(input));
    }
  }
});

function Source({ prefix }) {
  useNativeStyle(prefix, `${prefix}-css-var`);
  return null;
}
function variables(overrides) {
  const cache = createCache(),
    key = "form-token-source",
    prefix = "sample-form";
  renderToString(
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
            components: { Form: overrides },
          },
        },
        React.createElement(Source, { prefix }),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    vars = blocks.filter(
      ([, attrs, text]) =>
        attrs.includes("data-token-hash") && text.includes("--sample-vars-form-label-height:"),
    );
  assert.equal(vars.length, 1);
  assert.ok(vars[0][2].startsWith(`.${key}.${prefix}-css-var{`));
  return vars[0][2];
}

test("Form 数值、字符串和显式零经原 cssVar carrier 保留全部十一项", () => {
  const defaults = prepareComponentToken(theme.getDesignToken());
  for (const overrides of [
    {},
    {
      labelHeight: 0,
      verticalLabelHeight: "calc(1em + 2px)",
      labelFontSize: 0,
      labelColonMarginInlineStart: 0,
      labelColonMarginInlineEnd: 0,
      itemMarginBottom: -7.25,
      verticalLabelPadding: "2px 0",
      verticalLabelMargin: "0 0 12.5%",
      inlineItemMarginBottom: 0,
    },
    {
      labelHeight: "2.75em",
      verticalLabelHeight: 0,
      labelFontSize: 15.75,
      labelRequiredMarkColor: "transparent",
      labelColor: "#123456",
      verticalLabelPadding: 0,
      verticalLabelMargin: 1.5,
      inlineItemMarginBottom: 3.25,
    },
  ]) {
    const css = variables(overrides),
      expected = { ...defaults, ...overrides };
    assert.equal([...css.matchAll(/--sample-vars-form-[\w-]+:/g)].length, names.length);
    for (const [name, value] of Object.entries(expected)) {
      const rendered = typeof value === "number" ? `${value}px` : value;
      assert.ok(
        css.includes(`${token2CSSVar(name, "sample-vars-form")}:${rendered};`),
        `${name}: ${rendered}`,
      );
    }
  }
});
