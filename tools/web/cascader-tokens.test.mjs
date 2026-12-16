import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { build } = require("esbuild"),
  { theme, Cascader, ConfigProvider } = require("antd"),
  native = require("antd/lib/cascader/style").prepareComponentToken,
  keys = [
    "controlWidth",
    "controlItemWidth",
    "dropdownHeight",
    "optionSelectedBg",
    "optionSelectedFontWeight",
    "optionPadding",
    "menuPadding",
    "optionSelectedColor",
  ];
const output = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/cascader.ts", import.meta.url),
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

test("Cascader eight defaults retain pinned rounding and all theme algorithms", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const overrides of [
      {},
      { controlHeight: 0, fontSize: 0, paddingSM: 0, paddingXXS: 0 },
      { controlHeight: 29.5, fontSize: 11.25, lineHeight: 1.5, paddingSM: 3.125 },
      { controlHeight: 0, fontSize: 12, lineHeight: 1.25, fontWeightStrong: 0 },
    ]) {
      const input = { ...token, ...overrides },
        actual = prepareComponentToken(input);
      assert.deepEqual(actual, native(input));
      assert.deepEqual(Object.keys(actual), keys);
      assert.notEqual(actual, prepareComponentToken(input));
    }
  }
});

test("Cascader and standalone Panel carry exactly eight component variables with native units", () => {
  for (const panel of [false, true])
    for (const overrides of [
      {
        controlWidth: 0,
        controlItemWidth: 111.5,
        dropdownHeight: 180.25,
        optionSelectedBg: "#aabbcc",
        optionSelectedColor: "#112233",
        optionSelectedFontWeight: 650,
        optionPadding: 3.125,
        menuPadding: 0,
      },
      {
        controlWidth: "24rem",
        controlItemWidth: "9em",
        dropdownHeight: "12rem",
        optionSelectedBg: "#aabbcc",
        optionSelectedColor: "#112233",
        optionSelectedFontWeight: "normal",
        optionPadding: "2px 6px",
        menuPadding: "1px 3px",
      },
    ]) {
      const cache = createCache(),
        key = "cascader-token-source",
        prefix = "sample-cascader",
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
                  components: { Cascader: overrides },
                },
              },
              React.createElement(panel ? Cascader.Panel : Cascader, {
                prefixCls: prefix,
                options: [{ value: "a", label: "Alpha" }],
                multiple: true,
              }),
            ),
          ),
        ),
        blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
        variables = blocks.filter(
          ([, attrs, css]) =>
            attrs.includes("data-token-hash") &&
            css.startsWith(`.${key}.${prefix}-css-var{`) &&
            css.includes("--sample-vars-cascader-control-width:"),
        );
      assert.equal(variables.length, 1);
      const actual = Object.fromEntries(
          [...variables[0][2].matchAll(/(--[\w-]+):([^;]+);/g)].map(([, name, value]) => [
            name,
            value,
          ]),
        ),
        expected = Object.fromEntries(
          Object.entries(overrides).map(([name, value]) => [
            `--sample-vars-cascader-${name.replace(/[A-Z]/g, (part) => `-${part.toLowerCase()}`)}`,
            typeof value === "number" && name !== "optionSelectedFontWeight"
              ? `${value}px`
              : String(value),
          ]),
        );
      assert.deepEqual(actual, expected);
      const classes = /<div\b[^>]*class="([^"]*)"/.exec(html)?.[1].split(/\s+/);
      assert.ok(classes?.includes(key));
      assert.ok(classes.includes(`${prefix}-css-var`));
      if (!panel) {
        const selectVariables = blocks.filter(
          ([, attrs, css]) =>
            attrs.includes("data-token-hash") &&
            css.startsWith(`.${key}.${prefix}-css-var{`) &&
            css.includes("--sample-vars-select-option-selected-bg:"),
        );
        assert.equal(selectVariables.length, 1, "the Select domain stays independently present");
        assert.ok(!selectVariables[0][2].includes("--sample-vars-cascader-"));
      }
    }
});
