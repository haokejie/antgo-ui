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

test("Modal method Provider icons retain empty values and replace as one defaults object", () => {
  const modal = {
    semantic,
    infoIcon: { kind: "null" },
    successIcon: { kind: "bool", boolean: false },
    errorIcon: { kind: "number", number: 0 },
    warningIcon: { kind: "text", text: "" },
  };
  assert.doesNotThrow(() => configuration({ modal }));
  const parent = resolveConfiguration({ modal });
  assert.equal(resolveConfiguration({}, parent).modal, modal);
  assert.equal(resolveConfiguration({ modal: { semantic } }, parent).modal.infoIcon, undefined);
});

test("Modal method Provider icons validate the actual content registry", () => {
  const name = "go:modal-icon@1";
  const registry = { stamp: "a".repeat(64), names: [name] };
  const ref = { kind: "ref", ref: { name, registry: registry.stamp } };
  for (const field of ["infoIcon", "successIcon", "errorIcon", "warningIcon"]) {
    const modal = { semantic, [field]: ref };
    assert.doesNotThrow(() => configuration({ modal }, undefined, registry));
    assert.throws(() => configuration({ modal }));
    assert.throws(() =>
      configuration({ modal }, undefined, { ...registry, stamp: "b".repeat(64) }),
    );
  }
});
