// Pinned upstream structural CSS; React is a maintainer-only source oracle.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCache, extractStyle, StyleProvider } from "@ant-design/cssinjs";
import { Collapse, ConfigProvider } from "antd";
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
      { theme: { cssVar: { key: "antgo-collapse-source" } } },
      React.createElement(Collapse, { items: [{ key: "a", label: "Title", children: "Body" }] }),
    ),
  ),
);
const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
const structure = blocks.filter(
  ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(".ant-collapse{"),
);
assert.equal(structure.length, 1, "the pinned Collapse structural block must be unique");
const hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(structure[0][2])?.[1];
assert.ok(hash);
const component = structure[0][2]
  .replaceAll(`:where(.${hash})`, "__HASH__")
  .replace(/(\[class[\^*]=" ?)(ant-collapse)/g, "$1__PREFIX__")
  .replace(/\.ant-collapse([\w-]*)/g, (_, suffix) => `[class~="__PREFIX__${suffix}"]`)
  .replace(
    /\.ant-motion-collapse([\w-]*)/g,
    (_, suffix) => `[class~="__ROOT_PREFIX__-motion-collapse${suffix}"]`,
  );
assert.ok(!component.includes(hash));
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const target = path.join(root, "internal/schema/collapsestyles/rules.json");
const data = `${JSON.stringify({ source: "antd@6.7.4 components/collapse/style", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Collapse structural source drift");
console.log(
  `Collapse structural CSS: ${Buffer.byteLength(component)} bytes, pinned source verified`,
);
