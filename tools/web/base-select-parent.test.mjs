import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { build, transform } from "esbuild";
import ts from "typescript-ast";

const compiled = await build({
  stdin: {
    contents: `export * from './internal/browser/shared/base-select-parent.ts'; export {prepareSSR} from './components/selectbox/ssr.ts'; export {computedValue,readComputed} from './internal/browser/shared/computed.ts';`,
    resolveDir: new URL("../..", import.meta.url).pathname,
  },
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
});
const api = await import(
  `data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString("base64")}`
);
const frame = {
  displayValues: [{ value: "path", label: "A / B", valueCells: [undefined, -0, "B"] }],
  searchValue: "",
  showSearch: true,
  emptyOptions: false,
  autoClearSearchValue: true,
};
class Root {
  id = "actual";
  dataset = { antgoComponent: "selectbox" };
}
const createParent = () => ({
  frame: () => frame,
  checkpoint: () => () => {},
  displaySources: () => new Map(),
  displayChange() {},
  search() {},
  openChange() {},
  optionKeyDown() {},
  preparePopup() {},
  paintPopup() {},
  destroyPopup() {},
});
test("BaseSelect parent has no second value/open store and stale disposal cannot remove a successor", () => {
  const before = globalThis.HTMLElement;
  globalThis.HTMLElement = Root;
  try {
    const root = new Root();
    let updates = 0,
      open = false;
    const a = api.registerBaseSelectParent(root, createParent());
    assert.equal(a.current(), undefined);
    const stop = api.observeBaseSelectParent(root, {
      update: () => updates++,
      current: () => ({ open }),
      toggleOpen: (value) => {
        open = value;
      },
    });
    assert.equal(updates, 1);
    assert.equal(api.readBaseSelectFrame(root), frame);
    a.toggleOpen(true);
    assert.deepEqual(a.current(), { open: true });
    a.dispose();
    const b = api.registerBaseSelectParent(root, createParent());
    a.dispose();
    assert.equal(api.readBaseSelectFrame(root), frame);
    b.sync();
    assert.equal(updates, 3);
    stop();
    b.dispose();
    assert.equal(api.readBaseSelectParent(root), undefined);
  } finally {
    globalThis.HTMLElement = before;
  }
});
test("BaseSelect SSR keeps exact path cells and demands declared Go rendering for rich labels", () => {
  const output = api.prepareSSR({ baseSelect: api.computedValue(frame) });
  assert.equal(output[0].Text, "A / B");
  const data = api.readComputed(output[0].DisplayComputed);
  assert.equal(data.valueCells[0], undefined);
  assert(Object.is(data.valueCells[1], -0));
  const rich = { ...frame, displayValues: [{ value: "rich", label: { go: "source" } }] };
  assert.throws(() => api.prepareSSR({ baseSelect: api.computedValue(rich) }), /label must be/);
  const projected = api.prepareSSR({
    baseSelect: api.computedValue(rich),
    baseDisplayRendered: true,
  });
  assert.equal(projected[0].RequiresContent, true);
  assert.equal(projected[0].Text, "");
});
test("actual theme registration retains independent domains on one physical node", async () => {
  const source = await readFile(
    new URL("../../internal/browser/theme/scopes.ts", import.meta.url),
    "utf8",
  );
  const tree = ts.createSourceFile("scopes.ts", source, ts.ScriptTarget.Latest, true);
  const owner = tree.statements.find(
    (node) => ts.isClassDeclaration(node) && node.name?.text === "Themes",
  );
  const method = owner.members.find(
    (node) => node.name?.getText(tree) === "registerComponentVariables",
  );
  assert(method);
  const code = await transform(
    `return class Subject {componentVariables=new Map();refreshSurfaces(){} ${method.getText(tree)}}`,
    { loader: "ts" },
  );
  const Subject = new Function("cssMetadata", code.code)({
    components: { Select: {}, Cascader: {} },
  });
  const subject = new Subject(),
    root = {};
  const old = subject.registerComponentVariables(root, "Select", "ant-select");
  const cascader = subject.registerComponentVariables(root, "Cascader", "ant-cascader");
  assert.equal(subject.componentVariables.get(root).size, 2);
  assert.throws(
    () => subject.registerComponentVariables(root, "Select", "ant-select"),
    /duplicate/,
  );
  old();
  assert.equal(subject.componentVariables.get(root).size, 1);
  const next = subject.registerComponentVariables(root, "Select", "ant-select");
  old();
  assert.equal(subject.componentVariables.get(root).size, 2);
  cascader();
  next();
  assert.equal(subject.componentVariables.size, 0);
});
