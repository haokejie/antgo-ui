import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

let directory, configuration;
before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "antgo-mentions-config-"));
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
const parts = ["root", "textarea", "popup", "suffix"],
  stamp = "a".repeat(64),
  ref = { name: "go:mentions-defaults@1", component: "Mentions", registry: stamp },
  registry = { stamp, definitions: [{ name: ref.name, component: "Mentions" }] },
  contentRef = { name: "go:mentions-clear@1", registry: stamp },
  contents = { stamp, names: [contentRef.name] };

test("Mentions Provider retains four parts, inherited absence and whole-object replacement", () => {
  const defaults = {
    semantic: semantic({
      class: "mentions-provider",
      resolve: ref,
      style: { width: "240px" },
      classNames: Object.fromEntries(parts.map((part) => [part, `mentions-${part}`])),
      styles: parts.map((part) => ({ part, properties: { opacity: "0.7" } })),
    }),
    variant: "filled",
    allowClear: {
      enabled: true,
      object: true,
      icon: { kind: "ref", ref: contentRef },
      disabled: false,
    },
  };
  const parent = configuration.resolveConfiguration(
    { mentions: defaults },
    undefined,
    registry,
    contents,
  );
  assert.deepEqual(
    configuration.resolveConfiguration({}, parent, registry, contents).mentions,
    defaults,
  );
  const empty = { semantic: semantic(), variant: "" };
  assert.deepEqual(
    configuration.resolveConfiguration({ mentions: empty }, parent, registry, contents).mentions,
    empty,
  );
  assert.throws(() => configuration.configuration({ mentions: defaults }, undefined, contents));
  assert.throws(() => configuration.configuration({ mentions: defaults }, registry));
});

test("Mentions Provider preserves false, true, empty clear objects and explicit disabled false", () => {
  for (const allowClear of [
    undefined,
    { enabled: false, object: false },
    { enabled: true, object: false },
    { enabled: true, object: true },
    { enabled: true, object: true, disabled: false },
    { enabled: true, object: true, disabled: true, icon: { kind: "null" } },
  ]) {
    const defaults = { semantic: semantic(), variant: "", ...(allowClear ? { allowClear } : {}) };
    assert.deepEqual(configuration.configuration({ mentions: defaults }).mentions, defaults);
  }
});

test("Mentions Provider rejects invalid semantic capabilities and malformed clear unions", () => {
  for (const defaults of [
    { semantic: semantic({ classNames: { input: "invalid" } }) },
    { semantic: semantic({ styles: [{ part: "popup.root", properties: {} }] }) },
    { semantic: semantic({ style: { opacity: "0.7; color:red" } }) },
    { semantic: semantic({ resolve: { ...ref, component: "Input" } }) },
    { semantic: semantic({ resolve: { ...ref, registry: "b".repeat(64) } }) },
    { semantic: semantic(), variant: "invalid" },
    { semantic: semantic(), allowClear: { enabled: false, object: true } },
    { semantic: semantic(), allowClear: { enabled: true, object: false, disabled: false } },
    { semantic: semantic(), allowClear: { enabled: true, object: true, disabled: null } },
    {
      semantic: semantic(),
      allowClear: {
        enabled: true,
        object: true,
        icon: { kind: "ref", ref: { ...contentRef, registry: "b".repeat(64) } },
      },
    },
  ])
    assert.throws(() =>
      configuration.configuration({ mentions: { variant: "", ...defaults } }, registry, contents),
    );
});
