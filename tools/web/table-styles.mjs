// The complete pinned public Table hook; child controls keep their own resources.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
const rc = JSON.parse(
  await readFile(
    path.resolve(path.dirname(require.resolve("@rc-component/table")), "../package.json"),
    "utf8",
  ),
);
assert.equal(rc.version, "1.12.1");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { Table, ConfigProvider } = require("antd");
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function extract(prefix, rootPrefix, iconPrefix, varPrefix, hashed, state = {}) {
  const cache = createCache(),
    key = "antgo-table-source",
    { direction, ...props } = state;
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
          table: { className: "provider-table", style: { color: "rgb(30, 60, 90)" } },
          theme: { hashed, cssVar: { key, prefix: varPrefix } },
        },
        React.createElement(Table, {
          prefixCls: prefix,
          className: "caller-table",
          rootClassName: "caller-root",
          style: { width: "640px" },
          columns: [
            {
              title: "Name",
              dataIndex: "name",
              key: "name",
              sorter: (a, b) => a.name.localeCompare(b.name),
            },
            {
              title: "State",
              dataIndex: "enabled",
              key: "enabled",
              filters: [
                { text: "Enabled", value: true },
                { text: "Disabled", value: false },
              ],
              onFilter: (value, record) => record.enabled === value,
              render: (value) => String(value),
            },
          ],
          dataSource: [
            { key: "a", name: "Alpha", enabled: true },
            { key: "b", name: "Beta", enabled: false },
          ],
          pagination: { pageSize: 1, showSizeChanger: false },
          rowSelection: { selectedRowKeys: ["a"] },
          title: () => "Title",
          footer: () => "Footer",
          locale: { emptyText: "Nothing" },
          ...props,
        }),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    structural = blocks.filter(
      ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}-wrapper{`),
    );
  assert.equal(structural.length, 1, "one full public Table structural block");
  assert.ok(structural[0][1].includes('data-rc-priority="-999"'));
  const css = structural[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  const outer = /^<div\b([^>]*)>/.exec(html)?.[1];
  assert.ok(outer);
  const classes = /class="([^"]*)"/.exec(outer)[1].split(/\s+/);
  for (const name of [
    key,
    `${prefix}-css-var`,
    `${prefix}-wrapper`,
    "provider-table",
    "caller-table",
    "caller-root",
    ...(hash ? [hash] : []),
  ])
    assert.ok(classes.includes(name), name);
  assert.ok(outer.includes("width:640px") && outer.includes("color:rgb(30, 60, 90)"));
  const inner = [...html.matchAll(/<div\b[^>]*class="([^"]*)"/g)]
    .map((match) => match[1].split(/\s+/))
    .find((items) => items.includes(prefix));
  assert.ok(inner);
  for (const name of [key, `${prefix}-css-var`, ...(hash ? [hash] : [])])
    assert.ok(inner.includes(name), `inner table ${name}`);
  assert.ok(html.includes(`${rootPrefix}-spin-container`), "real Spin wrapper");
  if (props.dataSource?.length === 0) assert.ok(html.includes("Nothing"));
  else if (!props.virtual) {
    assert.ok(html.includes("<table") && html.includes("<thead") && html.includes("<tbody"));
    assert.ok(
      html.includes(`${rootPrefix}-checkbox`) && html.includes(`${rootPrefix}-pagination`),
      "real child controls",
    );
  }
  const variable = blocks.filter(
    ([, attrs, text]) =>
      attrs.includes("data-token-hash") && text.includes(`--${varPrefix}-table-header-bg:`),
  );
  assert.equal(variable.length, 1);
  assert.ok(variable[0][2].startsWith(`.${key}.${prefix}-css-var{`));
  let component = hash ? css.replaceAll(`:where(.${hash})`, "__HASH__") : css;
  component = component
    .replaceAll(
      `--${rootPrefix}-table-nested-border-top`,
      "--__ROOT_PREFIX__-table-nested-border-top",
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
  for (const part of [
    "wrapper",
    "thead",
    "tbody",
    "cell",
    "title",
    "footer",
    "pagination",
    "column-sorter",
    "filter-trigger",
    "filter-dropdown",
    "selection-column",
    "row-selected",
    "row-expand-icon",
    "summary",
    "cell-fix-start",
    "sticky-holder",
    "cell-ellipsis",
    "medium",
    "small",
    "wrapper-rtl",
    "tbody-virtual",
  ])
    assert.ok(component.includes(`__PREFIX__-${part}`), part);
  assert.ok(component.includes("var(--ant-table-selection-column-width)"));
  assert.ok(component.includes("var(--ant-table-expand-icon-scale)"));
  assert.ok(!component.includes("@keyframes"), "Spin and child controls own their motions");
  assert.ok(
    !component.includes("__ROOT_PREFIX__-checkbox-inner{") &&
      !component.includes("__ROOT_PREFIX__-pagination-item{"),
    "child controls own their skins",
  );
  return component;
}

const component = extract("ant-table", "ant", "anticon", "ant", true);
function same(actual, expected, label) {
  if (actual === expected) return;
  let index = 0;
  while (index < Math.min(actual.length, expected.length) && actual[index] === expected[index])
    index++;
  assert.fail(
    `${label} structural mismatch at ${index}: ${JSON.stringify(actual.slice(Math.max(0, index - 70), index + 120))} != ${JSON.stringify(expected.slice(Math.max(0, index - 70), index + 120))}`,
  );
}
same(
  extract("sample-table", "sample-root", "sample-icon", "sample-vars", true, {
    direction: "rtl",
    size: "small",
    bordered: true,
    scroll: { x: 720, y: 240 },
    sticky: true,
  }),
  component,
  "namespace/RTL/size",
);
same(
  extract("sample-table", "sample-root", "sample-icon", "sample-vars", false, { dataSource: [] }),
  component.replaceAll("__HASH__", ""),
  "unhashed/empty",
);
same(
  extract("sample-table", "sample-root", "sample-icon", "sample-vars", true, {
    virtual: true,
    scroll: { x: 720, y: 240 },
  }),
  component,
  "virtual",
);
const target = fileURLToPath(
    new URL("../../internal/schema/tablestyles/rules.json", import.meta.url),
  ),
  data = `${JSON.stringify({ source: "antd@6.7.4 f7d669e065e0d1a4cc0f36c9afbb37a98a699812 components/table/style/index.ts + all fifteen imported style generators", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Table structural source drift");
console.log(
  `Table structural CSS: ${Buffer.byteLength(component)} bytes; four real public namespace/hash/RTL/empty/virtual SSR vectors verified`,
);
