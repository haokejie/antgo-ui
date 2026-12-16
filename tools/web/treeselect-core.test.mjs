import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dir = await mkdtemp(path.join(tmpdir(), "antgo-treeselect-core-"));
after(() => rm(dir, { recursive: true, force: true }));
const bundle = await build({
  absWorkingDir: root,
  entryPoints: ["components/treeselect/logic.ts"],
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
  nodePaths: [path.join(root, "tools/web/node_modules")],
});
const target = path.join(dir, "logic.mjs");
await writeFile(target, bundle.outputFiles[0].text);
const { prepare, spec, preparedSpec, presentation, readState } = await import(
  pathToFileURL(target)
);
const keySource = (kind, props = {}) => ({
  kind,
  codec: { kind: "array", nullable: true, items: { kind: "number" } },
  controlled: false,
  ...props,
});
const config = (props = {}) => ({
  treeData: [
    { value: "a", key: 1, title: "Alpha", children: [{ value: "b", key: 2, title: "Beta" }] },
  ],
  fieldNames: { label: "", value: "value", children: "children" },
  valueCodec: { kind: "string", nullable: true },
  controlled: false,
  multiple: false,
  treeCheckStrictly: false,
  labelInValue: false,
  expanded: keySource("expanded"),
  loaded: keySource("loaded"),
  treeDefaultExpandAll: false,
  search: {},
  searchControlled: false,
  openControlled: false,
  disabled: false,
  listHeight: 256,
  listItemHeight: 28,
  treeLine: false,
  baseRoot: "test-root",
  treeRoot: "test-tree-root",
  selectPrefix: "ant-select",
  prefix: "ant-tree-select",
  treePrefix: "ant-select-tree",
  hookTreePrefix: "ant-select-tree",
  rootPrefix: "ant",
  iconPrefix: "anticon",
  hashClass: "",
  rootClass: "",
  callerClass: "",
  rtl: false,
  zeroRuntime: false,
  semantics: [{ key: "false:outlined:", classNames: {}, styles: [] }],
  sources: [],
  ...props,
});
test("selected values and independent expansion keys unwrap their own codecs", () => {
  const c = config({
    valueCodec: { kind: "value" },
    value: { kind: "string", scalar: "b" },
    expanded: keySource("expanded", {
      codec: { kind: "array", items: { kind: "value" } },
      value: [{ kind: "number", number: "1" }],
      controlled: true,
    }),
  });
  assert.equal(spec(c).value, "b");
  assert.deepEqual(spec(c).treeExpandedKeys, [1]);
  assert.equal(prepare({ config: c }).presentation.baseSelect.displayValues[0].label, "Beta");
  assert.equal(Object.hasOwn(spec(config()), "value"), false);
  assert.equal(spec(config({ value: null })).value, null);
  assert.deepEqual(
    spec(config({ valueCodec: { kind: "array", items: { kind: "string" } }, value: [] })).value,
    [],
  );
});
test("omitted showSearch stays omitted in both native BaseSelect modes", () => {
  for (const multiple of [false, true]) {
    const c = config({ multiple });
    assert.equal(Object.hasOwn(spec(c), "showSearch"), false);
    assert.equal(prepare({ config: c }).presentation.baseSelect.showSearch, undefined);
  }
  assert.equal(spec(config({ search: { enabled: false } })).showSearch, false);
  assert.equal(spec(config({ search: { enabled: true } })).showSearch, true);
});
test("cold popup projection does not mount the runtime OptionList", () => {
  const c = config({ search: { enabled: true }, searchValue: "missing" });
  const p = prepare({ config: c });
  assert.equal(p.presentation.tree, null);
  assert.equal(p.popupPresentation.tree, null);
  assert.ok(p.treeSourcePresentation.tree);
  assert.equal(p.presentation.renderContext.optionListMounted, false);
  assert.equal(p.treeSourcePresentation.renderContext.optionListMounted, true);
  assert.equal(presentation(readState(p.state, spec(c)), spec(c)).tree, null);
});
test("renderer context preserves original half checked order and declaration presence", () => {
  const context = {
    value: [{ value: "a", halfChecked: true }, { value: "b" }],
    searchValue: "Beta",
    open: true,
    optionListMounted: true,
    expanded: [],
    loaded: undefined,
  };
  const c = config({ value: "a", renderContext: context });
  const s = preparedSpec(c);
  assert.deepEqual(s.value, context.value);
  assert.deepEqual(s.treeExpandedKeys, []);
  assert.equal(Object.hasOwn(s, "treeLoadedKeys"), true);
  assert.equal(s.treeLoadedKeys, undefined);
  assert.equal(s.optionListMounted, true);
  assert.equal(spec(c).value, "a");
  assert.equal(spec(c).open, false);
});
test("title sources affect original render output without rewriting event node data", () => {
  const c = config({
    value: "b",
    titleLabels: [
      { value: { kind: "string", scalar: "a" }, label: { kind: "string", scalar: "Go Alpha" } },
      {
        value: { kind: "string", scalar: "b" },
        label: {
          kind: "object",
          object: { fields: { content: { kind: "string", scalar: "go-beta" } } },
        },
      },
    ],
  });
  const p = prepare({ config: c });
  assert.deepEqual(p.presentation.baseSelect.displayValues[0].label, { content: "go-beta" });
  assert.equal(p.presentation.mergedTreeData[0].children[0].title, "Beta");
  assert.throws(() => spec(c).treeTitleRender({ value: "unknown" }), /prepared Renderer source/);
});
test("Ant wrapper passes Boolean treeLine and the active semantic item parts", () => {
  const c = config({
    treeLine: { showLeafIcon: false },
    semantics: [
      { key: "one", classNames: { "popup.item": "one" }, styles: [] },
      {
        key: "two",
        classNames: { "popup.item": "two" },
        styles: [{ part: "popup.itemTitle", properties: { color: "red" } }],
      },
    ],
  });
  const s = spec(c, { semanticKey: "two", listItemHeight: 32 });
  assert.equal(s.treeLine, true);
  assert.equal(s.listItemHeight, 32);
  assert.equal(s.classNames.popup.item, "two");
  assert.deepEqual(s.styles.popup.itemTitle, { color: "red" });
});
