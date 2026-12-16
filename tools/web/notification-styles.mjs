// Pinned Notification style hook; this tool never invents active SSR notices.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
assert.equal(require("@rc-component/notification/package.json").version, "2.1.1");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { ConfigProvider, notification } = require("antd"),
  useNativeStyle = require("antd/lib/notification/style").default;
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const privateVariables = [
  "icon-font-size",
  "title-font-size",
  "title-line-height",
  "color-success-bg",
  "color-error-bg",
  "color-info-bg",
  "color-warning-bg",
];

function Source({ prefix }) {
  // The actual Wrapper uses this exact native hook and rootCls. The native
  // notification holder has no list until client effects and an open call.
  useNativeStyle(prefix, `${prefix}-css-var`);
  const [, holder] = notification.useNotification({ prefixCls: prefix });
  return holder;
}

function extract(prefix, rootPrefix, iconPrefix, varPrefix, direction, hashed) {
  const cache = createCache(),
    key = "antgo-notification-source";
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
        React.createElement(Source, { prefix }),
      ),
    ),
  );
  assert.equal(html, "", "real native initial holder has no notices or lists");
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    structure = blocks.filter(
      ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}{`),
    );
  assert.equal(structure.length, 1, "one complete native Notification structural sheet");
  assert.ok(structure[0][1].includes('data-rc-priority="-999"'));
  const css = structure[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  const vars = blocks.filter(
    ([, attrs, text]) =>
      attrs.includes("data-token-hash") && text.includes(`--${varPrefix}-notification-width:`),
  );
  assert.equal(vars.length, 1);
  assert.ok(vars[0][2].startsWith(`.${key}.${prefix}-css-var{`));
  assert.ok(
    blocks.some(
      ([, attrs, text]) => !attrs.includes("data-token-hash") && text.includes("a:focus"),
    ),
  );
  const frames = blocks.filter(([, , text]) => text.startsWith("@keyframes "));
  assert.ok(
    frames.every(([, , text]) => /^@keyframes [\w-]*loadingCircle\{/.test(text)),
    "only shared icon loading keyframes, no Notification keyframes",
  );
  let component = hash ? css.replaceAll(`:where(.${hash})`, "__HASH__") : css;
  for (const name of privateVariables)
    component = component.replaceAll(
      `--${rootPrefix}-notification-${name}`,
      `--__ROOT_PREFIX__-notification-${name}`,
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
  for (const placement of ["top", "topLeft", "topRight", "bottom", "bottomLeft", "bottomRight"])
    assert.ok(component.includes(`__PREFIX__-${placement}`), placement);
  for (const part of [
    "list",
    "list-content",
    "list-content-decrease",
    "stack",
    "stack-expanded",
    "rtl",
    "notice",
    "notice-wrapper",
    "notice-title",
    "notice-description",
    "notice-actions",
    "notice-icon",
    "notice-section",
    "notice-close",
    "notice-progress",
    "notice-closable",
    "notice-icon-success",
    "notice-icon-info",
    "notice-icon-warning",
    "notice-icon-error",
    "fade-appear-prepare",
    "fade-appear-start",
    "fade-appear-active",
    "fade-leave-active",
  ])
    assert.ok(component.includes(`__PREFIX__-${part}`), part);
  for (const text of [
    "::-webkit-progress-bar",
    "::-moz-progress-bar",
    "::-webkit-progress-value",
    "::-webkit-scrollbar",
    ":focus-visible",
    ":nth-last-child(n + 4)",
    "data-notification-index='0'",
    "--notification-scale",
    "--notification-margin-edge",
  ])
    assert.ok(component.includes(text), text);
  assert.ok(!component.includes("pure-panel"), "private PurePanel is a separate native substyle");
  return component;
}

const component = extract("ant-notification", "ant", "anticon", "ant", "ltr", true);
assert.equal(
  extract("sample-notification", "sample-root", "sample-icon", "sample-vars", "rtl", true),
  component,
  "independent namespaces and RTL preserve all native structural rules",
);
assert.equal(
  extract("ant-notification", "ant", "anticon", "ant", "ltr", false),
  component.replaceAll("__HASH__", ""),
  "unhashed styles preserve native placement transitions",
);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."),
  target = path.join(root, "internal/schema/notificationstyles/rules.json"),
  data = `${JSON.stringify({ source: "antd@6.6.7 dc3a92dcf2fd4d707418c2288901ecc86f26f647 components/notification/style/{index,notification,placement}.ts (complete list/stack/notice/six placements/progress; no PurePanel substyle)", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Notification structural source drift");
console.log(
  `Notification structural CSS: ${Buffer.byteLength(component)} bytes; three native style-hook vectors verified; actual list carrier remains a browser check`,
);
