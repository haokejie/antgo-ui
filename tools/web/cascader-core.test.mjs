import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dir = await mkdtemp(path.join(tmpdir(), "antgo-cascader-core-"));
after(() => rm(dir, { recursive: true, force: true }));
const bundle = await build({
  absWorkingDir: root,
  entryPoints: ["components/cascader/logic.ts"],
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
  nodePaths: [path.join(root, "tools/web/node_modules")],
});
const target = path.join(dir, "logic.mjs");
await writeFile(target, bundle.outputFiles[0].text);
const { prepare, spec, preparedSpec } = await import(pathToFileURL(target));
const c = (props = {}) => ({
  panel: false,
  multiple: false,
  options: [{ code: "a", title: "Alpha", nodes: [{ code: 1, title: "One" }] }],
  fieldNames: { label: "title", value: "code", children: "nodes" },
  valueCodec: { kind: "array", items: { kind: "string" }, nullable: true },
  controlled: false,
  search: { enabled: false },
  searchControlled: false,
  openControlled: false,
  showCheckedStrategy: "SHOW_PARENT",
  changeOnSelect: false,
  expandTrigger: "click",
  disabled: false,
  baseRoot: "test-root",
  selectPrefix: "ant-select",
  prefix: "ant-cascader",
  rootPrefix: "ant",
  iconPrefix: "anticon",
  hashClass: "",
  rootClass: "",
  callerClass: "",
  rtl: false,
  zeroRuntime: false,
  semantics: [],
  sources: [],
  ...props,
});
test("typed model envelopes unwrap at Cascader's sole value boundary", () => {
  const cfg = c({
    controlled: true,
    valueCodec: { kind: "array", nullable: true, items: { kind: "value" } },
    value: [
      { kind: "string", scalar: "a" },
      { kind: "number", number: "1" },
    ],
  });
  assert.deepEqual(spec(cfg).value, ["a", 1]);
  assert.deepEqual(prepare({ config: cfg }).presentation.rawValues, [["a", 1]]);
  assert.equal(Object.hasOwn(spec(c()), "value"), false);
  assert.equal(spec(c({ value: null })).value, null);
  assert.deepEqual(spec(c({ value: [] })).value, []);
});
test("mapped original option paths and default search keyword markup survive", () => {
  const cfg = c({ open: true, search: { enabled: true }, searchValue: "al" });
  const plan = prepare({ config: cfg });
  assert.deepEqual(
    plan.nodes.map((node) => node.key),
    ["a", "a__RC_CASCADER_SPLIT__1"],
  );
  const row = plan.presentation.columns[0].rows[0];
  assert.equal(row.pathKey, "a__RC_CASCADER_SPLIT__1");
  assert.equal(row.content[0][1].type, "span");
  assert.equal(row.content[0][1].props.className, "ant-cascader-menu-item-keyword");
  assert.equal(row.content[0][1].props.children, "Al");
});
test("renderer prepared context does not replace runtime controlled declarations", () => {
  const cfg = c({
    value: ["a"],
    controlled: true,
    renderContext: { value: ["a", 1], open: true, searchValue: "One", disabled: true },
  });
  assert.deepEqual(preparedSpec(cfg).value, ["a", 1]);
  assert.deepEqual(spec(cfg).value, ["a"]);
  assert.equal(spec(cfg).open, false);
});
