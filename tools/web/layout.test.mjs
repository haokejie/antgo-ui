import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { test } from "node:test";
import { build } from "esbuild";

test("Layout.Sider media queries use all seven pinned native thresholds", async () => {
  const require = createRequire(import.meta.url);
  const source = await readFile(require.resolve("antd/es/layout/Sider.js"), "utf8");
  const dimensions = /const dimensionMaxMap = \{([^}]+)\}/.exec(source);
  assert.ok(dimensions, "missing upstream Sider breakpoint table");
  const widths = [...dimensions[1].matchAll(/(\w+): '(\d+\.\d+px)'/g)];
  assert.deepEqual(
    widths.map(([, name]) => name),
    ["xs", "sm", "md", "lg", "xl", "xxl", "xxxl"],
  );
  const bundle = await build({
    entryPoints: [new URL("../../internal/browser/shared/layout.ts", import.meta.url).pathname],
    bundle: true,
    format: "esm",
    platform: "node",
    write: false,
  });
  const { queryFor } = await import(
    `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
  );
  for (const [, name, width] of widths)
    assert.equal(queryFor(name), `screen and (max-width: ${width})`);
});
