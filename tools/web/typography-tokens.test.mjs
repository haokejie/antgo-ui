import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { isEleEllipsis, resolveShimmer } from "../../components/typography/native_gen.mjs";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { build } = require("esbuild"),
  { theme, Typography, ConfigProvider } = require("antd"),
  native = require("antd/lib/typography/style").prepareComponentToken;
const output = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/typography.ts", import.meta.url),
    ),
  ],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const { prepareComponentToken } = await import(
  `data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString("base64")}`
);

test("Typography keeps exactly its two native title-margin defaults across algorithms", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const overrides of [
      {},
      { titleMarginTop: 0, titleMarginBottom: 99 },
      { fontSizeHeading1: 0, lineHeightHeading1: 2.5, margin: 0, colorTextHeading: "red" },
    ]) {
      const input = { ...token, ...overrides },
        actual = prepareComponentToken(input);
      assert.deepEqual(actual, native(input));
      assert.deepEqual(actual, { titleMarginTop: "1.2em", titleMarginBottom: "0.5em" });
      assert.notEqual(actual, prepareComponentToken(input));
    }
  }
});

test("Typography numeric/string title margins use the same real normal and editing variable carrier", () => {
  for (const tokens of [
    prepareComponentToken(),
    { titleMarginTop: 0, titleMarginBottom: 2.75 },
    { titleMarginTop: "calc(1em + 3px)", titleMarginBottom: "12.5%" },
  ]) {
    const cache = createCache(),
      key = "typography-token-source",
      prefix = "sample-type";
    const html = renderToString(
      React.createElement(
        StyleProvider,
        { cache },
        React.createElement(
          ConfigProvider,
          {
            prefixCls: "sample-root",
            iconPrefixCls: "sample-icon",
            theme: {
              hashed: false,
              cssVar: { key, prefix: "sample-vars" },
              components: { Typography: tokens },
            },
          },
          React.createElement(
            React.Fragment,
            null,
            React.createElement(Typography.Title, { prefixCls: prefix }, "Heading"),
            React.createElement(
              Typography.Title,
              { prefixCls: prefix, level: 3, editable: { editing: true, autoSize: false } },
              "Edit",
            ),
          ),
        ),
      ),
    );
    const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
      variables = blocks.filter(
        ([, attrs, css]) =>
          attrs.includes("data-token-hash") &&
          css.includes("--sample-vars-typography-title-margin-top:"),
      );
    assert.equal(variables.length, 1);
    const declaration = Object.entries(tokens)
      .map(
        ([name, value]) =>
          `--sample-vars-typography-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}:${typeof value === "number" ? `${value}px` : value};`,
      )
      .join("");
    assert.equal(variables[0][2], `.${key}.${prefix}{${declaration}}`);
    const roots = [...html.matchAll(/<(h1|div)\b[^>]*class="([^"]*)"/g)].filter(([, , names]) =>
      names.split(/\s+/).includes(prefix),
    );
    assert.equal(roots.length, 2);
    for (const [, , names] of roots) {
      assert.ok(names.split(/\s+/).includes(key));
      assert.ok(!names.split(/\s+/).includes(`${prefix}-css-var`));
    }
  }
});

test("Typography shimmer defaults, zero, and motion/wait pairs follow native SSR", () => {
  for (const shimmer of [
    false,
    true,
    {},
    { duration: 0 },
    { duration: 2.5 },
    { duration: [1.25, 0.25] },
  ]) {
    const html = renderToString(
      React.createElement(
        ConfigProvider,
        { prefixCls: "sample-root" },
        React.createElement(Typography.Text, { prefixCls: "sample-type", shimmer }, "Demo"),
      ),
    );
    const time = (name) => /^(?:-?\d+)(?:\.\d+)?$/.test(name);
    const values = [
      ...html.matchAll(/--sample-root-typography-shimmer-(motion|wait)-time:([^";]+)/g),
    ];
    if (!shimmer) {
      assert.equal(resolveShimmer(shimmer), null);
      assert.equal(values.length, 0);
      continue;
    }
    assert.match(html, /sample-type-shimmer/);
    assert.deepEqual(
      values.map(([, name]) => name),
      ["motion", "wait"],
    );
    assert.ok(values.every(([, , value]) => time(value)));
    assert.deepEqual(
      resolveShimmer(shimmer),
      values.map(([, , value]) => Number(value)),
    );
  }
});

test("Typography native ellipsis tolerates horizontal browser zoom noise only", (t) => {
  const original = globalThis.document;
  t.after(() => {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  });
  const reference = require("antd/lib/typography/Base/util").isEleEllipsis;
  for (const [delta, expected] of [
    [{ left: -0.0005 }, false],
    [{ right: 100.0005 }, false],
    [{ right: 100.01 }, true],
    [{ bottom: 20.0001 }, true],
  ]) {
    const rect = { left: 0, right: 100, top: 0, bottom: 20 };
    globalThis.document = {
      createElement: () => ({ getBoundingClientRect: () => ({ ...rect, ...delta }) }),
    };
    let child;
    const root = {
      appendChild(node) {
        child = node;
      },
      removeChild(node) {
        assert.equal(node, child);
        child = undefined;
      },
      getBoundingClientRect: () => rect,
    };
    assert.equal(reference(root), expected);
    assert.equal(isEleEllipsis(root), expected);
    assert.equal(child, undefined);
  }
});
