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
const { theme, ConfigProvider, Drawer } = require("antd");
const native = require("antd/lib/drawer/style").prepareComponentToken;
const output = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/drawer.ts", import.meta.url),
    ),
  ],
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
});
const { prepareComponentToken } = await import(
  `data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString("base64")}`
);

test("Drawer component defaults match native algorithms without treating zero or false as missing", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const override of [
      {},
      { zIndexPopupBase: 0, paddingXS: 0, padding: 0 },
      { zIndexPopupBase: -0, paddingXS: -0, padding: -0 },
      { zIndexPopupBase: 37.5, paddingXS: 1.25, padding: 16.75 },
      { zIndexPopupBase: -60, paddingXS: -2, padding: -3.5 },
      // The preparer preserves raw inputs; numeric public token validation is separate.
      { zIndexPopupBase: false, paddingXS: false, padding: false },
    ]) {
      const input = { ...token, ...override };
      const actual = prepareComponentToken(input);
      assert.deepEqual(actual, native(input));
      assert.deepEqual(Object.keys(actual), [
        "zIndexPopup",
        "footerPaddingBlock",
        "footerPaddingInline",
        "draggerSize",
      ]);
      assert.equal(actual.draggerSize, 4);
    }
  }
});

test("Drawer root CSS variables use unitless z-index and three px tokens, including explicit zero", () => {
  for (const values of [
    { zIndexPopup: 1000, footerPaddingBlock: 8, footerPaddingInline: 16, draggerSize: 4 },
    { zIndexPopup: 0, footerPaddingBlock: 0, footerPaddingInline: 0, draggerSize: 0 },
    { zIndexPopup: 37.5, footerPaddingBlock: 1.25, footerPaddingInline: 7.5, draggerSize: 9.125 },
  ]) {
    const cache = createCache();
    renderToString(
      React.createElement(
        StyleProvider,
        { cache },
        React.createElement(
          ConfigProvider,
          {
            theme: {
              hashed: false,
              cssVar: { key: "drawer-unit-source", prefix: "sample-vars" },
              components: { Drawer: values },
            },
          },
          React.createElement(
            Drawer._InternalPanelDoNotUseOrYouWillBeFired,
            { title: "Title", footer: "Footer" },
            "Body",
          ),
        ),
      ),
    );
    const css = extractStyle(cache);
    assert.ok(css.includes(".drawer-unit-source.ant-drawer{"));
    for (const [name, value] of Object.entries(values)) {
      const suffix = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      const unit = name === "zIndexPopup" ? "" : "px";
      assert.ok(
        css.includes(`--sample-vars-drawer-${suffix}:${value}${unit};`),
        `${name} retains its native unit`,
      );
    }
  }
});
