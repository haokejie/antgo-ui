import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { native as table } from "./table-native.mjs";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast"),
  antd = path.dirname(require.resolve("antd/package.json")),
  rc = path.dirname(require.resolve("@rc-component/table/package.json")),
  util = path.dirname(require.resolve("@rc-component/util/package.json")),
  vl = path.dirname(require.resolve("@rc-component/virtual-list/package.json"));
assert.equal(require("antd/package.json").version, "6.7.4");
assert.equal(require("@rc-component/table/package.json").version, "1.12.1");
function control(node) {
  assert.ok(["checkbox", "radio", "__checkbox", "__radio"].includes(node.type));
  const attrs = {};
  for (const [name, value] of Object.entries(node.props)) {
    if (
      ["key", "ref", "children", "className", "style"].includes(name) ||
      value === undefined ||
      typeof value === "function"
    )
      continue;
    attrs[name] = value;
  }
  return {
    type: node.type.includes("radio") ? "radio" : "checkbox",
    attrs,
    className: node.props.className || "",
    style: node.props.style || {},
  };
}
function original(spec, { virtual = false, top = 0, height = 100, itemHeight = 24 } = {}) {
  const context = {},
    gridContext = { Provider: "grid" },
    staticContext = {},
    perf = { Provider: "perf" },
    cache = new Map(),
    calls = [],
    cellPropsCalls = [],
    titles = [];
  let phase = "normal";
  const React = {
    ...require("react"),
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useRef: (current) => ({ current }),
    useState: (initial) => [typeof initial === "function" ? initial() : initial, () => {}],
    useReducer: (_fn, value) => [value, () => {}],
    useEffect: () => {},
    useLayoutEffect: () => {},
    useContext: (value) => value,
    forwardRef: (fn) => fn,
    memo: (fn) => fn,
    useImperativeHandle: () => {},
  };
  let facade;
  const marker = (value) => ({ __esModule: true, default: value });
  function load(file) {
    file = require.resolve(file);
    if (cache.has(file)) return cache.get(file).exports;
    const mod = new Module(file);
    mod.filename = file;
    mod.paths = Module._nodeModulePaths(path.dirname(file));
    cache.set(file, mod);
    mod.require = (name) => {
      if (name === "react") return React;
      if (name === "@rc-component/context")
        return {
          useContext: (ctx, selector) =>
            typeof selector === "function"
              ? selector(ctx)
              : typeof selector === "string"
                ? ctx[selector]
                : ctx,
        };
      if (name === "@rc-component/util") return facade;
      if (name === "@rc-component/table")
        return { INTERNAL_COL_DEFINE: "RC_TABLE_INTERNAL_COL_DEFINE" };
      if (name === "@rc-component/virtual-list") return marker("virtual-list");
      if (name === "../../checkbox") return marker("checkbox");
      if (name === "../../radio") return marker("radio");
      if (name === "../../dropdown") return marker("dropdown");
      if (name.endsWith("context/TableContext"))
        return {
          __esModule: true,
          default: context,
          responseImmutable: (fn) => fn,
          useImmutableMark: () => undefined,
        };
      if (name === "./context" && file.includes("VirtualTable"))
        return { GridContext: gridContext, StaticContext: staticContext };
      if (name.endsWith("PerfContext")) return marker(perf);
      if (name.endsWith("useHoverState")) return marker(() => [false, () => {}]);
      if (name.endsWith("useRenderTimes")) return marker(() => {});
      if (name.endsWith("/MeasureRow")) return marker("measure");
      if (name.endsWith("/ExpandedRow")) return marker("expanded");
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
      if (name.startsWith(".")) return load(path.resolve(path.dirname(file), name));
      const resolved = Module._resolveFilename(name, mod);
      if (resolved.startsWith(path.join(util, "lib/hooks"))) return load(resolved);
      return require(resolved);
    };
    mod._compile(readFileSync(file, "utf8"), file);
    return mod.exports;
  }
  const layout = load(path.join(util, "lib/hooks/useLayoutEffect.js"));
  facade = {
    ...require("@rc-component/util"),
    useControlledState: load(path.join(util, "lib/hooks/useControlledState.js")).default,
    useEvent: (fn) => fn,
    useMemo: (fn) => fn(),
    useLayoutEffect: layout.default,
    useLayoutUpdateEffect: layout.useLayoutUpdateEffect,
    warning: () => {},
  };
  const getRowKey = (row) => row.key,
    lookup = (key) => {
      const walk = (rows) => {
        for (const row of rows) {
          if (row.key === key) return row;
          const child = row.children && walk(row.children);
          if (child) return child;
        }
      };
      return walk(spec.rows);
    },
    raw = spec.rowSelection || {},
    selection = { ...raw, getTitleCheckboxProps: () => raw.titleCheckboxProps || {} };
  if (raw.renderCell)
    selection.renderCell = (checked, row, index, origin) => {
      calls.push({ key: row.key, phase, checked, index, origin: control(origin) });
      return raw.renderCell(checked, row, index, origin);
    };
  if (raw.onCell)
    selection.onCell = (row, index) => {
      cellPropsCalls.push([row.key, index]);
      return raw.onCell(row, index);
    };
  if (typeof raw.columnTitle === "function")
    selection.columnTitle = (origin) => {
      titles.push(origin === undefined ? undefined : control(origin));
      return raw.columnTitle(origin);
    };
  const [transform] = load(path.join(antd, "lib/table/hooks/useSelection.js")).default(
      {
        prefixCls: "ant-table",
        data: spec.rows,
        pageData: spec.rows,
        getRecordByKey: lookup,
        getRowKey,
        childrenColumnName: "children",
        expandType: spec.rows.some((row) => row.children) ? "nest" : null,
        locale: {},
      },
      selection,
    ),
    expandedKeys = new Set(spec.expandable?.defaultExpandedRowKeys || []),
    [columns, leaves] = load(path.join(rc, "lib/hooks/useColumns/index.js")).default(
      {
        prefixCls: "ant-table",
        columns: spec.columns,
        getRowKey,
        expandedKeys,
        scrollWidth: virtual ? 500 : null,
        clientWidth: 0,
      },
      transform,
    ),
    offsets = load(path.join(rc, "lib/hooks/useStickyOffsets.js")).default(
      leaves.map((col) => col.width),
      leaves,
    ),
    getFixed = load(path.join(rc, "lib/utils/fixUtil.js")).getCellFixedInfo;
  Object.assign(context, {
    prefixCls: "ant-table",
    flattenColumns: leaves,
    fixedInfoList: leaves.map((_, i) => getFixed(i, i, leaves, offsets)),
    getRowKey,
    getComponent: (_path, fallback) => fallback,
    expandedKeys,
    childrenColumnName: "children",
    expandedRowOffset: 0,
    rowHoverable: false,
    scrollInfo: [0, 0],
    allColumnsFixedLeft: false,
    onColumnResize: () => {},
    scrollX: 500,
    direction: "ltr",
    componentWidth: 0,
    fixColumn: false,
    expandableType: spec.rows.some((row) => row.children) ? "nest" : false,
    indentSize: 15,
    expandIconColumnIndex: 0,
    expandIcon: () => React.createElement("button", {}),
    onTriggerExpand: () => {},
  });
  const Cell = load(path.join(rc, "lib/Cell/index.js")).default,
    Header = load(path.join(rc, "lib/Header/Header.js")).default,
    HeaderRow = load(path.join(rc, "lib/Header/HeaderRow.js")).default;
  const header = Header({ columns, flattenColumns: leaves, stickyOffsets: offsets });
  const headerCells =
    spec.showHeader === false
      ? []
      : header.props.children.flatMap((vnode) =>
          HeaderRow(vnode.props).props.children.map((cell) => Cell(cell.props)),
        );
  const cells = [];
  if (virtual) {
    Object.assign(staticContext, {
      scrollY: height,
      listItemHeight: itemHeight,
      getComponent: (_path, fallback) => fallback,
      onScroll: () => {},
    });
    const Grid = load(path.join(rc, "lib/VirtualTable/BodyGrid.js")).default,
      BodyLine = load(path.join(rc, "lib/VirtualTable/BodyLine.js")).default,
      VirtualCell = load(path.join(rc, "lib/VirtualTable/VirtualCell.js")).default,
      grid = Grid({ data: spec.rows, onScroll: () => {} }, null);
    assert.equal(grid.type, gridContext.Provider);
    assert.equal(grid.props.children.type, "virtual-list");
    Object.assign(gridContext, grid.props.value);
    const list = grid.props.children.props,
      data = list.data,
      file = ts.createSourceFile(
        "List.js",
        readFileSync(path.join(vl, "lib/List.js"), "utf8"),
        99,
        true,
      );
    let rangeFn;
    const visit = (node) => {
      if (
        ts.isVariableDeclaration(node) &&
        ts.isObjectBindingPattern(node.name) &&
        node.name.elements.some((element) => element.name.getText(file) === "start")
      )
        rangeFn = node.initializer.arguments[0];
      ts.forEachChild(node, visit);
    };
    visit(file);
    assert.ok(rangeFn);
    const range = new Function("env", `with(env){return (${rangeFn.getText(file)})();}`)({
        useVirtual: true,
        inVirtual: true,
        mergedData: data,
        getKey: (item) => item.rowKey,
        heights: new Map(),
        height,
        itemHeight,
        offsetTop: top,
        fillerInnerRef: { current: null },
      }),
      getSize = load(path.join(vl, "lib/hooks/useGetSize.js")).useGetSize(
        data,
        (item) => item.rowKey,
        new Map(),
        itemHeight,
      ),
      extra = list.extraRender({ ...range, offsetY: range.offset, getSize });
    const draw = (vnode) => {
      const rendered = BodyLine(vnode.props),
        row = Object.hasOwn(rendered.props, "data-row-key") ? rendered : rendered.props.children[0];
      for (const virtualCell of row.props.children) {
        const cell = VirtualCell(virtualCell.props);
        cells.push(Cell(cell.props));
      }
    };
    for (let i = range.start; i <= range.end; i++)
      draw(list.children(data[i], i, { style: { width: 500 } }));
    phase = "extra";
    for (const vnode of extra || []) draw(vnode);
  } else {
    const Body = load(path.join(rc, "lib/Body/index.js")).default,
      BodyRow = load(path.join(rc, "lib/Body/BodyRow.js")).default,
      body = Body({ data: spec.rows, measureColumnWidth: false });
    assert.equal(body.type, perf.Provider);
    assert.equal(body.props.children.type, "tbody");
    for (const vnode of body.props.children.props.children[1]) {
      const row = BodyRow(vnode.props).props.children[0];
      for (const cell of row.props.children) cells.push(Cell(cell.props));
    }
  }
  return {
    calls,
    cellPropsCalls,
    titles,
    headerCells,
    cells,
    columns,
    headerNode: columns.find((col) => col.className === "ant-table-selection-column").title,
  };
}
const rows = [
  { key: "p", record: 1, children: [{ key: "c", record: 2 }] },
  { key: "last", record: 3 },
];
const cellInfo = (p) =>
  p.body.flatMap((row) =>
    row.cells
      .filter((cell) => cell.selectionRender)
      .map((cell) => ({ key: row.key, phase: "normal", ...cell.selectionRender })),
  );

test("ordinary renderCell uses sibling renderIndex and original control even with zero span or discarded Origin", () => {
  const calls = [],
    props = [],
    spec = {
      rows,
      columns: [{ key: "n" }],
      pagination: false,
      expandable: { defaultExpandedRowKeys: ["p"] },
      rowSelection: {
        defaultSelectedRowKeys: ["c"],
        renderCell: (checked, row, index, origin) => {
          calls.push([checked, row.key, index]);
          return row.key === "c" ? null : origin;
        },
        onCell: (row, index) => {
          props.push([row.key, index]);
          return { colSpan: row.key === "c" ? 0 : 1 };
        },
      },
    },
    state = table.initial(spec),
    base = table.plan(state, spec);
  assert.deepEqual(calls, []);
  assert.deepEqual(props, []);
  assert.ok(base.selection.rows.every((row) => row.control));
  const actual = table.cellPresentation(state, spec),
    actualCalls = [...calls],
    actualProps = [...props],
    expected = original({
      ...spec,
      rowSelection: {
        ...spec.rowSelection,
        renderCell: (_checked, row, _index, origin) => (row.key === "c" ? null : origin),
        onCell: (row) => ({ colSpan: row.key === "c" ? 0 : 1 }),
      },
    });
  assert.deepEqual(cellInfo(actual), expected.calls);
  assert.deepEqual(
    base.selection.rows.find((row) => row.key === "c").control,
    expected.calls.find((call) => call.key === "c").origin,
  );
  assert.deepEqual(actualProps, expected.cellPropsCalls);
  assert.deepEqual(
    actualCalls,
    expected.calls.map((call) => [call.checked, call.key, call.index]),
  );
  const child = actual.body.find((row) => row.key === "c").cells[0];
  assert.equal(child.visible, false);
  assert.equal(child.selectionRender.index, 0);
  assert.equal(child.selectionRender.checked, true);
  assert.equal(expected.cells.filter((cell) => cell === null).length, 1);
});

test("columnTitle receives only Checkbox or undefined for radio, with exact static/function falsey semantics", () => {
  for (const type of ["checkbox", "radio"])
    for (const hideSelectAll of [false, true])
      for (const value of [undefined, null, false, 0, ""]) {
        const origins = [],
          spec = {
            rows: [rows[0]],
            columns: [{ key: "n" }],
            pagination: false,
            rowSelection: {
              type,
              hideSelectAll,
              columnTitle: (origin) => {
                origins.push(origin);
                return value;
              },
            },
          },
          state = table.initial(spec),
          base = table.plan(state, spec);
        assert.equal(origins.length, 0);
        assert.equal(Object.hasOwn(base.selection.header, "originControl"), type === "checkbox");
        const actual = table.cellPresentation(state, spec),
          expected = original({
            ...spec,
            rowSelection: { ...spec.rowSelection, columnTitle: () => value },
          });
        assert.equal(origins.length, 1);
        assert.equal(origins[0] === undefined, type === "radio");
        if (type === "checkbox") assert.deepEqual(control(origins[0]), expected.titles[0]);
        assert.equal(actual.header[0].cells[0].attrs.scope, expected.headerCells[0].props.scope);
        assert.equal(expected.headerNode, value);
      }
  const spec = {
      rows: [rows[0]],
      columns: [{ key: "n" }],
      pagination: false,
      rowSelection: { selections: true, columnTitle: 0 },
    },
    p = table.plan(table.initial(spec), spec),
    expected = original(spec);
  assert.equal(p.selection.header.title.type, "div");
  assert.equal(expected.headerNode.type, "div");
  assert.ok(p.selection.selections.length === 3);
  for (const selectedRowKeys of [["p"], ["p", "c"]]) {
    const adopted = {
        rows: [rows[0]],
        columns: [{ key: "n" }],
        pagination: false,
        rowSelection: {
          hideSelectAll: true,
          selectedRowKeys,
          columnTitle: () => true,
          titleCheckboxProps: { disabled: true },
        },
      },
      base = table.plan(table.initial(adopted), adopted),
      nativeOrigin = original(adopted).titles[0];
    assert.equal(base.selection.header.control, undefined);
    assert.deepEqual(base.selection.header.originControl, nativeOrigin);
    assert.deepEqual(
      {
        checked: base.selection.header.checked,
        indeterminate: base.selection.header.indeterminate,
        disabled: base.selection.header.disabled,
      },
      {
        checked: !!nativeOrigin.attrs.checked,
        indeterminate: !!nativeOrigin.attrs.indeterminate,
        disabled: !!nativeOrigin.attrs.disabled,
      },
    );
  }
  let called = 0;
  const hidden = {
    ...spec,
    showHeader: false,
    rowSelection: {
      ...spec.rowSelection,
      columnTitle: () => {
        called++;
        return null;
      },
    },
  };
  assert.deepEqual(table.cellPresentation(table.initial(hidden), hidden).header, []);
  assert.equal(called, 1);
});

test("virtual hidden cells skip renderCell while original rowSpan extra cells call it under independent owners", () => {
  const spec = {
      virtual: true,
      rows: Array.from({ length: 12 }, (_, i) => ({ key: `r${i}`, record: i })),
      columns: [{ key: "n" }],
      pagination: false,
      scroll: { x: 500, y: 100 },
      rowSelection: {
        renderCell: (_checked, _row, _index, origin) => origin,
        onCell: (_row, index) => ({ rowSpan: index === 0 ? 8 : index < 8 ? 0 : 1 }),
      },
    },
    actual = table.virtualPresentation(table.initial(spec), spec, { scrollTop: 120 }),
    expected = original(spec, { virtual: true, top: 120 });
  const info = [...actual.rows, ...actual.extraRows].flatMap((row) =>
    row.cells
      .filter((cell) => cell.selectionRender)
      .map((cell) => ({
        key: row.key,
        phase: row.extra ? "extra" : "normal",
        ...cell.selectionRender,
      })),
  );
  assert.deepEqual(info, expected.calls);
  assert.ok(
    actual.rows.some((row) => !row.cells[0].contentRequired && !row.cells[0].selectionRender),
  );
  assert.equal(actual.extraRows[0].key, "r0");
  assert.equal(actual.extraRows[0].cells[0].selectionRender.index, 0);
});

test("raw selected keys preserve null and user order only for custom functions and replay cold state", () => {
  for (const selectedRowKeys of [null, ["c", "p"], []]) {
    const spec = {
        rows,
        columns: [{ key: "n" }],
        pagination: false,
        rowSelection: {
          checkStrictly: false,
          selectedRowKeys,
          renderCell: (_checked, _row, _index, origin) => origin,
        },
      },
      plan = table.plan(table.initial(spec), spec),
      context = table.renderContext(plan);
    assert.deepEqual(plan.selection.rawKeys, selectedRowKeys);
    assert.deepEqual(context.selectedKeys, selectedRowKeys);
    assert.deepEqual(
      table.resolvedSpec(spec, context).rowSelection.selectedRowKeys,
      selectedRowKeys,
    );
    assert.throws(
      () => table.resolvedSpec(spec, { ...context, selectedKeys: ["p", "p"] }),
      /selection context/,
    );
    const { selectedKeys, ...missing } = context;
    assert.throws(() => table.resolvedSpec(spec, missing), /selection context/);
  }
  const base = {
    rows,
    columns: [{ key: "n" }],
    pagination: false,
    rowSelection: { defaultSelectedRowKeys: ["p"] },
  };
  assert.equal(Object.hasOwn(table.plan(table.initial(base), base).selection, "rawKeys"), false);
  assert.equal(
    Object.hasOwn(table.renderContext(table.plan(table.initial(base), base)), "selectedKeys"),
    false,
  );
});

test("function title retains the original header change action with hideSelectAll", () => {
  const data = [
      { key: "a", record: 1 },
      { key: "b", record: 2 },
    ],
    spec = {
      rows: data,
      columns: [{ key: "n" }],
      pagination: false,
      rowSelection: { hideSelectAll: true, columnTitle: () => true },
    };
  let state = table.initial(spec),
    selected = [];
  for (const checked of [true, false]) {
    let origin;
    const expected = [];
    original({
      ...spec,
      rowSelection: {
        ...spec.rowSelection,
        selectedRowKeys: selected,
        columnTitle: (node) => {
          origin = node;
          return true;
        },
        onSelectAll: (next, records, changed) =>
          expected.push({
            type: "selectAll",
            selected: next,
            keys: records.map((row) => row.key),
            changed: changed.map((row) => row.key),
          }),
        onChange: (keys, records, info) =>
          expected.push({
            type: "selectionChange",
            keys,
            rows: records.map((row) => row.key),
            method: info.type,
          }),
      },
    });
    assert.equal(origin.type, "checkbox");
    origin.props.onChange({});
    const result = table.transition(state, { type: "selectAll" }, spec);
    const actual = result.events.map((event) =>
      event.type === "selectAll"
        ? {
            type: event.type,
            selected: event.selected,
            keys: event.rows.map((row) => row.key),
            changed: event.changeRows.map((row) => row.key),
          }
        : {
            type: event.type,
            keys: event.keys,
            rows: event.rows.map((row) => row.key),
            method: event.method,
          },
    );
    assert.deepEqual(actual, expected);
    assert.equal(result.plan.selection.header.checked, checked);
    assert.equal(result.plan.selection.header.control, undefined);
    selected = result.plan.selection.keys;
    state = result.state;
  }
  assert.deepEqual(selected, []);
  const noFunction = { ...spec, rowSelection: { hideSelectAll: true } };
  assert.throws(
    () => table.transition(table.initial(noFunction), { type: "selectAll" }, noFunction),
    /unavailable header selection/,
  );
});
