// Pinned upstream structural CSS. React runs only in this maintainer tool.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCache, extractStyle, StyleProvider } from "@ant-design/cssinjs";
import { ConfigProvider, Select } from "antd";
import React from "react";
import { renderToString } from "react-dom/server";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
assert.equal(require("@rc-component/select/package.json").version, "1.12.1");
function extract(prefix, rootPrefix, iconPrefix, variablePrefix) {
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
          theme: { cssVar: { prefix: variablePrefix, key: "antgo-select-source" } },
        },
        React.createElement(Select, { prefixCls: prefix, options: [] }),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
  const structure = blocks.filter(
    ([, attributes, css]) =>
      !attributes.includes("data-token-hash") && css.includes(`.${prefix}-css-var{font-family:`),
  );
  assert.equal(structure.length, 1, "the pinned Select structural block must be unique");
  const hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(structure[0][2])?.[1];
  assert.ok(hash, "the source must retain its native hash selector");
  let component = structure[0][2].replaceAll(`:where(.${hash})`, "__HASH__");
  const effects = blocks.filter(([, attributes]) => attributes.includes('data-css-hash="_effect-'));
  component += effects
    .filter(([, , css]) => {
      const name = /@keyframes ([\w-]+)/.exec(css)?.[1];
      return name && component.includes(name);
    })
    .map(([, , css]) => css)
    .join("");
  // CSS-in-JS prefixes keyframe identifiers with the actual hash only when
  // hashing is enabled. Preserve that independently from the selector macro.
  component = component.replaceAll(`${hash}-`, "__KEYFRAME_PREFIX__");
  // Local Select properties are declared on the component. Their names use
  // ConfigProvider's root prefix even when theme.cssVar.prefix differs.
  const locals = new Set([...component.matchAll(/(--[\w-]+):/g)].map(([, name]) => name));
  assert.ok(locals.has(`--${rootPrefix}-select-height`));
  component = component.replace(/--[\w-]+/g, (name) => {
    if (locals.has(name)) {
      assert.ok(name.startsWith(`--${rootPrefix}-select-`));
      return `--__ROOT_VARIABLE_PREFIX__${name.slice(rootPrefix.length + 2)}`;
    }
    if (name.startsWith(`--${variablePrefix}-`))
      return `--ant-${name.slice(variablePrefix.length + 3)}`;
    return name;
  });
  component = component
    .replaceAll(`[class^="${prefix}"]`, '[class^="__PREFIX__"]')
    .replaceAll(`[class*=" ${prefix}"]`, '[class*=" __PREFIX__"]');
  // These are controlled sample names. Replace whole class tokens once.
  component = component.replace(/\.([a-zA-Z][\w-]*)/g, (token, name) => {
    for (const [base, marker] of [
      [prefix, "__PREFIX__"],
      [iconPrefix, "__ICON_PREFIX__"],
      [rootPrefix, "__ROOT_PREFIX__"],
    ]) {
      if (name === base || name.startsWith(`${base}-`))
        return `[class~="${marker}${name.slice(base.length)}"]`;
    }
    throw Error(`Select: unexpected class ${token}`);
  });
  assert.ok(!component.includes(hash), "hash references must not escape the selector substitution");
  return component;
}
const component = extract("ant-select", "ant", "anticon", "ant");
assert.equal(
  extract("custom-select", "sample-root", "sample-icon", "sample-vars"),
  component,
  "Select must support independent prefixes",
);
const document = {
  source: "antd@6.7.4 components/select/style; @rc-component/select@1.12.1",
  component,
};
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const target = path.join(root, "internal/schema/selectstyles/rules.json");
const data = `${JSON.stringify(document, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else assert.equal(await readFile(target, "utf8"), data, "Select structural source drift");
console.log(`Select structural CSS: ${Buffer.byteLength(component)} bytes, pinned source verified`);
