import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
const { theme } = require("antd");
const native = require("antd/lib/popconfirm/style").prepareComponentToken;
const output = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/popconfirm.ts", import.meta.url),
    ),
  ],
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
});
const { prepareComponentToken } = await import(
  `data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString("base64")}`
);
test("Popconfirm retains its sole native component token across global theme algorithms", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const override of [
      {},
      { zIndexPopupBase: 0 },
      { zIndexPopupBase: -60 },
      { zIndexPopupBase: 37.5 },
    ]) {
      const values = { ...token, ...override };
      const actual = prepareComponentToken(values);
      assert.deepEqual(actual, native(values));
      assert.deepEqual(Object.keys(actual), ["zIndexPopup"]);
      assert.equal(actual.zIndexPopup, values.zIndexPopupBase + 60);
    }
  }
});
