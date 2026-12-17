// Pinned Transfer renders with its actual public child components.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { Transfer, ConfigProvider } = require("antd");
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function extract(
  prefix,
  rootPrefix,
  iconPrefix,
  varPrefix,
  direction,
  hashed,
  customized = false,
  paginated = false,
) {
  const cache = createCache(),
    key = "antgo-transfer-source";
  const props = {
    prefixCls: prefix,
    dataSource: [
      { key: "a", title: "Alpha" },
      { key: "b", title: "Beta", disabled: true },
    ],
    targetKeys: ["b"],
    selectedKeys: ["a"],
    showSearch: true,
    titles: ["Source", "Target"],
    render: (item) => item.title,
    footer: () => React.createElement("span", null, "Footer"),
    classNames: { source: { section: "source-section" }, target: { section: "target-section" } },
    ...(paginated
      ? { disabled: true, oneWay: true, pagination: { pageSize: 1 }, status: "warning" }
      : {}),
    ...(customized
      ? {
          disabled: true,
          oneWay: true,
          status: "error",
          children: () => React.createElement("div", null, "Custom list"),
        }
      : {}),
  };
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
          theme: { hashed, cssVar: { key, prefix: varPrefix } },
        },
        React.createElement(Transfer, props),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    structure = blocks.filter(
      ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}{`),
    );
  assert.equal(structure.length, 1, "one complete Transfer structural block");
  assert.ok(structure[0][1].includes('data-rc-priority="-999"'));
  const css = structure[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  const root = /<div\b([^>]*)>/.exec(html)?.[1];
  assert.ok(root);
  const classes = /class="([^"]*)"/.exec(root)?.[1].split(/\s+/) ?? [];
  for (const name of [prefix, key, ...(hash ? [hash] : [])])
    assert.ok(classes.includes(name), name);
  assert.ok(
    !classes.includes(`${prefix}-css-var`),
    "Transfer passes no separate rootCls to its native hook",
  );
  assert.equal(classes.includes(`${prefix}-rtl`), direction === "rtl");
  assert.equal(classes.includes(`${prefix}-customize-list`), customized);
  assert.ok(html.includes("source-section") && html.includes("target-section"));
  const vars = blocks.filter(
    ([, attrs, text]) =>
      attrs.includes("data-token-hash") && text.includes(`--${varPrefix}-transfer-list-width:`),
  );
  assert.equal(vars.length, 1);
  assert.ok(
    vars[0][2].startsWith(`.${key}.${prefix}{`),
    "actual Transfer root is its component-variable carrier",
  );
  assert.ok(
    blocks.some(
      ([, attrs, text]) => !attrs.includes("data-token-hash") && text.includes("a:focus"),
    ),
  );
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
    "section",
    "section-with-pagination",
    "list-search",
    "list-header",
    "list-header-title",
    "list-header-dropdown",
    "list-body",
    "list-body-search-wrapper",
    "list-content",
    "list-content-item",
    "list-content-item-text",
    "list-content-item-remove",
    "list-content-item-checked",
    "list-content-item-disabled",
    "list-content-show-remove",
    "list-pagination",
    "list-body-not-found",
    "list-footer",
    "list-checkbox",
    "actions",
    "customize-list",
    "status-error",
    "status-warning",
    "rtl",
    "disabled",
  ])
    assert.ok(component.includes(`__PREFIX__-${part}`), part);
  for (const part of [
    "table-wrapper",
    "table-small",
    "table-selection-column",
    "table-pagination",
    "input",
    "pagination-options",
    "btn",
  ])
    assert.ok(component.includes(`__ROOT_PREFIX__-${part}`), part);
  assert.ok(component.includes("__ICON_PREFIX__-search"));
  assert.ok(
    component.includes(":last-child") &&
      component.includes(":hover") &&
      component.includes(":disabled"),
  );
  assert.ok(
    !component.includes("@keyframes"),
    "Transfer itself uses transitions, not child animation rules",
  );
  assert.ok(
    !component.includes("__ROOT_PREFIX__-checkbox") && !component.includes("__ROOT_PREFIX__-empty"),
    "child component rules are not copied into Transfer",
  );
  return component;
}

const component = extract("ant-transfer", "ant", "anticon", "ant", "ltr", true);
assert.equal(
  extract("sample-transfer", "sample-root", "sample-icon", "sample-vars", "rtl", true, false, true),
  component,
  "pagination/one-way/status/disabled/RTL and independent namespaces retain the same complete rules",
);
assert.equal(
  extract("ant-transfer", "ant", "anticon", "ant", "rtl", true, true),
  component,
  "custom list and error status preserve complete rules without copying child controls",
);
assert.equal(
  extract("ant-transfer", "ant", "anticon", "ant", "ltr", false),
  component.replaceAll("__HASH__", ""),
  "unhashed Transfer retains complete native structure",
);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."),
  target = path.join(root, "internal/schema/transferstyles/rules.json"),
  data = `${JSON.stringify({ source: "antd@6.7.4 f7d669e065e0d1a4cc0f36c9afbb37a98a699812 components/transfer/style/index.ts (full list/custom/status/RTL; child control styles remain separate)", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Transfer structural source drift");
console.log(
  `Transfer structural CSS: ${Buffer.byteLength(component)} bytes; four real SSR namespace/state/hash vectors verified`,
);
