import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createCache, extractStyle, StyleProvider } from "@ant-design/cssinjs";
import { build } from "esbuild";
import React from "react";
import { renderToString } from "react-dom/server";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
assert.equal(require("@rc-component/tree/package.json").version, "1.4.0");
const { theme, Tree, ConfigProvider } = require("antd"),
  native = require("antd/lib/tree/style"),
  { token2CSSVar } = require("@ant-design/cssinjs/lib/util/css-variables");
const output = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/tree.ts", import.meta.url),
    ),
  ],
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
});
const { initComponentToken, prepareComponentToken } = await import(
  `data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString("base64")}`
);

test("Tree all nine native defaults share title/switcher/indent sizing and preserve directory colors", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const overrides of [
      {},
      { controlHeightSM: 0 },
      { controlHeightSM: 23.125 },
      { controlHeightSM: -2.5 },
      { titleHeight: 99, switcherSize: 123, indentSize: 47 },
      {
        colorText: "rgba(1,2,3,0.25)",
        colorTextLightSolid: "transparent",
        controlItemBgHover: "#abc",
        controlItemBgActive: "rgba(12,34,56,0.5)",
        colorPrimary: "#5476ab",
      },
    ]) {
      const input = { ...token, ...overrides },
        actual = prepareComponentToken(input);
      assert.deepEqual(initComponentToken(input), native.initComponentToken(input));
      assert.deepEqual(actual, native.prepareComponentToken(input));
      assert.equal(Object.keys(actual).length, 9);
      for (const name of ["titleHeight", "switcherSize", "indentSize"])
        assert.equal(actual[name], input.controlHeightSM);
      for (const styleOnly of ["treeCls", "treeNodeCls", "treeNodePadding"])
        assert.equal(Object.hasOwn(actual, styleOnly), false);
    }
  }
});

test("Tree variable carrier is its actual root and dimensional tokens retain px, including zero", () => {
  const defaults = prepareComponentToken(theme.getDesignToken());
  for (const override of [
    {},
    { titleHeight: 0, switcherSize: 0, indentSize: 0 },
    { titleHeight: 28.125, switcherSize: 13.25, indentSize: 31.5 },
  ]) {
    const values = { ...defaults, ...override },
      cache = createCache(),
      key = "tree-token-source";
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
              components: { Tree: values },
            },
          },
          React.createElement(Tree, { checkable: true, treeData: [{ key: "one", title: "One" }] }),
        ),
      ),
    );
    const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
      vars = blocks.find(
        ([, attrs, css]) =>
          attrs.includes("data-token-hash") && css.startsWith(`.${key}.ant-tree{`),
      );
    assert.ok(vars);
    assert.ok(!html.includes("ant-tree-css-var"));
    for (const [name, value] of Object.entries(values)) {
      const variable = token2CSSVar(name, "sample-vars-tree"),
        cssValue = typeof value === "number" ? `${value}px` : value;
      assert.ok(vars[2].includes(`${variable}:${cssValue};`), `${name} retains its native unit`);
    }
    assert.ok(
      !blocks.some(
        ([, attrs, css]) =>
          attrs.includes("data-token-hash") && /--sample-vars-checkbox-/.test(css),
      ),
      "Tree checkbox styles use Tree/alias tokens without inventing another Checkbox consumer",
    );
  }
});
