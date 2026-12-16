// Pinned upstream structural CSS. React remains a maintainer-only oracle.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCache, extractStyle, StyleProvider } from "@ant-design/cssinjs";
import { BorderBeam, ConfigProvider } from "antd";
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
      { theme: { cssVar: { key: "antgo-borderbeam-source" } } },
      React.createElement(BorderBeam, null, React.createElement("div", null, "host")),
    ),
  ),
);
const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
const structure = blocks.filter(
  ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(".ant-border-beam{"),
);
assert.equal(structure.length, 1);
const hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(structure[0][2])?.[1];
assert.ok(hash);
const frames = blocks.filter(([, , css]) => css.startsWith(`@keyframes ${hash}-antBorderBeamMove`));
assert.equal(frames.length, 1);
const component = [structure[0][2], ...frames.map(([, , css]) => css)]
  .join("")
  .replaceAll(`${hash}-`, "__KEYFRAME_PREFIX__")
  .replaceAll(`:where(.${hash})`, "__HASH__")
  .replaceAll("--ant-border-beam-", "--__ROOT_PREFIX__-border-beam-")
  .replace(/\.ant-border-beam([\w-]*)/g, (_, suffix) => `[class~="__PREFIX__${suffix}"]`)
  .replace(/(\[class[\^*]=" ?)(ant-border-beam)/g, "$1__PREFIX__");
assert.ok(!component.includes(hash));
const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const candidate = path.join(repository, "components/borderbeam/rules.json");
const target = process.argv.includes("--candidate")
  ? candidate
  : path.join(repository, "internal/schema/borderbeamstyles/rules.json");
const data = `${JSON.stringify({ source: "antd@6.6.7 components/border-beam/style", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else assert.equal(await readFile(target, "utf8"), data, "BorderBeam structural source drift");
console.log(
  `BorderBeam structural CSS: ${Buffer.byteLength(component)} bytes, pinned source verified`,
);
