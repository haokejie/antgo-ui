import assert from "node:assert/strict";
import { before, test } from "node:test";
import { build } from "esbuild";

let api;
before(async () => {
  const result = await build({
    entryPoints: [
      new URL("../../internal/browser/shared/configuration.ts", import.meta.url).pathname,
    ],
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
  });
  api = await import(
    `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
  );
});

test("RangePicker replaces its small defaults object independently of DatePicker semantics", () => {
  const date = {
    semantic: { class: "date", style: {}, classNames: {}, styles: [] },
    variant: "underlined",
  };
  const range = {
    class: "range",
    style: { width: "320px" },
    variant: "filled",
    separator: { kind: "text", text: "through" },
  };
  const parent = api.resolveConfiguration({ datePicker: date, rangePicker: range });
  assert.deepEqual(parent.rangePicker, range);
  assert.deepEqual(api.resolveConfiguration({}, parent).rangePicker, range);
  const empty = { class: "", style: {}, variant: "" };
  const child = api.resolveConfiguration({ rangePicker: empty }, parent);
  assert.deepEqual(child.rangePicker, empty);
  assert.deepEqual(child.datePicker, date);
  assert.deepEqual(parent.rangePicker, range);
  for (const invalid of [
    { ...empty, variant: "unknown" },
    { ...empty, style: { marginLeft: "3px" } },
    { ...empty, semantic: date.semantic },
  ])
    assert.throws(() => api.configuration({ rangePicker: invalid }));
});
