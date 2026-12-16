import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
const { theme } = require("antd");
const native = require("antd/lib/back-top/style").prepareComponentToken;
const output = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/backtop.ts", import.meta.url),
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

test("BackTop keeps its single native public token across algorithms and raw z-index values", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const override of [{}, { zIndexBase: 0 }, { zIndexBase: -10 }, { zIndexBase: 37.5 }]) {
      const values = { ...token, ...override };
      assert.deepEqual(prepareComponentToken(values), native(values));
      assert.deepEqual(Object.keys(prepareComponentToken(values)), ["zIndexPopup"]);
      assert.equal(prepareComponentToken(values).zIndexPopup, values.zIndexBase + 10);
    }
  }
});
