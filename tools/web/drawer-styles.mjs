// Pinned native Drawer rendering; React is a maintainer-only source oracle.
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
assert.equal(require("@rc-component/drawer/package.json").version, "1.4.4");
// Change only SSR portal transport; Drawer, RcDrawer and CSSMotion stay native.
const portal = require("@rc-component/portal/lib/Portal");
const nativePortal = portal.default;
portal.default = function InlinePortal({ children }) {
  return children;
};
const { ConfigProvider, Drawer } = require("antd");
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function extract(
  prefix,
  rootPrefix,
  iconPrefix,
  variablePrefix,
  direction,
  hashed,
  placement,
  mask = true,
  loading = false,
) {
  const cache = createCache();
  const key = "antgo-drawer-source";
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
        React.createElement(
          Drawer,
          {
            prefixCls: prefix,
            open: false,
            forceRender: true,
            getContainer: false,
            placement,
            mask,
            resizable: true,
            loading,
            title: "Title",
            extra: "Extra",
            footer: "Footer",
          },
          React.createElement("p", { className: "source-business" }, "Body"),
        ),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
  const structure = blocks.filter(
    ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}{`),
  );
  assert.equal(structure.length, 1, "Drawer owns one complete structural block");
  const css = structure[0][2];
  const hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  const classes = /<div\b[^>]*class="([^"]*)"/.exec(html)?.[1].split(/\s+/);
  assert.ok(classes?.includes(prefix));
  assert.ok(classes.includes(`${prefix}-${placement}`));
  assert.ok(classes.includes(`${prefix}-inline`));
  assert.ok(classes.includes(key));
  assert.ok(!classes.includes(`${prefix}-css-var`));
  assert.equal(classes.includes(`${prefix}-rtl`), direction === "rtl");
  assert.equal(classes.includes("no-mask"), !mask);
  assert.equal(hash ? classes.includes(hash) : false, hashed);
  for (const part of [
    "content-wrapper",
    "section",
    "header",
    "header-title",
    "title",
    "extra",
    "close",
    "body",
    "footer",
    `resizable-dragger-${placement}`,
  ])
    assert.ok(html.includes(`${prefix}-${part}`), `native Drawer renders ${part}`);
  assert.ok(html.includes('role="dialog"') && html.includes('aria-modal="true"'));
  assert.ok(html.includes(`${iconPrefix}-close`) && html.includes('data-icon="close"'));
  if (loading)
    assert.ok(html.includes(`${rootPrefix}-skeleton`), "loading uses the real Skeleton component");
  else assert.ok(html.includes('<p class="source-business">Body</p>'));
  const variables = blocks.filter(
    ([, attrs, text]) =>
      attrs.includes("data-token-hash") && text.includes(`--${variablePrefix}-drawer-`),
  );
  assert.equal(variables.length, 1);
  assert.ok(
    variables[0][2].startsWith(`.${key}.${prefix}{`),
    "variables belong to the actual Drawer root",
  );
  assert.ok(!css.includes("@keyframes"), "Drawer mask and panel use CSS transitions");
  assert.ok(!css.includes("@media"), "the pinned Drawer structural source has no media branch");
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
  const roots = [...component.matchAll(/__HASH__\[class~="__PREFIX__"\]\{([^}]*)\}/g)].map(
    (m) => m[1],
  );
  assert.equal(roots.length, hashed ? 2 : 0);
  if (hashed) {
    assert.equal(
      roots[0],
      "font-family:var(--ant-font-family);font-size:var(--ant-font-size);box-sizing:border-box;",
    );
    assert.ok(
      !/(?:^|;)(?:margin|padding|line-height|list-style):/.test(roots[1]),
      "Drawer does not apply resetComponent to its root or arbitrary business descendants",
    );
  }
  assert.ok(
    component.includes('[class^="__PREFIX__"]') && component.includes('[class*=" __PREFIX__"]'),
    "common reset covers only component-prefixed descendants",
  );
  assert.ok(component.includes('[class~="__PREFIX__-mask-blur"]{backdrop-filter:blur(4px);}'));
  assert.ok(component.includes("max-width:100vw;transition:all var(--ant-motion-duration-slow);"));
  for (const direction of ["left", "right", "top", "bottom"]) {
    for (const stage of ["enter", "appear", "leave"]) {
      assert.ok(component.includes(`__PREFIX__-panel-motion-${direction}-${stage}`));
      assert.ok(component.includes(`__PREFIX__-mask-motion-${stage}`));
    }
    assert.ok(component.includes(`__PREFIX__-resizable-dragger-${direction}`));
  }
  for (const transform of [
    "translateX(-100%)",
    "translateX(100%)",
    "translateY(-100%)",
    "translateY(100%)",
  ])
    assert.ok(component.includes(transform));
  assert.ok(component.includes("opacity:0.7;") && component.includes("opacity:0;"));
  return component;
}

let component;
try {
  component = extract("ant-drawer", "ant", "anticon", "ant", "ltr", true, "right");
  for (const placement of ["left", "right", "top", "bottom"])
    assert.equal(
      extract("sample-drawer", "sample-root", "sample-icon", "sample-vars", "rtl", true, placement),
      component,
      `native ${placement} RTL with independent namespaces preserves the complete stylesheet`,
    );
  assert.equal(
    extract("ant-drawer", "ant", "anticon", "ant", "ltr", false, "bottom", false),
    component.replaceAll("__HASH__", ""),
    "unhashed and no-mask retain the complete stylesheet",
  );
  assert.equal(
    extract("ant-drawer", "ant", "anticon", "ant", "ltr", true, "right", true, true),
    component,
    "loading retains Drawer structure and separately registers Skeleton",
  );
} finally {
  portal.default = nativePortal;
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const target = path.join(root, "internal/schema/drawerstyles/rules.json");
const data = `${JSON.stringify({ source: "antd@6.7.4 components/drawer/style (f7d669e0), @rc-component/drawer@1.4.4", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Drawer structural source drift");
console.log(
  `Drawer structural CSS: ${Buffer.byteLength(component)} bytes, native placements, reset, resize, motion and namespaces verified`,
);
