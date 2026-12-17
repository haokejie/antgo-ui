// Pinned Message main hook. No synthetic notices or private PurePanel are rendered.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
assert.equal(require("@rc-component/notification/package.json").version, "2.1.1");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { ConfigProvider, message } = require("antd"),
  useNativeStyle = require("antd/lib/message/style").default,
  escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  privateVariables = ["icon-font-size", "title-font-size", "title-line-height"];

function Source({ prefix }) {
  // Wrapper registers this hook only when a client list exists. Inspect the
  // exact hook explicitly while retaining the real empty initial Holder SSR.
  useNativeStyle(prefix, `${prefix}-css-var`);
  const [, holder] = message.useMessage({ prefixCls: prefix });
  return holder;
}

function extract(prefix, rootPrefix, iconPrefix, variablePrefix, direction, hashed) {
  const cache = createCache(),
    key = "antgo-message-source",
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
          React.createElement(Source, { prefix }),
        ),
      ),
    ),
    blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
  assert.equal(html, "", "native Message Holder has no active list in initial SSR");
  const structure = blocks.filter(
    ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}{`),
  );
  assert.equal(structure.length, 1, "one complete original Message main hook");
  const css = structure[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  assert.ok(structure[0][1].includes('data-rc-priority="-999"'));
  const vars = blocks.filter(
    ([, attrs, text]) =>
      attrs.includes("data-token-hash") && text.includes(`--${variablePrefix}-message-content-bg:`),
  );
  assert.equal(vars.length, 1);
  assert.ok(vars[0][2].startsWith(`.${key}.${prefix}-css-var{`));
  const frames = blocks.filter(([, , text]) => text.startsWith("@keyframes "));
  assert.ok(
    frames.every(([, , text]) => /^@keyframes [\w-]*loadingCircle\{/.test(text)),
    "Message uses transitions; loading keyframes remain in the shared icon style",
  );
  let component = hash ? css.replaceAll(`:where(.${hash})`, "__HASH__") : css;
  for (const name of privateVariables)
    component = component.replaceAll(
      `--${rootPrefix}-notification-${name}`,
      `--__ROOT_PREFIX__-notification-${name}`,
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
    "list",
    "list-content",
    "list-content-decrease",
    "stack",
    "stack-expanded",
    "rtl",
    "notice",
    "notice-wrapper",
    "notice-title",
    "notice-icon",
    "notice-icon-info",
    "notice-icon-success",
    "notice-icon-warning",
    "notice-icon-error",
    "notice-icon-loading",
    "fade-appear-prepare",
    "fade-appear-start",
    "fade-appear-active",
    "fade-leave-active",
  ])
    assert.ok(component.includes(`__PREFIX__-${part}`), part);
  for (const placement of ["top", "topLeft", "topRight", "bottom", "bottomLeft", "bottomRight"])
    assert.ok(
      component.includes(`__PREFIX__-${placement}`),
      `the original shared hook retains ${placement}`,
    );
  for (const text of [
    "--ant-message-z-index-popup",
    "--ant-message-content-bg",
    "--ant-message-content-padding",
    ":nth-last-child(n + 2)",
    "--notification-scale",
    "--notification-margin-edge",
    "--top-notificiation-height",
    "--top-notificiation-width",
    "::before",
    "::after",
    "width:max-content",
  ])
    assert.ok(component.includes(text), text);
  assert.ok(!component.includes("pure-panel"), "private PurePanel remains a separate substyle");
  assert.ok(
    !component.includes("notice-progress"),
    "Message does not load Notification's progress skin",
  );
  assert.ok(!component.includes("notice-close"), "native Message is not closable");
  return component;
}

const component = extract("ant-message", "ant", "anticon", "ant", "ltr", true);
assert.equal(
  extract("sample-message", "sample-root", "sample-icon", "sample-vars", "rtl", true),
  component,
  "independent component/root/icon/variable namespaces retain the complete native hook",
);
assert.equal(
  extract("ant-message", "ant", "anticon", "ant", "ltr", false),
  component.replaceAll("__HASH__", ""),
  "unhashed Message retains all list, stack and motion rules",
);
const target = fileURLToPath(
    new URL("../../internal/schema/messagestyles/rules.json", import.meta.url),
  ),
  data = `${JSON.stringify({ source: "antd@6.7.4 f7d669e065e0d1a4cc0f36c9afbb37a98a699812 components/message/style/index.ts + original notification sharedGenerateStyle/genListItemSharedStyle (complete main hook, collapsed stack visibleCount=1; no PurePanel)", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Message structural source drift");
console.log(
  `Message structural CSS: ${Buffer.byteLength(component)} bytes; three native main-hook/namespace/RTL/unhashed vectors verified; active list carrier is a browser check`,
);
