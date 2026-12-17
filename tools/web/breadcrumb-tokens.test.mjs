import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
const { theme } = require("antd");
const native = require("antd/lib/breadcrumb/style").prepareComponentToken;
const output = await build({
  entryPoints: [
    fileURLToPath(
      new URL("../../internal/schema/theme/source/components/breadcrumb.ts", import.meta.url),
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

test("Breadcrumb keeps all native color, icon and separator defaults across theme algorithms", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const override of [
      {},
      {
        marginXS: 0,
        fontSize: 19,
        colorText: "#123456",
        colorTextDescription: "rgba(10,20,30,0.5)",
      },
    ]) {
      const values = { ...token, ...override };
      const actual = prepareComponentToken(values);
      assert.deepEqual(actual, native(values));
      assert.deepEqual(Object.keys(actual), [
        "itemColor",
        "lastItemColor",
        "iconFontSize",
        "linkColor",
        "linkHoverColor",
        "separatorColor",
        "separatorMargin",
      ]);
    }
  }
});
