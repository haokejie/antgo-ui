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
const { theme, ConfigProvider, Splitter } = require("antd");
const native = require("antd/lib/splitter/style").prepareComponentToken;
const output = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/splitter.ts", import.meta.url),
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

test("Splitter component defaults match the fixed native source across algorithms and scalar boundaries", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const override of [
      {},
      { splitBarSize: 0, splitTriggerSize: 0, resizeSpinnerSize: 0, splitBarDraggableSize: 0 },
      { splitBarSize: -0, splitTriggerSize: -0, resizeSpinnerSize: -0, splitBarDraggableSize: -0 },
      { splitBarSize: 1.25, splitTriggerSize: 7.5, resizeSpinnerSize: 15.75 },
      {
        splitBarSize: -2,
        splitTriggerSize: -6,
        resizeSpinnerSize: -20,
        splitBarDraggableSize: -1.5,
      },
      { resizeSpinnerSize: 31, splitBarDraggableSize: undefined },
      { resizeSpinnerSize: 31, splitBarDraggableSize: null },
      { resizeSpinnerSize: 31, splitBarDraggableSize: 0 },
    ]) {
      const values = { ...token, ...override };
      assert.deepEqual(prepareComponentToken(values), native(values));
    }
  }
  assert.deepEqual(prepareComponentToken({}), {
    splitBarSize: 2,
    splitTriggerSize: 6,
    splitBarDraggableSize: 20,
    resizeSpinnerSize: 20,
  });
  assert.equal(prepareComponentToken({ splitBarDraggableSize: 0 }).splitBarDraggableSize, 0);
  assert.equal(prepareComponentToken({ splitBarSize: 0 }).splitBarSize, 2);
});

test("Splitter component CSS variables retain px units, including explicit zero overrides", () => {
  for (const values of [
    { splitBarSize: 2, splitTriggerSize: 6, splitBarDraggableSize: 20, resizeSpinnerSize: 20 },
    { splitBarSize: 0, splitTriggerSize: 0, splitBarDraggableSize: 0, resizeSpinnerSize: 0 },
    {
      splitBarSize: 1.25,
      splitTriggerSize: 7.5,
      splitBarDraggableSize: 8.75,
      resizeSpinnerSize: 9.125,
    },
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
              cssVar: { key: "splitter-unit-source", prefix: "sample-vars" },
              components: { Splitter: values },
            },
          },
          React.createElement(Splitter, null, React.createElement(Splitter.Panel, null, "Panel")),
        ),
      ),
    );
    const css = extractStyle(cache);
    for (const [name, value] of Object.entries(values)) {
      const suffix = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      assert.ok(
        css.includes(`--sample-vars-splitter-${suffix}:${value}px;`),
        `${name} uses px, not unitless`,
      );
    }
  }
});
