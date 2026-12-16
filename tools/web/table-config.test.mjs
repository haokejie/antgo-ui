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

test("Table scroll preserves empty overrides and zero/false declarations", () => {
  const semantic = { class: "", style: {}, classNames: {}, styles: [] };
  const parent = api.resolveConfiguration({
    table: { semantic, rowKey: "id", scroll: { x: 800, y: 240 } },
  });
  const child = api.resolveConfiguration({ table: { semantic, rowKey: "", scroll: {} } }, parent);
  assert.deepEqual(child.table.scroll, {});
  assert.deepEqual(parent.table.scroll, { x: 800, y: 240 });
  const scroll = { x: 0, y: "", scrollToFirstRowOnChange: false };
  assert.deepEqual(
    api.resolveConfiguration({ table: { semantic, rowKey: "", scroll } }).table.scroll,
    scroll,
  );
  for (const scroll of [{ x: false }, { y: true }, { x: null }, { y: [] }])
    assert.throws(() => api.configuration({ table: { semantic, rowKey: "", scroll } }));
});

test("Table defaults retain canonical nested parts and replace the whole inherited object", () => {
  const table = {
    semantic: {
      class: "parent",
      style: { width: "600px" },
      classNames: { "header.wrapper": "heading" },
      styles: [{ part: "pagination.item", properties: { color: "red" } }],
    },
    rowKey: "id",
  };
  const parent = api.resolveConfiguration({ table });
  assert.deepEqual(parent.table, table);
  assert.deepEqual(api.resolveConfiguration({}, parent).table, table);
  const empty = {
    semantic: { class: "", style: {}, classNames: {}, styles: [] },
    rowKey: "",
  };
  assert.deepEqual(api.resolveConfiguration({ table: empty }, parent).table, empty);
  assert.deepEqual(parent.table, table);
  for (const invalid of [
    { ...empty, rowKey: 42 },
    { ...empty, semantic: { ...empty.semantic, classNames: { unknown: "bad" } } },
    { ...empty, semantic: { ...empty.semantic, style: { marginLeft: "1px" } } },
  ])
    assert.throws(() => api.configuration({ table: invalid }));
});
