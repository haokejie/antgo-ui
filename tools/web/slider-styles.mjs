// Pinned native Slider. React/cssinjs are maintainer-only source oracles.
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
assert.equal(require("@rc-component/slider/package.json").version, "1.1.1");
const { ConfigProvider, Slider } = require("antd");
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function extract(prefix, rootPrefix, iconPrefix, variablePrefix, direction, hashed, props = {}) {
  const cache = createCache(),
    key = "antgo-slider-source";
  const html = renderToString(
    React.createElement(
      StyleProvider,
      { cache },
      React.createElement(
        ConfigProvider,
        {
          prefixCls: rootPrefix,
          iconPrefixCls: iconPrefix,
          direction,
          theme: { hashed, cssVar: { key, prefix: variablePrefix } },
        },
        React.createElement(Slider, {
          prefixCls: prefix,
          range: true,
          defaultValue: [20, 60],
          marks: { 0: "Start", 50: "Middle", 100: "End" },
          ...props,
        }),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    structure = blocks.filter(
      ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}{`),
    );
  assert.equal(structure.length, 1, "Slider owns one complete structural block");
  const css = structure[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "",
    classes = /<div\b[^>]*class="([^"]*)"/.exec(html)?.[1].split(/\s+/);
  assert.equal(Boolean(hash), hashed);
  assert.ok(classes?.includes(prefix));
  assert.ok(classes.includes(key));
  assert.equal(classes.includes(`${prefix}-css-var`), false, "actual native root has no rootCls");
  assert.ok(classes.includes(`${prefix}-${props.vertical ? "vertical" : "horizontal"}`));
  assert.equal(classes.includes(`${prefix}-rtl`), direction === "rtl");
  assert.equal(hash ? classes.includes(hash) : false, hashed);
  const vars = blocks.filter(
    ([, attrs, text]) =>
      attrs.includes("data-token-hash") &&
      text.includes(`--${variablePrefix}-slider-control-size:`),
  );
  assert.equal(vars.length, 1);
  assert.ok(vars[0][2].startsWith(`.${key}.${prefix}{`));
  assert.equal((html.match(/role="slider"/g) ?? []).length, 2);
  assert.equal(html.includes("<svg"), false, "Slider's handles do not invent built-in glyphs");
  let component = hash ? css.replaceAll(`:where(.${hash})`, "__HASH__") : css;
  component = component
    .replaceAll(`--${variablePrefix}-`, "--ant-")
    .replace(
      new RegExp(`\\.${escapeRegExp(prefix)}([\\w-]*)`, "g"),
      (_, suffix) => `[class~="__PREFIX__${suffix}"]`,
    )
    .replace(new RegExp(`(\\[class[\\^*]=" ?)${escapeRegExp(prefix)}`, "g"), "$1__PREFIX__")
    .replace(
      new RegExp(`\\.${escapeRegExp(iconPrefix)}([\\w-]*)`, "g"),
      (_, suffix) => `[class~="__ICON_PREFIX__${suffix}"]`,
    )
    .replace(
      new RegExp(`\\.${escapeRegExp(rootPrefix)}-([\\w-]+)`, "g"),
      (_, suffix) => `[class~="__ROOT_PREFIX__-${suffix}"]`,
    );
  for (const part of [
    "rail",
    "tracks",
    "track",
    "track-draggable",
    "handle",
    "handle-disabled",
    "handle-dragging-delete",
    "mark",
    "mark-text",
    "dot",
    "dot-active",
    "step",
    "horizontal",
    "vertical",
    "with-marks",
    "disabled",
    "lock",
    "tooltip",
  ])
    assert.ok(component.includes(`__PREFIX__-${part}`), part);
  for (const pseudo of ["::before", "::after", ":hover", ":active", ":focus"])
    assert.ok(component.includes(pseudo), pseudo);
  assert.ok(component.includes('[class~="__ROOT_PREFIX__-tooltip-container"]{min-width:unset;}'));
  assert.ok(component.includes("touch-action:none;user-select:none;"));
  assert.ok(!component.includes("@keyframes") && !component.includes("@media"));
  return component;
}

const component = extract("ant-slider", "ant", "anticon", "ant", "ltr", true);
assert.equal(
  extract("sample-slider", "sample-root", "sample-icon", "sample-vars", "rtl", true, {
    vertical: true,
    reverse: true,
    disabled: [true, false],
    range: { draggableTrack: true },
  }),
  component,
  "four independent namespaces, vertical, per-handle disable and draggable tracks preserve native structure",
);
assert.equal(
  extract("ant-slider", "ant", "anticon", "ant", "rtl", false, {
    disabled: true,
    dots: true,
    range: { editable: true },
  }),
  component.replaceAll("__HASH__", ""),
  "unhashed Slider has the same full structural stylesheet",
);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."),
  target = path.join(root, "internal/schema/sliderstyles/rules.json"),
  data = `${JSON.stringify({ source: "antd@6.6.7 dc3a92dc components/slider/style/index.ts, rc-slider@1.1.1", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Slider structural source drift");
console.log(
  `Slider structural CSS: ${Buffer.byteLength(component)} bytes; native carriers, orientation, handle states and namespaces verified`,
);
