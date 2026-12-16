// Pinned upstream structural CSS. React runs only in this maintainer tool.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCache, extractStyle, StyleProvider } from "@ant-design/cssinjs";
import { ConfigProvider, Select } from "antd";
import React from "react";
import { renderToString } from "react-dom/server";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
assert.equal(require("@rc-component/select/package.json").version, "1.10.1");
const cache = createCache();
renderToString(
  React.createElement(
    StyleProvider,
    { cache },
    React.createElement(
      ConfigProvider,
      { theme: { cssVar: { key: "antgo-select-source" } } },
      React.createElement(Select, { options: [] }),
    ),
  ),
);
const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
const structure = blocks.filter(
  ([, attributes, css]) =>
    !attributes.includes("data-token-hash") && css.includes(".ant-select-css-var{font-family:"),
);
assert.equal(structure.length, 1, "the pinned Select structural block must be unique");
const hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(structure[0][2])?.[1];
assert.ok(hash, "the source must retain its native hash selector");
let component = structure[0][2].replaceAll(`:where(.${hash})`, "__HASH__");
const effects = blocks.filter(([, attributes]) => attributes.includes('data-css-hash="_effect-'));
component += effects
  .filter(([, , css]) => {
    const name = /@keyframes ([\w-]+)/.exec(css)?.[1];
    return name && component.includes(name);
  })
  .map(([, , css]) => css)
  .join("");
// CSS-in-JS prefixes keyframe identifiers with the actual hash only when
// hashing is enabled. Preserve that independently from the selector macro.
component = component.replaceAll(`${hash}-`, "__KEYFRAME_PREFIX__");
// The global prefix controls CSSMotion classes independently from Select's
// component prefix. Expand both once so caller strings are never reparsed.
component = component.replaceAll(".ant-slide-up", ".__ROOT_PREFIX__-slide-up");
// Keep native specificity while allowing prefixes containing CSS punctuation.
component = component.replace(
  /\.ant-select([\w-]*)/g,
  (_, suffix) => `[class~="__PREFIX__${suffix}"]`,
);
assert.ok(!component.includes(hash), "hash references must not escape the selector substitution");
const document = {
  source: "antd@6.6.7 components/select/style; @rc-component/select@1.10.1",
  component,
};
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const target = path.join(root, "internal/schema/selectstyles/rules.json");
const data = `${JSON.stringify(document, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else assert.equal(await readFile(target, "utf8"), data, "Select structural source drift");
console.log(`Select structural CSS: ${Buffer.byteLength(component)} bytes, pinned source verified`);
