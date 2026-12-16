import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

let directory, configuration;
before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "antgo-transfer-config-"));
  const output = path.join(directory, "configuration.mjs");
  await build({
    entryPoints: [
      new URL("../../internal/browser/shared/configuration.ts", import.meta.url).pathname,
    ],
    platform: "node",
    format: "esm",
    bundle: true,
    outfile: output,
  });
  configuration = await import(pathToFileURL(output).href);
});
after(async () => {
  if (directory) await rm(directory, { recursive: true, force: true });
});

const semantic = (extra = {}) => ({ class: "", style: {}, classNames: {}, styles: [], ...extra });
const parts = [
  "root",
  "section",
  "header",
  "title",
  "body",
  "list",
  "item",
  "itemIcon",
  "itemContent",
  "footer",
  "actions",
  "source.section",
  "source.header",
  "source.title",
  "source.body",
  "source.list",
  "source.item",
  "source.itemIcon",
  "source.itemContent",
  "source.footer",
  "target.section",
  "target.header",
  "target.title",
  "target.body",
  "target.list",
  "target.item",
  "target.itemIcon",
  "target.itemContent",
  "target.footer",
];
const stamp = "a".repeat(64);
const ref = { name: "go:transfer-defaults@1", component: "Transfer", registry: stamp };
const registry = { stamp, definitions: [{ name: ref.name, component: "Transfer" }] };
const contentRef = { name: "go:transfer-selections@1", registry: stamp };
const contents = { stamp, names: [contentRef.name] };

test("Transfer Provider preserves all parts and replaces the inherited object", () => {
  const defaults = {
    semantic: semantic({
      class: "transfer-provider",
      style: { width: "240px" },
      resolve: ref,
      classNames: Object.fromEntries(parts.map((part) => [part, `transfer-${part}`])),
      styles: parts.map((part) => ({ part, properties: { opacity: "0.7" } })),
    }),
    selectionsIcon: { kind: "ref", ref: contentRef },
  };
  assert.doesNotThrow(() =>
    configuration.configuration({ transfer: defaults }, registry, contents),
  );
  const parent = configuration.resolveConfiguration(
    { transfer: defaults },
    undefined,
    registry,
    contents,
  );
  assert.deepEqual(
    configuration.resolveConfiguration({}, parent, registry, contents).transfer,
    defaults,
  );
  const replacement = { semantic: semantic() };
  assert.deepEqual(
    configuration.resolveConfiguration({ transfer: replacement }, parent, registry, contents)
      .transfer,
    replacement,
  );
  assert.throws(() => configuration.configuration({ transfer: defaults }, undefined, contents));
  assert.throws(() => configuration.configuration({ transfer: defaults }, registry));
});

test("Transfer Provider keeps selections-icon absence, null, false, empty text and zero", () => {
  for (const selectionsIcon of [
    undefined,
    { kind: "null" },
    { kind: "bool", boolean: false },
    { kind: "text", text: "" },
    { kind: "number", number: 0 },
  ]) {
    const defaults = { semantic: semantic(), ...(selectionsIcon ? { selectionsIcon } : {}) };
    assert.deepEqual(configuration.configuration({ transfer: defaults }).transfer, defaults);
  }
});

test("Transfer Provider rejects invalid parts, CSS and registry capabilities", () => {
  for (const defaults of [
    { semantic: semantic({ classNames: { content: "invalid" } }) },
    { semantic: semantic({ styles: [{ part: "popup.root", properties: {} }] }) },
    { semantic: semantic({ style: { opacity: "0.7; color:red" } }) },
    { semantic: semantic({ resolve: { ...ref, component: "Image" } }) },
    { semantic: semantic({ resolve: { ...ref, registry: "b".repeat(64) } }) },
    { semantic: semantic({ resolve: { ...ref, name: "go:unknown@1" } }) },
    {
      semantic: semantic(),
      selectionsIcon: { kind: "ref", ref: { ...contentRef, registry: "b".repeat(64) } },
    },
    {
      semantic: semantic(),
      selectionsIcon: { kind: "ref", ref: { ...contentRef, name: "go:unknown@1" } },
    },
    { semantic: semantic(), selectionsIcon: { kind: "text", text: "Close", boolean: false } },
  ]) {
    assert.throws(() => configuration.configuration({ transfer: defaults }, registry, contents));
  }
});
