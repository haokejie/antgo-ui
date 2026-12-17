// Pinned upstream structural CSS; React is a maintainer-only source oracle.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCache, extractStyle, StyleProvider } from "@ant-design/cssinjs";
import { ConfigProvider, Menu } from "antd";
import React from "react";
import { renderToString } from "react-dom/server";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
const frameNames = [
  "antSlideUpIn",
  "antSlideUpOut",
  "antSlideDownIn",
  "antSlideDownOut",
  "antZoomBigIn",
  "antZoomBigOut",
];
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function extract(prefix, rootPrefix, iconPrefix) {
  const cache = createCache();
  const items = [
    { key: "one", label: "One" },
    { key: "sub", label: "Submenu", children: [{ key: "child", label: "Child" }] },
  ];
  renderToString(
    React.createElement(
      StyleProvider,
      { cache },
      React.createElement(
        ConfigProvider,
        {
          prefixCls: rootPrefix,
          iconPrefixCls: iconPrefix,
          theme: { cssVar: { key: "antgo-menu-source" } },
        },
        ...["horizontal", "vertical", "inline"].map((mode) =>
          React.createElement(Menu, {
            key: mode,
            mode,
            theme: mode === "vertical" ? "dark" : "light",
            prefixCls: prefix,
            items,
          }),
        ),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
  const structure = blocks.filter(
    ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}{`),
  );
  assert.equal(structure.length, 1, "all Menu modes share one complete structural block");
  const hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(structure[0][2])?.[1];
  assert.ok(hash);
  const frames = blocks.filter(([, , css]) =>
    frameNames.some((name) => css.startsWith(`@keyframes ${hash}-${name}{`)),
  );
  assert.deepEqual(
    frames.map(([, , css]) => /^@keyframes [^{]+-(ant\w+)\{/.exec(css)[1]),
    frameNames,
    "Menu must carry both directions of slide-up, slide-down and zoom-big",
  );
  const native = [structure[0][2], ...frames.map(([, , css]) => css)].join("");
  const normalized = native
    .replaceAll(`${hash}-`, "__KEYFRAME_PREFIX__")
    .replaceAll(`:where(.${hash})`, "__HASH__")
    .replaceAll(`--${rootPrefix}-`, "--ant-")
    .replace(
      new RegExp(`\\.${escapeRegExp(prefix)}([\\w-]*)`, "g"),
      (_, suffix) => `[class~="__PREFIX__${suffix}"]`,
    )
    .replace(
      new RegExp(`\\.${escapeRegExp(iconPrefix)}([\\w-]*)`, "g"),
      (_, suffix) => `[class~="__ICON_PREFIX__${suffix}"]`,
    )
    .replace(
      new RegExp(`\\.${escapeRegExp(rootPrefix)}-([\\w-]+)`, "g"),
      (_, suffix) => `[class~="__ROOT_PREFIX__-${suffix}"]`,
    )
    .replace(new RegExp(`(\\[class[\\^*]=" ?)${escapeRegExp(prefix)}`, "g"), "$1__PREFIX__");
  assert.ok(!normalized.includes(hash));
  assert.ok(
    !/\.(?:ant-menu|anticon|ant-)/.test(normalized),
    "all native class prefixes are mapped",
  );
  for (const suffix of [
    "light",
    "dark",
    "horizontal",
    "vertical",
    "inline",
    "rtl",
    "submenu-popup",
  ])
    assert.ok(normalized.includes(`__PREFIX__-${suffix}`), `Menu includes ${suffix} styles`);
  for (const name of ["motion-collapse", "slide-up", "slide-down", "zoom-big"])
    assert.ok(normalized.includes(`__ROOT_PREFIX__-${name}`), `Menu includes ${name} motion`);
  return normalized;
}

const component = extract("ant-menu", "ant", "anticon");
assert.equal(
  extract("sample-menu", "sample-root", "sample-icon"),
  component,
  "independent component, root and icon prefixes preserve the complete native stylesheet",
);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const target = path.join(root, "internal/schema/menustyles/rules.json");
const data = `${JSON.stringify({ source: "antd@6.7.4 components/menu/style", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Menu structural source drift");
console.log(`Menu structural CSS: ${Buffer.byteLength(component)} bytes, pinned source verified`);
