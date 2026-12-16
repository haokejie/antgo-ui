// Pinned native Tree; React/cssinjs are maintainer-only source oracles.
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
assert.equal(require("@rc-component/tree/package.json").version, "1.4.0");
const { ConfigProvider, Tree } = require("antd");
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function extract(
  prefix,
  rootPrefix,
  iconPrefix,
  variablePrefix,
  direction,
  hashed,
  directory = false,
) {
  const cache = createCache(),
    key = "antgo-tree-source";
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
        React.createElement(directory ? Tree.DirectoryTree : Tree, {
          prefixCls: prefix,
          checkable: true,
          showLine: { showLeafIcon: true },
          showIcon: true,
          draggable: true,
          blockNode: true,
          height: 240,
          defaultExpandedKeys: ["parent"],
          defaultCheckedKeys: ["first"],
          defaultSelectedKeys: ["last"],
          treeData: [
            {
              key: "parent",
              title: "Parent",
              children: [
                { key: "first", title: "First" },
                { key: "last", title: "Last", disabled: true },
              ],
            },
          ],
        }),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    structure = blocks.filter(
      ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}{`),
    );
  assert.equal(
    structure.length,
    1,
    "Tree owns one structural block including Checkbox, Directory and collapse",
  );
  const css = structure[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "",
    classes = /<div\b[^>]*class="([^"]*)"/.exec(html)?.[1].split(/\s+/);
  assert.equal(Boolean(hash), hashed);
  assert.ok(classes?.includes(prefix));
  assert.ok(classes.includes(key));
  assert.equal(classes.includes(`${prefix}-css-var`), false, "Tree useStyle has no rootCls");
  assert.equal(classes.includes(`${prefix}-rtl`), direction === "rtl");
  assert.equal(classes.includes(`${prefix}-directory`), directory);
  assert.equal(hash ? classes.includes(hash) : false, hashed);
  const vars = blocks.filter(
    ([, attrs, text]) =>
      attrs.includes("data-token-hash") && text.includes(`--${variablePrefix}-tree-title-height:`),
  );
  assert.equal(vars.length, 1);
  assert.ok(vars[0][2].startsWith(`.${key}.${prefix}{`));
  assert.ok(html.includes(`class="${prefix}-list" role="tree"`));
  assert.ok(html.includes(`${prefix}-list-holder-inner`));
  assert.ok(
    html.includes(`class="${prefix}-treenode" aria-hidden="true"`),
    "native indent measurement node is retained",
  );
  assert.equal((html.match(/role="treeitem"/g) ?? []).length, 3);
  for (const icon of ["holder", "minus-square", "file"])
    assert.ok(
      html.includes(`class="${iconPrefix} ${iconPrefix}-${icon}`),
      `actual ${icon} glyph wrapper`,
    );
  const frameName = "ant-tree-node-fx-do-not-use",
    framePrefix = hash ? `${hash}-` : "",
    frames = blocks.filter(([, , text]) =>
      text.startsWith(`@keyframes ${framePrefix}${frameName}{`),
    );
  assert.equal(frames.length, 1, "Tree node drag effect has one fixed-name native keyframe");
  let component = [css, ...frames.map(([, , text]) => text)].join("");
  if (hash)
    component = component
      .replaceAll(`${hash}-`, "__KEYFRAME_PREFIX__")
      .replaceAll(`:where(.${hash})`, "__HASH__");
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
    "checkbox",
    "checkbox-checked",
    "checkbox-indeterminate",
    "checkbox-disabled",
    "treenode",
    "switcher",
    "switcher-leaf-line",
    "switcher-loading-icon",
    "node-content-wrapper",
    "iconEle",
    "title",
    "directory",
    "draggable-icon",
    "drop-indicator",
    "list-scrollbar",
    "list-holder-inner",
  ])
    assert.ok(component.includes(`__PREFIX__-${part}`), part);
  assert.ok(component.includes("--rc-virtual-list-scrollbar-bg:var(--ant-color-split)"));
  assert.ok(component.includes("__ROOT_PREFIX__-motion-collapse"));
  assert.ok(component.includes("@media (prefers-reduced-motion: reduce)"));
  assert.ok(component.includes("@media (hover: hover) and (pointer: fine)"));
  assert.ok(
    !/@media[^{}]*(min-width|max-width)/.test(component),
    "Tree has no numeric breakpoint compilation",
  );
  assert.ok(component.endsWith(`${frameName}{0%{opacity:0;}100%{opacity:1;}}`));
  return component;
}

const component = extract("ant-tree", "ant", "anticon", "ant", "ltr", true);
assert.equal(
  extract("sample-tree", "sample-root", "sample-icon", "sample-vars", "rtl", true, true),
  component,
  "Directory, RTL, independent component/root/icon/variable prefixes preserve complete native CSS",
);
assert.equal(
  extract("ant-tree", "ant", "anticon", "ant", "ltr", false),
  component.replaceAll("__HASH__", "").replaceAll("__KEYFRAME_PREFIX__", ""),
  "unhashed Tree preserves selectors and its literal native keyframe name",
);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."),
  target = path.join(root, "internal/schema/treestyles/rules.json"),
  data = `${JSON.stringify({ source: "antd@6.6.7 dc3a92dc components/tree/style/{index,directory}.ts + checkbox/style + style/motion/collapse, rc-tree@1.4.0", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Tree structural source drift");
console.log(
  `Tree structural CSS: ${Buffer.byteLength(component)} bytes; native root, Checkbox, Directory, collapse and node keyframe verified`,
);
