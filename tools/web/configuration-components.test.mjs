import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

let directory, configuration;
before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "antgo-component-config-"));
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
const components = [
  ["typography", "Typography", ["root", "actions", "action", "textarea"]],
  ["masonry", "Masonry", ["root", "item"]],
  ["slider", "Slider", ["root", "tracks", "track", "rail", "handle"]],
  ["tree", "Tree", ["root", "item", "itemIcon", "itemTitle", "itemSwitcher"]],
];

test("Upload Accept 对象及独立 Filter 保持互斥，局部配置整体替换", () => {
  const string = (scalar) => ({ kind: "string", scalar });
  const object = (fields) => ({ kind: "object", object: { fields } });
  const filtered = {
    semantic: semantic(),
    accept: object({ format: string(".txt") }),
    acceptFilter: { op: "value" },
  };
  assert.doesNotThrow(() => configuration.configuration({ upload: filtered }));
  assert.doesNotThrow(() =>
    configuration.configuration({
      upload: {
        semantic: semantic(),
        accept: object({ format: { kind: "null" }, filter: string("native") }),
      },
    }),
  );
  const parent = configuration.resolveConfiguration({ upload: filtered });
  assert.equal(configuration.resolveConfiguration({}, parent).upload, filtered);
  const local = { semantic: semantic(), accept: string("") };
  assert.equal(configuration.resolveConfiguration({ upload: local }, parent).upload, local);
  for (const accept of [
    undefined,
    { kind: "null" },
    string(".txt"),
    object({ filter: string("native") }),
  ])
    assert.throws(() => configuration.configuration({ upload: { ...filtered, accept } }));
  for (const fields of [
    { extra: string("") },
    { filter: string("unknown") },
    { filter: { kind: "undefined" } },
    { format: { kind: "boolean", scalar: true } },
  ])
    assert.throws(() =>
      configuration.configuration({ upload: { semantic: semantic(), accept: object(fields) } }),
    );
});

test("Image Provider preserves nested semantics, nullish fallback and exclusive preview mask", () => {
  const parts = [
    "root",
    "image",
    "cover",
    "placeholder.progress.root",
    "placeholder.progress.content",
    "placeholder.progress.rail",
    "placeholder.progress.indicator",
    "popup.root",
    "popup.mask",
    "popup.body",
    "popup.footer",
    "popup.actions",
    "popup.close",
  ];
  const stamp = "a".repeat(64);
  const ref = { name: "go:image-defaults@1", component: "Image", registry: stamp };
  const registry = { stamp, definitions: [{ name: ref.name, component: "Image" }] };
  const defaults = {
    semantic: semantic({
      resolve: ref,
      classNames: Object.fromEntries(parts.map((part) => [part, `image-${part}`])),
      styles: parts.map((part) => ({ part, properties: { opacity: "0.7" } })),
    }),
    fallback: "",
    preview: {
      mask: { boolean: false },
      classNames: { "popup.root": "declared-preview" },
      styles: [],
    },
  };
  assert.doesNotThrow(() => configuration.configuration({ image: defaults }, registry));
  const parent = configuration.resolveConfiguration({ image: defaults }, undefined, registry);
  assert.deepEqual(configuration.resolveConfiguration({}, parent, registry).image, defaults);
  const replacement = { semantic: semantic() };
  assert.deepEqual(
    configuration.resolveConfiguration({ image: replacement }, parent, registry).image,
    replacement,
    "an explicit Image object replaces inherited fallback, preview and resolver together",
  );
  for (const invalid of [
    {
      ...defaults,
      semantic: semantic({ classNames: { "placeholder.progress.track": "invalid" } }),
    },
    { ...defaults, preview: { ...defaults.preview, mask: { boolean: false, blur: true } } },
    {
      ...defaults,
      preview: { ...defaults.preview, styles: [{ part: "popup.image", properties: {} }] },
    },
    { ...defaults, semantic: semantic({ resolve: { ...ref, component: "Input" } }) },
  ])
    assert.throws(() => configuration.configuration({ image: invalid }, registry));
  assert.throws(() => configuration.configuration({ image: defaults }));
});

for (const [name, component, parts] of components) {
  test(`${component} Provider preserves its exact parts and validates registered resolvers`, () => {
    const stamp = "a".repeat(64),
      ref = { name: `go:${name}-defaults@1`, component, registry: stamp },
      registry = { stamp, definitions: [{ name: ref.name, component }] },
      defaults = semantic({
        class: `${name}-provider`,
        style: { width: "240px" },
        classNames: Object.fromEntries(parts.map((part) => [part, `${name}-${part}`])),
        styles: parts.map((part) => ({ part, properties: { opacity: "0.7" } })),
        resolve: ref,
      }),
      input = { [name]: defaults };
    assert.doesNotThrow(() => configuration.configuration(input, registry));
    const parent = configuration.resolveConfiguration(input, undefined, registry);
    assert.deepEqual(configuration.resolveConfiguration({}, parent, registry)[name], defaults);
    assert.deepEqual(
      configuration.resolveConfiguration({ [name]: semantic() }, parent, registry)[name],
      semantic(),
      "a supplied empty component object replaces all inherited declarations and the resolver",
    );
    for (const invalid of [
      { classNames: { unknown: "invalid" } },
      { styles: [{ part: "unknown", properties: { color: "red" } }] },
      { resolve: { ...ref, component: "Input" } },
      { resolve: { ...ref, registry: "b".repeat(64) } },
      { resolve: { ...ref, name: "go:missing-defaults@1" } },
    ]) {
      assert.throws(() => configuration.configuration({ [name]: semantic(invalid) }, registry));
    }
    assert.throws(() => configuration.configuration(input));
    assert.throws(() => configuration.configuration(input, { ...registry, definitions: [] }));
  });
}

test("List Provider accepts ordinary root style and only actions/extra item semantics", () => {
  const defaults = {
    class: "list-provider",
    style: { part: "", properties: { width: "240px", color: "red" } },
    item: semantic({
      classNames: { actions: "list-actions", extra: "list-extra" },
      styles: [
        { part: "actions", properties: { opacity: "0.7" } },
        { part: "extra", properties: { color: "blue" } },
      ],
    }),
  };
  assert.doesNotThrow(() => configuration.configuration({ list: defaults }));
  const parent = configuration.resolveConfiguration({ list: defaults });
  assert.deepEqual(configuration.resolveConfiguration({}, parent).list, defaults);
  const empty = { class: "", style: { part: "", properties: {} } };
  assert.deepEqual(configuration.resolveConfiguration({ list: empty }, parent).list, empty);
  assert.doesNotThrow(() => configuration.configuration({ list: { ...empty, item: semantic() } }));
  for (const item of [
    { class: "unsupported" },
    { style: { color: "red" } },
    { resolve: { name: "go:list-defaults@1", component: "List", registry: "a".repeat(64) } },
    { classNames: { root: "unsupported" } },
    { styles: [{ part: "root", properties: { color: "red" } }] },
    { classNames: { item: "unsupported" } },
  ]) {
    assert.throws(() => configuration.configuration({ list: { ...empty, item: semantic(item) } }));
  }
  assert.throws(
    () =>
      configuration.configuration({
        list: { ...empty, style: { part: "", properties: { "Bad-Property": "red" } } },
      }),
    "ordinary root style is validated instead of ignored",
  );
  for (const unknown of [
    { classNames: { root: "unsupported" } },
    { styles: [{ part: "root", properties: { color: "red" } }] },
    { resolve: { name: "go:list-defaults@1", component: "List", registry: "a".repeat(64) } },
  ]) {
    assert.throws(() => configuration.configuration({ list: { ...empty, ...unknown } }));
  }
});
