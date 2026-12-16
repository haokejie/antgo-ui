import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire, Module } from "node:module";
import path from "node:path";
import { test } from "node:test";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { transform } = require("esbuild"),
  { theme, ConfigProvider } = require("antd"),
  nativePath = require.resolve("antd/lib/message/style"),
  oracle = new Module(nativePath);
oracle.filename = nativePath;
oracle.paths = Module._nodeModulePaths(path.dirname(nativePath));
// Only expose the pinned private token function in this isolated test module.
oracle._compile(
  `${await readFile(nativePath, "utf8")}\nexports.nativePrepare=prepareComponentToken;\n`,
  nativePath,
);
const { nativePrepare, default: useNativeStyle } = oracle.exports,
  source = await readFile(
    new URL("../../internal/schema/theme/source/components/message.ts", import.meta.url),
    "utf8",
  ),
  output = await transform(source, { loader: "ts", format: "esm" }),
  { prepareComponentToken } = await import(
    `data:text/javascript;base64,${Buffer.from(output.code).toString("base64")}`
  );

test("Message retains the existing three native defaults, unrounded padding and four theme algorithms", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const changes of [
      {},
      { zIndexPopupBase: 0, controlHeightLG: 0, fontSize: 0, paddingSM: 0 },
      {
        zIndexPopupBase: -120.75,
        controlHeightLG: 31.25,
        fontSize: 13.125,
        lineHeight: 1.375,
        paddingSM: 7.25,
      },
      { colorBgElevated: "transparent", controlHeightLG: 0, fontSize: 12, lineHeight: 1.25 },
    ]) {
      const input = { ...token, ...changes },
        actual = prepareComponentToken(input);
      assert.deepEqual(actual, nativePrepare(input));
      assert.deepEqual(Object.keys(actual), ["zIndexPopup", "contentBg", "contentPadding"]);
      assert.notEqual(actual, prepareComponentToken(input));
    }
  }
  assert.deepEqual(prepareComponentToken(theme.getDesignToken()), {
    zIndexPopup: 2010,
    contentBg: "#ffffff",
    contentPadding: "9px 12px",
  });
});

function Source({ prefix }) {
  useNativeStyle(prefix, `${prefix}-css-var`);
  return null;
}

test("Message public variables retain padding number/string units and unitless z-index", () => {
  for (const contentPadding of [0, 8.125, "2px 1rem", "calc(1rem + 2px) 0"]) {
    const cache = createCache(),
      key = "message-token-source",
      prefix = "sample-message",
      overrides = { zIndexPopup: 2100.25, contentBg: "rgba(1, 2, 3, 0.4)", contentPadding };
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
              components: { Message: overrides },
            },
          },
          React.createElement(Source, { prefix }),
        ),
      ),
    );
    const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
      variables = blocks.filter(
        ([, attrs, text]) =>
          attrs.includes("data-token-hash") && text.startsWith(`.${key}.${prefix}-css-var{`),
      );
    assert.equal(variables.length, 1);
    const actual = Object.fromEntries(
      [...variables[0][2].matchAll(/(--[\w-]+):([^;]+);/g)].map(([, name, value]) => [name, value]),
    );
    assert.deepEqual(actual, {
      "--sample-vars-message-z-index-popup": "2100.25",
      "--sample-vars-message-content-bg": overrides.contentBg,
      "--sample-vars-message-content-padding":
        typeof contentPadding === "number" ? `${contentPadding}px` : contentPadding,
    });
  }
});
