import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { build } from "esbuild";

const require = createRequire(import.meta.url),
  saved = new Map(
    ["HTMLElement", "HTMLDivElement"].map((name) => [
      name,
      Object.getOwnPropertyDescriptor(globalThis, name),
    ]),
  );
let api, NativeTree;
class Element {
  constructor(id = "", parent = null) {
    this.id = id;
    this.parentElement = parent;
    this.children = [];
    this.dataset = {};
    this.attrs = {};
    this.isConnected = true;
    if (parent) parent.children.push(this);
  }
  getAttribute(name) {
    return this.attrs[name] ?? null;
  }
}
class Div extends Element {}
function fixture(id = "tree") {
  const root = new Div(`${id}-root`),
    target = new Div(id, root);
  root.dataset.antgoComponent = "tree";
  target.dataset.antgoTreeOwner = root.id;
  target.attrs.role = "tree";
  return { root, target };
}
before(async () => {
  assert.equal(require("@rc-component/tree/package.json").version, "1.5.3");
  assert.equal(require("@rc-component/virtual-list/package.json").version, "1.6.0");
  NativeTree = require("@rc-component/tree/lib/Tree").default;
  Object.assign(globalThis, { HTMLElement: Element, HTMLDivElement: Div });
  const output = await build({
    entryPoints: [new URL("../../components/tree/control.ts", import.meta.url).pathname],
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
  });
  api = await import(
    `data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString("base64")}`
  );
});
after(() => {
  for (const [name, descriptor] of saved) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
});

test("Tree scroll preserves native pixels, position and target branches, including key autoExpand", () => {
  const { root, target } = fixture(),
    native = new NativeTree({}),
    seen = [],
    expanded = [];
  native.state.expandedKeys = ["parent"];
  native.setExpandedKeys = (keys) => expanded.push(keys);
  native.listRef.current = { scrollTo: (options) => seen.push(options) };
  const stop = api.registerTreeScroll(root, {
    scrollTo: (options) => native.scrollTo(options),
    checkpoint: () => () => {},
  });
  const cases = [
    undefined,
    null,
    0,
    -1.25,
    123.5,
    {},
    { top: 0, left: 12.25 },
    { left: 0 },
    { index: 0, align: "top", offset: 0 },
    { index: 1.5, align: "bottom", offset: -2.5 },
    { key: "child", align: "auto", autoExpand: true },
    { key: 0, offset: 1.25, autoExpand: false },
  ];
  for (const value of cases) api.prepareTreeScroll(target, value).commit();
  assert.deepEqual(seen, cases);
  assert.deepEqual(
    expanded,
    [["parent", "child"]],
    "execute locked Tree.scrollTo, not another expansion algorithm",
  );
  stop();
});

test("Tree prepares an unmounted Region fragment, clones parameters and checkpoints its live controller once", () => {
  const { root, target } = fixture();
  root.isConnected = false;
  target.isConnected = false;
  const options = { key: "row", autoExpand: true, offset: 1 },
    prepared = api.prepareTreeScroll(target, options);
  options.key = "changed";
  assert.throws(() => prepared.commit(), /no longer connected/);
  let checkpoints = 0,
    position = 7;
  const stop = api.registerTreeScroll(root, {
    scrollTo: (args) => {
      assert.equal(args.key, "row");
      position = 99;
    },
    checkpoint: () => {
      checkpoints++;
      const old = position;
      return () => {
        position = old;
      };
    },
  });
  root.isConnected = true;
  target.isConnected = true;
  prepared.commit();
  assert.equal(checkpoints, 1);
  assert.equal(position, 99);
  prepared.rollback();
  assert.equal(position, 7);
  stop();
});

test("Tree ownership and cleanup use actual nodes; old rollback cannot write the replacement controller", () => {
  const { root, target } = fixture("same"),
    other = fixture("same");
  let oldUndo = 0,
    newCalls = 0;
  const old = api.registerTreeScroll(root, {
      scrollTo: () => {},
      checkpoint: () => () => oldUndo++,
    }),
    prepared = api.prepareTreeScroll(target, { top: 10 });
  prepared.commit();
  assert.throws(() => api.prepareTreeScroll(other.target, { top: 10 }).commit(), /not mounted/);
  assert.throws(
    () => api.registerTreeScroll(root, { scrollTo: () => {}, checkpoint: () => () => {} }),
    /duplicate/,
  );
  old();
  const stop = api.registerTreeScroll(root, {
    scrollTo: () => newCalls++,
    checkpoint: () => () => {},
  });
  old();
  prepared.rollback();
  assert.equal(oldUndo, 0);
  api.prepareTreeScroll(target, { top: 20 }).commit();
  assert.equal(newCalls, 1);
  const moved = api.prepareTreeScroll(target, { top: 30 });
  target.dataset.antgoTreeOwner = "other-root";
  assert.throws(() => moved.commit(), /owner mismatch/);
  target.dataset.antgoTreeOwner = root.id;
  const nested = new Div("nested", root);
  root.children = root.children.filter((node) => node !== target);
  nested.children.push(target);
  target.parentElement = nested;
  assert.throws(() => api.prepareTreeScroll(target, { top: 10 }), /owner mismatch/);
  stop();
});

test("Tree rejects unrepresentable/mixed arguments and propagates controller errors through rollback", () => {
  const { root, target } = fixture(),
    failure = new Error("scroll failed");
  let state = 1,
    undos = 0;
  const stop = api.registerTreeScroll(root, {
    scrollTo: () => {
      state = 2;
      throw failure;
    },
    checkpoint: () => {
      const old = state;
      return () => {
        state = old;
        undos++;
      };
    },
  });
  for (const data of [
    NaN,
    Infinity,
    [],
    "row",
    { top: NaN },
    { index: 0, key: "x" },
    { key: "x", left: 0 },
    { index: 0, autoExpand: false },
    { offset: 1 },
    { align: "middle" },
    { key: null },
    { key: false },
    { key: {} },
    { key: [] },
    { key: "x", unknown: 1 },
    { key: "x", offset: () => 2 },
  ])
    assert.throws(() => api.prepareTreeScroll(target, data), JSON.stringify(data));
  const prepared = api.prepareTreeScroll(target, { index: 0 });
  assert.throws(
    () => prepared.commit(),
    (error) => error === failure,
  );
  assert.equal(state, 2);
  prepared.rollback();
  assert.equal(state, 1);
  assert.equal(undos, 1);
  stop();
});
