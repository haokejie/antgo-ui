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
  { theme, Listy, ConfigProvider } = require("antd"),
  native = require("antd/lib/listy/style").prepareComponentToken;
const output = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/listy.ts", import.meta.url),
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

test("Listy two public padding defaults exactly follow the pinned algorithms", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const changes of [
      {},
      { paddingSM: 0, padding: 0 },
      { paddingSM: 3.125, padding: 7.75 },
      { paddingSM: -0.125, padding: 2.5, lineWidth: 5 },
    ]) {
      const input = { ...token, ...changes },
        actual = prepareComponentToken(input);
      assert.deepEqual(actual, native(input));
      assert.deepEqual(Object.keys(actual).sort(), ["itemPaddingBlock", "itemPaddingInline"]);
      for (const value of Object.values(actual)) assert.equal(typeof value, "number");
      assert.notEqual(actual, prepareComponentToken(input));
    }
  }
});

test("Listy root carries both px variables for raw and virtual layouts", () => {
  for (const virtual of [false, true])
    for (const overrides of [
      { itemPaddingBlock: 0, itemPaddingInline: 0 },
      { itemPaddingBlock: 3.125, itemPaddingInline: 7.75 },
    ]) {
      const cache = createCache(),
        key = "listy-token-source",
        prefix = "sample-listy";
      const html = renderToString(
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
                components: { Listy: overrides },
              },
            },
            React.createElement(Listy, {
              prefixCls: prefix,
              virtual,
              height: 160,
              items: [{ key: "a", text: "Alpha" }],
              rowKey: "key",
              itemRender: (item) => item.text,
            }),
          ),
        ),
      );
      const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
        variables = blocks.filter(
          ([, attrs, css]) =>
            attrs.includes("data-token-hash") && css.startsWith(`.${key}.${prefix}-css-var{`),
        );
      assert.equal(variables.length, 1);
      const declarations = Object.fromEntries(
        [...variables[0][2].matchAll(/(--[\w-]+):([^;]+);/g)].map(([, name, value]) => [
          name,
          value,
        ]),
      );
      assert.deepEqual(declarations, {
        "--sample-vars-listy-item-padding-block": `${overrides.itemPaddingBlock}px`,
        "--sample-vars-listy-item-padding-inline": `${overrides.itemPaddingInline}px`,
      });
      const classes = /<div\b[^>]*class="([^"]*)"/.exec(html)?.[1].split(/\s+/);
      assert.ok(classes);
      for (const name of [prefix, key, `${prefix}-css-var`])
        assert.ok(classes.includes(name), name);
    }
});
