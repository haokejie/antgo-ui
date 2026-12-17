// Complete public Ant Listy hook; virtualization retains its own shared runtime.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
const rc = JSON.parse(
  await readFile(
    path.resolve(path.dirname(require.resolve("@rc-component/listy")), "../package.json"),
    "utf8",
  ),
);
assert.equal(rc.version, "1.5.0");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { Listy, ConfigProvider } = require("antd");
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const items = [
  { id: "a", name: "Alpha", group: "A" },
  { id: "b", name: "Beta", group: "B" },
  { id: "c", name: "Another", group: "A" },
];

function extract(prefix, rootPrefix, iconPrefix, variablePrefix, hashed, props = {}, direction) {
  const cache = createCache(),
    key = "antgo-listy-source";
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
          listy: {
            className: "provider-listy",
            classNames: {
              root: "provider-root",
              item: "provider-item",
              groupHeader: "provider-group",
            },
          },
          theme: { hashed, cssVar: { key, prefix: variablePrefix } },
        },
        React.createElement(Listy, {
          prefixCls: prefix,
          rootClassName: "caller-root",
          className: "caller-listy",
          items,
          rowKey: "id",
          itemRender: (item) => item.name,
          ...props,
        }),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    structural = blocks.filter(
      ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}-item{`),
    );
  assert.equal(structural.length, 1, "one complete Listy structural block");
  assert.ok(structural[0][1].includes('data-rc-priority="-999"'));
  const css = structural[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  const classes = /<div\b[^>]*class="([^"]*)"/.exec(html)?.[1].split(/\s+/);
  assert.ok(classes);
  for (const name of [
    prefix,
    key,
    `${prefix}-css-var`,
    "provider-listy",
    "provider-root",
    "caller-root",
    "caller-listy",
    ...(hash ? [hash] : []),
  ])
    assert.ok(classes.includes(name), name);
  if (direction === "rtl") assert.ok(classes.includes(`${prefix}-rtl`));
  const variables = blocks.filter(
    ([, attrs, text]) =>
      attrs.includes("data-token-hash") && text.startsWith(`.${key}.${prefix}-css-var{`),
  );
  assert.equal(variables.length, 1);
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
    "item",
    "group-header",
    "group-header-sticky",
    "group-header-fixed",
    "group-header-holder",
    "group-section",
    "scrollbar",
    "hoverable",
    "rtl",
  ])
    assert.ok(component.includes(`__PREFIX__-${part}`), part);
  assert.ok(
    component.includes("--rc-virtual-list-scrollbar-bg:var(--ant-color-split)"),
    "Listy scrollbar must follow colorSplit",
  );
  assert.ok(
    component.includes("var(--ant-listy-item-padding-block)") &&
      component.includes("var(--ant-listy-item-padding-inline)"),
  );
  assert.ok(!component.includes("@keyframes"));
  return component;
}

const component = extract("ant-listy", "ant", "anticon", "ant", true);
function same(actual, expected, label) {
  if (actual === expected) return;
  let index = 0;
  while (index < Math.min(actual.length, expected.length) && actual[index] === expected[index])
    index++;
  assert.fail(
    `${label}: structural mismatch at ${index}: ${JSON.stringify(actual.slice(Math.max(0, index - 50), index + 110))} != ${JSON.stringify(expected.slice(Math.max(0, index - 50), index + 110))}`,
  );
}
same(
  extract(
    "sample-listy",
    "sample-root",
    "sample-icon",
    "sample-vars",
    true,
    { height: 160, group: { key: (item) => item.group, title: (key) => key }, sticky: true },
    "hoverable",
    "rtl",
  ),
  component,
  "group/RTL/namespace",
);
same(
  extract("sample-listy", "sample-root", "sample-icon", "sample-vars", true, {
    height: 160,
    virtual: true,
    group: { key: (item) => item.group, title: (key) => key },
    sticky: true,
  }),
  component,
  "virtual/sticky",
);
same(
  extract("sample-listy", "sample-root", "sample-icon", "sample-vars", false, { items: [] }),
  component.replaceAll("__HASH__", ""),
  "unhashed/empty",
);
const target = fileURLToPath(
    new URL("../../internal/schema/listystyles/rules.json", import.meta.url),
  ),
  data = `${JSON.stringify({ source: "antd@6.7.4 f7d669e065e0d1a4cc0f36c9afbb37a98a699812 components/listy/style/index.ts; @rc-component/listy@1.5.0", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Listy structural source drift");
console.log(
  `Listy structural CSS: ${Buffer.byteLength(component)} bytes; four real public raw/group/virtual/namespace SSR vectors verified`,
);
