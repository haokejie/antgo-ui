// Pinned native Dropdown rendering; React is a maintainer-only source oracle.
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
// SSR has no portal destination. Change only transport; Dropdown, Trigger,
// Popup, Menu, CSSMotion and every class/style calculation remain native.
const portal = require("@rc-component/portal/lib/Portal");
const nativePortal = portal.default;
portal.default = function InlinePortal({ children }) {
  return children;
};
const { ConfigProvider, Dropdown } = require("antd");
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const frameNames = [
  "antSlideUpIn",
  "antSlideDownIn",
  "antSlideUpOut",
  "antSlideDownOut",
  "antSlideLeftIn",
  "antSlideRightIn",
  "antSlideLeftOut",
  "antSlideRightOut",
  "antMoveUpIn",
  "antMoveUpOut",
  "antMoveDownIn",
  "antMoveDownOut",
  "antZoomBigIn",
  "antZoomBigOut",
];

function extract(prefix, rootPrefix, iconPrefix, variablePrefix, direction, hashed = true) {
  const cache = createCache();
  const key = "antgo-dropdown-source";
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
          Dropdown,
          {
            prefixCls: prefix,
            open: true,
            arrow: true,
            menu: {
              defaultOpenKeys: ["sub"],
              forceSubMenuRender: true,
              items: [
                { key: "one", label: "One" },
                { key: "sub", label: "Submenu", children: [{ key: "child", label: "Child" }] },
              ],
            },
          },
          React.createElement("button", { type: "button", className: "source-trigger" }, "Open"),
        ),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
  const structure = blocks.filter(
    ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}{`),
  );
  assert.equal(structure.length, 1, "Dropdown owns one complete popup and menu structural block");
  const hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(structure[0][2])?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  const nodes = [...html.matchAll(/<(button|div|ul)\b([^>]*)>/g)].map(([, tag, attrs]) => ({
    tag,
    classes: /\bclass="([^"]*)"/.exec(attrs)?.[1].split(/\s+/) ?? [],
  }));
  const trigger = nodes.find(({ classes }) => classes.includes("source-trigger"));
  const popup = nodes.find(({ tag, classes }) => tag === "div" && classes.includes(prefix));
  const menu = nodes.find(({ tag, classes }) => tag === "ul" && classes.includes(`${prefix}-menu`));
  const submenu = nodes.find(({ classes }) => classes.includes(`${prefix}-menu-submenu-popup`));
  assert.ok(trigger && popup && menu, "the actual native Dropdown renders trigger, popup and Menu");
  assert.ok(submenu, "the real nested Menu renders its own popup portal");
  for (const node of [popup, menu, submenu]) {
    assert.ok(node.classes.includes(key));
    assert.ok(node.classes.includes(`${prefix}-css-var`));
    assert.equal(hash ? node.classes.includes(hash) : false, hashed);
  }
  for (const name of [hash, key, `${prefix}-css-var`].filter(Boolean))
    assert.ok(
      !trigger.classes.includes(name),
      `popup style class ${name} stays off the plain trigger`,
    );
  assert.ok(menu.classes.includes(`${prefix}-menu-css-var`));
  assert.ok(html.includes(`aria-label="${direction === "rtl" ? "left" : "right"}"`));
  assert.ok(
    popup.classes.includes(
      `${prefix}-placement-${direction === "rtl" ? "bottomRight" : "bottomLeft"}`,
    ),
  );
  const framePrefix = hash ? `${hash}-` : "";
  const frames = blocks.filter(([, , css]) =>
    frameNames.some((name) => css.startsWith(`@keyframes ${framePrefix}${name}{`)),
  );
  assert.deepEqual(
    frames.map(([, , css]) => /^@keyframes [^{]*?(ant(?:Slide|Move|Zoom)\w+)\{/.exec(css)[1]),
    frameNames,
    "Dropdown owns both directions of four slides, two moves and zoom-big",
  );
  let component = [structure[0][2], ...frames.map(([, , css]) => css)].join("");
  if (hash)
    component = component
      .replaceAll(`${hash}-`, "__KEYFRAME_PREFIX__")
      .replaceAll(`:where(.${hash})`, "__HASH__");
  component = component
    .replaceAll(`--${rootPrefix}-tooltip-arrow-offset-`, "--__ROOT_PREFIX__-tooltip-arrow-offset-")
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
  for (const name of ["arrow", "menu", "menu-submenu", "menu-item-danger", "menu-item-disabled"])
    assert.ok(component.includes(`__PREFIX__-${name}`), `Dropdown includes ${name} styling`);
  assert.ok(component.includes("clip-path:var(--ant-dropdown-arrow-polygon)"));
  assert.ok(component.includes("clip-path:var(--ant-dropdown-arrow-path)"));
  assert.ok(component.includes("--__ROOT_PREFIX__-tooltip-arrow-offset-x"));
  return component;
}

let component;
try {
  component = extract("ant-dropdown", "ant", "anticon", "ant", "ltr");
  assert.equal(
    extract("sample-dropdown", "sample-root", "sample-icon", "sample-vars", "rtl"),
    component,
    "native RTL and independent component/root/icon/variable prefixes retain the same stylesheet",
  );
  assert.equal(
    extract("ant-dropdown", "ant", "anticon", "ant", "ltr", false),
    component.replaceAll("__HASH__", "").replaceAll("__KEYFRAME_PREFIX__", ""),
    "native unhashed styles preserve the same structure and motion names",
  );
} finally {
  portal.default = nativePortal;
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const target = path.join(root, "internal/schema/dropdownstyles/rules.json");
const data = `${JSON.stringify({ source: "antd@6.7.4 components/dropdown/style", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Dropdown structural source drift");
console.log(
  `Dropdown structural CSS: ${Buffer.byteLength(component)} bytes, native DOM and source verified`,
);
