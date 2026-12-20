// Pinned public DatePicker hook, shared PickerPanel and eight actual motion effects.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
const pickerPackage = JSON.parse(
  await readFile(
    path.resolve(path.dirname(require.resolve("@rc-component/picker")), "../package.json"),
    "utf8",
  ),
);
assert.equal(pickerPackage.version, "1.17.0");
assert.equal(require("dayjs/package.json").version, "1.11.23");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { DatePicker, ConfigProvider } = require("antd"),
  dayjs = require("dayjs");
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const effectNames = [
  "antSlideDownIn",
  "antSlideUpIn",
  "antSlideDownOut",
  "antSlideUpOut",
  "antMoveUpIn",
  "antMoveUpOut",
  "antMoveDownIn",
  "antMoveDownOut",
];

function extract(prefix, rootPrefix, iconPrefix, varPrefix, hashed, state = {}) {
  const cache = createCache(),
    key = "antgo-datepicker-source";
  const html = renderToString(
    React.createElement(
      StyleProvider,
      { cache },
      React.createElement(
        ConfigProvider,
        {
          prefixCls: rootPrefix,
          iconPrefixCls: iconPrefix,
          direction: state.direction,
          datePicker: {
            className: "provider-picker",
            style: { width: "300px", color: "rgb(30, 60, 90)" },
            styles: { root: { width: "280px" } },
          },
          theme: { hashed, cssVar: { key, prefix: varPrefix } },
        },
        React.createElement(DatePicker, {
          prefixCls: prefix,
          value: dayjs("2026-11-12"),
          className: "caller-picker",
          rootClassName: "caller-root",
          style: { width: "320px" },
          prefix: "Date",
          classNames: {
            root: "source-root",
            prefix: "source-prefix",
            input: "source-input",
            suffix: "source-suffix",
          },
          styles: { root: { width: "310px" } },
          ...state,
        }),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    structure = blocks.filter(
      ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}-css-var{`),
    );
  assert.equal(structure.length, 1, "one full public DatePicker stylesheet");
  assert.ok(structure[0][1].includes('data-rc-priority="-999"'));
  const css = structure[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  const outer = /^<div\b([^>]*)>/.exec(html)?.[1];
  assert.ok(outer);
  const classes = /class="([^"]*)"/.exec(outer)[1].split(/\s+/);
  for (const name of [
    prefix,
    `${prefix}-css-var`,
    key,
    "provider-picker",
    "caller-picker",
    "caller-root",
    "source-root",
    ...(hash ? [hash] : []),
  ])
    assert.ok(classes.includes(name), name);
  assert.ok(outer.includes("width:320px") && outer.includes("color:rgb(30, 60, 90)"));
  for (const part of ["source-prefix", "source-input", "source-suffix"])
    assert.ok(html.includes(part), part);
  assert.ok(!html.includes(`${rootPrefix}-input`), "the native input has Picker skin");
  const vars = blocks.filter(
    ([, attrs, text]) =>
      attrs.includes("data-token-hash") &&
      text.includes(`--${varPrefix}-date-picker-padding-block:`),
  );
  assert.equal(vars.length, 1);
  assert.ok(vars[0][2].startsWith(`.${key}.${prefix}-css-var{`));
  const frames = effectNames.map((name) => {
    const matches = blocks.filter(([, , text]) =>
      text.startsWith(`@keyframes ${hash ? `${hash}-` : ""}${name}{`),
    );
    assert.equal(matches.length, 1, name);
    return matches[0][2];
  });
  let component = css + frames.join("");
  if (hash) component = component.replaceAll(`${hash}-`, "__KEYFRAME_PREFIX__");
  for (const name of effectNames)
    if (!hash) component = component.replaceAll(name, `__KEYFRAME_PREFIX__${name}`);
  component = component
    .replaceAll(
      `--${rootPrefix}-date-picker-affix-color`,
      "--__ROOT_PREFIX__-date-picker-affix-color",
    )
    .replaceAll(`--${varPrefix}-`, "--ant-")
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
  // Preserve the colon in .picker-disabled:where(...) until class extraction ends.
  if (hash) component = component.replaceAll(`:where(.${hash})`, "__HASH__");
  for (const part of [
    "input",
    "suffix",
    "clear",
    "dropdown",
    "panel",
    "header",
    "body",
    "content",
    "cell",
    "cell-selected",
    "cell-disabled",
    "date-panel",
    "month-panel",
    "year-panel",
    "decade-panel",
    "quarter-panel",
    "time-panel",
    "range",
    "range-arrow",
    "multiple",
    "outlined",
    "filled",
    "borderless",
    "underlined",
    "status-error",
    "status-warning",
    "compact-item",
  ])
    assert.ok(component.includes(`__PREFIX__-${part}`), part);
  for (const name of effectNames)
    assert.ok(component.includes(`@keyframes __KEYFRAME_PREFIX__${name}{`), name);
  assert.ok(component.includes("--__ROOT_PREFIX__-date-picker-affix-color"));
  assert.ok(
    !component.includes("__ROOT_PREFIX__-input-affix-wrapper") &&
      !component.includes("__ROOT_PREFIX__-btn-primary"),
    "child components retain their own skins",
  );
  return component;
}

const component = extract("ant-picker", "ant", "anticon", "ant", true);
assert.equal(
  extract("sample-picker", "sample-root", "sample-icon", "sample-vars", true, {
    direction: "rtl",
    disabled: true,
    size: "small",
    status: "error",
    variant: "underlined",
  }),
  component,
);
assert.equal(
  extract("sample-picker", "sample-root", "sample-icon", "sample-vars", false, {
    size: "large",
    variant: "filled",
  }),
  component.replaceAll("__HASH__", ""),
);
const target = fileURLToPath(
    new URL("../../internal/schema/datepickerstyles/rules.json", import.meta.url),
  ),
  data = `${JSON.stringify({ source: "antd@6.7.4 f7d669e065e0d1a4cc0f36c9afbb37a98a699812 components/date-picker/style/index.ts public hook, shared panel/variants/multiple/compact and eight slide/move effects", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "DatePicker structural source drift");
console.log(
  `DatePicker structural CSS: ${Buffer.byteLength(component)} bytes; three real namespace/hash/variant SSR vectors and eight effects verified`,
);
