// Extract the pinned TreeSelect hook; the input keeps the existing Select hook.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
assert.equal(require("@rc-component/tree-select/package.json").version, "1.16.1");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { TreeSelect, ConfigProvider } = require("antd"),
  treeData = [{ value: "root", title: "Root", children: [{ value: "a", title: "Alpha" }] }],
  frameName = "ant-tree-node-fx-do-not-use";

function classes(text) {
  return text.replace(/\.([a-zA-Z_][\w-]*)/g, (_, name) => `[class~="${name}"]`);
}

function normalized(css, hash, variablePrefix) {
  let result = css;
  if (hash)
    result = result
      .replaceAll(`${hash}-`, "__KEYFRAME_PREFIX__")
      .replaceAll(`:where(.${hash})`, "__HASH__");
  return classes(result.replaceAll(`--${variablePrefix}-`, "--ant-"));
}

function markPrefix(css, prefix, marker) {
  return css
    .replaceAll(`[class~="${prefix}`, `[class~="${marker}`)
    .replaceAll(`[class^="${prefix}`, `[class^="${marker}`)
    .replaceAll(`[class*=" ${prefix}`, `[class*=" ${marker}`);
}

function extract({
  rootPrefix = "ant",
  iconPrefix = "anticon",
  variablePrefix = "ant",
  localPrefix,
  direction = "ltr",
  hashed = true,
  multiple = false,
}) {
  const cache = createCache(),
    key = "antgo-treeselect-source",
    selectPrefix = localPrefix ?? `${rootPrefix}-select`,
    prefix = localPrefix ?? `${rootPrefix}-tree-select`,
    treePrefix = localPrefix ?? `${rootPrefix}-select-tree`,
    html = renderToString(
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
          React.createElement(TreeSelect, {
            ...(localPrefix ? { prefixCls: localPrefix } : {}),
            multiple,
            treeCheckable: multiple,
            treeData,
            className: "caller-tree-select",
            rootClassName: "caller-root",
          }),
        ),
      ),
    ),
    blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    structural = blocks.filter(([, attrs]) => !attrs.includes("data-token-hash")),
    own = structural.filter(([, , css]) =>
      css.includes(`var(--${variablePrefix}-tree-select-title-height)`),
    );
  assert.equal(own.length, 1, "TreeSelect registers its complete hook once");
  const css = own[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "",
    rootClasses = /<div\b[^>]*class="([^"]*)"/.exec(html)?.[1].split(/\s+/);
  assert.equal(Boolean(hash), hashed);
  assert.ok(rootClasses);
  for (const name of [
    selectPrefix,
    key,
    `${selectPrefix}-css-var`,
    `${prefix}-css-var`,
    "caller-tree-select",
    "caller-root",
  ])
    assert.ok(rootClasses.includes(name), name);
  assert.equal(rootClasses.includes(prefix), !localPrefix || prefix === selectPrefix);
  assert.equal(
    rootClasses.filter((name) => name === `${prefix}-css-var`).length,
    localPrefix ? 2 : 1,
    "equal carrier classes do not merge the two token domains",
  );
  for (const [domain, carrier] of [
    ["select", selectPrefix],
    ["tree-select", prefix],
  ]) {
    const variables = blocks.filter(
      ([, attrs, text]) =>
        attrs.includes("data-token-hash") &&
        text.startsWith(`.${key}.${carrier}-css-var{`) &&
        text.includes(`--${variablePrefix}-${domain}-`),
    );
    assert.equal(variables.length, 1, `one original ${domain} variable domain`);
  }
  assert.equal(
    structural.filter(([, , text]) => text.includes(`.${selectPrefix}-content{`)).length,
    1,
    "TreeSelect consumes the real Select structural hook",
  );
  const frames = structural.filter(([, , text]) =>
    text.startsWith(`@keyframes ${hash ? `${hash}-` : ""}${frameName}{`),
  );
  assert.equal(frames.length, 1, "the shared Tree node keyframe is retained");
  return {
    prefix,
    treePrefix,
    rootPrefix,
    iconPrefix,
    hashed,
    component: normalized(css + frames[0][2], hash, variablePrefix),
  };
}

const normal = extract({});
let component = normal.component;
for (const [prefix, marker] of [
  [normal.prefix, "__PREFIX__"],
  [normal.treePrefix, "__TREE_PREFIX__"],
  [normal.iconPrefix, "__ICON_PREFIX__"],
  [normal.rootPrefix, "__ROOT_PREFIX__"],
])
  component = markPrefix(component, prefix, marker);
for (const part of [
  "treenode",
  "switcher",
  "title",
  "node-content-wrapper",
  "checkbox",
  "checkbox-checked",
  "checkbox-indeterminate",
  "switcher-leaf-line",
  "list-holder-inner",
])
  assert.ok(component.includes(`__TREE_PREFIX__-${part}`), part);
assert.ok(component.includes("__PREFIX__-dropdown-rtl"));
assert.ok(component.includes("__PREFIX__-css-var"));
assert.ok(component.includes("--ant-tree-select-title-height"));
assert.ok(!component.includes('[class~="__PREFIX__-content"]'), "the Select skin is not copied");
assert.ok(!component.includes("-directory"), "the shared tree hook disables Directory styles");
assert.ok(!component.includes("-motion-collapse"), "TreeSelect treeMotion is null");
assert.ok(component.endsWith(`${frameName}{0%{opacity:0;}100%{opacity:1;}}`));
for (const vector of [
  {
    rootPrefix: "sample-root",
    iconPrefix: "sample-icon",
    variablePrefix: "sample-vars",
    multiple: true,
  },
  {
    rootPrefix: "sample-root",
    iconPrefix: "sample-icon",
    variablePrefix: "sample-vars",
    localPrefix: "sample-local",
    multiple: true,
  },
  { direction: "rtl", multiple: true },
  { hashed: false },
]) {
  const actual = extract(vector);
  let expected = component
    .replaceAll("__TREE_PREFIX__", actual.treePrefix)
    .replaceAll("__PREFIX__", actual.prefix)
    .replaceAll("__ICON_PREFIX__", actual.iconPrefix)
    .replaceAll("__ROOT_PREFIX__", actual.rootPrefix);
  if (!actual.hashed)
    expected = expected.replaceAll("__HASH__", "").replaceAll("__KEYFRAME_PREFIX__", "");
  assert.equal(
    actual.component,
    expected,
    "the complete pinned hook retains each native namespace",
  );
}
const target = fileURLToPath(
    new URL("../../internal/schema/treeselectstyles/rules.json", import.meta.url),
  ),
  data = `${JSON.stringify({ source: "antd@6.6.7 dc3a92dcf2fd4d707418c2288901ecc86f26f647 components/tree-select/style/index.ts; shared tree genTreeStyle(enableDirectory=false), Checkbox and Tree node keyframe; @rc-component/tree-select@1.16.1", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "TreeSelect structural source drift");
console.log(
  `TreeSelect structural CSS: ${Buffer.byteLength(component)} bytes; five public namespace/RTL/unhashed SSR vectors verified`,
);
