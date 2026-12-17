// Pinned native InputNumber. React/cssinjs are maintainer-only source oracles.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCache, extractStyle, StyleProvider } from "@ant-design/cssinjs";
import { ConfigProvider, InputNumber } from "antd";
import React from "react";
import { renderToString } from "react-dom/server";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
assert.equal(require("@rc-component/input-number/package.json").version, "1.8.1");
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function extract(
  prefix,
  rootPrefix,
  iconPrefix,
  variablePrefix,
  direction,
  hashed = true,
  props = {},
) {
  const cache = createCache(),
    key = "antgo-inputnumber-source";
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
        React.createElement(InputNumber, {
          prefixCls: prefix,
          defaultValue: 12,
          prefix: "P",
          suffix: "S",
          ...props,
        }),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
  const structure = blocks.filter(
    ([, attrs, css]) =>
      !attrs.includes("data-token-hash") &&
      css.includes(`.${prefix}{`) &&
      css.includes(`.${prefix}-mode-spinner`),
  );
  assert.equal(structure.length, 1, "InputNumber owns one complete structural block");
  const css = structure[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  const elements = [...html.matchAll(/<(div|input|span)\b([^>]*)>/g)].map(([, tag, attrs]) => ({
    tag,
    attrs,
    classes: (/class="([^"]*)"/.exec(attrs)?.[1] ?? "").split(/\s+/),
  }));
  const root = elements.find((node) => node.classes.includes(prefix)),
    input = elements.find((node) => node.classes.includes(`${prefix}-input`));
  assert.ok(root && input);
  assert.equal(root.tag, "div");
  assert.equal(input.tag, "input");
  assert.ok(input.attrs.includes('role="spinbutton"'));
  for (const name of [key, `${prefix}-css-var`, ...(hash ? [hash] : [])])
    assert.ok(root.classes.includes(name), `actual native root carries ${name}`);
  assert.equal(root.classes.includes(`${prefix}-rtl`), direction === "rtl");
  const mode = props.mode ?? "input";
  assert.ok(root.classes.includes(`${prefix}-mode-${mode}`));
  assert.ok(
    !root.classes.includes(`${prefix}-affix-wrapper`),
    "prefix/suffix do not add an affix root",
  );
  if (props.controls !== false && !props.disabled && !props.readOnly) {
    for (const name of mode === "spinner" ? ["plus", "minus"] : ["up", "down"])
      assert.ok(html.includes(`class="${iconPrefix} ${iconPrefix}-${name}"`));
  }
  const vars = blocks.filter(
    ([, attrs, css]) =>
      attrs.includes("data-token-hash") &&
      css.includes(`--${variablePrefix}-input-number-control-width:`),
  );
  assert.equal(vars.length, 1);
  assert.ok(vars[0][2].startsWith(`.${key}.${prefix}-css-var{`));
  let component = hash ? css.replaceAll(`:where(.${hash})`, "__HASH__") : css;
  for (const name of ["input-padding-block", "input-padding-inline"])
    component = component.replaceAll(
      `--${rootPrefix}-input-number-${name}`,
      `--__ROOT_PREFIX__-input-number-${name}`,
    );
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
  assert.ok(
    component.startsWith('__HASH__[class~="__PREFIX__-css-var"]{box-sizing:border-box;}') ||
      (!hashed && component.startsWith('[class~="__PREFIX__-css-var"]{box-sizing:border-box;}')),
    "resetFont:false preserves box-sizing without a common font reset",
  );
  for (const variant of ["outlined", "filled", "underlined", "borderless"])
    assert.ok(component.includes(`__PREFIX__-${variant}`));
  for (const part of [
    "input",
    "prefix",
    "suffix",
    "actions",
    "action-up",
    "action-down",
    "mode-spinner",
    "mode-input",
    "compact-item",
    "status-error",
    "status-warning",
    "disabled",
    "readonly",
    "out-of-range",
  ])
    assert.ok(component.includes(`__PREFIX__-${part}`), part);
  assert.ok(component.includes("--__ROOT_PREFIX__-input-number-input-padding-block"));
  assert.ok(component.includes("--__ROOT_PREFIX__-input-number-input-padding-inline"));
  assert.ok(
    component.includes("::-webkit-inner-spin-button") &&
      component.includes("::-webkit-outer-spin-button"),
  );
  assert.ok(component.includes(':has([class~="__ROOT_PREFIX__-select"])'));
  assert.ok(
    !component.includes("@keyframes") && !component.includes("@media"),
    "InputNumber owns transitions, no keyframes or numeric media branches",
  );
  return component;
}
const component = extract("ant-input-number", "ant", "anticon", "ant", "ltr");
assert.equal(
  extract("sample-number", "sample-root", "sample-icon", "sample-vars", "rtl", true, {
    mode: "spinner",
    variant: "filled",
    status: "error",
    size: "large",
  }),
  component,
  "independent component/root/icon/variable prefixes, spinner and RTL preserve whole stylesheet",
);
assert.equal(
  extract("ant-input-number", "ant", "anticon", "ant", "ltr", false, {
    controls: false,
    readOnly: true,
    prefix: null,
    suffix: false,
    variant: "borderless",
    size: "small",
  }),
  component.replaceAll("__HASH__", ""),
);
assert.equal(
  extract("ant-input-number", "ant", "anticon", "ant", "rtl", true, {
    disabled: true,
    variant: "underlined",
    status: "warning",
  }),
  component,
);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."),
  target = path.join(root, "internal/schema/inputnumberstyles/rules.json");
const data = `${JSON.stringify({ source: "antd@6.7.4 f7d669e0 components/input-number/style + input/variants + style/compact-item, rc-input-number@1.8.1", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "InputNumber structural source drift");
console.log(
  `InputNumber structural CSS: ${Buffer.byteLength(component)} bytes; native carriers, both modes, all variants and four namespaces verified`,
);
