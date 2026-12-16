import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { StyleProvider, createCache, extractStyle } = require("@ant-design/cssinjs"),
  { App, ConfigProvider } = require("antd");
function extract(prefix, rootPrefix, variablePrefix, direction, hashed, component = "div") {
  const cache = createCache(),
    key = "antgo-app-source",
    html = renderToString(
      React.createElement(
        StyleProvider,
        { cache },
        React.createElement(
          ConfigProvider,
          {
            prefixCls: rootPrefix,
            direction,
            theme: { hashed, cssVar: { key, prefix: variablePrefix } },
          },
          React.createElement(App, { prefixCls: prefix, component }, "body"),
        ),
      ),
    ),
    blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    structure = blocks.filter(
      ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}{`),
    );
  assert.equal(structure.length, 1, "one complete original App genStyleHooks rule");
  assert.ok(structure[0][1].includes('data-rc-priority="-999"'));
  if (component === false) assert.equal(html, "body");
  else {
    assert.ok(html.startsWith("<div class="));
    assert.ok(html.endsWith(">body</div>"));
    assert.ok(html.includes(key));
  }
  const css = structure[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  let result = hash ? css.replaceAll(`:where(.${hash})`, "__HASH__") : css;
  result = result
    .replaceAll(`--${variablePrefix}-`, "--ant-")
    .replaceAll(prefix, "__PREFIX__")
    .replace(/\.(__PREFIX__[\w-]*)/g, (_, name) => `[class~="${name}"]`);
  for (const required of [
    "--ant-color-text",
    "--ant-font-family",
    "--ant-font-size",
    "--ant-line-height",
    "direction:rtl",
    "box-sizing:border-box",
    '[class^="__PREFIX__"]',
    '[class*=" __PREFIX__"]',
  ])
    assert.ok(result.includes(required), required);
  assert.ok(!result.includes("--ant-app-"), "App has no private component token");
  return result;
}
const component = extract("ant-app", "ant", "ant", "ltr", true);
assert.equal(
  extract("custom-app", "custom-root", "custom-vars", "rtl", true),
  component,
  "App root, variable namespaces and RTL preserve the original hook",
);
assert.equal(extract("ant-app", "ant", "ant", "ltr", false), component.replaceAll("__HASH__", ""));
assert.equal(
  extract("ant-app", "ant", "ant", "ltr", true, false),
  component,
  "component=false still registers the original App style hook",
);
const target = fileURLToPath(
    new URL("../../internal/schema/appstyles/rules.json", import.meta.url),
  ),
  data = `${JSON.stringify({ source: "antd@6.6.7 dc3a92dcf2fd4d707418c2288901ecc86f26f647 components/app/style/index.ts genStyleHooks complete original reset/base/RTL hook; prepareComponentToken returns {}", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "App structural source drift");
console.log(
  `App structural CSS: ${Buffer.byteLength(component)} bytes; original default/custom namespaces, RTL, unhashed and component=false hooks verified`,
);
