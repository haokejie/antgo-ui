// Pinned upstream style hook; React is a maintainer-only source oracle.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCache, extractStyle, StyleProvider } from "@ant-design/cssinjs";
import { ConfigProvider } from "antd";
import React from "react";
import { renderToString } from "react-dom/server";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
const useNativeStyle = require("antd/lib/back-top/style").default;
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function NativeStyleProbe({ prefix }) {
  useNativeStyle(prefix, `${prefix}-css-var`);
  return null;
}

function extract(prefix, rootPrefix, iconPrefix) {
  const cache = createCache();
  renderToString(
    React.createElement(
      StyleProvider,
      { cache },
      React.createElement(
        ConfigProvider,
        {
          prefixCls: rootPrefix,
          iconPrefixCls: iconPrefix,
          theme: { cssVar: { key: "antgo-backtop-source" } },
        },
        React.createElement(NativeStyleProbe, { prefix }),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
  const structure = blocks.filter(
    ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}{`),
  );
  assert.equal(structure.length, 1, "the pinned BackTop structural block must be unique");
  assert.ok(
    !blocks.some(([, , css]) => /@keyframes [^{]*antFade/.test(css)),
    "BackTop does not register fade keyframes",
  );
  const native = structure[0][2];
  const hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(native)?.[1];
  assert.ok(hash);
  const component = native
    .replaceAll(`:where(.${hash})`, "__HASH__")
    .replaceAll(`--${rootPrefix}-`, "--ant-")
    .replace(
      new RegExp(`\\.${escapeRegExp(prefix)}([\\w-]*)`, "g"),
      (_, suffix) => `[class~="__PREFIX__${suffix}"]`,
    )
    .replace(new RegExp(`(\\[class[\\^*]=" ?)${escapeRegExp(prefix)}`, "g"), "$1__PREFIX__");
  assert.ok(!component.includes(hash));
  assert.ok(!/ant-fade|antFade|ant-float-btn/.test(component));
  assert.ok(component.includes("width:40px;height:40px;"));
  assert.ok(component.includes('[class~="__PREFIX__-content"]'));
  assert.ok(component.includes('[class~="__PREFIX__-icon"]'));
  for (const breakpoint of [768, 480])
    assert.ok(component.includes(`@media (max-width: ${breakpoint}px)`));
  return component;
}

const component = extract("ant-back-top", "ant", "anticon");
assert.equal(
  extract("sample-back-top", "sample-root", "sample-icon"),
  component,
  "independent component, root and icon prefixes preserve the native BackTop stylesheet",
);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const target = path.join(root, "internal/schema/backtopstyles/rules.json");
const data = `${JSON.stringify({ source: "antd@6.7.4 components/back-top/style", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "BackTop structural source drift");
console.log(
  `BackTop structural CSS: ${Buffer.byteLength(component)} bytes, pinned source verified`,
);
