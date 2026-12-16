import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";

const bundled = await build({
  entryPoints: [
    new URL("../../internal/browser/shared/configuration.ts", import.meta.url).pathname,
  ],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const { configuration, resolveConfiguration } = await import(
  `data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString("base64")}`
);
const empty = { class: "", style: {}, classNames: {}, styles: [] };
test("Listy Provider keeps three parts and replaces defaults without replacing global virtual", () => {
  const defaults = {
    ...empty,
    class: "parent",
    classNames: { root: "list", item: "row", groupHeader: "group" },
    styles: [{ part: "groupHeader", properties: { color: "red" } }],
  };
  assert.doesNotThrow(() => configuration({ listy: defaults, virtual: true }));
  const parent = resolveConfiguration({ listy: defaults, virtual: true });
  assert.equal(resolveConfiguration({}, parent).listy, defaults);
  const local = resolveConfiguration({ listy: empty }, parent);
  assert.equal(local.listy, empty);
  assert.equal(local.virtual, true);
  for (const part of ["group", "header", "list"]) {
    assert.throws(() => configuration({ listy: { ...empty, classNames: { [part]: "invalid" } } }));
    assert.throws(() =>
      configuration({ listy: { ...empty, styles: [{ part, properties: { color: "red" } }] } }),
    );
  }
});
