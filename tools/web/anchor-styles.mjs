import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createCache, extractStyle, StyleProvider } from "@ant-design/cssinjs";
import { Anchor, ConfigProvider } from "antd";
import React from "react";
import { renderToString } from "react-dom/server";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
const cache = createCache();
renderToString(
  React.createElement(
    StyleProvider,
    { cache },
    React.createElement(
      ConfigProvider,
      { theme: { cssVar: { key: "antgo-anchor-source" } } },
      React.createElement(Anchor, {
        affix: false,
        items: [{ key: "one", href: "#one", title: "One" }],
      }),
    ),
  ),
);
const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
const source = blocks.filter(
  ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(".ant-anchor-wrapper{"),
);
assert.equal(source.length, 1);
const hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(source[0][2])?.[1];
assert.ok(hash);
const component = source[0][2]
  .replaceAll(`:where(.${hash})`, "__HASH__")
  .replace(/\.ant-anchor([\w-]*)/g, (_, suffix) => `[class~="__PREFIX__${suffix}"]`)
  .replace(/(\[class[\^*]=" ?)(ant-anchor)/g, "$1__PREFIX__");
assert.ok(!component.includes(hash));
const target = new URL(
  process.argv.includes("--candidate")
    ? "../../components/anchor/rules.json"
    : "../../internal/schema/anchorstyles/rules.json",
  import.meta.url,
);
const text = `${JSON.stringify({ source: "antd@6.6.7 components/anchor/style", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(new URL(".", target), { recursive: true });
  await writeFile(target, text);
} else assert.equal(await readFile(target, "utf8"), text);
console.log(`Anchor structural CSS: ${Buffer.byteLength(component)} bytes, pinned source verified`);
