// Extract Tabs structure and dropdown motion from the pinned, unhashed React stylesheet.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createCache, extractStyle, StyleProvider } from "@ant-design/cssinjs";
import { ConfigProvider, Tabs } from "antd";
import React from "react";
import { renderToString } from "react-dom/server";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
assert.equal(require("@rc-component/tabs/package.json").version, "2.0.0");
const cache = createCache();
renderToString(
  React.createElement(
    StyleProvider,
    { cache },
    React.createElement(
      ConfigProvider,
      { theme: { hashed: false, cssVar: { key: "antgo-tabs-source" } } },
      React.createElement(Tabs, { type: "editable-card", items: [{ key: "one", label: "One" }] }),
    ),
  ),
);
const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
const styles = blocks.filter(
  ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(".ant-tabs-card"),
);
assert.equal(styles.length, 1);
const parts = styles[0][2]
  .replaceAll("[class*='.ant-tabs-", "[class*='.__PREFIX__-")
  .replace(/\.ant-tabs([\w-]*)/g, '[class~="__PREFIX__$1"]')
  .replace(/\.anticon([\w-]*)/g, '[class~="__ICON__$1"]')
  .replace(/\.ant-([\w-]+)/g, '[class~="__ANT__-$1"]')
  .replace(/(\[class[\^*]=" ?)ant-tabs/g, "$1__PREFIX__")
  .replaceAll("}", "}\n");
const frames = ["antSlideUpIn", "antSlideDownIn", "antSlideUpOut", "antSlideDownOut"].map(
  (name) => {
    const frame = blocks.find(([, , css]) => css.startsWith(`@keyframes ${name}{`));
    assert.ok(frame, `Missing Tabs motion ${name}`);
    return frame[2];
  },
);
// The Go initial pane and live region use attributes instead of React inline styles.
const adapter =
  '[data-antgo-tabs-initial-hidden="true"][data-antgo-tabs-pane]{display:none;}\n[data-antgo-tabs-live]{width:0;height:0;position:absolute;overflow:hidden;opacity:0;}';
const result = `${JSON.stringify({ parts: `${parts}${frames.join("\n")}\n\n${adapter}` }, null, 2)}\n`;
const target = new URL("../../internal/schema/tabsstyles/rules.json", import.meta.url);
if (process.argv.includes("--write")) await writeFile(target, result);
else assert.equal(await readFile(target, "utf8"), result);
