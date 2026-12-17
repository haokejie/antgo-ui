// Pinned native Shared genLinkStyle; React is a maintainer-only source oracle.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCache, extractStyle, StyleProvider } from "@ant-design/cssinjs";
import { Breadcrumb, ConfigProvider } from "antd";
import React from "react";
import { renderToString } from "react-dom/server";
import { compile } from "stylis";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
const states = [
  "",
  ":hover",
  ":active",
  [":active", ":hover"],
  ":focus",
  ":focus-visible",
  "[disabled]",
];

function extract(variablePrefix = "ant", hashed = true, token = {}) {
  const cache = createCache();
  renderToString(
    React.createElement(
      StyleProvider,
      { cache },
      React.createElement(
        ConfigProvider,
        {
          prefixCls: "source-root",
          iconPrefixCls: "source-icon",
          theme: {
            hashed,
            token,
            cssVar: { key: "antgo-shared-link-source", prefix: variablePrefix },
          },
        },
        React.createElement(Breadcrumb, {
          prefixCls: "source-crumb",
          items: [{ title: "Home", href: "/home" }],
        }),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
  const shared = blocks.filter(
    ([, attrs, css]) => !attrs.includes("data-token-hash") && /^a(?::where\(|\{)/.test(css),
  );
  assert.equal(shared.length, 1, "the native Shared registration must be unique");
  const css = shared[0][2];
  const hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  const scope = hash ? `:where(.${hash})` : "";
  const links = compile(css).filter(
    (rule) =>
      rule.type === "rule" &&
      rule.props.every(
        (selector) => selector.startsWith(`a${scope}`) || selector.startsWith(`${scope} a`),
      ),
  );
  assert.equal(links.length, 14, "all seven native anchor states have self and ancestor scopes");
  for (const [index, rule] of links.entries()) {
    const base = index < 7 ? `a${scope}` : scope ? `${scope} a` : "a";
    const suffixes = states[index % 7];
    assert.deepEqual(
      rule.props,
      (Array.isArray(suffixes) ? suffixes : [suffixes]).map((state) => base + state),
    );
  }
  const raw = links
    .map(
      (rule) =>
        `${rule.value}{${rule.children
          .map((entry) => {
            assert.equal(entry.type, "decl");
            return entry.value;
          })
          .join("")}}`,
    )
    .join("");
  assert.ok(
    css.startsWith(raw),
    "AST extraction preserves the complete native link declarations byte-for-byte",
  );
  const component = (hash ? raw.replaceAll(`:where(.${hash})`, "__HASH__") : raw).replaceAll(
    `--${variablePrefix}-`,
    "--ant-",
  );
  assert.ok(
    !/source-crumb|source-icon|__PREFIX__/.test(component),
    "Shared links retain their global scope",
  );
  return { component, blocks };
}

const { component } = extract();
const custom = extract("custom-vars", true, {
  colorLink: "#123456",
  colorLinkHover: "#234567",
  colorLinkActive: "#345678",
  linkDecoration: "underline",
  linkHoverDecoration: "overline",
  linkFocusDecoration: "line-through",
  lineWidthFocus: 7,
  motionDurationSlow: "0.25s",
});
assert.equal(custom.component, component, "all link states remain driven by dynamic global tokens");
const variables = custom.blocks
  .filter(([, attrs]) => attrs.includes("data-token-hash"))
  .map(([, , css]) => css)
  .join("");
for (const declaration of [
  "color-link:#123456",
  "link-decoration:underline",
  "link-hover-decoration:overline",
  "link-focus-decoration:line-through",
  "line-width-focus:7px",
  "motion-duration-slow:0.25s",
])
  assert.ok(variables.includes(`--custom-vars-${declaration};`));
const normalize = (source) =>
  compile(source).map((rule) => ({
    selectors: rule.props.map((selector) => selector.trim()),
    declarations: rule.children.map((entry) => entry.value),
  }));
assert.deepEqual(
  normalize(extract("ant", false).component),
  normalize(component.replaceAll("__HASH__", "")),
  "unhashed Shared links preserve the same ordered selectors and declarations",
);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const target = path.join(root, "internal/schema/sharedlinkstyles/rules.json");
const data = `${JSON.stringify({ source: "antd@6.7.4 style/genLinkStyle; theme/util/genStyleUtils Shared", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else assert.equal(await readFile(target, "utf8"), data, "Shared link structural source drift");
console.log(
  `Shared link CSS: ${Buffer.byteLength(component)} bytes, 7 native states × 2 scopes verified`,
);
