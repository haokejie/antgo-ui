// Pinned Mentions styles use its real rc TextArea/BaseInput structure.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
for (const [name, version] of [
  ["antd", "6.7.4"],
  ["@rc-component/mentions", "1.14.1"],
  ["@rc-component/input", "1.4.2"],
  ["@rc-component/menu", "1.6.3"],
])
  assert.equal(require(`${name}/package.json`).version, version);
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { Mentions, ConfigProvider } = require("antd");
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function extract(prefix, rootPrefix, iconPrefix, varPrefix, direction, hashed, state = {}) {
  const cache = createCache(),
    key = "antgo-mentions-source";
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
          theme: { hashed, cssVar: { key, prefix: varPrefix } },
        },
        React.createElement(Mentions, {
          prefixCls: prefix,
          id: "mentions-source-textarea",
          defaultValue: "@Alpha",
          options: [{ value: "Alpha", label: "Alpha label" }],
          classNames: {
            root: "source-root",
            textarea: "source-textarea",
            popup: "source-popup",
            suffix: "source-suffix",
          },
          ...state,
        }),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    structure = blocks.filter(
      ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}{`),
    );
  assert.equal(structure.length, 1, "one complete native Mentions sheet");
  assert.ok(structure[0][1].includes('data-rc-priority="-999"'));
  const css = structure[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  const root = /^<(div|span)\b([^>]*)>/.exec(html);
  assert.ok(root);
  const classes = /class="([^"]*)"/.exec(root[2])?.[1].split(/\s+/) ?? [];
  for (const name of [prefix, key, `${prefix}-css-var`, "source-root", ...(hash ? [hash] : [])])
    assert.ok(classes.includes(name), name);
  assert.equal(
    root[1],
    state.allowClear ? "span" : "div",
    "clear uses the actual BaseInput affix root",
  );
  const textarea = /<textarea\b([^>]*)>/.exec(html);
  assert.ok(textarea?.[1].includes('id="mentions-source-textarea"'));
  const textareaClasses = /class="([^"]*)"/.exec(textarea[1])?.[1].split(/\s+/) ?? [];
  for (const name of ["rc-textarea", "source-textarea"]) assert.ok(textareaClasses.includes(name));
  if (state.allowClear) assert.ok(html.includes(`${prefix}-suffix source-suffix`));
  assert.ok(!html.includes(`${rootPrefix}-input`), "Mentions does not render an antd Input skin");
  const vars = blocks.filter(
    ([, attrs, text]) =>
      attrs.includes("data-token-hash") &&
      text.includes(`--${varPrefix}-mentions-dropdown-height:`),
  );
  assert.equal(vars.length, 1);
  assert.ok(
    vars[0][2].startsWith(`.${key}.${prefix}-css-var{`),
    "real root and portal share the Mentions CSS-var carrier",
  );
  let component = hash ? css.replaceAll(`:where(.${hash})`, "__HASH__") : css;
  for (const name of ["padding-inline", "padding-block", "control-height"])
    component = component.replaceAll(
      `--${rootPrefix}-cmp-mentions-${name}`,
      `--__ROOT_PREFIX__-cmp-mentions-${name}`,
    );
  component = component
    .replaceAll(`--${varPrefix}-`, "--ant-")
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
    "measure",
    "suffix",
    "clear-icon",
    "clear-icon-hidden",
    "has-suffix",
    "sm",
    "lg",
    "rtl",
    "disabled",
    "outlined",
    "filled",
    "borderless",
    "underlined",
    "status-error",
    "status-warning",
    "dropdown",
    "dropdown-hidden",
    "dropdown-menu",
    "dropdown-menu-item-disabled",
    "dropdown-menu-item-active",
    "dropdown-menu-item-selected",
  ])
    assert.ok(component.includes(`__PREFIX__-${part}`), part);
  for (const text of [
    ">textarea",
    "::placeholder",
    "word-wrap:break-word",
    "tab-size:inherit",
    "--__ROOT_PREFIX__-cmp-mentions-control-height",
    "__ROOT_PREFIX__-form-item-feedback-icon",
  ])
    assert.ok(component.includes(text), text);
  assert.ok(
    !component.includes("@keyframes"),
    "Mentions itself uses transitions, not child animation rules",
  );
  assert.ok(
    !component.includes("__ROOT_PREFIX__-input") && !component.includes("__ROOT_PREFIX__-menu"),
    "rc TextArea/Menu get Mentions rules, not copied antd child hooks",
  );
  return component;
}

const component = extract("ant-mentions", "ant", "anticon", "ant", "ltr", true);
assert.equal(
  extract("sample-mentions", "sample-root", "sample-icon", "sample-vars", "rtl", true, {
    allowClear: true,
    disabled: true,
    variant: "filled",
    status: "warning",
    size: "small",
  }),
  component,
);
assert.equal(
  extract("ant-mentions", "ant", "anticon", "ant", "ltr", true, {
    loading: true,
    variant: "underlined",
    status: "error",
    size: "large",
  }),
  component,
);
assert.equal(
  extract("ant-mentions", "ant", "anticon", "ant", "rtl", false, {
    allowClear: true,
    variant: "borderless",
  }),
  component.replaceAll("__HASH__", ""),
);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."),
  target = path.join(root, "internal/schema/mentionsstyles/rules.json"),
  data = `${JSON.stringify({ source: "antd@6.7.4 f7d669e065e0d1a4cc0f36c9afbb37a98a699812 components/mentions/style/index.ts (full root/textarea/measure/suffix/dropdown rc Menu; no antd Input/Menu skin)", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Mentions structural source drift");
console.log(
  `Mentions structural CSS: ${Buffer.byteLength(component)} bytes; four real SSR namespace/state/hash vectors verified`,
);
