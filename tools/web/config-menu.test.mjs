import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

let directory, configuration;
before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "antgo-menu-config-"));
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

test("Menu Provider preserves twelve semantic parts and whole-object replacement", () => {
  const parts = [
    "root",
    "itemTitle",
    "list",
    "item",
    "itemIcon",
    "itemContent",
    "popup.root",
    "subMenu.item",
    "subMenu.itemTitle",
    "subMenu.list",
    "subMenu.itemContent",
    "subMenu.itemIcon",
  ];
  const parent = configuration.resolveConfiguration({
    menu: {
      semantic: semantic({
        class: "provider",
        classNames: Object.fromEntries(parts.map((part, index) => [part, `part-${index}`])),
        styles: parts.map((part) => ({ part, properties: { color: "red" } })),
      }),
    },
  });
  assert.deepEqual(configuration.resolveConfiguration({}, parent).menu, parent.menu);
  assert.deepEqual(
    configuration.resolveConfiguration({ menu: { semantic: semantic() } }, parent).menu,
    {
      semantic: semantic(),
    },
  );
  for (const field of ["classNames", "styles"]) {
    const value =
      field === "classNames"
        ? { unknown: "invalid" }
        : [{ part: "subMenu.unknown", properties: { color: "red" } }];
    assert.throws(() =>
      configuration.configuration({ menu: { semantic: semantic({ [field]: value }) } }),
    );
  }
});

test("Menu Provider validates resolver and expand-icon root capabilities", () => {
  const stamp = "a".repeat(64);
  const ref = { name: "go:menu-defaults@1", component: "Menu", registry: stamp };
  const icon = { name: "go:menu-expand@1", registry: stamp };
  const semantics = { stamp, definitions: [{ name: ref.name, component: ref.component }] };
  const contents = { stamp, names: [icon.name], roots: [icon.name] };
  const input = { menu: { semantic: semantic({ resolve: ref }), expandIcon: icon } };
  assert.doesNotThrow(() => configuration.configuration(input, semantics, contents));
  assert.throws(() => configuration.configuration(input, semantics, { ...contents, roots: [] }));
  assert.throws(() =>
    configuration.configuration(input, { ...semantics, definitions: [] }, contents),
  );
  assert.throws(() =>
    configuration.configuration(
      { menu: { semantic: semantic({ resolve: { ...ref, component: "Input" } }) } },
      semantics,
    ),
  );
});
