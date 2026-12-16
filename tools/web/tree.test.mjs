import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const supportArgument = process.argv.find((value) => value.startsWith("--support-root="));
const support = supportArgument
  ? path.resolve(supportArgument.slice("--support-root=".length))
  : root;
const require = createRequire(import.meta.url);
assert.equal(require("@rc-component/tree/package.json").version, "1.4.0");
assert.equal(require("antd/package.json").version, "6.6.7");
const NativeTree = require("@rc-component/tree/lib/Tree").default;
const nativeUtil = require("@rc-component/tree/lib/utils/treeUtil");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const temporary = await mkdtemp(path.join(os.tmpdir(), "antgo-tree-"));
after(() => rm(temporary, { recursive: true, force: true }));
const outfile = path.join(temporary, "candidate.mjs");
await build({
  absWorkingDir: root,
  stdin: {
    contents:
      'export * from "./components/tree/logic"; export {computedValue,readComputed} from "./internal/browser/shared/computed";',
    resolveDir: root,
    loader: "ts",
  },
  outfile,
  bundle: true,
  format: "esm",
  platform: "node",
  nodePaths: [path.join(root, "tools/web/node_modules")],
  plugins:
    support === root
      ? []
      : [
          {
            name: "explicit-support-checkout",
            setup(builder) {
              builder.onResolve({ filter: /^\.\/internal\// }, (args) => ({
                path: `${path.resolve(support, args.path)}.ts`,
              }));
              builder.onResolve({ filter: /^\.\.\/\.\.\/internal\// }, (args) => ({
                path: `${path.resolve(support, "components/tree", args.path)}.ts`,
              }));
              builder.onResolve({ filter: /^\.\/data-style$/ }, () => ({
                path: path.join(support, "components/tree/data-style.ts"),
              }));
            },
          },
        ],
});
const { createTreeModel, computedValue, readComputed } = await import(pathToFileURL(outfile).href);
const fields = { key: "key", title: "title", children: "children" };
const keyCodec = { kind: "string" },
  arrayCodec = { kind: "array", items: keyCodec };
const style = { part: "", properties: {} };
function wire(treeData, props = {}) {
  const nodes = [];
  const visit = (data) => {
    const index = nodes.length,
      { children, ...record } = data;
    const item = {
      data: computedValue(record),
      children: [],
      childrenKind: Object.hasOwn(data, "children")
        ? children === null
          ? "null"
          : "array"
        : "undefined",
      style,
      customTitle: false,
      customIcon: false,
      customSwitcher: false,
    };
    nodes.push(item);
    item.children = children?.map(visit) ?? [];
    return index;
  };
  const roots = treeData.map(visit);
  const sources = ["expanded", "selected", "checked", "loaded"].map((kind) => {
    const name = `${kind}Keys`,
      defaultName = `default${kind[0].toUpperCase()}${kind.slice(1)}Keys`;
    return {
      kind,
      codec: arrayCodec,
      controlled: Object.hasOwn(props, name),
      ...(Object.hasOwn(props, name) ? { value: props[name] } : {}),
      ...(Object.hasOwn(props, defaultName) ? { defaultValue: props[defaultName] } : {}),
    };
  });
  return {
    nodes,
    roots,
    fieldNames: fields,
    sources,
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
    keyCodec,
    hasLoadData: false,
    ...props,
  };
}
// 原生类仍执行真实规则；这里只把 React setState 放在一个同步事件批次内。
function native(treeData, props = {}) {
  const c = new NativeTree({ ...NativeTree.defaultProps, treeData, ...props });
  c.state = { ...c.state, ...NativeTree.getDerivedStateFromProps(c.props, c.state) };
  let queue = [];
  c.setState = (next, callback) => queue.push({ next, callback });
  c.listRef.current = { scrollTo() {}, getIndentWidth: () => 24 };
  return {
    c,
    run(action) {
      action();
      while (queue.length) {
        const jobs = queue;
        queue = [];
        for (const { next } of jobs)
          c.state = { ...c.state, ...(typeof next === "function" ? next(c.state) : next) };
        c.state = { ...c.state, ...NativeTree.getDerivedStateFromProps(c.props, c.state) };
        for (const { callback } of jobs) callback?.();
      }
    },
    node(key) {
      const entity = c.state.keyEntities[key];
      return nativeUtil.convertNodePropsToEventData({
        ...nativeUtil.getTreeNodeProps(key, c.getTreeNodeRequiredProps()),
        data: entity.node,
        active: c.state.activeKey === key,
      });
    },
  };
}
const data = [
  {
    key: "p",
    title: "Parent",
    children: [
      { key: "a", title: "A" },
      { key: "d", title: "Disabled", disabled: true, children: [{ key: "x", title: "X" }] },
    ],
  },
  { key: "b", title: "B" },
];
function compare(candidate, n) {
  const state = candidate.result();
  for (const key of ["expanded", "selected", "checked", "halfChecked", "loaded", "active"])
    assert.deepEqual(
      readComputed(state[key]),
      n.c.state[`${key}${key === "active" ? "Key" : "Keys"}`],
      key,
    );
  assert.deepEqual(
    state.rows.map((row) => readComputed(row.key)),
    n.c.state.flattenNodes.map((row) => row.key),
  );
  for (const row of state.all) {
    const key = readComputed(row.key),
      props = nativeUtil.getTreeNodeProps(key, n.c.getTreeNodeRequiredProps());
    for (const name of ["expanded", "selected", "checked", "halfChecked", "loaded", "loading"])
      assert.equal(row[name], props[name], `${key}.${name}`);
  }
}
const event = (key) => ({ key, nativeEvent: { type: "click" }, persist() {}, preventDefault() {} });

test("Tree 初值和级联勾选对照真实 rc-tree 状态及 SSR 行", () => {
  for (const props of [
    {},
    { defaultExpandAll: true },
    { defaultExpandedKeys: ["a"] },
    { expandedKeys: [] },
    { checkable: true, defaultCheckedKeys: ["a"] },
    { checkable: true, defaultCheckedKeys: ["p"] },
    { checkable: true, checkStrictly: true, checkedKeys: ["a"] },
    { defaultSelectedKeys: ["a", "b"], multiple: true },
  ]) {
    const m = createTreeModel(wire(data, props)),
      n = native(data, props);
    compare(m, n);
    const html = renderToStaticMarkup(
      React.createElement(NativeTree, { treeData: data, ...props }),
    );
    assert.equal((html.match(/role="treeitem"/g) ?? []).length, m.result().rows.length);
    m.dispose();
  }
});

test("Tree 展开、选择、非严格及严格复选使用原生回调顺序与字段 presence", () => {
  for (const checkStrictly of [false, true]) {
    const left = [],
      right = [],
      props = { checkable: true, multiple: true, checkStrictly, defaultExpandAll: true };
    const callbacks = Object.fromEntries(
      ["Expand", "Select", "Check", "ActiveChange", "KeyDown"].map((name) => [
        `on${name}`,
        (...args) => right.push([name, ...args]),
      ]),
    );
    const m = createTreeModel(wire(data, props), { emit: (...args) => left.push(args) }),
      n = native(data, { ...props, ...callbacks });
    for (const [name, key, arg] of [
      ["onNodeCheck", "a", true],
      ["onNodeCheck", "p", true],
      ["onNodeSelect", "a"],
      ["onNodeSelect", "b"],
      ["onNodeExpand", "p"],
      ["onNodeExpand", "p"],
    ]) {
      const index = m.records.findIndex((node) => node.key === key);
      m.run(() => m.native[name](event(), m.eventNode(index), arg));
      n.run(() => n.c[name](event(), n.node(key), arg));
      compare(m, n);
      assert.deepEqual(left, right);
    }
    m.dispose();
  }
});

test("Tree 键盘遍历与 RTL 保持原生键方向", () => {
  for (const rtl of [false, true]) {
    const props = { checkable: true, defaultExpandAll: true, direction: rtl ? "rtl" : "ltr" };
    const m = createTreeModel(wire(data, { ...props, rtl })),
      n = native(data, props);
    for (const key of [
      "ArrowDown",
      "ArrowRight",
      "ArrowDown",
      " ",
      "End",
      "ArrowUp",
      "ArrowLeft",
      "Home",
      "Enter",
    ]) {
      m.run(() => m.native.onKeyDown(event(key)));
      n.run(() => n.c.onKeyDown(event(key)));
      compare(m, n);
    }
    m.dispose();
  }
});

test("非受控展开快照在新 owner 恢复实际 flatten；新受控声明优先", () => {
  const m = createTreeModel(wire(data));
  m.run(() => m.native.onNodeExpand(event(), m.eventNode(0)));
  m.run(() => m.native.onNodeExpand(event(), m.eventNode(2)));
  const saved = m.snapshot(),
    rows = m.result().rows;
  const next = createTreeModel(wire(data));
  next.restore(saved);
  assert.deepEqual(next.result().rows, rows);
  const controlled = createTreeModel(wire(data, { expandedKeys: [] }));
  controlled.restore(saved);
  assert.deepEqual(readComputed(controlled.result().expanded), []);
  assert.deepEqual(
    controlled.result().rows.map((row) => readComputed(row.key)),
    ["p", "b"],
  );
  for (const item of [m, next, controlled]) item.dispose();
});

test("异步 LoadData 不把 emit 当 Promise；同节点去重且保持 onLoad 次序", async () => {
  let done,
    calls = 0;
  const events = [];
  const m = createTreeModel(wire([{ key: "lazy", title: "Lazy" }], { hasLoadData: true }), {
    load: () => {
      calls++;
      return new Promise((resolve) => {
        done = resolve;
      });
    },
    emit: (name) => events.push(name),
  });
  let p, q;
  m.run(() => {
    p = m.native.onNodeLoad(m.eventNode(0));
    q = m.native.onNodeLoad(m.eventNode(0));
  });
  assert.equal(calls, 1);
  assert.deepEqual(readComputed(m.result().loaded), []);
  assert.equal(m.result().all[0].loading, true);
  done();
  await p;
  // 同节点第二个调用按固定源码返回未结算 Promise；不能把它冒充第二次加载完成。
  assert.ok(q instanceof Promise);
  assert.deepEqual(events, ["Load"]);
  assert.deepEqual(readComputed(m.result().loaded), ["lazy"]);
  assert.equal(m.result().all[0].loading, false);
  m.dispose();
});
