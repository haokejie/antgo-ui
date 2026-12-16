// Pinned native Splitter rendering; React is a maintainer-only source oracle.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCache, extractStyle, StyleProvider } from "@ant-design/cssinjs";
import React from "react";
import { renderToString } from "react-dom/server";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
const { ConfigProvider, Splitter } = require("antd");
const SplitBar = require("antd/lib/splitter/SplitBar").default;
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function extract(prefix, rootPrefix, variablePrefix, direction, hashed, vertical) {
  const cache = createCache();
  const key = "antgo-splitter-source";
  const html = renderToString(
    React.createElement(
      StyleProvider,
      { cache },
      React.createElement(
        ConfigProvider,
        {
          prefixCls: rootPrefix,
          direction,
          theme: { hashed, cssVar: { key, prefix: variablePrefix } },
        },
        React.createElement(
          Splitter,
          {
            prefixCls: prefix,
            vertical,
            lazy: true,
            collapsible: { motion: true },
            style: { width: 640, height: 240 },
          },
          React.createElement(
            Splitter.Panel,
            { key: "first", defaultSize: "50%", collapsible: true },
            "First",
          ),
          React.createElement(Splitter.Panel, { key: "last", collapsible: true }, "Last"),
        ),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
  const structure = blocks.filter(
    ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}{`),
  );
  assert.equal(structure.length, 1, "Splitter owns one complete structural block");
  const css = structure[0][2];
  const hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  const classes = /<div\b[^>]*class="([^"]*)"/.exec(html)?.[1].split(/\s+/);
  assert.ok(classes?.includes(prefix));
  assert.ok(classes.includes(key));
  assert.ok(classes.includes(`${prefix}-css-var`));
  assert.ok(classes.includes(`${prefix}-${vertical ? "vertical" : "horizontal"}`));
  assert.equal(classes.includes(`${prefix}-rtl`), direction === "rtl");
  assert.equal(hash ? classes.includes(hash) : false, hashed);
  assert.equal((html.match(/role="separator"/g) ?? []).length, 1);
  // The public SSR root has no measured container size, so collapsible controls
  // appear only after layout. The actual SplitBar supplies their native markup.
  assert.equal((html.match(/role="button"/g) ?? []).length, 0);
  const bar = renderToString(
    React.createElement(SplitBar, {
      prefixCls: prefix,
      rootPrefixCls: rootPrefix,
      vertical,
      resizable: true,
      startCollapsible: true,
      endCollapsible: true,
      showStartCollapsibleIcon: true,
      showEndCollapsibleIcon: true,
      ariaNow: 50,
      ariaMin: 0,
      ariaMax: 100,
      containerSize: 640,
    }),
  );
  assert.equal((bar.match(/role="button"/g) ?? []).length, 2);
  for (const icon of vertical
    ? ["UpOutlined", "DownOutlined"]
    : ["LeftOutlined", "RightOutlined"]) {
    const Icon = require(`@ant-design/icons/lib/icons/${icon}`).default;
    assert.ok(
      bar.includes(renderToString(React.createElement(Icon))),
      `native ${icon} SVG and wrapper`,
    );
  }
  assert.ok(!css.includes("@keyframes"), "collapse uses a flex-basis transition, not keyframes");
  let component = hash ? css.replaceAll(`:where(.${hash})`, "__HASH__") : css;
  component = component
    .replaceAll(
      `--${rootPrefix}-splitter-bar-preview-offset`,
      "--__ROOT_PREFIX__-splitter-bar-preview-offset",
    )
    .replaceAll(`--${variablePrefix}-`, "--ant-")
    .replace(
      new RegExp(`\\.${escapeRegExp(prefix)}([\\w-]*)`, "g"),
      (_, suffix) => `[class~="__PREFIX__${suffix}"]`,
    )
    .replace(new RegExp(`(\\[class[\\^*]=" ?)${escapeRegExp(prefix)}`, "g"), "$1__PREFIX__");
  for (const part of ["panel", "bar", "bar-dragger", "bar-collapse-bar", "bar-preview", "mask"])
    assert.ok(component.includes(`__PREFIX__-${part}`), `Splitter includes ${part}`);
  assert.ok(component.includes("--__ROOT_PREFIX__-splitter-bar-preview-offset"));
  assert.ok(
    component.includes("flex-basis var(--ant-motion-duration-slow) var(--ant-motion-ease-in-out)"),
  );
  assert.ok(component.includes("@media (prefers-reduced-motion: reduce)"));
  return component;
}

const component = extract("ant-splitter", "ant", "ant", "ltr", true, false);
assert.equal(
  extract("sample-splitter", "sample-root", "sample-vars", "rtl", true, true),
  component,
  "independent component/root/variable prefixes and RTL/vertical preserve the complete native stylesheet",
);
assert.equal(
  extract("ant-splitter", "ant", "ant", "rtl", false, false),
  component.replaceAll("__HASH__", ""),
  "unhashed Splitter preserves the same structure",
);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const target = path.join(root, "internal/schema/splitterstyles/rules.json");
const data = `${JSON.stringify({ source: "antd@6.6.7 components/splitter/style (dc3a92dc)", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Splitter structural source drift");
console.log(
  `Splitter structural CSS: ${Buffer.byteLength(component)} bytes, native prefixes, orientation and motion verified`,
);
