import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
assert.equal(require("@rc-component/tour/package.json").version, "2.4.1");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { build } = require("esbuild"),
  { theme, ConfigProvider, Tour } = require("antd"),
  native = require("antd/lib/tour/style").prepareComponentToken,
  { token2CSSVar } = require("@ant-design/cssinjs/lib/util/css-variables");
const output = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/tour.ts", import.meta.url),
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
const keys = [
  "zIndexPopup",
  "closeBtnSize",
  "primaryPrevBtnBg",
  "primaryNextBtnHoverBg",
  "arrowOffsetHorizontal",
  "arrowOffsetVertical",
  "arrowShadowWidth",
  "arrowPath",
  "arrowPolygon",
];

test("Tour four public and five internal defaults match native raw rounded arrows", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const changes of [
      {},
      { fontSize: 0, lineHeight: 0, borderRadiusLG: 0, borderRadiusOuter: 0, sizePopupArrow: 0 },
      {
        fontSize: 13.125,
        lineHeight: 1.625,
        borderRadiusLG: 12.125,
        borderRadiusOuter: 9.375,
        borderRadiusXS: 2.125,
        sizePopupArrow: 21.5,
      },
      {
        borderRadiusLG: 12,
        colorTextLightSolid: "rgba(1,2,3,0.7)",
        colorBgTextHover: "rgba(8,7,6,0.25)",
        colorWhite: "#ffeedc",
      },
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
    key = "tour-token-source",
    prefix = "sample-tour";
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
            components: { Tour: overrides },
          },
        },
        React.createElement(Tour, { prefixCls: prefix, steps: [{ title: "Tour" }] }),
      ),
    ),
  );
  assert.equal(html, "");
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    vars = blocks.filter(
      ([, attrs, css]) => attrs.includes("data-token-hash") && css.startsWith(`.${key}.${prefix}{`),
    );
  assert.equal(vars.length, 1);
  assert.ok(!vars[0][2].includes(`${prefix}-css-var`));
  return vars[0][2];
}

test("Tour zero and fractional public overrides keep numeric px and unitless zIndex", () => {
  for (const value of [0, 9.125]) {
    const css = variables({ closeBtnSize: value, zIndexPopup: value });
    assert.ok(css.includes(`--sample-vars-tour-close-btn-size:${value}px;`));
    assert.ok(css.includes(`--sample-vars-tour-z-index-popup:${value};`));
  }
  const colors = { primaryPrevBtnBg: "rgba(1,2,3,0.5)", primaryNextBtnHoverBg: "#123abc" },
    css = variables(colors);
  for (const [name, value] of Object.entries(colors))
    assert.ok(css.includes(`${token2CSSVar(name, "sample-vars-tour")}:${value};`));
});

test("Tour retains every internal arrow variable on the real popup scope", () => {
  const token = theme.getDesignToken(),
    expected = native(token),
    css = variables({});
  for (const name of keys) {
    const value = expected[name],
      serialized = typeof value === "number" && name !== "zIndexPopup" ? `${value}px` : value;
    assert.ok(css.includes(`${token2CSSVar(name, "sample-vars-tour")}:${serialized};`), name);
  }
});
