// Extract the complete pinned ColorPicker hook; real children retain their skins.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
const rc = JSON.parse(
  await readFile(
    path.resolve(path.dirname(require.resolve("@rc-component/color-picker")), "../package.json"),
    "utf8",
  ),
);
assert.equal(rc.version, "3.1.1");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { ColorPicker, ConfigProvider } = require("antd");
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function extract(prefix, rootPrefix, iconPrefix, variablePrefix, hashed, props = {}, direction) {
  const cache = createCache(),
    key = "antgo-colorpicker-source";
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
        React.createElement(ColorPicker, {
          prefixCls: prefix,
          defaultValue: "#1677ff",
          showText: true,
          ...props,
        }),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    structural = blocks.filter(
      ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}-trigger{`),
    );
  assert.equal(structural.length, 1, "one complete ColorPicker structural block");
  assert.ok(structural[0][1].includes('data-rc-priority="-999"'));
  const css = structural[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  const classes = /^<div class="([^"]*)"/.exec(html)?.[1].split(/\s+/);
  assert.ok(classes);
  for (const name of [`${prefix}-trigger`, key, `${prefix}-css-var`, ...(hash ? [hash] : [])])
    assert.ok(classes.includes(name), name);
  if (direction === "rtl") assert.ok(classes.includes(`${prefix}-rtl`));
  assert.ok(
    !blocks.some(
      ([, attrs, text]) =>
        attrs.includes("data-token-hash") && text.includes(`--${variablePrefix}-color-picker-`),
    ),
    "no declared ColorPicker component variables",
  );
  const component = (hash ? css.replaceAll(`:where(.${hash})`, "__HASH__") : css)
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
    "css-var",
    "inner-content",
    "panel",
    "select",
    "slider",
    "color-block",
    "input-container",
    "presets",
    "clear",
    "trigger",
    "rtl",
    "gradient",
    "sm",
    "lg",
  ])
    assert.ok(component.includes(`__PREFIX__-${part}`), part);
  assert.ok(component.includes("width:234px"), "private fixed panel width");
  assert.ok(component.includes("--ant-color-text-quaternary"), "inset shadow uses alias variables");
  assert.ok(!component.includes("@keyframes"), "Popover and child controls own motions");
  assert.ok(
    !component.includes('[class~="__ROOT_PREFIX__-popover"]{') &&
      !component.includes('[class~="__ROOT_PREFIX__-slider-rail"]{'),
    "no copied child skins",
  );
  return component;
}

const component = extract("ant-color-picker", "ant", "anticon", "ant", true);
assert.equal(
  extract(
    "sample-color",
    "sample-root",
    "sample-icon",
    "sample-vars",
    true,
    { size: "small", allowClear: true, disabledAlpha: true },
    "rtl",
  ),
  component,
  "namespace/small/RTL source equality",
);
assert.equal(
  extract("sample-color", "sample-root", "sample-icon", "sample-vars", true, {
    size: "large",
    mode: ["single", "gradient"],
    defaultValue: [
      { color: "#1677ff", percent: 0 },
      { color: "#ff4d4f", percent: 100 },
    ],
    presets: [{ label: "Palette", colors: ["#1677ff", "#ff4d4f"] }],
  }),
  component,
  "gradient/presets source equality",
);
assert.equal(
  extract("sample-color", "sample-root", "sample-icon", "sample-vars", false, {
    defaultValue: null,
    disabled: true,
  }),
  component.replaceAll("__HASH__", ""),
  "unhashed/cleared source equality",
);
const target = fileURLToPath(
    new URL("../../internal/schema/colorpickerstyles/rules.json", import.meta.url),
  ),
  data = `${JSON.stringify({ source: `antd@6.6.7 dc3a92dcf2fd4d707418c2288901ecc86f26f647 components/color-picker/style/index.ts + color-block/input/picker/presets/slider; @rc-component/color-picker@${rc.version}`, component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "ColorPicker structural source drift");
console.log(
  `ColorPicker structural CSS: ${Buffer.byteLength(component)} bytes; four real public namespace/hash/RTL/gradient SSR vectors verified; rc@${rc.version}`,
);
