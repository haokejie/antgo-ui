import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { build } from "esbuild";

const require = createRequire(import.meta.url),
  root = path.resolve(import.meta.dirname, "../..");
assert.equal(require("@rc-component/tree/package.json").version, "1.4.0");
assert.equal(require("antd/package.json").version, "6.6.7");
const Tree = require("@rc-component/tree/lib/Tree").default,
  util = require("@rc-component/tree/lib/utils/treeUtil"),
  React = require("react");
const result = await build({
  stdin: {
    contents:
      'export * from "./components/tree/logic.ts";export {resolveParentProps} from "./components/tree/parent-props.ts";export {computedValue,readComputed} from "./internal/browser/shared/computed.ts";',
    resolveDir: root,
  },
  bundle: true,
  write: false,
  platform: "node",
  format: "esm",
  nodePaths: [path.join(root, "tools/web/node_modules")],
});
const { createTreeModel, computedValue, readComputed, resolveParentProps } = await import(
  `data:text/javascript;base64,${Buffer.from(`${result.outputFiles[0].text}\n//# sourceURL=tree-parent-model-native.mjs`).toString("base64")}`
);
const sourceFields = { key: "key", title: "title", children: "children" },
  parentFields = { key: "value", _title: ["label"], children: "children" };
const original = [
  {
    key: "source-p",
    value: "p",
    title: "Wrong parent title",
    label: "Parent",
    children: [
      { key: "source-a", value: "a", label: "Alpha", isLeaf: false },
      { key: "source-b", value: "b", label: "Beta" },
    ],
  },
  { key: "source-q", value: "q", label: "Second" },
];
function wire(data = original, extra = {}) {
  const nodes = [];
  const walk = (node) => {
    const index = nodes.length,
      { children, ...record } = node;
    const item = {
      data: computedValue(record),
      children: [],
      childrenKind: Object.hasOwn(node, "children")
        ? children === null
          ? "null"
          : "array"
        : "undefined",
      style: { part: "", properties: {} },
      customTitle: false,
      customIcon: false,
      customSwitcher: false,
    };
    nodes.push(item);
    item.children = children?.map(walk) ?? [];
    return index;
  };
  return {
    roots: data.map(walk),
    nodes,
    fieldNames: sourceFields,
    sources: [],
    directory: false,
    disabled: false,
    rtl: false,
    multiple: false,
    checkable: false,
    checkStrictly: false,
    selectable: true,
    defaultExpandAll: false,
    defaultExpandParent: true,
    autoExpandParent: false,
    expandAction: "none",
    draggable: false,
    keyCodec: { kind: "string" },
    hasLoadData: false,
    ...extra,
  };
}
const frame = (props) => ({
  props,
  filterKeys: [],
  loadDataEnabled: false,
  semanticOwner: "parent",
  semanticState: "false:outlined:",
});
function oracle(props, emit = () => {}, load) {
  const callbacks = Object.fromEntries(
    [
      "Expand",
      "Select",
      "Check",
      "Load",
      "Click",
      "DoubleClick",
      "MouseEnter",
      "MouseLeave",
      "RightClick",
      "DragStart",
      "DragEnter",
      "DragOver",
      "DragLeave",
      "DragEnd",
      "Drop",
      "Focus",
      "Blur",
      "KeyDown",
      "MouseDown",
      "ActiveChange",
    ].map((name) => [`on${name}`, (...args) => emit(name, ...args)]),
  );
  const actualProps = (value) =>
    React.createElement(Tree, { ...value, ...callbacks, ...(load ? { loadData: load } : {}) })
      .props;
  const c = new Tree(actualProps(props));
  c.state = { ...c.state, ...Tree.getDerivedStateFromProps(c.props, c.state) };
  let queue = [];
  c.setState = (update, callback) => queue.push({ update, callback });
  c.listRef.current = { scrollTo() {}, getIndentWidth: () => 0 };
  const flush = () => {
    while (queue.length) {
      const jobs = queue;
      queue = [];
      for (const { update } of jobs)
        c.state = { ...c.state, ...(typeof update === "function" ? update(c.state) : update) };
      c.state = { ...c.state, ...Tree.getDerivedStateFromProps(c.props, c.state) };
      for (const { callback } of jobs) callback?.();
    }
  };
  return {
    c,
    run(fn) {
      fn();
      flush();
    },
    sync(next) {
      c.props = actualProps(next);
      c.state = { ...c.state, ...Tree.getDerivedStateFromProps(c.props, c.state) };
      c.onUpdated();
      flush();
    },
    eventNode(key) {
      const entity = c.state.keyEntities[key];
      return util.convertNodePropsToEventData({
        ...entity.node,
        ...util.getTreeNodeProps(key, c.getTreeNodeRequiredProps()),
        data: entity.node,
        eventKey: key,
        active: c.state.activeKey === key,
      });
    },
  };
}
function compare(model, native) {
  const r = model.result();
  for (const key of ["expanded", "selected", "checked", "halfChecked", "loaded", "active"])
    assert.deepEqual(
      readComputed(r[key]),
      native.c.state[key + (key === "active" ? "Key" : "Keys")],
      key,
    );
  assert.deepEqual(
    r.rows.map((row) => readComputed(row.key)),
    native.c.state.flattenNodes.map((row) => row.key),
  );
  for (const row of r.rows) {
    const key = readComputed(row.key),
      node = model.nodeProps(row.index),
      entity = native.c.state.keyEntities[key];
    assert.deepEqual(node.data, entity.node);
    assert.equal(node.data, model.native.state.keyEntities[key].node);
    assert.deepEqual(model.eventNode(row.index), native.eventNode(key));
  }
  return r;
}
const event = (key) => ({ key, persist() {}, preventDefault() {} });
test("parent filtered clones use actual NativeTree entities with stable original source indexes", () => {
  const filtered = [
    {
      ...original[0],
      isLeaf: undefined,
      children: [{ ...original[0].children[1], label: "Filtered Beta", isLeaf: undefined }],
    },
  ];
  let parent = frame({
    treeData: filtered,
    fieldNames: parentFields,
    checkable: true,
    checkStrictly: true,
    multiple: true,
    checkedKeys: { checked: ["b"], halfChecked: ["p"] },
    selectedKeys: [],
    expandedKeys: ["p"],
    activeKey: "b",
    loadedKeys: [],
    virtual: false,
    height: 140,
    itemHeight: 24,
    itemScrollOffset: 3,
  });
  parent.filterKeys = ["b"];
  const model = createTreeModel(wire(), { parent: () => parent }),
    same = model.native,
    native = oracle(parent.props);
  model.sync();
  native.sync(parent.props);
  const actual = compare(model, native);
  assert.equal(model.native, same);
  assert.deepEqual(
    actual.rows.map((row) => row.index),
    [0, 2],
  );
  assert.equal(actual.rows[1].titleText, "Filtered Beta");
  assert.deepEqual(
    actual.rows.map((row) => row.filtered),
    [false, true],
  );
  assert.equal(model.sourceIndex(filtered[0].children[0]), 2);
  assert.equal(model.nodeProps(2).data, filtered[0].children[0]);
  assert.equal(model.records[2].label, "Beta");
  assert.equal(actual.all.length, 4);
  assert.equal(actual.all[1].sourceOnly, true);
  assert.equal(actual.all[3].sourceOnly, true);
  assert.equal(actual.all[0].sourceOnly, undefined);
  assert.throws(() => model.nodeProps(1), /not in the current tree/);
  assert.throws(() => model.eventNode(3), /not in the current tree/);
  for (const key of ["virtual", "height", "itemHeight", "itemScrollOffset"])
    assert.equal(model.native.props[key], parent.props[key]);
  parent = {
    ...parent,
    props: {
      ...parent.props,
      treeData: [original[1]],
      expandedKeys: [],
      checkedKeys: { checked: [], halfChecked: [] },
      activeKey: null,
    },
  };
  model.sync();
  native.sync(parent.props);
  assert.deepEqual(
    compare(model, native).rows.map((row) => row.index),
    [3],
  );
  assert.equal(model.native, same);
});
test("parent controlled own presence survives restore while omitted keys stay genuinely uncontrolled", () => {
  let parent = frame({
    treeData: original,
    fieldNames: parentFields,
    selectedKeys: ["a"],
    checkedKeys: { checked: ["a"], halfChecked: ["p"] },
    expandedKeys: ["p"],
    loadedKeys: ["b"],
    activeKey: "a",
    checkable: true,
    checkStrictly: true,
  });
  const model = createTreeModel(wire(), { parent: () => parent });
  model.sync();
  const saved = model.snapshot();
  parent = {
    ...parent,
    props: {
      ...parent.props,
      selectedKeys: ["q"],
      checkedKeys: { checked: ["q"], halfChecked: [] },
      expandedKeys: [],
      loadedKeys: [],
      activeKey: "q",
    },
  };
  model.sync();
  model.restore(saved, true);
  assert.deepEqual(model.native.state.selectedKeys, ["q"]);
  assert.deepEqual(model.native.state.checkedKeys, ["q"]);
  assert.deepEqual(model.native.state.halfCheckedKeys, []);
  assert.deepEqual(model.native.state.expandedKeys, []);
  assert.deepEqual(model.native.state.loadedKeys, []);
  assert.equal(model.native.state.activeKey, "q");
  const uncontrolled = frame({
    treeData: original,
    fieldNames: parentFields,
    defaultExpandAll: undefined,
    virtual: true,
  });
  const loose = createTreeModel(wire(), { parent: () => uncontrolled });
  for (const key of ["expandedKeys", "selectedKeys", "checkedKeys", "loadedKeys", "activeKey"])
    assert.equal(Object.hasOwn(loose.native.props, key), false, key);
  assert.equal(loose.native.props.defaultExpandAll, Tree.defaultProps.defaultExpandAll);
  loose.run(() => loose.native.onNodeExpand(event(), loose.eventNode(0)));
  const before = loose.snapshot();
  loose.run(() => loose.native.onNodeExpand(event(), loose.eventNode(0)));
  loose.restore(before, true);
  assert.deepEqual(loose.native.state.expandedKeys, ["p"]);
  assert.deepEqual(
    loose.result().rows.map((row) => readComputed(row.key)),
    ["p", "a", "b", "q"],
  );
});
test("parent events and keyboard reuse the same original NativeTree without evaluating nodeDisabled", () => {
  const left = [],
    right = [];
  const parent = frame({
    treeData: original,
    fieldNames: parentFields,
    expandedKeys: ["p"],
    selectedKeys: [],
    checkedKeys: { checked: [], halfChecked: [] },
    checkable: true,
    checkStrictly: true,
    multiple: true,
    activeKey: "a",
  });
  const model = createTreeModel(wire(), {
      parent: () => parent,
      emit: (...args) => left.push(args),
    }),
    native = oracle(parent.props, (...args) => right.push(args));
  model.sync();
  native.sync(parent.props);
  left.length = 0;
  right.length = 0;
  model.run(() => model.native.onNodeCheck(event(), model.eventNode(2), true));
  native.run(() => native.c.onNodeCheck(event(), native.eventNode("b"), true));
  assert.deepEqual(left, right);
  left.length = 0;
  right.length = 0;
  const keyEvent = event("ArrowDown");
  model.run(() => model.native.onKeyDown(keyEvent));
  native.run(() => native.c.onKeyDown(keyEvent));
  assert.deepEqual(left, right);
  compare(model, native);
  assert.equal(Object.hasOwn(parent, "nodeDisabled"), false);
});
test("parent loadDataEnabled gates the actual Tree loader and rejects unknown source entities", async () => {
  let loads = 0;
  let parent = frame({ treeData: original, fieldNames: parentFields });
  const model = createTreeModel(wire(), {
    parent: () => parent,
    load: async () => {
      loads++;
    },
  });
  assert.equal(model.native.props.loadData, undefined);
  parent = { ...parent, loadDataEnabled: true };
  model.sync();
  assert.equal(typeof model.native.props.loadData, "function");
  await model.native.onNodeLoad(model.eventNode(1));
  await Promise.resolve();
  assert.equal(loads, 1);
  assert.deepEqual(model.native.state.loadedKeys, ["a"]);
  parent = { ...parent, loadDataEnabled: false, props: { ...parent.props, loadData: null } };
  model.sync();
  assert.equal(model.native.props.loadData, null);
  parent = {
    ...parent,
    props: { ...parent.props, treeData: [{ value: "unknown", label: "Unknown" }] },
  };
  model.sync();
  assert.throws(() => model.result(), /no original source/);
});
test("standalone model retains original source identities and full current rows", () => {
  const source = [
      { key: "p", title: "Parent", children: [{ key: "a", title: "Alpha" }] },
      { key: "b", title: "Beta" },
    ],
    props = {
      treeData: source,
      fieldNames: sourceFields,
      defaultExpandAll: true,
      checkable: true,
      defaultCheckedKeys: ["a"],
    };
  const model = createTreeModel(
      wire(source, {
        defaultExpandAll: true,
        checkable: true,
        sources: [
          {
            kind: "checked",
            codec: { kind: "array", items: { kind: "string" } },
            controlled: false,
            defaultValue: ["a"],
          },
        ],
      }),
    ),
    native = oracle(props);
  const r = compare(model, native);
  assert.ok(r.all.every((row) => row.sourceOnly === undefined));
  assert.equal(model.nodeProps(1).data, model.records[1]);
});
test("pure parent props match original React defaults and result uses one resolved parent frame", () => {
  const classNames = { node: "from-parent" },
    styles = { node: { color: "red" } },
    p = frame({
      treeData: original,
      fieldNames: parentFields,
      checkable: undefined,
      defaultExpandAll: undefined,
      classNames,
      styles,
      virtual: false,
    });
  const resolved = resolveParentProps(p),
    actual = React.createElement(Tree, p.props).props;
  for (const key of Object.keys(Tree.defaultProps)) {
    // The existing NativeTree extraction excludes this React render function.
    if (key === "dropIndicatorRender") {
      assert.equal(Object.hasOwn(resolved, key), false);
    } else if (typeof actual[key] === "function") {
      assert.equal(typeof resolved[key], "function", key);
      assert.equal(resolved[key]({}), actual[key]({}), key);
    } else assert.deepEqual(resolved[key], actual[key], key);
  }
  assert.deepEqual(resolved.fieldNames, util.fillFieldNames(parentFields));
  assert.equal(resolved.treeData, original);
  assert.equal(resolved.classNames, classNames);
  assert.equal(resolved.styles, styles);
  assert.equal(resolved.virtual, false);
  for (const key of ["expandedKeys", "selectedKeys", "checkedKeys", "loadedKeys", "activeKey"])
    assert.equal(Object.hasOwn(resolved, key), false);
  let reads = 0;
  const model = createTreeModel(wire(), {
      parent: () => {
        reads++;
        return p;
      },
    }),
    before = reads;
  model.result();
  assert.equal(reads, before);
});
