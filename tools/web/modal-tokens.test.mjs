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
const { theme, Modal, ConfigProvider } = require("antd"),
  native = require("antd/lib/modal/style").prepareComponentToken;
const { token2CSSVar } = require("@ant-design/cssinjs/lib/util/css-variables");
const output = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/modal.ts", import.meta.url),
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
const keys = [
  "footerBg",
  "headerBg",
  "titleLineHeight",
  "titleFontSize",
  "contentBg",
  "titleColor",
  "contentPadding",
  "headerPadding",
  "headerBorderBottom",
  "headerMarginBottom",
  "bodyPadding",
  "footerPadding",
  "footerBorderTop",
  "footerBorderRadius",
  "footerMarginTop",
  "confirmBodyPadding",
  "confirmIconMarginInlineEnd",
  "confirmBtnsMarginTop",
  "mask",
];

test("Modal retains all 19 native defaults including wireframe internals and boolean mask", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const wireframe of [false, true])
      for (const changes of [
        {},
        {
          padding: 0,
          paddingXS: 0,
          paddingMD: 0,
          paddingLG: 0,
          paddingContentHorizontalLG: 0,
          lineWidth: 0,
          borderRadiusLG: 0,
          marginXS: 0,
          marginSM: 0,
          marginLG: 0,
        },
        {
          padding: 11.125,
          paddingXS: 3.25,
          paddingMD: 13.5,
          paddingLG: 25.75,
          paddingContentHorizontalLG: 27.25,
          lineWidth: 1.125,
          borderRadiusLG: 8.75,
          marginXS: 3.5,
          marginSM: 7.25,
          marginLG: 19.5,
        },
        {
          lineHeightHeading5: 0,
          fontSizeHeading5: 0,
          colorBgElevated: "",
          colorTextHeading: "",
          colorSplit: "",
          lineType: "",
        },
      ]) {
        const input = { ...token, ...changes, wireframe },
          actual = prepareComponentToken(input);
        assert.deepEqual(actual, native(input));
        assert.deepEqual(Object.keys(actual), keys);
        assert.equal(actual.mask, true);
        for (const styleOnly of [
          "modalHeaderHeight",
          "modalFooterBorderColorSplit",
          "modalFooterBorderStyle",
          "modalFooterBorderWidth",
          "modalCloseIconColor",
          "modalCloseIconHoverColor",
          "modalCloseBtnSize",
          "modalConfirmIconSize",
          "modalTitleHeight",
        ])
          assert.equal(Object.hasOwn(actual, styleOnly), false, styleOnly);
      }
  }
});

test("Modal native component variables preserve declared number/string unions and unitless line height", () => {
  for (const strings of [false, true]) {
    const values = {
      titleLineHeight: strings ? "1.125" : 1.125,
      titleFontSize: strings ? "1.25rem" : 7.125,
      contentPadding: strings ? "2px 3px" : 7.125,
      headerPadding: strings ? "2px 3px" : 7.125,
      footerPadding: strings ? "2px 3px" : 7.125,
      footerBorderRadius: strings ? "2px 3px" : 7.125,
      footerMarginTop: strings ? "2em" : 7.125,
      confirmBodyPadding: strings ? "2px 3px" : 7.125,
      confirmIconMarginInlineEnd: strings ? "2em" : 7.125,
      confirmBtnsMarginTop: strings ? "2em" : 7.125,
      headerMarginBottom: 7.125,
      bodyPadding: 7.125,
      mask: false,
    };
    const cache = createCache();
    renderToString(
      React.createElement(
        StyleProvider,
        { cache },
        React.createElement(
          ConfigProvider,
          {
            theme: {
              hashed: false,
              cssVar: { key: "modal-token-source", prefix: "sample-vars" },
              components: { Modal: values },
            },
          },
          React.createElement(Modal, { open: false }),
        ),
      ),
    );
    const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
    const vars = blocks.find(
      ([, attrs, css]) =>
        attrs.includes("data-token-hash") &&
        css.startsWith(".modal-token-source.ant-modal-css-var{"),
    );
    assert.ok(vars, "closed Modal still registers the actual rootCls component variables");
    for (const [name, value] of Object.entries(values)) {
      const variable = token2CSSVar(name, "sample-vars-modal");
      if (typeof value === "boolean") assert.ok(!vars[2].includes(`${variable}:`));
      else
        assert.ok(
          vars[2].includes(
            `${variable}:${typeof value === "number" && name !== "titleLineHeight" ? `${value}px` : value};`,
          ),
          name,
        );
    }
  }
});

test("component boolean tokens remain resolved data and never reach either CSS metadata consumer", async () => {
  const output = await build({
    stdin: {
      contents: `export {resolve} from ${JSON.stringify(fileURLToPath(new URL("../../internal/browser/generated/theme.mjs", import.meta.url)))};
export {cssMetadata} from ${JSON.stringify(fileURLToPath(new URL("../../internal/browser/generated/theme-css.ts", import.meta.url)))};
export {componentKinds} from ${JSON.stringify(fileURLToPath(new URL("../../internal/browser/generated/theme-kinds.ts", import.meta.url)))};
export {serialize} from ${JSON.stringify(fileURLToPath(new URL("../../internal/browser/theme/css.ts", import.meta.url)))};`,
      resolveDir: fileURLToPath(new URL("../..", import.meta.url)),
      sourcefile: "modal-boolean-contract.ts",
      loader: "ts",
    },
    bundle: true,
    format: "esm",
    platform: "node",
    write: false,
    nodePaths: [fileURLToPath(new URL("./node_modules", import.meta.url))],
  });
  const { resolve, cssMetadata, componentKinds, serialize } = await import(
    `data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString("base64")}`
  );
  assert.deepEqual(componentKinds.Modal.mask, ["boolean"]);
  for (const [name, kinds] of Object.entries(componentKinds)) {
    const vars = new Set(cssMetadata.components[name].variables.map((value) => value.name));
    for (const [key, types] of Object.entries(kinds)) {
      if (types.length === 1 && types[0] === "boolean")
        assert.equal(vars.has(key), false, `${name}.${key}`);
    }
  }
  assert.equal(cssMetadata.components.Modal.variables.length, 18);
  assert.deepEqual(cssMetadata.components.Modal.selectors, ["[data-antgo-modal-portal]"]);
  for (const mask of [true, false]) {
    const resolved = resolve(undefined, { components: { Modal: { token: { mask } } } });
    assert.equal(resolved.components.Modal.mask, mask);
    assert.equal(Object.keys(resolved.components.Modal).length, 19);
    const css = serialize("antgo-theme-root", resolved, new Set(["modal"]));
    assert.ok(css.includes("--ant-modal-title-line-height:"));
    assert.ok(!css.includes("--ant-modal-mask:"));
  }
});
