// Pinned native Popconfirm rendering; React is a maintainer-only source oracle.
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
// Replace only portal transport; all popup, content and button calculations stay native.
const portal = require("@rc-component/portal/lib/Portal");
const nativePortal = portal.default;
portal.default = function InlinePortal({ children }) {
  return children;
};
const { ConfigProvider, Popconfirm } = require("antd");
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function extract(prefix, rootPrefix, iconPrefix, variablePrefix, direction, hashed = true) {
  const cache = createCache();
  const key = "antgo-popconfirm-source";
  let titles = 0,
    descriptions = 0;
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
          Popconfirm,
          {
            prefixCls: prefix,
            open: true,
            title: () => {
              titles++;
              return "Confirm?";
            },
            description: () => {
              descriptions++;
              return "Description";
            },
          },
          React.createElement("button", { type: "button", className: "source-trigger" }, "Open"),
        ),
      ),
    ),
  );
  assert.equal(titles, 1);
  assert.equal(descriptions, 1);
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
  const index = blocks.findIndex(
    ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}{`),
  );
  assert.ok(index >= 0);
  const css = blocks[index][2];
  const hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  const popover = `${rootPrefix}-popover`;
  const popupClasses = [...html.matchAll(/<div\b[^>]*class="([^"]+)"/g)]
    .map(([, names]) => names.split(/\s+/))
    .find((names) => names.includes(prefix));
  assert.ok(popupClasses?.includes(popover));
  assert.ok(popupClasses.includes(key));
  assert.ok(popupClasses.includes(`${popover}-css-var`));
  assert.ok(!popupClasses.includes(`${prefix}-css-var`));
  assert.equal(hash ? popupClasses.includes(hash) : false, hashed);
  assert.equal(popupClasses.includes(`${popover}-rtl`), direction === "rtl");
  const trigger = /<button\b[^>]*class="([^"]+)"/.exec(html)?.[1].split(/\s+/);
  assert.ok(trigger.includes(`${popover}-open`));
  assert.ok(!trigger.includes(prefix) && !trigger.includes(key));
  assert.ok(html.includes(`${iconPrefix}-exclamation-circle`));
  for (const part of ["message-icon", "title", "description", "buttons"])
    assert.ok(html.includes(`${prefix}-${part}`));
  const domains = [
    ["popconfirm", prefix],
    ["popover", popover],
    ["tooltip", `${popover}-css-var`],
  ];
  for (const [domain, scope] of domains) {
    const vars = blocks.filter(
      ([, attrs, css]) =>
        attrs.includes("data-token-hash") && css.includes(`--${variablePrefix}-${domain}-`),
    );
    assert.equal(vars.length, 1, `${domain} still registers its own component variables`);
    assert.ok(vars[0][2].startsWith(`.${key}.${scope}{`));
  }
  const popoverIndex = blocks.findIndex(
    ([, attrs, css]) =>
      !attrs.includes("data-token-hash") &&
      css.startsWith(`${hash ? `:where(.${hash})` : ""}.${popover}{`),
  );
  assert.ok(popoverIndex > index, "native SSR cache records Popconfirm before Popover structure");
  assert.ok(
    !blocks[popoverIndex][2].includes(`.${popover}::before`) &&
      !blocks[popoverIndex][2].includes(`.${popover}::after`),
    "Popover resets the actual root without adding a pseudo-element reset",
  );
  assert.ok(
    !css.includes("@keyframes") && !css.includes("-arrow"),
    "arrow and motion belong to Popover",
  );
  let component = hash ? css.replaceAll(`:where(.${hash})`, "__HASH__") : css;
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
    .replace(
      new RegExp(`\\.${escapeRegExp(rootPrefix)}-([\\w-]+)`, "g"),
      (_, suffix) => `[class~="__ROOT_PREFIX__-${suffix}"]`,
    );
  assert.ok(component.includes('[class~="__PREFIX__"][class~="__ROOT_PREFIX__-popover"]'));
  assert.ok(component.includes(":only-child{font-weight:400;}"));
  return component;
}

let component;
try {
  component = extract("ant-popconfirm", "ant", "anticon", "ant", "ltr");
  assert.equal(
    extract("sample-confirm", "sample-root", "sample-icon", "sample-vars", "rtl"),
    component,
    "native RTL and independent component/root/icon/variable prefixes preserve the whole stylesheet",
  );
  assert.equal(
    extract("ant-popconfirm", "ant", "anticon", "ant", "ltr", false),
    component.replaceAll("__HASH__", ""),
    "native unhashed Popconfirm preserves the same structure",
  );
} finally {
  portal.default = nativePortal;
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const target = path.join(root, "internal/schema/popconfirmstyles/rules.json");
const data = `${JSON.stringify({ source: "antd@6.6.7 components/popconfirm/style", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Popconfirm structural source drift");
console.log(
  `Popconfirm structural CSS: ${Buffer.byteLength(component)} bytes, native Popover carriers and source verified`,
);
