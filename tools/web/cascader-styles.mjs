// Public Cascader and Panel hooks from the pinned package, without Select duplication.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
assert.equal(require("@rc-component/cascader/package.json").version, "1.26.0");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { Cascader, ConfigProvider } = require("antd"),
  escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  options = [
    { value: "a", label: "Alpha", children: [{ value: "b", label: "Beta" }] },
    { value: "c", label: "Disabled", disabled: true },
  ];

function extract({
  prefix = "ant-cascader",
  rootPrefix = "ant",
  iconPrefix = "anticon",
  variablePrefix = "ant",
  custom = false,
  panel = false,
  hashed = true,
  direction,
  multiple = false,
}) {
  const cache = createCache(),
    key = "antgo-cascader-source",
    selectPrefix = custom ? prefix : `${rootPrefix}-select`,
    html = renderToString(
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
          React.createElement(panel ? Cascader.Panel : Cascader, {
            ...(custom ? { prefixCls: prefix } : {}),
            multiple,
            options,
            className: "caller-cascader",
            rootClassName: "caller-root",
          }),
        ),
      ),
    ),
    blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    structural = blocks.filter(([, attrs]) => !attrs.includes("data-token-hash")),
    common = structural.filter(([, , css]) =>
      css.includes(`width:var(--${variablePrefix}-cascader-control-width)`),
    ),
    panels = structural.filter(([, , css]) => css.includes(`.${prefix}-panel{`));
  assert.equal(common.length, 1, "one complete Cascader structural hook");
  assert.equal(panels.length, Number(panel), "Panel has its own additional structural hook");
  const css = common[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "",
    classes = /<div\b[^>]*class="([^"]*)"/.exec(html)?.[1].split(/\s+/);
  assert.equal(Boolean(hash), hashed);
  assert.ok(classes);
  for (const name of [key, `${prefix}-css-var`, "caller-cascader", "caller-root"])
    assert.ok(classes.includes(name), name);
  assert.ok(classes.includes(panel ? `${prefix}-panel` : selectPrefix));
  if (!panel) {
    assert.ok(classes.includes(`${selectPrefix}-css-var`));
    assert.equal(classes.filter((name) => name === prefix).length, 1);
    assert.equal(
      structural.filter(([, , text]) => text.includes(`.${selectPrefix}-content{`)).length,
      1,
      "the regular selector consumes the real Select hook",
    );
  } else {
    assert.ok(
      [...html.matchAll(/class="([^"]*)"/g)].some(([, names]) =>
        names.split(/\s+/).includes(`${prefix}-menus`),
      ),
    );
    assert.equal(html.includes(`${rootPrefix}-select-content`), false);
  }
  const variables = blocks
    .filter(
      ([, attrs, text]) =>
        attrs.includes("data-token-hash") && text.startsWith(`.${key}.${prefix}-css-var{`),
    )
    .filter(([, , text]) => text.includes(`--${variablePrefix}-cascader-control-width:`));
  assert.equal(variables.length, 1, "the actual root carries Cascader variables");

  function normalize(text) {
    return (hash ? text.replaceAll(`:where(.${hash})`, "__HASH__") : text)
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
  }
  return { common: normalize(css), panel: panels.map(([, , text]) => normalize(text)).join("") };
}

const normal = extract({}),
  panel = extract({ panel: true, multiple: true });
assert.equal(panel.common, normal.common);
const component = normal.common + panel.panel;
for (const part of [
  "dropdown",
  "dropdown-rtl",
  "menu",
  "menus",
  "menu-item",
  "menu-item-active",
  "menu-item-disabled",
  "menu-item-keyword",
  "checkbox",
  "checkbox-checked",
  "checkbox-indeterminate",
  "panel",
  "panel-empty",
  "compact-item",
])
  assert.ok(component.includes(`__PREFIX__-${part}`), part);
assert.ok(!component.includes('[class~="__PREFIX__-content"]'), "Select skin is not copied");
assert.ok(!component.includes("@keyframes"));
for (const config of [
  { custom: true },
  { custom: true, panel: true, direction: "rtl", multiple: true },
  { custom: true, panel: true, multiple: false, hashed: false },
]) {
  const actual = extract({
    prefix: "sample-cascader",
    rootPrefix: "sample-root",
    iconPrefix: "sample-icon",
    variablePrefix: "sample-vars",
    ...config,
  });
  let expectedPanel = "";
  if (config.panel)
    expectedPanel = config.hashed === false ? panel.panel.replaceAll("__HASH__", "") : panel.panel;
  assert.equal(
    actual.common,
    config.hashed === false ? normal.common.replaceAll("__HASH__", "") : normal.common,
  );
  assert.equal(actual.panel, expectedPanel);
}
const target = fileURLToPath(
    new URL("../../internal/schema/cascaderstyles/rules.json", import.meta.url),
  ),
  data = `${JSON.stringify({ source: "antd@6.7.4 f7d669e065e0d1a4cc0f36c9afbb37a98a699812 components/cascader/style/{index,columns,panel}.ts; @rc-component/cascader@1.26.0", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Cascader structural source drift");
console.log(
  `Cascader structural CSS: ${Buffer.byteLength(component)} bytes; five public selector/Panel/namespace/RTL SSR vectors verified`,
);
