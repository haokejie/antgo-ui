import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
assert.equal(require("@rc-component/upload/package.json").version, "1.1.1");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { Upload, ConfigProvider } = require("antd"),
  escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  frames = ["uploadAnimateInlineIn", "uploadAnimateInlineOut", "antFadeIn", "antFadeOut"];
function extract(prefix, rootPrefix, iconPrefix, variablePrefix, direction, hashed, drag = false) {
  const cache = createCache(),
    key = "antgo-upload-source",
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
          React.createElement(
            drag ? Upload.Dragger : Upload,
            { prefixCls: prefix, listType: "text" },
            "Upload",
          ),
        ),
      ),
    ),
    blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    main = blocks.filter(
      ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}-wrapper{`),
    );
  assert.equal(main.length, 1, "one complete native Upload main hook");
  assert.ok(html.startsWith('<span class="'));
  assert.ok(html.includes('type="file"'));
  assert.ok(html.includes(`class="${prefix}-list ${prefix}-list-text"`));
  assert.ok(html.includes(key));
  if (drag) {
    assert.ok(html.includes(`${prefix}-drag-container`));
    assert.ok(html.includes('role="button"'));
    assert.ok(html.includes('tabindex="0"'));
  }
  assert.ok(main[0][1].includes('data-rc-priority="-999"'));
  const css = main[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  const effects = frames.map((name) => {
    const match = blocks.filter(([, , text]) =>
      text.startsWith(`@keyframes ${hash ? `${hash}-` : ""}${name}{`),
    );
    assert.equal(match.length, 1, `native ${name} keyframes`);
    return match[0][2];
  });
  const normalize = (text) => {
    let value = hash
      ? text
          .replaceAll(`${hash}-`, "__KEYFRAME_PREFIX__")
          .replaceAll(`:where(.${hash})`, "__HASH__")
      : text;
    value = value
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
    return value;
  };
  const component = normalize(css) + effects.map(normalize).join("");
  for (const name of [
    "wrapper",
    "select",
    "hidden",
    "disabled",
    "drag",
    "drag-hover",
    "drag-container",
    "list",
    "list-item",
    "list-item-name",
    "list-item-actions",
    "list-item-action",
    "list-item-error",
    "list-item-progress",
    "picture-card-wrapper",
    "picture-circle-wrapper",
    "list-picture",
    "list-picture-card",
    "list-picture-circle",
    "animate",
    "animate-inline",
    "rtl",
  ])
    assert.ok(component.includes(`__PREFIX__-${name}`), name);
  for (const text of [
    "--ant-upload-actions-color",
    "--ant-upload-picture-card-size",
    "@media (hover: none),(pointer: coarse)",
    "input[type='file']",
    ...frames.map((name) => `@keyframes ${hash ? "__KEYFRAME_PREFIX__" : ""}${name}`),
  ])
    assert.ok(component.includes(text), text);
  return component;
}
const component = extract("ant-upload", "ant", "anticon", "ant", "ltr", true);
assert.equal(
  extract("ant-upload", "ant", "anticon", "ant", "ltr", true, true),
  component,
  "Dragger consumes the same complete original hook",
);
assert.equal(
  extract("sample-upload", "sample-root", "sample-icon", "sample-vars", "rtl", true),
  component,
  "independent root/component/icon/token namespaces retain the complete hook",
);
assert.equal(
  extract("ant-upload", "ant", "anticon", "ant", "ltr", false),
  component.replaceAll("__HASH__", "").replaceAll("__KEYFRAME_PREFIX__", ""),
);
const target = fileURLToPath(
    new URL("../../internal/schema/uploadstyles/rules.json", import.meta.url),
  ),
  data = `${JSON.stringify({ source: "antd@6.6.7 dc3a92dcf2fd4d707418c2288901ecc86f26f647 components/upload/style/index.ts complete genStyleHooks: reset/base/Dragger/text/picture/card/circle/RTL/collapse + four original motion keyframes; picture behavior remains outside first group", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Upload structural source drift");
console.log(
  `Upload CSS: ${Buffer.byteLength(component)} bytes including four motion frames; complete native select/Dragger/custom namespaces/RTL/unhashed hook verified`,
);
