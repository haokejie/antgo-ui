// Public Tour registers its complete stylesheet even while its first SSR is empty.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
for (const [name, version] of [
  ["antd", "6.7.4"],
  ["@rc-component/tour", "2.4.1"],
])
  assert.equal(require(`${name}/package.json`).version, version);
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { Tour, ConfigProvider } = require("antd");
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function extract(prefix, rootPrefix, iconPrefix, varPrefix, hashed) {
  const cache = createCache(),
    key = "antgo-tour-source";
  const html = renderToString(
    React.createElement(
      StyleProvider,
      { cache },
      React.createElement(
        ConfigProvider,
        {
          prefixCls: rootPrefix,
          iconPrefixCls: iconPrefix,
          theme: { hashed, cssVar: { key, prefix: varPrefix } },
        },
        React.createElement(Tour, {
          prefixCls: prefix,
          open: true,
          steps: [{ title: "Tour source", description: "Actual public Tour" }],
        }),
      ),
    ),
  );
  assert.equal(html, "", "public Tour waits for actual target resolution, including center");
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    structure = blocks.filter(
      ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}{`),
    );
  assert.equal(structure.length, 1, "one complete native Tour sheet");
  assert.ok(structure[0][1].includes('data-rc-priority="-999"'));
  const css = structure[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  const vars = blocks.filter(
    ([, attrs, text]) =>
      attrs.includes("data-token-hash") && text.includes(`--${varPrefix}-tour-close-btn-size:`),
  );
  assert.equal(vars.length, 1);
  assert.ok(vars[0][2].startsWith(`.${key}.${prefix}{`), "popup prefix is the real variable scope");
  assert.ok(!vars[0][2].includes(`${prefix}-css-var`));
  let component = hash ? css.replaceAll(`:where(.${hash})`, "__HASH__") : css;
  component = component
    .replaceAll(`--${rootPrefix}-tooltip-`, "--__ROOT_PREFIX__-tooltip-")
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
    "pure",
    "hidden",
    "panel",
    "section",
    "close",
    "cover",
    "header",
    "title",
    "description",
    "footer",
    "actions",
    "indicators",
    "indicator-active",
    "primary",
    "prev-btn",
    "next-btn",
    "mask",
    "placeholder-animated",
    "arrow",
    "placement-topLeft",
    "placement-bottomRight",
    "placement-leftBottom",
    "placement-rightTop",
  ])
    assert.ok(component.includes(`__PREFIX__-${part}`), part);
  for (const text of [
    "__ROOT_PREFIX__-btn",
    "--__ROOT_PREFIX__-tooltip-arrow-background-color",
    "--__ROOT_PREFIX__-tooltip-arrow-offset-x",
    "var(--ant-tour-arrow-polygon)",
    "var(--ant-tour-arrow-path)",
    "width:520px",
    "max-width:fit-content",
    ":focus-visible",
  ])
    assert.ok(component.includes(text), text);
  assert.ok(
    !component.includes("@keyframes"),
    "Tour uses placeholder transitions, no added motion",
  );
  assert.ok(!component.includes("__ROOT_PREFIX__-btn-primary"), "Button owns its actual skin");
  return component;
}

const component = extract("ant-tour", "ant", "anticon", "ant", true);
assert.equal(extract("sample-tour", "sample-root", "sample-icon", "sample-vars", true), component);
assert.equal(
  extract("sample-tour", "sample-root", "sample-icon", "sample-vars", false),
  component.replaceAll("__HASH__", ""),
);
const target = fileURLToPath(
    new URL("../../internal/schema/tourstyles/rules.json", import.meta.url),
  ),
  data = `${JSON.stringify({ source: "antd@6.7.4 f7d669e065e0d1a4cc0f36c9afbb37a98a699812 components/tour/style/index.ts (full panel, primary, rounded arrows and mask placeholder transitions)", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Tour structural source drift");
console.log(
  `Tour structural CSS: ${Buffer.byteLength(component)} bytes; three native SSR namespace/hash vectors verified`,
);
