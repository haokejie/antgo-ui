import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

let directory, configuration;
before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "antgo-notification-config-"));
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
  "list",
  "listContent",
  "wrapper",
  "root",
  "title",
  "description",
  "actions",
  "icon",
  "section",
  "close",
  "progress",
];
const stamp = "a".repeat(64);
const ref = { name: "go:notification-defaults@1", component: "Notification", registry: stamp };
const registry = { stamp, definitions: [{ name: ref.name, component: "Notification" }] };
const contentRef = { name: "go:notification-close@1", registry: stamp };
const contents = { stamp, names: [contentRef.name] };

test("Notification Provider preserves all parts and replaces the inherited object", () => {
  const defaults = {
    semantic: semantic({
      class: "notification-provider",
      style: { width: "240px" },
      resolve: ref,
      classNames: Object.fromEntries(parts.map((part) => [part, `notification-${part}`])),
      styles: parts.map((part) => ({ part, properties: { opacity: "0.7" } })),
    }),
    closeIcon: { kind: "ref", ref: contentRef },
  };
  assert.doesNotThrow(() =>
    configuration.configuration({ notification: defaults }, registry, contents),
  );
  const parent = configuration.resolveConfiguration(
    { notification: defaults },
    undefined,
    registry,
    contents,
  );
  assert.deepEqual(
    configuration.resolveConfiguration({}, parent, registry, contents).notification,
    defaults,
  );
  const replacement = { semantic: semantic() };
  assert.deepEqual(
    configuration.resolveConfiguration({ notification: replacement }, parent, registry, contents)
      .notification,
    replacement,
  );
  assert.throws(() => configuration.configuration({ notification: defaults }, undefined, contents));
  assert.throws(() => configuration.configuration({ notification: defaults }, registry));
});

test("Notification Provider keeps close-icon absence, null, false, empty text and zero", () => {
  for (const closeIcon of [
    undefined,
    { kind: "null" },
    { kind: "bool", boolean: false },
    { kind: "text", text: "" },
    { kind: "number", number: 0 },
  ]) {
    const defaults = { semantic: semantic(), ...(closeIcon ? { closeIcon } : {}) };
    assert.deepEqual(
      configuration.configuration({ notification: defaults }).notification,
      defaults,
    );
  }
});

test("Notification Provider rejects invalid parts, CSS and registry capabilities", () => {
  for (const defaults of [
    { semantic: semantic({ classNames: { content: "invalid" } }) },
    { semantic: semantic({ styles: [{ part: "popup.root", properties: {} }] }) },
    { semantic: semantic({ style: { opacity: "0.7; color:red" } }) },
    { semantic: semantic({ resolve: { ...ref, component: "Image" } }) },
    { semantic: semantic({ resolve: { ...ref, registry: "b".repeat(64) } }) },
    { semantic: semantic({ resolve: { ...ref, name: "go:unknown@1" } }) },
    {
      semantic: semantic(),
      closeIcon: { kind: "ref", ref: { ...contentRef, registry: "b".repeat(64) } },
    },
    {
      semantic: semantic(),
      closeIcon: { kind: "ref", ref: { ...contentRef, name: "go:unknown@1" } },
    },
    { semantic: semantic(), closeIcon: { kind: "text", text: "Close", boolean: false } },
  ]) {
    assert.throws(() =>
      configuration.configuration({ notification: defaults }, registry, contents),
    );
  }
});
