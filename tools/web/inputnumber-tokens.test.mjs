import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createCache, extractStyle, StyleProvider } from "@ant-design/cssinjs";
import { build } from "esbuild";
import React from "react";
import { renderToString } from "react-dom/server";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
const { theme, InputNumber, ConfigProvider } = require("antd"),
  native = require("antd/lib/input-number/style/token").prepareComponentToken;
const { token2CSSVar } = require("@ant-design/cssinjs/lib/util/css-variables");
const output = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/inputnumber.ts", import.meta.url),
    ),
  ],
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
  nodePaths: [fileURLToPath(new URL("./node_modules", import.meta.url))],
});
const { prepareComponentToken } = await import(
  `data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString("base64")}`
);

test("InputNumber retains all 29 native defaults, shared Input sizing and handle visibility derivation", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const overrides of [
      {},
      { handleVisible: true },
      { handleVisible: false },
      { handleVisible: null },
      { handleVisible: "always", handleWidth: 99 },
      { handleVisible: true, handleWidth: 47.5, controlHeightSM: 25.25, lineWidth: 1.125 },
      {
        controlHeight: 0,
        controlHeightSM: 0,
        controlHeightLG: 0,
        lineWidth: 0,
        lineWidthFocus: 0,
        inputFontSize: 0,
        inputFontSizeSM: 0,
        inputFontSizeLG: 0,
      },
      {
        controlHeight: 35.25,
        controlHeightSM: 20.75,
        controlHeightLG: 48.125,
        lineWidth: 1.25,
        fontSize: 15.125,
        inputFontSizeSM: 10.25,
        inputFontSizeLG: 21.5,
      },
      { colorFillSecondary: "rgba(10,20,30,0.375)", colorBgContainer: "#5476ab" },
    ]) {
      const input = { ...token, ...overrides },
        actual = prepareComponentToken(input);
      assert.deepEqual(actual, native(input));
      assert.equal(Object.keys(actual).length, 29);
      assert.equal(actual.handleVisible, input.handleVisible ?? "auto");
      assert.equal(actual.handleOpacity, input.handleVisible === true ? 1 : 0);
      assert.equal(
        actual.handleVisibleWidth,
        input.handleVisible === true ? input.controlHeightSM - input.lineWidth * 2 : 0,
      );
      for (const styleOnly of [
        "inputAffixPadding",
        "inputPaddingHorizontalBase",
        "inputPaddingHorizontalSM",
        "inputPaddingHorizontalLG",
      ])
        assert.equal(Object.hasOwn(actual, styleOnly), false, styleOnly);
    }
  }
});

test("InputNumber uses its real rootCls variables, unitless opacity and skips boolean union values", () => {
  for (const visible of ["auto", true, false]) {
    const values = {
        handleVisible: visible,
        controlWidth: 0,
        handleWidth: 16.25,
        handleFontSize: 9.75,
        handleOpacity: 0.375,
        handleVisibleWidth: 3.25,
        paddingBlock: 0,
        paddingInline: 1.5,
        inputFontSizeLG: 21.125,
        addonBg: "transparent",
      },
      cache = createCache();
    renderToString(
      React.createElement(
        StyleProvider,
        { cache },
        React.createElement(
          ConfigProvider,
          {
            theme: {
              hashed: false,
              cssVar: { key: "inputnumber-token-source", prefix: "sample-vars" },
              components: { InputNumber: values },
            },
          },
          React.createElement(InputNumber, { defaultValue: 1 }),
        ),
      ),
    );
    const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
    const vars = blocks.find(
      ([, attrs, css]) =>
        attrs.includes("data-token-hash") &&
        css.startsWith(".inputnumber-token-source.ant-input-number-css-var{"),
    );
    assert.ok(vars);
    for (const [name, value] of Object.entries(values)) {
      const variable = token2CSSVar(name, "sample-vars-input-number");
      if (typeof value === "boolean")
        assert.ok(
          !vars[2].includes(`${variable}:`),
          "Native union boolean is data, not a CSS declaration",
        );
      else
        assert.ok(
          vars[2].includes(
            `${variable}:${typeof value === "number" && name !== "handleOpacity" ? `${value}px` : value};`,
          ),
          name,
        );
    }
  }
});

test("runtime CSS serializer omits actual boolean union values and retains default string variables", async () => {
  const output = await build({
    stdin: {
      contents: `export {resolve} from ${JSON.stringify(fileURLToPath(new URL("../../internal/browser/generated/theme.mjs", import.meta.url)))};
export {cssMetadata} from ${JSON.stringify(fileURLToPath(new URL("../../internal/browser/generated/theme-css.ts", import.meta.url)))};
export {componentKinds} from ${JSON.stringify(fileURLToPath(new URL("../../internal/browser/generated/theme-kinds.ts", import.meta.url)))};
export {serialize} from ${JSON.stringify(fileURLToPath(new URL("../../internal/browser/theme/css.ts", import.meta.url)))};`,
      loader: "ts",
      resolveDir: fileURLToPath(new URL("../..", import.meta.url)),
    },
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
    nodePaths: [fileURLToPath(new URL("./node_modules", import.meta.url))],
  });
  const { resolve, cssMetadata, componentKinds, serialize } = await import(
    `data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString("base64")}`
  );
  assert.deepEqual(componentKinds.InputNumber.handleVisible, ["string", "boolean"]);
  assert.equal(
    cssMetadata.components.InputNumber.variables.some((v) => v.name === "handleVisible"),
    true,
  );
  for (const visible of ["auto", true, false]) {
    const result = resolve(undefined, {
      components: { InputNumber: { token: { handleVisible: visible } } },
    });
    assert.equal(result.components.InputNumber.handleVisible, visible);
    const css = serialize("antgo-theme-root", result, new Set(["inputnumber"]));
    assert.equal(css.includes("--ant-input-number-handle-visible:auto;"), visible === "auto");
    assert.equal(/--ant-input-number-handle-visible:(?:true|false);/.test(css), false);
    assert.ok(css.includes(`--ant-input-number-handle-opacity:${visible === true ? 1 : 0};`));
    assert.ok(css.includes("--ant-input-number-control-width:90px;"));
  }
});
