// Pinned native Pagination; React is a maintainer-only source oracle.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCache, extractStyle, StyleProvider } from "@ant-design/cssinjs";
import { ConfigProvider, Pagination } from "antd";
import React from "react";
import { renderToString } from "react-dom/server";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
const paginationPackage = path.resolve(
  path.dirname(require.resolve("@rc-component/pagination")),
  "../package.json",
);
assert.equal(JSON.parse(await readFile(paginationPackage, "utf8")).version, "1.7.0");
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function extract(
  prefix,
  rootPrefix,
  iconPrefix,
  variablePrefix,
  direction,
  hashed = true,
  wireframe = true,
  screen = {},
) {
  const cache = createCache(),
    key = "antgo-pagination-source";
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
          theme: {
            hashed,
            cssVar: { key, prefix: variablePrefix },
            token: { wireframe, ...screen },
          },
        },
        React.createElement(Pagination, {
          prefixCls: prefix,
          total: 500,
          current: 25,
          onChange() {},
          showQuickJumper: true,
          showSizeChanger: false,
        }),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    main = blocks.filter(
      ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}{`),
    ),
    bordered = blocks.filter(
      ([, attrs, css]) =>
        !attrs.includes("data-token-hash") &&
        css.startsWith(hashed ? ":where(" : `.${prefix}`) &&
        css.includes(`.${prefix}.${prefix}-bordered.${prefix}-disabled`),
    );
  assert.equal(main.length, 1, "Pagination owns its entire main structural block");
  assert.equal(
    bordered.length,
    wireframe ? 1 : 0,
    "wireframe registers the separate bordered substyle",
  );
  const css = main[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  const classes = /<ul\b[^>]*class="([^"]*)"/.exec(html)?.[1].split(/\s+/);
  assert.ok(classes?.includes(prefix) && classes.includes(key));
  assert.ok(!classes.includes(`${prefix}-css-var`), "real Pagination has no rootCls consumer");
  assert.equal(classes.includes(`${prefix}-rtl`), direction === "rtl");
  assert.equal(classes.includes(`${prefix}-bordered`), wireframe);
  assert.equal(hash ? classes.includes(hash) : false, hashed);
  for (const name of ["left", "right", "double-left", "double-right", "ellipsis"])
    assert.ok(html.includes(`${iconPrefix}-${name}`));
  assert.ok(html.includes(`${prefix}-options-quick-jumper`) && html.includes("<input"));
  const variables = blocks.filter(
    ([, attrs, css]) =>
      attrs.includes("data-token-hash") && css.includes(`--${variablePrefix}-pagination-`),
  );
  assert.equal(variables.length, 1);
  assert.ok(variables[0][2].startsWith(`.${key}.${prefix}{`));
  const normalize = (source) => {
    let result = source;
    for (const name of ["item-size-actual", "item-spacing-actual"])
      result = result.replaceAll(
        `--${rootPrefix}-pagination-${name}`,
        `--__ROOT_PREFIX__-pagination-${name}`,
      );
    result = result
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
      !result.includes("@keyframes"),
      "Pagination itself uses transitions, not animation keyframes",
    );
    // A hash marker introduced earlier would be captured as part of -simple.
    return hash ? result.replaceAll(`:where(.${hash})`, "__HASH__") : result;
  };
  return { main: normalize(css), bordered: bordered.length ? normalize(bordered[0][2]) : "" };
}
const original = extract("ant-pagination", "ant", "anticon", "ant", "ltr");
assert.deepEqual(
  extract("sample-pagination", "sample-root", "sample-icon", "sample-vars", "rtl"),
  original,
  "independent namespaces preserve both native structural blocks",
);
assert.deepEqual(
  extract("ant-pagination", "ant", "anticon", "ant", "ltr", false),
  Object.fromEntries(
    Object.entries(original).map(([key, value]) => [key, value.replaceAll("__HASH__", "")]),
  ),
  "unhashed Pagination retains the same full structures",
);
assert.equal(
  extract("ant-pagination", "ant", "anticon", "ant", "ltr", true, false).main,
  original.main,
  "bordered style does not alter the main authority",
);
const customScreen = extract("ant-pagination", "ant", "anticon", "ant", "ltr", true, true, {
  screenLG: 1101,
  screenSM: 601,
});
assert.equal(
  customScreen.main,
  original.main
    .replace(/(max-width:\s*)992px/g, (_, prefix) => `${prefix}1101px`)
    .replace(/(max-width:\s*)576px/g, (_, prefix) => `${prefix}601px`),
  "native custom media breakpoints rebuild CSS literals even in cssVar mode",
);
assert.equal(customScreen.bordered, original.bordered);
const component = original.main + original.bordered;
for (const marker of [
  "__PREFIX__-small",
  "__PREFIX__-large",
  "__PREFIX__-simple",
  "__PREFIX__-disabled",
  "__PREFIX__-bordered",
  "__PREFIX__-filled",
  "__PREFIX__-underlined",
  "__PREFIX__-borderless",
  "__ICON_PREFIX__-ellipsis",
  "--__ROOT_PREFIX__-pagination-item-size-actual",
])
  assert.ok(component.includes(marker), marker);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."),
  target = path.join(root, "internal/schema/paginationstyles/rules.json"),
  data = `${JSON.stringify({ source: "antd@6.7.4 components/pagination/style/{index,bordered}.ts (f7d669e0), @rc-component/pagination@1.7.0", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Pagination structural source drift");
console.log(
  `Pagination structural CSS: ${Buffer.byteLength(component)} bytes, full main+bordered, namespaces, actual UL and dynamic-breakpoint difference verified`,
);
