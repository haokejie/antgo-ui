// Pinned Masonry. React/cssinjs are maintainer-only source oracles.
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
  { ConfigProvider, Masonry } = require("antd");
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function extract(prefix, rootPrefix, iconPrefix, variablePrefix, direction, hashed) {
  const cache = createCache(),
    key = "antgo-masonry-source";
  let renders = 0;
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
        React.createElement(Masonry, {
          prefixCls: prefix,
          columns: { xs: 1, md: 3 },
          gutter: [12, 16],
          items: [
            { key: "first", data: 1, height: 32, children: "First" },
            { key: "second", data: 2, height: 48 },
          ],
          itemRender: () => {
            renders++;
            return React.createElement("a", { href: "#item" }, "Second");
          },
        }),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    structure = blocks.filter(
      ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}{`),
    );
  assert.equal(structure.length, 1, "Masonry owns one complete structural block");
  const css = structure[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "",
    classes = /^<div class="([^"]*)" style="height:0"><\/div>$/.exec(html)?.[1].split(/\s+/);
  assert.ok(classes, "native SSR renders an empty height-zero root even with known item heights");
  assert.equal(renders, 0, "native SSR does not invoke itemRender");
  assert.equal(Boolean(hash), hashed);
  for (const name of [prefix, key, ...(hash ? [hash] : [])])
    assert.ok(classes.includes(name), `native root carries ${name}`);
  assert.equal(classes.includes(`${prefix}-css-var`), false, "rootCls is not an actual root class");
  assert.equal(classes.includes(`${prefix}-rtl`), direction === "rtl");
  assert.ok(css.includes(`.${prefix}-css-var{`), "common reset still uses the absent rootCls");
  assert.ok(
    blocks.some(
      ([, attrs, text]) => !attrs.includes("data-token-hash") && text.includes("a:focus"),
    ),
    "Masonry also registers the native global Shared link reset",
  );
  assert.ok(!css.includes("@keyframes"), "Masonry fade is a transition, with no owned keyframes");
  assert.ok(!css.includes("@media"), "responsive columns and gutter are runtime layout inputs");
  assert.ok(
    !css.includes(`--${rootPrefix}-masonry-item-width`),
    "private item width is inline, not a public token",
  );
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
    "css-var",
    "rtl",
    "item",
    "item-fade",
    "item-fade-appear",
    "item-fade-appear-active",
    "item-fade-leave",
    "item-fade-leave-active",
  ])
    assert.ok(component.includes(`__PREFIX__-${part}`), part);
  for (const declaration of [
    "transition:opacity var(--ant-motion-duration-slow) var(--ant-motion-ease-out);opacity:0;",
    "transition:opacity var(--ant-motion-duration-fast) var(--ant-motion-ease-out);opacity:1;",
    "transition:left var(--ant-motion-duration-slow) var(--ant-motion-ease-out),right var(--ant-motion-duration-slow) var(--ant-motion-ease-out),top var(--ant-motion-duration-slow) var(--ant-motion-ease-out);",
  ])
    assert.ok(component.includes(declaration), declaration);
  return component;
}

const component = extract("ant-masonry", "ant", "anticon", "ant", "ltr", true);
assert.equal(
  extract("sample-masonry", "sample-root", "sample-icon", "sample-vars", "rtl", true),
  component,
  "four independent namespaces and RTL preserve all native rules",
);
assert.equal(
  extract("ant-masonry", "ant", "anticon", "ant", "ltr", false),
  component.replaceAll("__HASH__", ""),
  "unhashed CSS preserves the same complete stylesheet",
);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."),
  target = path.join(root, "internal/schema/masonrystyles/rules.json"),
  data = `${JSON.stringify({ source: "antd@6.7.4 f7d669e065e0d1a4cc0f36c9afbb37a98a699812 components/masonry/style/index.ts (complete common reset and Masonry transition rules)", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Masonry structural source drift");
console.log(
  `Masonry structural CSS: ${Buffer.byteLength(component)} bytes; three native namespace/hash vectors, empty SSR and transition sources verified`,
);
