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
  { theme, Masonry, ConfigProvider } = require("antd"),
  native = require("antd/lib/masonry/style"),
  getDefaultComponentToken =
    require("@ant-design/cssinjs-utils/lib/util/getDefaultComponentToken").default,
  { genCssVar } = require("antd/lib/theme/util/genStyleUtils");
const output = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/masonry.ts", import.meta.url),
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

function render(overrides, className) {
  const cache = createCache(),
    html = renderToString(
      React.createElement(
        StyleProvider,
        { cache },
        React.createElement(
          ConfigProvider,
          {
            prefixCls: "sample-root",
            iconPrefixCls: "sample-icon",
            theme: {
              hashed: false,
              cssVar: { key: "masonry-token-source", prefix: "sample-vars" },
              components: { Masonry: overrides },
            },
          },
          React.createElement(Masonry, {
            prefixCls: "sample-masonry",
            className,
            style: { height: 71.25 },
            items: [{ key: "one", data: 1 }],
          }),
        ),
      ),
    );
  return { html, blocks: [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)] };
}

test("Masonry has no public defaults or private derived component tokens", () => {
  assert.equal(Object.hasOwn(native, "prepareComponentToken"), false);
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const custom of [
      {},
      { motionDurationSlow: "0s", motionDurationFast: "1s" },
      { controlHeight: 0, lineWidth: 2.75, colorPrimary: "red" },
    ]) {
      const input = { ...token, Masonry: custom },
        actual = prepareComponentToken(input);
      assert.deepEqual(actual, getDefaultComponentToken("Masonry", input));
      assert.deepEqual(actual, {});
      assert.notEqual(actual, prepareComponentToken(input), "default objects are independent");
    }
  }
});

test("Masonry alias variables retain the native absent-rootCls carrier and separate private width namespace", () => {
  const overrides = {
    motionDurationSlow: "0.7s",
    motionDurationFast: "0.025s",
    motionEaseOut: "linear",
    colorPrimary: "red",
    lineWidth: 2.75,
  };
  for (const className of [undefined, "sample-masonry-css-var"]) {
    const { html, blocks } = render(overrides, className),
      variables = blocks.filter(
        ([, attrs, css]) =>
          attrs.includes("data-token-hash") &&
          css.startsWith(".masonry-token-source.sample-masonry-css-var{"),
      );
    assert.equal(variables.length, 1);
    assert.equal(
      variables[0][2],
      ".masonry-token-source.sample-masonry-css-var{--sample-vars-motion-duration-slow:0.7s;--sample-vars-motion-duration-fast:0.025s;--sample-vars-motion-ease-out:linear;--sample-vars-color-primary:red;--sample-vars-line-width:2.75px;}",
    );
    const classes = /^<div class="([^"]*)" style="height:71.25px"><\/div>$/
      .exec(html)?.[1]
      .split(/\s+/);
    assert.ok(classes, "native SSR root style can override the initial height zero");
    assert.equal(
      classes.includes("sample-masonry-css-var"),
      Boolean(className),
      "only caller's real class opts into component overrides",
    );
    assert.ok(variables[0][2].includes("--sample-vars-line-width:2.75px"));
    assert.ok(
      !variables[0][2].includes("--sample-vars-masonry-"),
      "empty public token domain adds no component variables",
    );
  }
  const [name, ref] = genCssVar("sample-root", "masonry");
  assert.equal(name("item-width"), "--sample-root-masonry-item-width");
  assert.equal(ref("item-width"), "var(--sample-root-masonry-item-width)");
});
