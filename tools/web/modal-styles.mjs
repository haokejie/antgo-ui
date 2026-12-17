// Pinned native Modal and ConfirmDialog. Only the SSR portal transport changes.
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
assert.equal(require("@rc-component/dialog/package.json").version, "1.10.0");
const portal = require("@rc-component/portal/lib/Portal"),
  nativePortal = portal.default;
portal.default = function InlinePortal({ children }) {
  return children;
};
const { Modal, ConfigProvider } = require("antd");
const ConfirmDialog = require("antd/lib/modal/ConfirmDialog").default;
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const frameNames = ["antFadeIn", "antFadeOut", "antZoomIn", "antZoomOut"];

function extract(
  prefix,
  rootPrefix,
  iconPrefix,
  variablePrefix,
  direction,
  hashed = true,
  confirm = false,
  loading = false,
  token = {},
) {
  const cache = createCache(),
    key = "antgo-modal-source";
  const props = {
    prefixCls: prefix,
    open: true,
    title: "Title",
    mask: { blur: true },
    loading,
    width: { xs: 320, md: "50vw" },
  };
  if (confirm)
    Object.assign(props, {
      rootPrefixCls: rootPrefix,
      iconPrefixCls: iconPrefix,
      direction,
      type: "confirm",
      content: React.createElement("a", { href: "#business" }, "Body"),
    });
  else props.children = React.createElement("a", { href: "#business" }, "Body");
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
          theme: { hashed, cssVar: { key, prefix: variablePrefix }, token },
        },
        React.createElement(confirm ? ConfirmDialog : Modal, props),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
  const main = blocks.filter(
    ([, attrs, css]) =>
      !attrs.includes("data-token-hash") &&
      css.includes(`.${prefix}-root`) &&
      css.includes(`.${prefix}-container`) &&
      css.includes(`.${prefix}-mask`),
  );
  assert.equal(main.length, 1, "one full native Modal structural block");
  assert.ok(main[0][1].includes('data-rc-priority="-999"'));
  const css = main[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  const elements = [...html.matchAll(/<(div|button)\b([^>]*)>/g)].map(([, tag, attrs]) => ({
    tag,
    attrs,
    classes: (/\bclass="([^"]*)"/.exec(attrs)?.[1] ?? "").split(/\s+/),
  }));
  const outer = elements.find((node) => node.classes.includes(`${prefix}-root`));
  const dialog = elements.find((node) => node.classes.includes(prefix));
  assert.ok(outer && dialog);
  for (const name of [key, `${prefix}-css-var`, ...(hash ? [hash] : [])]) {
    assert.ok(outer.classes.includes(name), `Modal root carries ${name}`);
    if (name !== hash) assert.ok(!dialog.classes.includes(name), `dialog does not carry ${name}`);
  }
  assert.equal(hash ? dialog.classes.includes(hash) : false, hashed);
  assert.ok(
    dialog.attrs.includes('role="dialog"') &&
      dialog.attrs.includes('aria-modal="true"') &&
      dialog.attrs.includes('tabindex="-1"'),
  );
  assert.ok(
    dialog.attrs.includes(`--${prefix}-xs-width:320px`) &&
      dialog.attrs.includes(`--${prefix}-md-width:50vw`),
  );
  assert.equal(
    elements.some((node) => node.classes.includes(`${prefix}-wrap-rtl`)),
    direction === "rtl",
  );
  assert.ok(elements.some((node) => node.classes.includes(`${prefix}-mask-blur`)));
  const vars = blocks.filter(
    ([, attrs, css]) =>
      attrs.includes("data-token-hash") &&
      css.includes(`--${variablePrefix}-modal-title-font-size:`),
  );
  assert.equal(vars.length, 1);
  assert.ok(
    vars[0][2].startsWith(`.${key}.${prefix}-css-var{`),
    "Modal variables belong to rootCls, not the inner dialog",
  );
  assert.ok(
    !vars[0][2].includes(`--${variablePrefix}-modal-mask:`),
    "native boolean token does not become a CSS variable",
  );
  const confirms = blocks.filter(([, attrs]) => attrs.includes('data-rc-priority="-1000"'));
  assert.equal(
    confirms.length,
    confirm && !loading ? 1 : 0,
    "ordinary and loading Modal do not register the confirm substyle",
  );
  if (confirm && !loading) {
    assert.ok(blocks.indexOf(confirms[0]) < blocks.indexOf(main[0]));
    assert.ok(dialog.classes.includes(`${prefix}-confirm`));
    assert.ok(html.includes(`${iconPrefix}-exclamation-circle`));
    assert.ok(html.includes(`${prefix}-confirm-content`));
  } else if (!loading) assert.ok(html.includes(`${iconPrefix}-close`));
  if (loading) {
    assert.ok(html.includes(`${rootPrefix}-skeleton`));
    assert.ok(!html.includes('href="#business"'));
  }
  const frames = blocks.filter(([, , css]) =>
    frameNames.some((name) => css.startsWith(`@keyframes ${hash ? `${hash}-` : ""}${name}{`)),
  );
  assert.deepEqual(
    frames.map(([, , css]) => /^@keyframes [^{]*?(ant(?:Fade|Zoom)\w+)\{/.exec(css)[1]),
    frameNames,
    "all native fade/zoom keyframes",
  );
  const normalize = (source, isConfirm = false) => {
    let result = hash
      ? source
          .replaceAll(`${hash}-`, "__KEYFRAME_PREFIX__")
          .replaceAll(`:where(.${hash})`, "__HASH__")
      : source;
    if (isConfirm)
      result = result.replaceAll(
        `.${rootPrefix}-modal-header`,
        '[class~="__ROOT_PREFIX__-modal-header"]',
      );
    for (const point of ["xs", "sm", "md", "lg", "xl", "xxl", "xxxl"])
      result = result.replaceAll(
        `--${prefix}-${point}-width`,
        `--__COMPONENT_PREFIX__-${point}-width`,
      );
    result = result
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
    return result;
  };
  const component = normalize([css, ...frames.map(([, , css]) => css)].join(""));
  assert.ok(
    component.includes(
      '[class~="__PREFIX__-css-var"]{font-family:var(--ant-font-family);font-size:var(--ant-font-size);box-sizing:border-box;}',
    ),
  );
  assert.ok(
    component.includes('[class^="__PREFIX__"]') && component.includes('[class*=" __PREFIX__"]'),
  );
  assert.ok(component.includes('[class~="__PREFIX__-mask-blur"]{backdrop-filter:blur(4px);}'));
  for (const name of ["zoom", "fade"])
    for (const phase of ["enter", "appear", "leave"])
      assert.ok(component.includes(`__ROOT_PREFIX__-${name}-${phase}`));
  assert.ok(
    component.includes("--__COMPONENT_PREFIX__-sm-width:var(--__COMPONENT_PREFIX__-xs-width)"),
  );
  assert.ok(component.includes("animation-timing-function:var(--ant-motion-ease-in-out-circ)"));
  return { component, confirm: confirms.length ? normalize(confirms[0][2], true) : "" };
}
let source;
try {
  source = extract("ant-modal", "ant", "anticon", "ant", "ltr", true, true);
  assert.equal(extract("ant-modal", "ant", "anticon", "ant", "ltr").component, source.component);
  const customPrefix = extract(
    "sample-modal",
    "sample-root",
    "sample-icon",
    "sample-vars",
    "rtl",
    true,
    true,
  );
  for (const name of ["component", "confirm"]) {
    const a = customPrefix[name],
      b = source[name];
    let n = 0;
    while (n < Math.min(a.length, b.length) && a[n] === b[n]) n++;
    assert.equal(
      a === b,
      true,
      `${name} prefix diff at ${n}: ${a.slice(n - 50, n + 150)} vs ${b.slice(n - 50, n + 150)}`,
    );
  }
  const unhashed = extract("ant-modal", "ant", "anticon", "ant", "ltr", false, true);
  const withoutHash = (value) =>
    value.replaceAll("__HASH__", "").replaceAll("__KEYFRAME_PREFIX__", "");
  assert.equal(unhashed.component, withoutHash(source.component));
  assert.equal(unhashed.confirm, withoutHash(source.confirm));
  assert.equal(
    extract("ant-modal", "ant", "anticon", "ant", "ltr", true, true, true).component,
    source.component,
  );
  assert.equal(
    extract("ant-modal", "ant", "anticon", "ant", "ltr", true, false, false, { wireframe: true })
      .component,
    source.component,
    "wireframe changes token defaults, not structural source",
  );
  const custom = extract("ant-modal", "ant", "anticon", "ant", "ltr", true, false, false, {
    screenSMMax: 743,
    screenSM: 602,
    screenSMMin: 602,
    screenMD: 811,
    screenMDMin: 811,
    screenLG: 1033,
    screenLGMin: 1033,
    screenXL: 1311,
    screenXLMin: 1311,
    screenXXL: 1703,
    screenXXLMin: 1703,
    screenXXXL: 2117,
    screenXXXLMin: 2117,
  }).component;
  const media = (value) =>
    [...value.matchAll(/@media \((?:min|max)-width: ([^)]+)\)/g)].map((match) => match[0]);
  assert.notDeepEqual(
    media(custom),
    media(source.component),
    "native cssVar mode recompiles custom media",
  );
  assert.equal(
    custom.replace(/@media \((?:min|max)-width: [^)]+\)/g, "@media (__WIDTH__)"),
    source.component.replace(/@media \((?:min|max)-width: [^)]+\)/g, "@media (__WIDTH__)"),
  );
  console.log(
    `Modal native media: ${JSON.stringify(media(source.component))}; custom: ${JSON.stringify(media(custom))}`,
  );
} finally {
  portal.default = nativePortal;
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."),
  target = path.join(root, "internal/schema/modalstyles/rules.json");
const data = `${JSON.stringify(
  { source: "antd@6.7.4 f7d669e0 components/modal/style/{index,confirm}", ...source },
  null,
  2,
)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Modal structural source drift");
console.log(
  `Modal structural CSS: ${Buffer.byteLength(source.component)} bytes; confirm: ${Buffer.byteLength(source.confirm)} bytes; complete native source/DOM verified`,
);
