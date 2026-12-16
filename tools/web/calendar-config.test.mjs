import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

let directory, configuration;
before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "antgo-calendar-config-"));
  const output = path.join(directory, "configuration.mjs");
  await build({
    entryPoints: [
      new URL("../../internal/browser/shared/configuration.ts", import.meta.url).pathname,
    ],
    bundle: true,
    platform: "node",
    format: "esm",
    outfile: output,
  });
  configuration = await import(pathToFileURL(output).href);
});
after(async () => {
  if (directory) await rm(directory, { recursive: true, force: true });
});
const semantic = (extra = {}) => ({ class: "", style: {}, classNames: {}, styles: [], ...extra }),
  parts = ["root", "header", "body", "content", "item", "itemContent"],
  stamp = "a".repeat(64),
  ref = { name: "go:calendar-defaults@1", component: "Calendar", registry: stamp },
  registry = { stamp, definitions: [{ name: ref.name, component: "Calendar" }] };

test("Calendar Provider retains six parts, inherited absence and whole-object replacement", () => {
  const defaults = semantic({
    class: "calendar-provider",
    resolve: ref,
    style: { width: "300px" },
    classNames: Object.fromEntries(parts.map((part) => [part, `calendar-${part}`])),
    styles: parts.map((part) => ({ part, properties: { opacity: "0.7" } })),
  });
  const parent = configuration.resolveConfiguration({ calendar: defaults }, undefined, registry);
  assert.deepEqual(configuration.resolveConfiguration({}, parent, registry).calendar, defaults);
  const empty = semantic();
  assert.deepEqual(
    configuration.resolveConfiguration({ calendar: empty }, parent, registry).calendar,
    empty,
  );
  assert.throws(() => configuration.configuration({ calendar: defaults }));
});

test("Calendar Provider rejects unknown parts, invalid CSS and mismatched resolver capabilities", () => {
  for (const defaults of [
    semantic({ classNames: { cell: "invalid" } }),
    semantic({ styles: [{ part: "popup.root", properties: {} }] }),
    semantic({ style: { opacity: "0.7; color:red" } }),
    semantic({ resolve: { ...ref, component: "DatePicker" } }),
    semantic({ resolve: { ...ref, registry: "b".repeat(64) } }),
  ])
    assert.throws(() => configuration.configuration({ calendar: defaults }, registry));
});
