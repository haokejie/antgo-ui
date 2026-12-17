// Pinned Typography. React/cssinjs are maintainer-only source oracles.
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
  { ConfigProvider, Typography } = require("antd");
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function extract(prefix, rootPrefix, iconPrefix, variablePrefix, direction, hashed) {
  const cache = createCache(),
    key = "antgo-typography-source";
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
          typography: {
            className: "provider-root",
            style: { color: "#123456" },
            classNames: {
              root: "semantic-root",
              actions: "semantic-actions",
              action: "semantic-action",
              textarea: "semantic-textarea",
            },
            styles: {
              root: { marginBottom: "9px" },
              actions: { opacity: 0.9 },
              action: { padding: "1px" },
              textarea: { letterSpacing: "1px" },
            },
          },
          theme: { hashed, cssVar: { key, prefix: variablePrefix } },
        },
        React.createElement(
          Typography,
          { prefixCls: prefix },
          React.createElement(Typography.Title, { prefixCls: prefix, level: 1 }, "Heading"),
          React.createElement(
            Typography.Title,
            { prefixCls: prefix, level: 5, editable: { editing: true, autoSize: false } },
            "Edit heading",
          ),
          React.createElement(
            Typography.Paragraph,
            {
              prefixCls: prefix,
              type: "danger",
              editable: true,
              copyable: true,
              actions: { placement: "start" },
            },
            "Paragraph",
          ),
          React.createElement(
            Typography.Text,
            {
              prefixCls: prefix,
              mark: true,
              code: true,
              keyboard: true,
              italic: true,
              strong: true,
              underline: true,
              delete: true,
            },
            "Decorated",
          ),
          React.createElement(
            Typography.Link,
            { prefixCls: prefix, href: "#link", target: "_blank", disabled: true },
            "Link",
          ),
          React.createElement("pre", null, React.createElement("code", null, "Code")),
          React.createElement("ul", null, React.createElement("li", null, "List")),
          React.createElement(
            "table",
            null,
            React.createElement(
              "tbody",
              null,
              React.createElement("tr", null, React.createElement("td", null, "Cell")),
            ),
          ),
        ),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    structure = blocks.filter(
      ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}{`),
    );
  assert.equal(structure.length, 1, "Typography owns one complete structural block");
  const css = structure[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "",
    roots = [...html.matchAll(/<(article|h[1-5]|div|span|a)\b[^>]*class="([^"]*)"/g)].filter(
      ([, , classes]) => classes.split(/\s+/).includes(prefix),
    );
  assert.equal(Boolean(hash), hashed);
  assert.equal(roots.length, 6);
  assert.deepEqual(
    roots.map(([, tag]) => tag),
    ["article", "h1", "div", "div", "span", "a"],
  );
  for (const [, , classesText] of roots) {
    const classes = classesText.split(/\s+/);
    for (const name of [prefix, key, "provider-root", "semantic-root", ...(hash ? [hash] : [])])
      assert.ok(classes.includes(name), `actual typography root carries ${name}`);
    assert.equal(
      classes.includes(`${prefix}-css-var`),
      false,
      "normal and editing roots use no rootCls",
    );
    assert.equal(classes.includes(`${prefix}-rtl`), direction === "rtl");
  }
  const vars = blocks.filter(
    ([, attrs, text]) =>
      attrs.includes("data-token-hash") &&
      text.includes(`--${variablePrefix}-typography-title-margin-top:`),
  );
  assert.equal(vars.length, 1);
  assert.equal(
    vars[0][2],
    `.${key}.${prefix}{--${variablePrefix}-typography-title-margin-top:1.2em;--${variablePrefix}-typography-title-margin-bottom:0.5em;}`,
  );
  for (const name of ["actions", "action", "textarea"])
    assert.ok(html.includes(`semantic-${name}`));
  for (const name of ["enter", "edit", "copy"]) assert.ok(html.includes(`${iconPrefix}-${name}`));
  assert.ok(
    html.includes(`${rootPrefix}-input`),
    "editing uses the real globally prefixed TextArea",
  );
  assert.ok(html.includes('rel="noopener noreferrer"'), "Link adds the native blank-target rel");
  assert.ok(
    blocks.some(
      ([, attrs, text]) => !attrs.includes("data-token-hash") && text.includes("a:focus"),
    ),
    "native Shared link reset is also registered",
  );
  assert.ok(
    !css.includes("@keyframes") && !css.includes("@media"),
    "the structural block excludes the separately registered shimmer keyframe",
  );
  const animation = `${hash ? `${hash}-` : ""}antTypographyShimmer`;
  const frames = blocks.filter(([, , text]) => text.startsWith(`@keyframes ${animation}{`));
  assert.equal(frames.length, 1, "Typography owns one shimmer keyframe block");
  let component = css + frames[0][2];
  if (hash)
    component = component
      .replaceAll(`:where(.${hash})`, "__HASH__")
      .replaceAll(animation, "__KEYFRAME_PREFIX__antTypographyShimmer");
  component = component.replaceAll(
    `--${rootPrefix}-typography-shimmer-`,
    "--__ROOT_VARIABLE_PREFIX__-typography-shimmer-",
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
  for (const part of [
    "secondary",
    "success",
    "warning",
    "danger",
    "disabled",
    "shimmer",
    "link",
    "actions",
    "actions-start",
    "expand",
    "collapse",
    "edit",
    "copy",
    "edit-content",
    "edit-content-confirm",
    "copy-success",
    "copy-icon-only",
    "ellipsis-single-line",
    "ellipsis-multiple-line",
    "rtl",
  ])
    assert.ok(component.includes(`__PREFIX__-${part}`), part);
  for (const heading of [1, 2, 3, 4, 5]) {
    assert.ok(component.includes(`h${heading}`));
    assert.ok(component.includes(`--ant-font-size-heading-${heading}`));
    assert.ok(component.includes(`--ant-line-height-heading-${heading}`));
  }
  for (const text of [
    "code{",
    "kbd{",
    "mark{",
    "blockquote{",
    "table{",
    "thead>tr",
    "tbody>tr",
    "padding-block:0.2em 0.1em",
    `background-color:${require("@ant-design/colors").gold[2]}`,
    '[class~="__PREFIX__-edit-content"][class~="__PREFIX__-edit-content"] textarea{margin:0!important;font-size:inherit;line-height:inherit;font-family:inherit;font-weight:inherit;-moz-transition:none;height:1em;}',
    "pointer-events:auto",
    "text-overflow:ellipsis",
    "-webkit-line-clamp:3",
    "--ant-typography-title-margin-top",
    "--ant-typography-title-margin-bottom",
  ])
    assert.ok(component.includes(text), text);
  return component;
}
const component = extract("ant-typography", "ant", "anticon", "ant", "ltr", true);
assert.equal(
  extract("sample-type", "sample-root", "sample-icon", "sample-vars", "rtl", true),
  component,
  "four independent prefixes, RTL and real editing preserve all rules",
);
assert.equal(
  extract("ant-typography", "ant", "anticon", "ant", "ltr", false),
  component.replaceAll("__HASH__", "").replaceAll("__KEYFRAME_PREFIX__", ""),
  "unhashed Typography retains the same complete structure",
);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."),
  target = path.join(root, "internal/schema/typographystyles/rules.json"),
  data = `${JSON.stringify({ source: "antd@6.7.4 f7d669e065e0d1a4cc0f36c9afbb37a98a699812 components/typography/style/{index,mixins}.ts (complete common reset, text, title, link, rich text, editable, copy and ellipsis rules)", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Typography structural source drift");
console.log(
  `Typography structural CSS: ${Buffer.byteLength(component)} bytes; three real native prefix/hash/cssVar vectors and root/editing carriers verified`,
);
