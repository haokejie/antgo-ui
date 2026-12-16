import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";

const result = await build({
  entryPoints: [
    new URL("../../internal/browser/shared/configuration.ts", import.meta.url).pathname,
  ],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const { configuration, resolveConfiguration } = await import(
  `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
);
const semantic = { class: "", style: {}, classNames: {}, styles: [] };
test("Cascader Provider uses its twelve parts, icon presence and whole object replacement", () => {
  const parts = [
    "root",
    "prefix",
    "suffix",
    "input",
    "placeholder",
    "content",
    "item",
    "itemContent",
    "itemRemove",
    "popup.root",
    "popup.list",
    "popup.listItem",
  ];
  const defaults = {
    semantic: { ...semantic, classNames: Object.fromEntries(parts.map((p) => [p, "custom"])) },
    variant: "filled",
    clearIcon: { kind: "null" },
  };
  assert.doesNotThrow(() => configuration({ cascader: defaults }));
  const parent = resolveConfiguration({ cascader: defaults });
  assert.equal(resolveConfiguration({}, parent).cascader, defaults);
  const local = { semantic, variant: "" };
  assert.equal(resolveConfiguration({ cascader: local }, parent).cascader, local);
  assert.equal(local.clearIcon, undefined);
  for (const part of ["clear", "popup"])
    assert.throws(() =>
      configuration({
        cascader: {
          ...local,
          semantic: { ...semantic, styles: [{ part, properties: { color: "red" } }] },
        },
      }),
    );
  assert.throws(() => configuration({ cascader: { ...local, allowClear: true } }));
});
