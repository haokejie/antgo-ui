// Pinned upstream structural CSS; React is a maintainer-only source oracle.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCache, extractStyle, StyleProvider } from "@ant-design/cssinjs";
import { ConfigProvider, FloatButton } from "antd";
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
      { theme: { cssVar: { key: "antgo-floatbutton-source" } } },
      React.createElement(FloatButton),
    ),
  ),
);
const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
const structure = blocks.filter(
  ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(".ant-float-btn{"),
);
assert.equal(structure.length, 1, "the pinned FloatButton structural block must be unique");
const hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(structure[0][2])?.[1];
assert.ok(hash);
const frames = blocks.filter(([, , css]) => css.startsWith(`@keyframes ${hash}-antFade`));
assert.equal(frames.length, 2, "FloatButton must carry both native fade keyframes");
const component = [structure[0][2], ...frames.map(([, , css]) => css)]
  .join("")
  .replaceAll(`${hash}-`, "__KEYFRAME_PREFIX__")
  .replaceAll(`:where(.${hash})`, "__HASH__")
  .replaceAll("--ant-float-btn-", "--__ROOT_PREFIX__-float-btn-")
  .replaceAll("--ant-btn-", "--__ROOT_PREFIX__-btn-")
  .replace(/\.ant-float-btn([\w-]*)/g, (_, suffix) => `[class~="__PREFIX__${suffix}"]`)
  .replace(/\.ant-btn([\w-]*)/g, (_, suffix) => `[class~="__ROOT_PREFIX__-btn${suffix}"]`)
  .replace(/\.ant-fade([\w-]*)/g, (_, suffix) => `[class~="__ROOT_PREFIX__-fade${suffix}"]`)
  .replace(/\.anticon([\w-]*)/g, (_, suffix) => `[class~="__ICON_PREFIX__${suffix}"]`)
  .replace(/(\[class[\^*]=" ?)(ant-float-btn)/g, "$1__PREFIX__");
assert.ok(!component.includes(hash));
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const target = path.join(root, "internal/schema/floatbuttonstyles/rules.json");
const data = `${JSON.stringify({ source: "antd@6.7.4 components/float-button/style", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "FloatButton structural source drift");
console.log(
  `FloatButton structural CSS: ${Buffer.byteLength(component)} bytes, pinned source verified`,
);
