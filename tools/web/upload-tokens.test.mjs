import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { test } from "node:test";
import { transform } from "esbuild";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
const { prepareComponentToken: original } = require("antd/lib/upload/style"),
  { theme } = require("antd"),
  source = await readFile(
    new URL("../../internal/schema/theme/source/components/upload.ts", import.meta.url),
    "utf8",
  ),
  built = await transform(source, { loader: "ts", format: "esm" }),
  { prepareComponentToken } = await import(
    `data:text/javascript;base64,${Buffer.from(built.code).toString("base64")}`
  );
test("Upload keeps its two pinned token defaults and unrounded picture size across algorithms", () => {
  for (const algorithm of [
    theme.defaultAlgorithm,
    theme.darkAlgorithm,
    theme.compactAlgorithm,
    [theme.darkAlgorithm, theme.compactAlgorithm],
  ]) {
    const token = theme.getDesignToken({ algorithm });
    for (const changes of [
      {},
      { controlHeightLG: 0, colorIcon: "transparent" },
      { controlHeightLG: 31.25, colorIcon: "rebeccapurple" },
    ]) {
      const input = { ...token, ...changes },
        actual = prepareComponentToken(input);
      assert.deepEqual(actual, original(input));
      assert.deepEqual(Object.keys(actual), ["actionsColor", "pictureCardSize"]);
      assert.equal(actual.pictureCardSize, input.controlHeightLG * 2.55);
    }
  }
});
