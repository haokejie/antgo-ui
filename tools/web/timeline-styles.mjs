// Pinned upstream structural CSS; React is used only by this maintainer tool.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCache, extractStyle, StyleProvider } from "@ant-design/cssinjs";
import { ConfigProvider, Timeline } from "antd";
import React from "react";
import { renderToString } from "react-dom/server";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
const cache = createCache();
renderToString(
  React.createElement(
    StyleProvider,
    { cache },
    React.createElement(
      ConfigProvider,
      { theme: { cssVar: { key: "antgo-timeline-source" } } },
      React.createElement(Timeline, {
        items: [{ title: "Ready" }],
      }),
    ),
  ),
);
const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
const structure = blocks.filter(
  ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(".ant-timeline{"),
);
assert.equal(structure.length, 1, "the pinned Timeline structural block must be unique");
const hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(structure[0][2])?.[1];
assert.ok(hash);
const component = structure[0][2]
  // Source templates follow the items; preserve native item-edge specificity.
  .replaceAll(":last-child", '[data-antgo-steps-last="true"]')
  .replaceAll("--ant-cmp-steps-", "--__ROOT_PREFIX__-cmp-steps-")
  .replaceAll("--ant-timeline-head-", "--__ROOT_PREFIX__-timeline-head-")
  .replaceAll("--ant-timeline-alternate-", "--__ROOT_PREFIX__-timeline-alternate-")
  .replaceAll("--ant-timeline-content-", "--__ROOT_PREFIX__-timeline-content-")
  .replaceAll(`:where(.${hash})`, "__HASH__")
  .replace(/\.ant-timeline([\w-]*)/g, (_, suffix) => `[class~="__PREFIX__${suffix}"]`)
  .replace(/(\[class[\^*]=" ?)(ant-timeline)/g, "$1__PREFIX__");
assert.ok(!component.includes(hash));
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const target = path.join(root, "internal/schema/timelinestyles/rules.json");
const data = `${JSON.stringify({ source: "antd@6.7.4 components/timeline/style", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else assert.equal(await readFile(target, "utf8"), data, "Timeline structural source drift");
console.log(
  `Timeline structural CSS: ${Buffer.byteLength(component)} bytes, pinned source verified`,
);
