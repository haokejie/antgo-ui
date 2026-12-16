import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

let directory, configuration;
before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "antgo-timepicker-config-"));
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
    "prefix",
    "input",
    "suffix",
    "popup.root",
    "popup.content",
    "popup.item",
    "popup.footer",
    "popup.container",
  ],
  stamp = "a".repeat(64),
  ref = { name: "go:timepicker-defaults@1", component: "TimePicker", registry: stamp },
  registry = { stamp, definitions: [{ name: ref.name, component: "TimePicker" }] },
  contentRef = { name: "go:timepicker-clear@1", registry: stamp },
  contents = { stamp, names: [contentRef.name] };

test("TimePicker Provider retains nine parts, inherited absence and whole-object replacement", () => {
  const defaults = {
    semantic: semantic({
      class: "timePicker-provider",
      resolve: ref,
      style: { width: "240px" },
      classNames: Object.fromEntries(parts.map((part) => [part, `timePicker-${part}`])),
      styles: parts.map((part) => ({ part, properties: { opacity: "0.7" } })),
    }),
    variant: "filled",
    suffixIcon: { kind: "ref", ref: contentRef },
    clearIcon: { kind: "text", text: "Legacy clear" },
    allowClear: {
      enabled: true,
      object: true,
      icon: { kind: "ref", ref: contentRef },
      disabled: false,
    },
  };
  const parent = configuration.resolveConfiguration(
    { timePicker: defaults, datePicker: { semantic: semantic(), variant: "underlined" } },
    undefined,
    registry,
    contents,
  );
  assert.deepEqual(
    configuration.resolveConfiguration({}, parent, registry, contents).timePicker,
    defaults,
  );
  const empty = { semantic: semantic(), variant: "" };
  const snapshot = structuredClone(parent);
  assert.deepEqual(
    configuration.resolveConfiguration({ timePicker: empty }, parent, registry, contents)
      .timePicker,
    empty,
  );
  assert.deepEqual(parent.datePicker, { semantic: semantic(), variant: "underlined" });
  assert.deepEqual(parent, snapshot, "replacement preserves the prior resolved configuration");
  assert.throws(() => configuration.configuration({ timePicker: defaults }, undefined, contents));
  assert.throws(() => configuration.configuration({ timePicker: defaults }, registry));
});

test("TimePicker Provider preserves false, true, empty clear objects and explicit disabled false", () => {
  for (const allowClear of [
    undefined,
    { enabled: false, object: false },
    { enabled: true, object: false },
    { enabled: true, object: true },
    { enabled: true, object: true, disabled: false },
    { enabled: true, object: true, disabled: true, icon: { kind: "null" } },
  ]) {
    const defaults = { semantic: semantic(), variant: "", ...(allowClear ? { allowClear } : {}) };
    assert.deepEqual(configuration.configuration({ timePicker: defaults }).timePicker, defaults);
  }
});

test("TimePicker Provider preserves absent, null, false and empty-text icon presence", () => {
  for (const icon of [
    undefined,
    { kind: "null" },
    { kind: "bool", boolean: false },
    { kind: "bool", boolean: true },
    { kind: "text", text: "" },
  ]) {
    const defaults = {
      semantic: semantic(),
      variant: "",
      ...(icon ? { suffixIcon: icon, clearIcon: icon } : {}),
    };
    assert.deepEqual(configuration.configuration({ timePicker: defaults }).timePicker, defaults);
  }
});

test("TimePicker Provider rejects invalid semantic capabilities and malformed clear unions", () => {
  for (const defaults of [
    { semantic: semantic({ classNames: { clear: "invalid" } }) },
    { semantic: semantic({ classNames: { "popup.body": "invalid" } }) },
    { semantic: semantic({ styles: [{ part: "popup.header", properties: {} }] }) },
    { semantic: semantic({ styles: [{ part: "popup", properties: {} }] }) },
    { semantic: semantic({ style: { opacity: "0.7; color:red" } }) },
    { semantic: semantic({ resolve: { ...ref, component: "DatePicker" } }) },
    { semantic: semantic({ resolve: { ...ref, registry: "b".repeat(64) } }) },
    { semantic: semantic(), variant: "invalid" },
    {
      semantic: semantic(),
      suffixIcon: { kind: "ref", ref: { ...contentRef, registry: "b".repeat(64) } },
    },
    {
      semantic: semantic(),
      clearIcon: { kind: "ref", ref: { ...contentRef, registry: "b".repeat(64) } },
    },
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
      configuration.configuration({ timePicker: { variant: "", ...defaults } }, registry, contents),
    );
});
