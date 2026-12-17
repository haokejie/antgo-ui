// The public Calendar hook includes the original shared genPanelStyle authority.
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
  { Calendar, ConfigProvider } = require("antd"),
  dayjs = require("dayjs");
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function extract(prefix, rootPrefix, iconPrefix, varPrefix, hashed, state = {}) {
  const cache = createCache(),
    key = "antgo-calendar-source";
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
          calendar: { className: "provider-calendar", style: { color: "rgb(30, 60, 90)" } },
          theme: { hashed, cssVar: { key, prefix: varPrefix } },
        },
        React.createElement(Calendar, {
          prefixCls: prefix,
          value: dayjs("2026-11-12"),
          className: "caller-calendar",
          rootClassName: "caller-root",
          style: { width: "480px" },
          classNames: Object.fromEntries(
            ["root", "header", "body", "content", "item", "itemContent"].map((part) => [
              part,
              `source-${part}`,
            ]),
          ),
          ...state,
        }),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    structure = blocks.filter(
      ([, attrs, css]) =>
        !attrs.includes("data-token-hash") && css.includes(`.${prefix}-calendar{`),
    );
  assert.equal(structure.length, 1, "one full Calendar stylesheet with shared PickerPanel");
  assert.ok(structure[0][1].includes('data-rc-priority="-999"'));
  const css = structure[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  const outer = /^<div\b([^>]*)>/.exec(html)?.[1];
  assert.ok(outer);
  const classes = /class="([^"]*)"/.exec(outer)[1].split(/\s+/);
  for (const name of [
    `${prefix}-calendar`,
    key,
    "provider-calendar",
    "caller-calendar",
    "caller-root",
    "source-root",
    ...(hash ? [hash] : []),
  ])
    assert.ok(classes.includes(name), name);
  assert.ok(!classes.includes(`${prefix}-calendar-css-var`));
  assert.ok(outer.includes("width:480px") && outer.includes("color:rgb(30, 60, 90)"));
  assert.ok(html.includes(`${prefix}-panel`) && html.includes('tabindex="0"'));
  assert.ok(
    html.includes(`${rootPrefix}-select`) && html.includes(`${rootPrefix}-radio-group`),
    "real header controls",
  );
  for (const part of [
    "source-header",
    "source-body",
    "source-content",
    "source-item",
    "source-itemContent",
  ])
    assert.ok(html.includes(part), part);
  const vars = blocks.filter(
    ([, attrs, text]) =>
      attrs.includes("data-token-hash") && text.includes(`--${varPrefix}-calendar-full-bg:`),
  );
  assert.equal(vars.length, 1);
  assert.ok(vars[0][2].startsWith(`.${key}.${prefix}-calendar{`));
  let component = hash ? css.replaceAll(`:where(.${hash})`, "__HASH__") : css;
  component = component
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
  for (const part of [
    "calendar",
    "calendar-full",
    "calendar-mini",
    "calendar-rtl",
    "calendar-header",
    "calendar-year-select",
    "calendar-month-select",
    "calendar-mode-switch",
    "calendar-date-content",
    "calendar-date-today",
    "panel",
    "date-panel",
    "month-panel",
    "cell-selected",
    "cell-disabled",
    "cell-in-range",
    "cell-week",
    "time-panel",
  ])
    assert.ok(component.includes(`__PREFIX__-${part}`), part);
  for (const text of [
    "@media only screen and (max-width:",
    "var(--ant-calendar-mini-content-height)",
    "var(--ant-calendar-cell-height)",
    "width:100%",
    "overflow-y:auto",
  ])
    assert.ok(component.includes(text), text);
  assert.ok(
    !component.includes("__ROOT_PREFIX__-select-selector") &&
      !component.includes("__ROOT_PREFIX__-radio-button-wrapper"),
    "child controls own their skins",
  );
  assert.ok(
    !component.includes("@keyframes"),
    "Calendar has transitions, no independent keyframes",
  );
  return component;
}

const component = extract("ant-picker", "ant", "anticon", "ant", true);
assert.equal(
  extract("sample-picker", "sample-root", "sample-icon", "sample-vars", true, {
    fullscreen: false,
    showWeek: true,
    direction: "rtl",
  }),
  component,
);
assert.equal(
  extract("sample-picker", "sample-root", "sample-icon", "sample-vars", false, { mode: "year" }),
  component.replaceAll("__HASH__", ""),
);
const target = fileURLToPath(
    new URL("../../internal/schema/calendarstyles/rules.json", import.meta.url),
  ),
  data = `${JSON.stringify({ source: "antd@6.7.4 f7d669e065e0d1a4cc0f36c9afbb37a98a699812 components/calendar/style/index.ts + shared date-picker/style/panel.ts genPanelStyle", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Calendar structural source drift");
console.log(
  `Calendar structural CSS: ${Buffer.byteLength(component)} bytes; three real namespace/hash/full/mini/year SSR vectors verified`,
);
