import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
assert.equal(require("@rc-component/tree-select/package.json").version, "1.16.1");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { theme, TreeSelect, ConfigProvider } = require("antd"),
  native = require("antd/lib/tree-select/style").prepareComponentToken,
  keys = [
    "titleHeight",
    "switcherSize",
    "indentSize",
    "nodeHoverBg",
    "nodeHoverColor",
    "nodeSelectedBg",
    "nodeSelectedColor",
  ],
  dimensions = new Set(["titleHeight", "switcherSize", "indentSize"]);

// These theme sources use the repository's plain JavaScript expression subset.
// Resolve the real shared Tree source without invoking an asset build.
const moduleURL = (text) => `data:text/javascript;base64,${Buffer.from(text).toString("base64")}`,
  treeURL = moduleURL(
    await readFile(
      new URL("../../internal/schema/theme/source/components/tree.ts", import.meta.url),
      "utf8",
    ),
  ),
  source = await readFile(
    new URL("../../internal/schema/theme/source/components/treeselect.ts", import.meta.url),
    "utf8",
  );
assert.ok(
  source.includes('from "./tree"'),
  "TreeSelect retains the existing shared Tree default source",
);
const { prepareComponentToken } = await import(
  moduleURL(source.replace('"./tree"', JSON.stringify(treeURL)))
);

test("TreeSelect shares all seven pinned Tree defaults across theme algorithms and numeric extremes", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const overrides of [
      {},
      {
        controlHeightSM: 0,
        controlItemBgHover: "transparent",
        controlItemBgActive: "#000000",
        colorText: "#ffffff",
      },
      {
        controlHeightSM: 17.125,
        controlItemBgHover: "rgb(1, 2, 3)",
        controlItemBgActive: "#123456",
        colorText: "#654321",
      },
      { controlHeightSM: -3.25 },
    ]) {
      const input = { ...token, ...overrides },
        actual = prepareComponentToken(input);
      assert.deepEqual(actual, native(input));
      assert.deepEqual(Object.keys(actual), keys);
      assert.notEqual(actual, prepareComponentToken(input));
      assert.equal("directoryNodeSelectedColor" in actual, false);
      assert.equal("directoryNodeSelectedBg" in actual, false);
    }
  }
});

test("TreeSelect carries its seven variables independently from Select with native dimension units", () => {
  const overrides = {
    titleHeight: 0,
    switcherSize: 9.125,
    indentSize: 31.5,
    nodeHoverBg: "#aabbcc",
    nodeHoverColor: "#112233",
    nodeSelectedBg: "#445566",
    nodeSelectedColor: "#778899",
  };
  for (const localPrefix of [undefined, "sample-local"]) {
    const cache = createCache(),
      key = "treeselect-token-source",
      variablePrefix = "sample-vars",
      prefix = localPrefix ?? "sample-root-tree-select",
      selectPrefix = localPrefix ?? "sample-root-select",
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
                cssVar: { key, prefix: variablePrefix },
                components: { TreeSelect: overrides },
              },
            },
            React.createElement(TreeSelect, {
              ...(localPrefix ? { prefixCls: localPrefix } : {}),
              treeCheckable: true,
              treeData: [{ value: "a", title: "Alpha" }],
            }),
          ),
        ),
      ),
      blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
      variables = blocks.filter(
        ([, attrs, css]) =>
          attrs.includes("data-token-hash") &&
          css.startsWith(`.${key}.${prefix}-css-var{`) &&
          css.includes(`--${variablePrefix}-tree-select-title-height:`),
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
          `--${variablePrefix}-tree-select-${name.replace(/[A-Z]/g, (part) => `-${part.toLowerCase()}`)}`,
          dimensions.has(name) ? `${value}px` : String(value),
        ]),
      );
    assert.deepEqual(actual, expected);
    const selectVariables = blocks.filter(
      ([, attrs, css]) =>
        attrs.includes("data-token-hash") &&
        css.startsWith(`.${key}.${selectPrefix}-css-var{`) &&
        css.includes(`--${variablePrefix}-select-option-selected-bg:`),
    );
    assert.equal(selectVariables.length, 1);
    assert.ok(!selectVariables[0][2].includes(`--${variablePrefix}-tree-select-`));
    const rootClasses = /<div\b[^>]*class="([^"]*)"/.exec(html)?.[1].split(/\s+/);
    assert.ok(rootClasses?.includes(key));
    assert.ok(rootClasses.includes(`${prefix}-css-var`));
    assert.ok(rootClasses.includes(`${selectPrefix}-css-var`));
    assert.equal(
      rootClasses.filter((name) => name === `${prefix}-css-var`).length,
      localPrefix ? 2 : 1,
    );
  }
});
