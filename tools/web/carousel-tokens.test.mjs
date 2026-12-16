import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
assert.equal(require("@ant-design/react-slick/package.json").version, "2.0.0");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { build } = require("esbuild"),
  { theme, ConfigProvider, Carousel } = require("antd"),
  native = require("antd/lib/carousel/style").prepareComponentToken,
  { token2CSSVar } = require("@ant-design/cssinjs/lib/util/css-variables");
const output = await build({
  stdin: {
    resolveDir: fileURLToPath(new URL("../../internal/schema/theme/source", import.meta.url)),
    contents:
      "export {prepareComponentToken} from './components/carousel';export {applyDeprecatedTokens} from './deprecated-tokens';",
  },
  nodePaths: [path.resolve(path.dirname(require.resolve("antd/package.json")), "..")],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const { prepareComponentToken, applyDeprecatedTokens } = await import(
  `data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString("base64")}`
);
const keys = [
    "arrowSize",
    "arrowOffset",
    "dotWidth",
    "dotHeight",
    "dotGap",
    "dotOffset",
    "dotWidthActive",
    "dotActiveWidth",
  ],
  modern = keys.filter((name) => name !== "dotWidthActive");

test("Carousel keeps all eight public defaults, including the deprecated field", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const changes of [
      {},
      { marginXS: 0, marginXXS: 0 },
      { marginXS: 9.125, marginXXS: 2.375 },
      { marginXS: -3.5, marginXXS: -0.25 },
    ]) {
      const input = { ...token, ...changes },
        actual = prepareComponentToken(input);
      assert.deepEqual(actual, native(input));
      assert.deepEqual(Object.keys(actual).sort(), [...keys].sort());
    }
  }
});

function variables(overrides) {
  const cache = createCache(),
    key = "carousel-token-source",
    prefix = "sample-carousel";
  const html = renderToString(
    React.createElement(
      StyleProvider,
      { cache },
      React.createElement(
        ConfigProvider,
        {
          carousel: { className: "provider-inner", style: { color: "red" } },
          theme: {
            hashed: false,
            cssVar: { key, prefix: "sample-vars" },
            components: { Carousel: overrides },
          },
        },
        React.createElement(
          Carousel,
          { prefixCls: prefix, className: "caller-inner", rootClassName: "caller-root" },
          [0, 1].map((index) => React.createElement("div", { key: index }, `Slide ${index}`)),
        ),
      ),
    ),
  );
  const outer = /^<div\b([^>]*)>/.exec(html)[1],
    classes = /class="([^"]*)"/.exec(outer)[1].split(/\s+/);
  for (const name of [prefix, key, "caller-root"]) assert.ok(classes.includes(name));
  assert.ok(
    !classes.includes(`${prefix}-css-var`) &&
      !classes.includes("provider-inner") &&
      !classes.includes("caller-inner"),
  );
  const inner = /<div\b([^>]*class="slick-slider[^>]*)>/.exec(html)[1];
  assert.ok(inner.includes("caller-inner provider-inner") && inner.includes("color:red"));
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    vars = blocks.filter(
      ([, attrs, css]) => attrs.includes("data-token-hash") && css.startsWith(`.${key}.${prefix}{`),
    );
  assert.equal(vars.length, 1);
  return vars[0][2];
}

test("Carousel zero and fractional dimension tokens use px on the real outer carrier", () => {
  for (const value of [0, 9.125]) {
    const css = variables(Object.fromEntries(modern.map((name) => [name, value])));
    for (const name of modern)
      assert.ok(css.includes(`${token2CSSVar(name, "sample-vars-carousel")}:${value}px;`), name);
  }
});

test("Carousel three dimension unions preserve CSS strings", () => {
  const overrides = { dotWidth: "12rem", dotHeight: "0.5em", dotActiveWidth: "25vw" },
    css = variables(overrides);
  for (const [name, value] of Object.entries(overrides))
    assert.ok(css.includes(`${token2CSSVar(name, "sample-vars-carousel")}:${value};`), name);
});

test("Carousel deprecated dotWidthActive uses the shared source mapping with new-name precedence", () => {
  for (const overrides of [
    { dotWidthActive: 0 },
    { dotWidthActive: 9.125 },
    { dotWidthActive: 7, dotActiveWidth: 0 },
    { dotWidthActive: 7, dotActiveWidth: "2em" },
  ]) {
    const { token } = applyDeprecatedTokens("Carousel", overrides),
      css = variables(overrides),
      active = token.dotActiveWidth ?? 24;
    assert.ok(
      css.includes(
        `--sample-vars-carousel-dot-active-width:${typeof active === "number" ? `${active}px` : active};`,
      ),
    );
    assert.ok(
      css.includes(`--sample-vars-carousel-dot-width-active:${overrides.dotWidthActive}px;`),
    );
  }
});
