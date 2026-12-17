import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import vm from "node:vm";
import { build } from "esbuild";
import { nativeInputs, native as table } from "./table-native.mjs";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast"),
  antd = path.dirname(require.resolve("antd/package.json")),
  util = path.dirname(require.resolve("@rc-component/util/package.json")),
  rc = path.dirname(require.resolve("@rc-component/table/package.json"));
assert.equal(require("antd/package.json").version, "6.7.4");
assert.equal(require("@rc-component/table/package.json").version, "1.12.1");
assert.equal(require("@rc-component/tree/package.json").version, "1.5.3");
const marker = (value) => ({ __esModule: true, default: value });
function find(tree, type) {
  if (Array.isArray(tree)) {
    for (const item of tree) {
      const result = find(item, type);
      if (result) return result;
    }
  } else if (tree && typeof tree === "object") {
    if (tree.type === type) return tree;
    if (type === "dropdown" && tree.type?.name === "SelectionMenu") return tree.type(tree.props);
    return find(tree.props?.children, type);
  }
  return undefined;
}
const ref = (row) => ({ key: row.key, record: row.record });

// Only the hook host and component identities are supplied. Selection, Tree
// conduct, cache, event order and menu closures execute the locked CJS files.
function original(spec) {
  const slots = [],
    cache = new Map(),
    events = [];
  let cursor = 0,
    dirty = false,
    effects = [],
    selected,
    header,
    rows,
    menu;
  let page = spec.rows;
  const React = {
    ...require("react"),
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useState(initial) {
      const index = cursor++;
      slots[index] ??= { value: typeof initial === "function" ? initial() : initial };
      const slot = slots[index];
      return [
        slot.value,
        (next) => {
          const value = typeof next === "function" ? next(slot.value) : next;
          if (!Object.is(value, slot.value)) {
            slot.value = value;
            dirty = true;
          }
        },
      ];
    },
    useRef(initial) {
      const index = cursor++;
      slots[index] ??= { current: initial };
      return slots[index];
    },
    useReducer(reducer, initial) {
      const [value, set] = React.useState(initial);
      return [value, (action) => set((old) => reducer(old, action))];
    },
    useEffect(fn, deps) {
      const index = cursor++;
      slots[index] ??= {};
      const slot = slots[index];
      if (!slot.deps || !deps || deps.some((value, i) => !Object.is(value, slot.deps[i])))
        effects.push(() => {
          slot.cleanup?.();
          slot.deps = deps;
          slot.cleanup = fn();
        });
    },
  };
  React.useLayoutEffect = React.useEffect;
  let facade;
  function load(filename) {
    filename = require.resolve(filename);
    if (cache.has(filename)) return cache.get(filename).exports;
    const mod = new Module(filename);
    cache.set(filename, mod);
    mod.filename = filename;
    mod.paths = Module._nodeModulePaths(path.dirname(filename));
    mod.require = (name) => {
      if (name === "react") return React;
      if (name === "@rc-component/util") return facade;
      if (name === "@rc-component/table")
        return { INTERNAL_COL_DEFINE: "RC_TABLE_INTERNAL_COL_DEFINE" };
      if (name === "../../checkbox") return marker("checkbox");
      if (name === "../../radio") return marker("radio");
      if (name === "../../dropdown") return marker("dropdown");
      if (name === "../../_util/warning") {
        const warning = () => {};
        warning.deprecated = () => {};
        return { devUseWarning: () => warning };
      }
      if (name === "../../_util/hooks")
        return {
          useMultipleSelect: load(path.join(antd, "lib/_util/hooks/useMultipleSelect.js"))
            .useMultipleSelect,
        };
      const resolved = Module._resolveFilename(name, mod);
      if (resolved.endsWith("/Dom/canUseDom.js")) return marker(() => true);
      if (
        resolved.startsWith(path.join(util, "lib/hooks")) ||
        resolved.startsWith(path.join(antd, "lib/_util/hooks"))
      )
        return load(resolved);
      return require(resolved);
    };
    mod._compile(readFileSync(filename, "utf8"), filename);
    return mod.exports;
  }
  const layout = load(path.join(util, "lib/hooks/useLayoutEffect.js"));
  facade = {
    ...require("@rc-component/util"),
    useControlledState: load(path.join(util, "lib/hooks/useControlledState.js")).default,
    useEvent: load(path.join(util, "lib/hooks/useEvent.js")).default,
    useLayoutEffect: layout.default,
    useLayoutUpdateEffect: layout.useLayoutUpdateEffect,
  };
  const source = load(path.join(antd, "lib/table/hooks/useSelection.js")),
    hook = source.default,
    kv = load(path.join(antd, "lib/table/hooks/useLazyKVMap.js")).default;
  const key = (row) => row.key;
  const lookup = (key) => {
    const walk = (items) => {
      for (const row of items) {
        if (row.key === key) return row;
        const nested = row.children && walk(row.children);
        if (nested) return nested;
      }
    };
    return walk(spec.rows);
  };
  const selection = {
    ...spec.rowSelection,
    getTitleCheckboxProps: () => spec.rowSelection.titleCheckboxProps || {},
    onChange: (keys, rows, info) =>
      events.push({ type: "selectionChange", keys, rows: rows.map(ref), method: info.type }),
    onSelect: (row, selected, rows, nativeEvent) =>
      events.push({
        type: "select",
        row: ref(row),
        selected,
        rows: rows.map(ref),
        shiftKey: !!nativeEvent?.shiftKey,
        nativeEvent,
      }),
    onSelectAll: (selected, rows, changed) =>
      events.push({
        type: "selectAll",
        selected,
        rows: rows.map(ref),
        changeRows: changed.map(ref),
      }),
    onSelectMultiple: (selected, rows, changed) =>
      events.push({
        type: "selectMultiple",
        selected,
        rows: rows.map(ref),
        changeRows: changed.map(ref),
      }),
    onSelectInvert: (keys) => events.push({ type: "selectInvert", keys }),
    onSelectNone: () => events.push({ type: "selectNone" }),
  };
  if (Array.isArray(selection.selections))
    selection.selections = selection.selections.map((item) => {
      if (typeof item === "string")
        return {
          all: source.SELECTION_ALL,
          invert: source.SELECTION_INVERT,
          none: source.SELECTION_NONE,
        }[item];
      return {
        ...item,
        onSelect: (keys) => {
          item.onSelect?.(keys);
          events.push({ type: "selectionCustom", key: item.key, changeableRowKeys: keys });
        },
      };
    });
  const nested = spec.rows.some((row) => row.children);
  function paint() {
    for (let turn = 0; turn < 12; turn++) {
      cursor = 0;
      dirty = false;
      effects = [];
      // Exercise the original record cache hook too, independently of the model.
      const [getRecordByKey] = kv(spec.rows, "children", key);
      const [transform, keys] = hook(
        {
          prefixCls: "ant-table",
          data: spec.rows,
          pageData: page,
          getRecordByKey,
          getRowKey: key,
          childrenColumnName: "children",
          expandType: nested ? "nest" : null,
          locale: {},
        },
        selection,
      );
      selected = keys;
      const columns = transform(spec.columns),
        column = columns.find((col) => col.className === "ant-table-selection-column");
      assert.ok(column);
      header = find(column.title, "checkbox");
      menu = find(column.title, "dropdown");
      rows = new Map();
      const flatten = (items) => {
        for (const row of items) {
          rows.set(
            row.key,
            find(
              column.render(undefined, row, rows.size),
              selection.type === "radio" ? "radio" : "checkbox",
            ),
          );
          if (row.children) flatten(row.children);
        }
      };
      flatten(page);
      for (const fn of effects) fn();
      if (!dirty) return;
    }
    throw Error("selection oracle did not settle");
  }
  paint();
  events.length = 0;
  return {
    events,
    rows: () => rows,
    header: () => header,
    menu: () => menu,
    keys: () => [...selected],
    page(rows) {
      page = rows;
      paint();
    },
    action(action) {
      events.length = 0;
      if (action.type === "selectRow")
        rows.get(action.key).props.onChange({
          nativeEvent: Object.hasOwn(action, "nativeEvent")
            ? action.nativeEvent
            : { shiftKey: !!action.shiftKey },
        });
      else if (action.type === "selectAll") header.props.onChange({});
      else menu.props.menu.items.find((item) => item.key === action.key).onClick();
      paint();
      return events;
    },
    // The lookup verifies preserved selections still resolve original records.
    record: lookup,
  };
}
const flatRows = ["a", "b", "c"].map((key) => ({ key, record: { label: key } }));
const base = { rows: flatRows, columns: [{ key: "label", dataIndex: "label" }], pagination: false };
function compareControl(actual, node) {
  assert.ok(actual);
  assert.equal(actual.type, node.type);
  for (const [key, value] of Object.entries(node.props))
    if (
      !["className", "style", "children"].includes(key) &&
      typeof value !== "function" &&
      value !== undefined
    )
      assert.deepEqual(actual.attrs[key], value, key);
  assert.equal(actual.className, node.props.className || "");
  assert.deepEqual(actual.style, node.props.style || {});
}
function comparePlan(state, spec, native) {
  const plan = table.plan(state, spec).selection;
  assert.deepEqual(plan.keys, native.keys());
  for (const row of plan.rows) compareControl(row.control, native.rows().get(row.key));
  if (native.header()) compareControl(plan.header.control, native.header());
  else assert.equal(Object.hasOwn(plan.header, "control"), false);
}

test("radio and checkbox expose original complete props, nativeEvent identity and callback order", () => {
  for (const type of ["radio", "checkbox"]) {
    const spec = {
      ...base,
      rowSelection: {
        type,
        align: "right",
        onCell: (_row, index) => ({ "data-selection-cell": index, style: { fontWeight: "bold" } }),
        getCheckboxProps: (row) => ({
          name: "rows",
          title: row.key,
          className: "custom-choice",
          "aria-describedby": "choice-note",
          required: false,
          autoFocus: false,
          style: { color: "red" },
        }),
        titleCheckboxProps: {
          name: "header",
          className: "custom-header",
          disabled: false,
          "aria-label": "Header choice",
        },
      },
    };
    const native = original(spec);
    let state = table.initial(spec);
    comparePlan(state, spec, native);
    const snapshot = new Event("click");
    Object.defineProperty(snapshot, "shiftKey", { value: false });
    for (const key of ["b", "c"]) {
      const action = { type: "selectRow", key, nativeEvent: snapshot },
        result = table.transition(state, action, spec),
        expected = native.action(action);
      assert.deepEqual(result.events, expected);
      assert.equal(result.events[0].nativeEvent, snapshot);
      assert.deepEqual(
        result.events.map((event) => event.type),
        ["select", "selectionChange"],
      );
      state = result.state;
      comparePlan(state, spec, native);
    }
    const cells = table.cellPresentation(state, spec);
    assert.equal(cells.body[0].cells[0].style.textAlign, "right");
    assert.equal(cells.body[0].cells[0].attrs["data-selection-cell"], 0);
    assert.equal(cells.body[0].cells[0].style.fontWeight, "bold");
    if (type === "checkbox") {
      const shift = new Event("click");
      Object.defineProperty(shift, "shiftKey", { value: true });
      const action = { type: "selectRow", key: "a", nativeEvent: shift },
        result = table.transition(state, action, spec);
      assert.deepEqual(result.events, native.action(action));
      assert.deepEqual(
        result.events.map((event) => event.type),
        ["selectMultiple", "selectionChange"],
      );
    }
  }
});

test("tree checkStrictly=false uses original conduct and disabled propagation", () => {
  const tree = [
      {
        key: "p",
        record: {},
        children: [
          { key: "a", record: {} },
          { key: "b", record: {} },
          { key: "disabled", record: {} },
        ],
      },
    ],
    spec = {
      ...base,
      rows: tree,
      expandable: { defaultExpandAllRows: true },
      rowSelection: {
        checkStrictly: false,
        getCheckboxProps: (row) => ({ disabled: row.key === "disabled" }),
      },
    },
    native = original(spec);
  let state = table.initial(spec);
  comparePlan(state, spec, native);
  for (const key of ["a", "b", "p"]) {
    const action = { type: "selectRow", key, nativeEvent: { shiftKey: true, target: { id: key } } },
      result = table.transition(state, action, spec);
    assert.deepEqual(result.events, native.action(action));
    state = result.state;
    comparePlan(state, spec, native);
  }
  assert.equal(
    table.plan(state, spec).selection.rows.find((row) => row.key === "disabled").checked,
    false,
  );
});

test("native builtin/custom menus and preserve cache retain order and changeable keys", () => {
  const called = [],
    spec = {
      ...base,
      pagination: { pageSize: 1 },
      rowSelection: {
        preserveSelectedRowKeys: true,
        selections: [
          "all",
          "invert",
          "none",
          { key: "custom", text: "Current enabled", onSelect: (keys) => called.push([...keys]) },
        ],
        getCheckboxProps: (row) => ({ disabled: row.key === "c" }),
      },
    },
    native = original(spec);
  native.page([flatRows[0]]);
  let state = table.initial(spec);
  for (const action of [
    { type: "selectRow", key: "a" },
    { type: "selection", key: "all" },
    { type: "selection", key: "none" },
  ]) {
    const result = table.transition(state, action, spec);
    assert.deepEqual(result.events, native.action(action));
    state = result.state;
  }
  state = table.transition(state, { type: "paginate", current: 2 }, spec).state;
  native.page([flatRows[1]]);
  for (const action of [
    { type: "selection", key: "invert" },
    { type: "selection", key: "custom" },
  ]) {
    const result = table.transition(state, action, spec);
    assert.deepEqual(result.events, native.action(action));
    state = result.state;
    comparePlan(state, spec, native);
  }
  assert.deepEqual(called, [["b"], ["b"]]);
  assert.equal(
    table.plan(state, spec).selection.rows[0].control.attrs["aria-label"],
    "Row selected",
  );
  assert.deepEqual(table.plan(state, spec).selection.selections, [
    "all",
    "invert",
    "none",
    "custom",
  ]);
});

test("Ref scrollTo executes original top/key/index/offset rules against real row-key attributes", (t) => {
  const file = ts.createSourceFile(
    "Table.js",
    readFileSync(path.join(rc, "lib/Table.js"), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  let scroll, getRowKey;
  const visit = (node) => {
    if (
      ts.isPropertyAssignment(node) &&
      node.name.getText(file) === "scrollTo" &&
      ts.isArrowFunction(node.initializer)
    )
      scroll = node.initializer.getText(file);
    if (ts.isVariableDeclaration(node) && node.name.getText(file) === "getRowKey")
      getRowKey = node.initializer.getText(file);
    ts.forEachChild(node, visit);
  };
  visit(file);
  assert.ok(scroll);
  assert.ok(getRowKey);
  class Body {
    calls = [];
    scrollTop = 50;
    querySelector(selector) {
      this.calls.push(["query", selector]);
      if (!["a", "b", "0"].some((key) => selector === `[data-row-key="${key}"]`)) return null;
      return { scrollIntoView: (options) => this.calls.push(["into", options]) };
    }
    scrollTo(options) {
      this.calls.push(["scroll", options]);
    }
  }
  const prior = Object.getOwnPropertyDescriptor(globalThis, "HTMLElement");
  Object.defineProperty(globalThis, "HTMLElement", { configurable: true, value: Body });
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, "HTMLElement", prior);
    else delete globalThis.HTMLElement;
  });
  const rows = [...flatRows, { key: 0, record: {} }];
  for (const config of [
    { top: 0, key: "a", offset: 9 },
    { key: 0 },
    { index: 1, align: "center", offset: -7 },
    { key: "missing" },
    { index: 100 },
    { key: "b", align: "end", offset: 0 },
  ]) {
    const native = new Body(),
      actual = new Body(),
      c = {
        HTMLElement: Body,
        scrollBodyRef: { current: native },
        mergedData: rows,
        rowKey: "key",
        React: { useMemo: (fn) => fn() },
        _valueUtil: require("@rc-component/table/lib/utils/valueUtil"),
        _util: { warning() {} },
      };
    c.getRowKey = new Function("c", `with(c){return ${getRowKey};}`)(c);
    new Function("c", `with(c){return (${scroll});}`)(c)(config);
    table.scrollTo(actual, config, rows);
    assert.deepEqual(actual.calls, native.calls);
    assert.ok(
      actual.calls.every(
        (call) => call[0] !== "query" || !call[1].includes("data-antgo-table-row"),
      ),
    );
  }
});

test("shared Tree import bundles once without React or cold DOM requirements", async () => {
  assert.equal(nativeInputs.filter((file) => file === "components/tree/native_gen.mjs").length, 1);
  assert.equal(
    nativeInputs.some((file) => /node_modules\/(?:react|react-dom)\//.test(file)),
    false,
  );
  const result = await build({
    absWorkingDir: path.resolve(import.meta.dirname, "../.."),
    entryPoints: ["components/table/native_gen.mjs"],
    nodePaths: [path.join(import.meta.dirname, "node_modules")],
    bundle: true,
    format: "iife",
    globalName: "ColdTable",
    minify: true,
    target: "es2020",
    write: false,
  });
  const sandbox = vm.createContext({});
  vm.runInContext(result.outputFiles[0].text, sandbox);
  assert.equal(
    vm.runInContext("typeof window + ':' + typeof document + ':' + typeof process", sandbox),
    "undefined:undefined:undefined",
  );
  vm.runInContext(
    "ColdTable.initial({rows:[{key:'a',record:{}}],columns:[{key:'value'}],pagination:false,rowSelection:{checkStrictly:false}})",
    sandbox,
  );
});
