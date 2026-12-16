// Pinned native Breadcrumb rendering; React is a maintainer-only source oracle.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCache, extractStyle, StyleProvider } from "@ant-design/cssinjs";
import { Breadcrumb, ConfigProvider } from "antd";
import React from "react";
import { renderToString } from "react-dom/server";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function extract(prefix, rootPrefix, iconPrefix, variablePrefix, direction, hashed = true) {
  const cache = createCache();
  const key = "antgo-breadcrumb-source";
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
        React.createElement(Breadcrumb, {
          prefixCls: prefix,
          items: [
            { title: "Home", href: "/home" },
            { title: "Versions", menu: { items: [{ key: "one", label: "One" }] } },
            { title: "Current" },
          ],
        }),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
  const structure = blocks.filter(
    ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}{`),
  );
  assert.equal(structure.length, 1, "the pinned Breadcrumb structural block must be unique");
  const native = structure[0][2];
  const hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(native)?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  const classes = /<nav\b[^>]*class="([^"]+)"/.exec(html)?.[1].split(/\s+/);
  assert.ok(classes?.includes(prefix));
  assert.ok(classes.includes(key));
  assert.equal(hash ? classes.includes(hash) : false, hashed);
  assert.ok(
    !classes.includes(`${prefix}-css-var`),
    "native useStyle scopes directly to the nav prefix",
  );
  const variables = blocks.filter(
    ([, attrs, css]) =>
      attrs.includes("data-token-hash") && css.includes(`--${variablePrefix}-breadcrumb-`),
  );
  assert.equal(variables.length, 1);
  assert.ok(variables[0][2].startsWith(`.${key}.${prefix}{`));
  assert.ok(html.includes(`${rootPrefix}-breadcrumb-separator`));
  assert.ok(html.includes(`${iconPrefix}-down`));
  assert.ok(html.includes(`${prefix}-overlay-link`));
  assert.ok(html.includes(`${rootPrefix}-dropdown-trigger`));
  assert.equal(classes.includes(`${prefix}-rtl`), direction === "rtl");
  // Separator resolves its own global prefix, even with a local Breadcrumb prefix.
  if (prefix !== `${rootPrefix}-breadcrumb`)
    assert.ok(!html.includes(`class="${prefix}-separator"`));
  let component = hash ? native.replaceAll(`:where(.${hash})`, "__HASH__") : native;
  component = component
    .replaceAll(`--${variablePrefix}-`, "--ant-")
    .replace(
      new RegExp(`\\.${escapeRegExp(prefix)}([\\w-]*)`, "g"),
      (_, suffix) => `[class~="__PREFIX__${suffix}"]`,
    )
    .replace(
      new RegExp(`\\.${escapeRegExp(iconPrefix)}([\\w-]*)`, "g"),
      (_, suffix) => `[class~="__ICON_PREFIX__${suffix}"]`,
    )
    .replace(new RegExp(`(\\[class[\\^*]=" ?)${escapeRegExp(prefix)}`, "g"), "$1__PREFIX__");
  assert.ok(!component.includes("@keyframes"), "Breadcrumb registers no own animation");
  assert.ok(component.includes('[class~="__PREFIX__-item"]:last-child'));
  assert.ok(component.includes('[class~="__PREFIX__-link"] >svg'));
  assert.ok(component.includes("margin-block-end:0.2em"));
  assert.ok(component.includes('[class~="__PREFIX__-rtl"]{direction:rtl;}'));
  return component;
}

const component = extract("ant-breadcrumb", "ant", "anticon", "ant", "ltr");
assert.equal(
  extract("sample-crumb", "sample-root", "sample-icon", "sample-vars", "rtl"),
  component,
  "independent component/root/icon/variable prefixes and RTL preserve the native stylesheet",
);
assert.equal(
  extract("ant-breadcrumb", "ant", "anticon", "ant", "ltr", false),
  component.replaceAll("__HASH__", ""),
  "unhashed Breadcrumb retains the same complete structure",
);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const target = path.join(root, "internal/schema/breadcrumbstyles/rules.json");
const data = `${JSON.stringify({ source: "antd@6.6.7 components/breadcrumb/style", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Breadcrumb structural source drift");
console.log(
  `Breadcrumb structural CSS: ${Buffer.byteLength(component)} bytes, native DOM and source verified`,
);
