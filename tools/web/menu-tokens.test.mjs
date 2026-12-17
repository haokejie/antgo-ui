// Pinned native token oracle; independent of Menu rendering and CSS generation.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToString } from "react-dom/server";
import ts from "typescript-ast";
import { resolve, tokenWarningCatalog } from "../../internal/browser/generated/theme.mjs";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
const { ConfigProvider, theme } = require("antd");
const useToken = require("antd/lib/theme/useToken").default;
const prepare = require("antd/lib/menu/style").prepareComponentToken;
const getDefault = require("@ant-design/cssinjs-utils/lib/util/getDefaultComponentToken").default;
const getComponent = require("@ant-design/cssinjs-utils/lib/util/getComponentToken").default;
const { resetWarned } = require("@rc-component/util/lib/warning");
const nativePath = require.resolve("antd/lib/menu/style/index");
const tree = ts.createSourceFile(
  nativePath,
  await readFile(nativePath, "utf8"),
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.JS,
);
let deprecatedTokens;
function visit(node) {
  if (ts.isPropertyAssignment(node) && node.name.getText(tree) === "deprecatedTokens")
    deprecatedTokens = JSON.parse(
      JSON.stringify(vm.runInNewContext(node.initializer.getText(tree))),
    );
  ts.forEachChild(node, visit);
}
visit(tree);
assert.equal(deprecatedTokens.length, 23);
const normalize = (value) => JSON.parse(JSON.stringify(value));

function NativeTokenProbe({ capture }) {
  capture(useToken()[1]);
  return null;
}

function native(spec) {
  let captured;
  const warnings = [];
  const originalError = console.error;
  // Native warningOnce memoizes by message across renders and token reads.
  // Each vector captures one isolated native run, starting before rendering.
  resetWarned();
  try {
    console.error = (message) => {
      assert.match(message, /^Warning: Component Token `[^`]+` of Menu is deprecated\./);
      warnings.push(message.slice("Warning: ".length));
    };
    renderToString(
      React.createElement(
        ConfigProvider,
        {
          theme: {
            algorithm: spec.algorithm.map((name) => theme[`${name}Algorithm`]),
            token: spec.token,
            components: { Menu: spec.components.Menu.token },
          },
        },
        React.createElement(NativeTokenProbe, {
          capture: (value) => {
            captured = value;
          },
        }),
      ),
    );
    assert.ok(captured);
    const defaults = getDefault("Menu", captured, prepare);
    const component = getComponent("Menu", captured, defaults, { deprecatedTokens });
    return { values: { ...defaults, ...component }, warnings };
  } finally {
    console.error = originalError;
    resetWarned();
  }
}

const vectors = [
  {
    name: "legacy width overlays after raw itemWidth derivation",
    algorithm: ["default"],
    token: {},
    custom: { colorActiveBarWidth: 5, itemMarginInline: 7 },
    itemWidth: "calc(100% - 14px)",
  },
  {
    name: "legacy border preserves default-derived itemWidth in dark mode",
    algorithm: ["dark"],
    token: { lineWidth: 2, colorTextLightSolid: "rgba(20, 40, 60, 0.8)" },
    custom: { activeBarWidth: 6, colorActiveBarBorderSize: 3 },
    itemWidth: "calc(100% + 2px)",
  },
  {
    name: "explicit zero wins legacy aliases and unions survive compact dark defaults",
    algorithm: ["compact", "dark"],
    token: { controlHeight: 38, colorPrimary: "#7b2cbf" },
    custom: {
      colorActiveBarWidth: 5,
      activeBarWidth: 0,
      colorActiveBarBorderSize: 4,
      activeBarBorderWidth: 0,
      itemMarginInline: 0,
      dropdownWidth: "12rem",
      itemPaddingInline: "1em",
      itemMarginBlock: "2px 3px",
      itemHeight: "2.5rem",
      collapsedWidth: "5em",
      iconMarginInlineEnd: "0.5em",
      groupTitleLineHeight: "1.4em",
      horizontalLineHeight: 2,
      darkPopupBg: "#102030",
    },
    itemWidth: "calc(100% - 0px)",
  },
];

for (const vector of vectors)
  test(vector.name, () => {
    const spec = {
      algorithm: vector.algorithm,
      token: vector.token,
      components: { Menu: { token: vector.custom } },
    };
    const expected = native(spec);
    const actual = resolve(undefined, spec);
    assert.equal(actual.components.Menu.itemWidth, vector.itemWidth);
    assert.deepEqual(normalize(actual.components.Menu), normalize(expected.values));
    assert.deepEqual(actual.tokenWarnings.Menu, expected.warnings);
    assert.deepEqual(
      tokenWarningCatalog().Menu,
      deprecatedTokens.map(
        ([old, next]) =>
          `Component Token \`${old}\` of Menu is deprecated. Please use \`${next}\` instead.`,
      ),
    );
  });
