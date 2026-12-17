// Pinned deprecated List. React/cssinjs are maintainer-only source oracles.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCache, extractStyle, StyleProvider } from "@ant-design/cssinjs";
import React from "react";
import { renderToString } from "react-dom/server";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
const { ConfigProvider, List } = require("antd");
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function extract(
  prefix,
  rootPrefix,
  iconPrefix,
  variablePrefix,
  direction,
  hashed,
  grid = false,
  empty = false,
) {
  const cache = createCache(),
    key = "antgo-list-source";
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
        React.createElement(List, {
          prefixCls: prefix,
          bordered: true,
          size: grid ? "small" : "large",
          itemLayout: grid ? "horizontal" : "vertical",
          header: 0,
          footer: "Footer",
          locale: { emptyText: "Nothing" },
          ...(grid
            ? { grid: { gutter: [8, 12], column: 3, xs: 1, md: 2 } }
            : { pagination: { pageSize: 2, showSizeChanger: false } }),
          dataSource: empty ? [] : ["First", "Second"],
          renderItem: (title) =>
            React.createElement(
              List.Item,
              {
                prefixCls: prefix,
                extra: "Extra",
                actions: [React.createElement("a", { key: "edit", href: "#edit" }, "Edit"), "More"],
              },
              React.createElement(List.Item.Meta, {
                prefixCls: prefix,
                title,
                description: "Description",
                avatar: "Avatar",
              }),
              "Body",
            ),
        }),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    structure = blocks.filter(
      ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}{`),
    );
  assert.equal(structure.length, 1, "deprecated List owns one complete structural block");
  const css = structure[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "",
    classes = /<div\b[^>]*class="([^"]*)"/.exec(html)?.[1].split(/\s+/);
  assert.equal(Boolean(hash), hashed);
  for (const name of [prefix, key, ...(hash ? [hash] : [])])
    assert.ok(classes?.includes(name), `native root carries ${name}`);
  assert.equal(classes.includes(`${prefix}-css-var`), false, "List useStyle has no rootCls");
  assert.equal(classes.includes(`${prefix}-rtl`), direction === "rtl");
  const vars = blocks.filter(
    ([, attrs, text]) =>
      attrs.includes("data-token-hash") && text.includes(`--${variablePrefix}-list-content-width:`),
  );
  assert.equal(vars.length, 1);
  assert.ok(vars[0][2].startsWith(`.${key}.${prefix}, .${key}.${prefix}-container{`));
  assert.ok(html.includes(`<div class="${prefix}-header">0</div>`));
  assert.ok(
    html.includes(`${rootPrefix}-spin-container`),
    "List uses real Spin even when not spinning",
  );
  if (empty) assert.ok(html.includes(`<div class="${prefix}-empty-text">Nothing</div>`));
  else {
    const container = new RegExp(
      `<${grid ? "div" : "ul"}[^>]*class="([^"]*\\b${escapeRegExp(prefix)}-container\\b[^"]*)"`,
    ).exec(html);
    assert.ok(container);
    assert.ok(container[1].split(/\s+/).includes(key));
    assert.equal(
      (
        html.match(
          new RegExp(`<${grid ? "div" : "li"} class="${escapeRegExp(prefix)}-item[ "]`, "g"),
        ) ?? []
      ).length,
      2,
    );
    if (grid) {
      assert.ok(html.includes(`${rootPrefix}-row`));
      assert.ok(html.includes(`${rootPrefix}-col`));
    } else {
      assert.ok(html.includes(`${prefix}-item-main`));
      assert.ok(html.includes(`${prefix}-item-extra`));
      assert.ok(html.includes(`${rootPrefix}-pagination`));
    }
  }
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
    "item",
    "items",
    "item-main",
    "item-extra",
    "item-meta",
    "item-meta-title",
    "item-meta-description",
    "item-meta-avatar",
    "item-action",
    "item-action-split",
    "item-no-flex",
    "header",
    "footer",
    "pagination",
    "grid",
    "vertical",
    "bordered",
    "split",
    "loading",
    "empty-text",
  ])
    assert.ok(component.includes(`__PREFIX__-${part}`), part);
  assert.ok(component.includes("__ROOT_PREFIX__-spin-container"));
  assert.ok(component.includes("__ROOT_PREFIX__-pagination-options"));
  assert.ok(component.includes("--rc-virtual-list-scrollbar-bg:var(--ant-color-split)"));
  assert.ok(component.includes("@media screen and (max-width:768px)"));
  assert.ok(component.includes("@media screen and (max-width: 576px)"));
  assert.ok(!component.includes("@keyframes"), "List owns no keyframe; Spin owns its own motion");
  return component;
}

const component = extract("ant-list", "ant", "anticon", "ant", "ltr", true);
assert.equal(
  extract("sample-list", "sample-root", "sample-icon", "sample-vars", "rtl", true, true),
  component,
  "grid, RTL and four independent namespaces preserve the complete native stylesheet",
);
assert.equal(
  extract("ant-list", "ant", "anticon", "ant", "ltr", false, false, true),
  component.replaceAll("__HASH__", ""),
  "unhashed empty List preserves the same full structure",
);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."),
  target = path.join(root, "internal/schema/liststyles/rules.json"),
  data = `${JSON.stringify({ source: "antd@6.7.4 f7d669e0 components/list/style/index.ts (deprecated List, not Listy)", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "List structural source drift");
console.log(
  `Deprecated List structural CSS: ${Buffer.byteLength(component)} bytes; real Spin/Grid/Pagination, dual variable carriers and namespaces verified`,
);
