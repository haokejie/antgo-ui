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
  { theme, ConfigProvider, Image } = require("antd"),
  native = require("antd/lib/image/style").prepareComponentToken,
  { token2CSSVar } = require("@ant-design/cssinjs/lib/util/css-variables");
const output = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/image.ts", import.meta.url),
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
test("Image keeps all six native defaults and alpha replacement across algorithms", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const custom of [
      {},
      { zIndexPopupBase: -80, fontSizeIcon: 0, colorTextLightSolid: "rgba(10, 20, 30, 0)" },
      { zIndexPopupBase: 123.5, fontSizeIcon: 17.25, colorTextLightSolid: "#123456" },
    ]) {
      const input = { ...token, ...custom },
        actual = prepareComponentToken(input);
      assert.deepEqual(actual, native(input));
      assert.equal(Object.keys(actual).length, 6);
      assert.equal(Object.hasOwn(actual, "previewCls"), false);
      assert.equal(Object.hasOwn(actual, "imagePreviewSwitchSize"), false);
    }
  }
});
test("Image component variables retain exact units on real image and dedicated-progress rootCls", () => {
  for (const overrides of [
    {},
    { zIndexPopup: 0, previewOperationSize: 0 },
    {
      zIndexPopup: 1123.5,
      previewOperationSize: 23.75,
      progressAnimationDuration: "7.25s",
      previewOperationColor: "red",
    },
  ]) {
    const values = { ...prepareComponentToken(theme.getDesignToken()), ...overrides },
      cache = createCache(),
      key = "image-token-source",
      prefix = "sample-image";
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
              components: { Image: values },
            },
          },
          React.createElement(
            React.Fragment,
            null,
            React.createElement(Image, { prefixCls: prefix, src: "source.svg", preview: false }),
            React.createElement(Image, { prefixCls: prefix, placeholder: { progress: true } }),
          ),
        ),
      ),
    );
    const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
      vars = blocks.filter(
        ([, attrs, css]) =>
          attrs.includes("data-token-hash") && css.includes("--sample-vars-image-z-index-popup:"),
      );
    assert.equal(vars.length, 1);
    assert.ok(vars[0][2].startsWith(`.${key}.${prefix}-css-var{`));
    for (const [name, value] of Object.entries(values)) {
      const text =
        typeof value === "number"
          ? `${value}${name === "zIndexPopup" ? "" : "px"}`
          : value.replaceAll(", ", ",");
      assert.ok(vars[0][2].includes(`${token2CSSVar(name, "sample-vars-image")}:${text};`), name);
    }
    const roots = [...html.matchAll(/<div\b[^>]*class="([^"]*)"/g)].filter(([, classes]) =>
      classes.split(/\s+/).includes(prefix),
    );
    assert.equal(roots.length, 2);
    for (const [, classes] of roots) {
      assert.ok(classes.split(/\s+/).includes(key));
      assert.ok(classes.split(/\s+/).includes(`${prefix}-css-var`));
    }
    assert.ok(
      html.includes('aria-busy="true"') && html.includes('role="status"'),
      "indeterminate dedicated Image progress is an accessible busy state",
    );
  }
});

test("Image public placeholder keeps four progress Styles while its fixed merge schema drops their ClassNames", () => {
  const names = {
      root: "custom-progress-root",
      content: "custom-progress-content",
      rail: "custom-progress-rail",
      indicator: "custom-progress-indicator",
    },
    styles = {
      root: { opacity: 0.7 },
      content: { letterSpacing: "1px" },
      rail: { marginTop: "9px" },
      indicator: { textDecoration: "underline" },
    };
  const html = renderToString(
    React.createElement(
      ConfigProvider,
      {
        image: {
          classNames: { placeholder: { progress: names } },
          styles: { placeholder: { progress: styles } },
        },
        theme: { hashed: false, cssVar: { key: "image-progress-source" } },
      },
      React.createElement(Image, { placeholder: { progress: { percent: 47 } } }),
    ),
  );
  for (const name of Object.values(names)) assert.equal(html.includes(name), false, name);
  for (const text of [
    'style="opacity:0.7"',
    'style="letter-spacing:1px"',
    'style="margin-top:9px;--progress-percent:47%"',
    'style="text-decoration:underline"',
  ])
    assert.ok(html.includes(text), text);
});
