import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createCache, extractStyle, StyleProvider } from "@ant-design/cssinjs";
import { ConfigProvider, Rate } from "antd";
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
      { theme: { cssVar: { key: "antgo-rate-source" } } },
      React.createElement(Rate),
    ),
  ),
);
const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
const source = blocks.filter(
  ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(".ant-rate{"),
);
assert.equal(source.length, 1);
const hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(source[0][2])?.[1];
assert.ok(hash);
const component = source[0][2]
  .replaceAll(`:where(.${hash})`, "__HASH__")
  .replace(/\.ant-rate([\w-]*)/g, (_, suffix) => `[class~="__PREFIX__${suffix}"]`)
  .replace(/(\[class[\^*]=" ?)(ant-rate)/g, "$1__PREFIX__");
assert.ok(!component.includes(hash));
const marginSelector = '__HASH__[class~="__PREFIX__"] [class~="__PREFIX__-star"]:not(:last-child)';
assert.equal(component.split(marginSelector).length - 1, 1);
const mapped = component.replace(
  marginSelector,
  '__HASH__[class~="__PREFIX__"]:where([data-antgo-rate-default-stars="true"]) [class~="__PREFIX__-star"]:not([data-antgo-rate-last="true"]),' +
    '__HASH__[class~="__PREFIX__"]:where(:not([data-antgo-rate-default-stars="true"])) [class~="__PREFIX__-star"]:not(:last-child)',
);
const target = new URL("../../internal/schema/ratestyles/rules.json", import.meta.url);
const text = `${JSON.stringify({ source: "antd@6.6.7 components/rate/style", component: mapped }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(new URL(".", target), { recursive: true });
  await writeFile(target, text);
} else assert.equal(await readFile(target, "utf8"), text);
console.log(`Rate structural CSS: ${Buffer.byteLength(mapped)} bytes, pinned source verified`);
