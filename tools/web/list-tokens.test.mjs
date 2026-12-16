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
const { theme, List, ConfigProvider } = require("antd"),
  native = require("antd/lib/list/style").prepareComponentToken,
  { token2CSSVar } = require("@ant-design/cssinjs/lib/util/css-variables");
const output = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/list.ts", import.meta.url),
    ),
  ],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
  nodePaths: [fileURLToPath(new URL("./node_modules", import.meta.url))],
});
const { prepareComponentToken } = await import(
  `data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString("base64")}`
);
function render(themeConfig) {
  const cache = createCache();
  renderToString(
    React.createElement(
      StyleProvider,
      { cache },
      React.createElement(
        ConfigProvider,
        { theme: themeConfig },
        React.createElement(List, {
          dataSource: ["One"],
          renderItem: (title) => React.createElement(List.Item, null, title),
        }),
      ),
    ),
  );
  return [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
}

test("deprecated List all eleven defaults preserve units and content-derived spacing across algorithms", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const override of [
      {},
      {
        padding: 0,
        paddingSM: 0,
        paddingContentVertical: 0,
        paddingContentVerticalSM: 0,
        paddingContentVerticalLG: 0,
        paddingContentHorizontal: 0,
        paddingContentHorizontalLG: 0,
      },
      {
        padding: 13.125,
        paddingSM: 7.5,
        paddingContentVertical: 11.25,
        paddingContentVerticalSM: 6.5,
        paddingContentVerticalLG: 17.75,
        paddingContentHorizontal: 15.5,
        paddingContentHorizontalLG: 23.125,
      },
      { padding: -3, paddingSM: -2, fontSize: 0 },
      { contentWidth: "50%", headerBg: "red", minHeight: 99 },
    ]) {
      const input = { ...token, ...override },
        actual = prepareComponentToken(input);
      assert.deepEqual(actual, native(input));
      assert.equal(Object.keys(actual).length, 11);
      for (const styleOnly of ["minHeight", "listBorderedCls"])
        assert.equal(Object.hasOwn(actual, styleOnly), false);
    }
  }
});

test("List native numeric/string dimensions and both root/container variable selectors are preserved", () => {
  const defaults = prepareComponentToken(theme.getDesignToken());
  for (const overrides of [
    {},
    {
      contentWidth: 0,
      emptyTextPadding: 0,
      metaMarginBottom: 0,
      avatarMarginRight: 0,
      titleMarginBottom: 0,
      descriptionFontSize: 0,
    },
    {
      contentWidth: "50%",
      emptyTextPadding: "1em 2em",
      metaMarginBottom: "0.5rem",
      avatarMarginRight: "calc(1em + 2px)",
      titleMarginBottom: "3%",
      descriptionFontSize: 13.25,
    },
  ]) {
    const values = { ...defaults, ...overrides },
      key = "list-token-source",
      blocks = render({
        hashed: false,
        cssVar: { key, prefix: "sample-vars" },
        components: { List: values },
      }),
      vars = blocks.find(
        ([, attrs, css]) =>
          attrs.includes("data-token-hash") &&
          css.startsWith(`.${key}.ant-list, .${key}.ant-list-container{`),
      );
    assert.ok(vars);
    for (const [name, value] of Object.entries(values)) {
      const variable = token2CSSVar(name, "sample-vars-list"),
        cssValue = typeof value === "number" ? `${value}px` : value;
      assert.ok(
        vars[2].includes(`${variable}:${cssValue};`),
        `${name} keeps its native dimensional unit`,
      );
    }
  }
});

test("List custom media tokens compile into native numeric CSS in every hash/cssVar mode", () => {
  for (const [hashed, cssVar] of [
    [true, { key: "list-breakpoint-source" }],
    [false, { key: "list-breakpoint-source" }],
    [true, false],
  ]) {
    const blocks = render({ hashed, cssVar, token: { screenMD: 777.5, screenSM: 600.25 } }),
      css = blocks.find(
        ([, attrs, text]) => !attrs.includes("data-token-hash") && text.includes(".ant-list{"),
      )?.[2];
    assert.ok(css);
    assert.ok(css.includes("@media screen and (max-width:777.5px)"));
    assert.ok(css.includes("@media screen and (max-width: 600.25px)"));
    assert.ok(!css.includes("@media screen and (max-width:768px)"));
    assert.ok(!css.includes("@media screen and (max-width: 576px)"));
  }
});
