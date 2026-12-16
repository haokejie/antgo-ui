import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

let directory, configuration;
before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "antgo-tour-config-"));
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
    "cover",
    "close",
    "mask",
    "section",
    "footer",
    "actions",
    "indicator",
    "indicators",
    "header",
    "title",
    "description",
  ],
  stamp = "a".repeat(64),
  ref = { name: "go:tour-defaults@1", component: "Tour", registry: stamp },
  registry = { stamp, definitions: [{ name: ref.name, component: "Tour" }] },
  contentRef = { name: "go:tour-close@1", registry: stamp },
  contents = { stamp, names: [contentRef.name] };

test("Tour Provider retains twelve parts, inherited absence and whole-object replacement", () => {
  const defaults = {
    semantic: semantic({
      class: "tour-provider",
      resolve: ref,
      style: { opacity: "0.7" },
      classNames: Object.fromEntries(parts.map((part) => [part, `tour-${part}`])),
      styles: parts.map((part) => ({ part, properties: { "letter-spacing": "0.2px" } })),
    }),
    closeIcon: { kind: "ref", ref: contentRef },
  };
  const parent = configuration.resolveConfiguration(
    { tour: defaults },
    undefined,
    registry,
    contents,
  );
  assert.deepEqual(
    configuration.resolveConfiguration({}, parent, registry, contents).tour,
    defaults,
  );
  const empty = { semantic: semantic() };
  assert.deepEqual(
    configuration.resolveConfiguration({ tour: empty }, parent, registry, contents).tour,
    empty,
  );
  assert.throws(() => configuration.configuration({ tour: defaults }, undefined, contents));
  assert.throws(() => configuration.configuration({ tour: defaults }, registry));
});

test("Tour Provider keeps absent, null, false and empty-text closeIcon distinct", () => {
  for (const closeIcon of [
    undefined,
    { kind: "null" },
    { kind: "bool", boolean: false },
    { kind: "bool", boolean: true },
    { kind: "text", text: "" },
    { kind: "text", text: "Dismiss" },
  ]) {
    const defaults = { semantic: semantic(), ...(closeIcon ? { closeIcon } : {}) };
    assert.deepEqual(configuration.configuration({ tour: defaults }).tour, defaults);
  }
});

test("Tour Provider rejects unknown parts, invalid CSS and unresolved capabilities", () => {
  for (const defaults of [
    { semantic: semantic({ classNames: { arrow: "invalid" } }) },
    { semantic: semantic({ styles: [{ part: "popup", properties: {} }] }) },
    { semantic: semantic({ style: { opacity: "0.7; color:red" } }) },
    { semantic: semantic({ resolve: { ...ref, component: "Modal" } }) },
    { semantic: semantic({ resolve: { ...ref, registry: "b".repeat(64) } }) },
    {
      semantic: semantic(),
      closeIcon: { kind: "ref", ref: { ...contentRef, registry: "b".repeat(64) } },
    },
  ])
    assert.throws(() => configuration.configuration({ tour: defaults }, registry, contents));
});
