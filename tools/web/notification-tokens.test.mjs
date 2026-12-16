import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire, Module } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { build } = require("esbuild"),
  { theme, ConfigProvider } = require("antd"),
  { token2CSSVar } = require("@ant-design/cssinjs/lib/util/css-variables");
const nativePath = require.resolve("antd/lib/notification/style"),
  source = await readFile(nativePath, "utf8"),
  oracle = new Module(nativePath);
oracle.filename = nativePath;
oracle.paths = Module._nodeModulePaths(path.dirname(nativePath));
// Expose the private function only in this isolated maintainer module. The
// locked source and its runtime dependencies remain otherwise unmodified.
oracle._compile(`${source}\nexports.nativePrepare = prepareComponentToken;\n`, nativePath);
const { nativePrepare, default: useNativeStyle } = oracle.exports;
const output = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/notification.ts", import.meta.url),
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
const optional = ["colorSuccessBg", "colorErrorBg", "colorInfoBg", "colorWarningBg"];

test("Notification keeps seven native defaults, including four absent background values", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const changes of [
      {},
      { zIndexPopupBase: 0, colorPrimaryBorderHover: "", colorPrimary: "transparent" },
      {
        zIndexPopupBase: -120.75,
        colorPrimaryBorderHover: "#123456",
        colorPrimary: "rgba(1, 2, 3, 0.5)",
      },
    ]) {
      const input = { ...token, ...changes },
        actual = prepareComponentToken(input),
        expected = nativePrepare(input);
      assert.deepEqual(Object.keys(expected), ["zIndexPopup", "width", "progressBg", ...optional]);
      assert.deepEqual(
        { ...actual, ...Object.fromEntries(optional.map((name) => [name, undefined])) },
        expected,
      );
      assert.deepEqual(Object.keys(actual), ["zIndexPopup", "width", "progressBg"]);
      for (const name of optional) assert.equal(Object.hasOwn(actual, name), false, name);
    }
  }
});

function Source({ prefix }) {
  useNativeStyle(prefix, `${prefix}-css-var`);
  return null;
}

function nativeVariables(overrides) {
  const cache = createCache(),
    key = "notification-token-source",
    prefix = "sample-notification";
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
            components: { Notification: overrides },
          },
        },
        React.createElement(Source, { prefix }),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    vars = blocks.filter(
      ([, attrs, text]) =>
        attrs.includes("data-token-hash") && text.startsWith(`.${key}.${prefix}-css-var{`),
    );
  assert.equal(vars.length, 1);
  return vars[0][2];
}

test("Notification width accepts number or string; z-index remains unitless and optional backgrounds stay absent", () => {
  for (const width of [0, 384.75, "24vw", "calc(100vw - 4rem)"]) {
    const overrides = { width, zIndexPopup: 2100.25 },
      css = nativeVariables(overrides),
      expected = typeof width === "number" ? `${width}px` : width;
    assert.ok(css.includes(`--sample-vars-notification-width:${expected};`), width);
    assert.ok(css.includes("--sample-vars-notification-z-index-popup:2100.25;"));
    for (const name of optional)
      assert.equal(css.includes(`${token2CSSVar(name, "sample-vars-notification")}:`), false, name);
  }
});

test("Notification explicit background and progress overrides serialize through native component variables", () => {
  const overrides = {
      colorSuccessBg: "#123456",
      colorErrorBg: "rgba(1, 2, 3, 0.4)",
      colorInfoBg: "transparent",
      colorWarningBg: "var(--business-warning)",
      progressBg: "linear-gradient(45deg, red, blue)",
    },
    css = nativeVariables(overrides);
  for (const [name, value] of Object.entries(overrides))
    assert.ok(css.includes(`${token2CSSVar(name, "sample-vars-notification")}:${value};`), name);
});
