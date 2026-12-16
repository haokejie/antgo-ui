import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { native as table } from "./table-native.mjs";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast"),
  rc = path.dirname(require.resolve("@rc-component/table/package.json")),
  antd = path.dirname(require.resolve("antd/package.json"));
assert.equal(require("antd/package.json").version, "6.6.7");
assert.equal(require("@rc-component/table/package.json").version, "1.11.1");
function originalVariable(file, name) {
  let result;
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(file) === name) result = node;
    ts.forEachChild(node, visit);
  };
  visit(file);
  assert.ok(result, name);
  return result;
}
function oracle(spec, semantics = {}, metrics = {}) {
  const cache = new Map(),
    context = { prefixCls: "ant-table" },
    perf = { Provider: "perf" },
    React = {
      ...require("react"),
      createElement: require("react").createElement,
      useMemo: (fn) => fn(),
      useCallback: (fn) => fn,
      useRef: (current) => ({ current }),
      useContext: (value) => value,
      memo: (fn) => fn,
      isValidElement: require("react").isValidElement,
    };
  function load(filename) {
    filename = require.resolve(filename);
    if (cache.has(filename)) return cache.get(filename).exports;
    const mod = new Module(filename);
    cache.set(filename, mod);
    mod.filename = filename;
    mod.paths = Module._nodeModulePaths(path.dirname(filename));
    mod.require = (name) => {
      if (name === "react") return React;
      if (name === "@rc-component/context")
        return {
          useContext: (value, selector) =>
            typeof selector === "function"
              ? selector(value)
              : typeof selector === "string"
                ? value[selector]
                : value,
        };
      if (name === "@rc-component/util")
        return { ...require(name), useEvent: (fn) => fn, useMemo: (fn) => fn(), warning: () => {} };
      if (name.endsWith("context/TableContext"))
        return {
          __esModule: true,
          default: context,
          responseImmutable: (fn) => fn,
          useImmutableMark: () => undefined,
        };
      if (name.endsWith("PerfContext")) return { __esModule: true, default: perf };
      if (name.endsWith("useHoverState"))
        return { __esModule: true, default: () => [false, () => {}] };
      if (name.endsWith("useRenderTimes")) return { __esModule: true, default: () => {} };
      if (name.endsWith("/ExpandedRow")) return { __esModule: true, default: "expanded" };
      if (name.endsWith("/MeasureRow")) return { __esModule: true, default: "measure" };
      if (name.startsWith(".")) return load(path.resolve(path.dirname(filename), name));
      return require(name);
    };
    mod._compile(readFileSync(filename, "utf8"), filename);
    return mod.exports;
  }
  const internal = ts.createSourceFile(
      "InternalTable.js",
      readFileSync(path.join(antd, "lib/table/InternalTable.js"), "utf8"),
      ts.ScriptTarget.Latest,
      true,
    ),
    selectedKeySet = new Set(spec.rowSelection?.defaultSelectedRowKeys || []),
    rowClassName = spec.rowClassName,
    prefixCls = "ant-table",
    getRowKey = (row) => row.key;
  const internalRowClassName = new Function(
    "c",
    `with(c){return (${originalVariable(internal, "internalRowClassName").initializer.getText(internal)});}`,
  )({
    _clsx: require("clsx"),
    _is: require("antd/lib/_util/is"),
    selectedKeySet,
    rowClassName,
    prefixCls,
    getRowKey,
  });
  const expand = spec.expandable || {},
    expandedKeys = new Set(expand.defaultExpandedRowKeys || []),
    columnsHook = load(path.join(rc, "lib/hooks/useColumns/index.js")).default;
  const [columns, leaves] = columnsHook(
    {
      prefixCls,
      columns: spec.columns,
      expandable: false,
      getRowKey,
      expandedKeys,
      childrenColumnName: "children",
    },
    null,
  );
  const offsets = load(path.join(rc, "lib/hooks/useStickyOffsets.js")).default(
      leaves.map((_, i) => metrics.widths?.[i]),
      leaves,
    ),
    fixed = load(path.join(rc, "lib/utils/fixUtil.js")).getCellFixedInfo;
  const classNames = {},
    styles = {};
  for (const part of ["body", "header"]) {
    classNames[part] = {
      row: semantics[part]?.row?.className,
      cell: semantics[part]?.cell?.className,
    };
    styles[part] = { row: semantics[part]?.row?.style, cell: semantics[part]?.cell?.style };
  }
  Object.assign(context, {
    flattenColumns: leaves,
    fixedInfoList: leaves.map((_, i) => fixed(i, i, leaves, offsets)),
    getRowKey,
    getComponent: (_path, fallback) => fallback,
    expandedKeys,
    childrenColumnName: "children",
    classNames,
    styles,
    expandedRowOffset: 0,
    colWidths: metrics.widths || [],
    rowClassName: internalRowClassName,
    onRow: spec.onRow,
    rowHoverable: false,
    scrollInfo: [0, 0],
    allColumnsFixedLeft: leaves.every((col) => col.fixed === "start"),
    expandableType: spec.rows.some((row) => row.children) ? "nest" : false,
    indentSize: 15,
    expandIconColumnIndex: 0,
    expandIcon: () => React.createElement("button", {}),
    onTriggerExpand: () => {},
  });
  const Body = load(path.join(rc, "lib/Body/index.js")).default,
    BodyRow = load(path.join(rc, "lib/Body/BodyRow.js")).default,
    Header = load(path.join(rc, "lib/Header/Header.js")).default,
    HeaderRow = load(path.join(rc, "lib/Header/HeaderRow.js")).default,
    Cell = load(path.join(rc, "lib/Cell/index.js")).default;
  const rawBody = Body({ data: spec.rows, measureColumnWidth: false });
  assert.equal(rawBody.type, perf.Provider);
  assert.equal(rawBody.props.children.type, "tbody");
  const body = (spec.rows.length ? rawBody.props.children.props.children[1] : []).map((row) => {
    assert.equal(row.type, BodyRow);
    const tr = BodyRow(row.props);
    assert.equal(tr.type, React.Fragment);
    assert.equal(tr.props.children[0].type, "tr");
    return tr.props.children[0];
  });
  const rawHeader = Header({
    columns,
    flattenColumns: leaves,
    stickyOffsets: offsets,
    onHeaderRow: spec.onHeaderRow,
  });
  assert.equal(rawHeader.type, "thead");
  const header = rawHeader.props.children.map((row) => {
    assert.equal(row.type, HeaderRow);
    const tr = HeaderRow(row.props);
    assert.equal(tr.type, "tr");
    return tr;
  });
  const cells = (rows) =>
    rows.map((row) =>
      row.props.children.map((cell) => {
        assert.equal(cell.type, Cell);
        const result = Cell(cell.props);
        assert.ok(result === null || result.type === "td" || result.type === "th");
        return result;
      }),
    );
  return {
    body,
    header,
    bodyCells: cells(body),
    headerCells: cells(header),
    context,
    load,
    columns,
    leaves,
  };
}
const rows = [
  { key: "p", record: { n: 1 }, children: [{ key: "c", record: { n: 2 } }] },
  { key: "last", record: { n: 3 } },
];
function compare(actual, expected, cells) {
  assert.equal(actual.length, expected.length);
  for (const [r, row] of expected.entries()) {
    assert.equal(actual[r].component, row.type);
    assert.equal(actual[r].className, row.props.className || "");
    assert.deepEqual(actual[r].style, row.props.style || {});
    for (const [i, cell] of cells[r].entries()) {
      const value = actual[r].cells[i];
      assert.equal(value.visible, cell !== null);
      if (!cell) continue;
      assert.equal(value.component, cell.type);
      assert.equal(value.className, cell.props.className);
      assert.deepEqual(value.style, cell.props.style);
      assert.equal(value.colSpan, cell.props.colSpan ?? 1);
      assert.equal(value.rowSpan, cell.props.rowSpan ?? 1);
      assert.equal(value.attrs.scope, cell.props.scope);
      assert.equal(value.attrs["data-cell"], cell.props["data-cell"]);
      assert.equal(value.attrs.title, cell.props.title);
    }
  }
}

test("actual Body/Header/Row/Cell preserve nullish spans, semantic priority, scope and tree indices", () => {
  const bodyCalls = [],
    renderCalls = [],
    headerCalls = [],
    spec = {
      rows,
      columns: [
        {
          key: "group",
          title: "Group",
          children: [
            {
              key: "name",
              title: "Name",
              fixed: "left",
              rowScope: "row",
              align: "right",
              className: "column",
              colSpan: 2,
              rowSpan: 2,
              onCell: (row, index) => {
                bodyCalls.push([row.key, index]);
                return {
                  colSpan: row.key === "last" ? 0 : null,
                  rowSpan: row.key === "p" ? 2 : undefined,
                  className: "additional",
                  style: {
                    color: "additional",
                    backgroundColor: "on-cell",
                    textAlign: "left",
                    insetInlineStart: 7,
                  },
                  scope: "ignored",
                  title: "cell-title",
                  "data-cell": row.key,
                };
              },
              render: (_value, row, index) => {
                renderCalls.push([row.key, index]);
                return {
                  children: "content",
                  props: {
                    style: { color: "legacy", borderColor: "legacy" },
                    colSpan: row.key === "c" ? 0 : undefined,
                  },
                };
              },
            },
            { key: "hidden", hidden: true, title: "Hidden" },
            {
              key: "number",
              title: 0,
              align: "right",
              onHeaderCell: (column) => {
                headerCalls.push(column.key);
                return {
                  scope: "wrong",
                  className: "header-additional",
                  style: { color: "header-additional" },
                  "data-cell": "header-number",
                };
              },
            },
          ],
        },
      ],
      pagination: false,
      expandable: { defaultExpandedRowKeys: ["p"] },
      onRow: (_row, index) => ({
        className: "on-row",
        style: { color: "on-row" },
        "data-index": index,
      }),
      rowClassName: (_row, index, indent) => `custom-${index}-${indent}`,
      onHeaderRow: () => ({
        className: "must-be-overridden",
        style: { color: "must-be-overridden" },
        "data-header-row": "retained",
      }),
    };
  const semantics = {
      body: {
        row: { className: "semantic-row", style: { color: "semantic-row" } },
        cell: {
          className: "semantic-cell",
          style: { color: "semantic-cell", textAlign: "center", insetInlineStart: 9 },
        },
      },
      header: {
        row: { className: "semantic-header", style: { color: "semantic-header" } },
        cell: { className: "semantic-header-cell", style: { color: "semantic-header-cell" } },
      },
    },
    metrics = { widths: [100, 150] };
  const native = oracle(spec, semantics, metrics);
  bodyCalls.length = 0;
  renderCalls.length = 0;
  headerCalls.length = 0;
  const state = table.initial(spec),
    actual = table.cellPresentation(state, spec, metrics, semantics);
  compare(actual.body, native.body, native.bodyCells);
  compare(actual.header, native.header, native.headerCells);
  assert.equal(actual.body[0].cells[0].component, "th");
  assert.equal(actual.body[0].cells[0].style.color, "semantic-cell");
  assert.equal(actual.body[0].cells[0].style.backgroundColor, "on-cell");
  assert.equal(actual.body[0].cells[0].style.borderColor, "legacy");
  assert.equal(actual.body[0].cells[0].rowSpan, 2);
  assert.equal(actual.body[0].cells[0].colSpan, 1);
  assert.equal(actual.body[0].cells[0].style.textAlign, "center");
  assert.equal(actual.body[0].cells[0].style.insetInlineStart, 9);
  assert.equal(actual.body[1].cells[0].visible, false);
  assert.equal(actual.body[2].cells[0].visible, false);
  assert.ok(bodyCalls.some(([key, index]) => key === "c" && index === 1));
  assert.ok(renderCalls.some(([key, index]) => key === "c" && index === 0));
  assert.equal(actual.header[0].attrs["data-header-row"], "retained");
  assert.equal(actual.header[0].className, "semantic-header");
  assert.deepEqual(actual.header[0].style, { color: "semantic-header" });
  assert.equal(actual.header[0].cells[0].attrs.scope, "colgroup");
  assert.equal(actual.header[1].cells[1].attrs.scope, null);
  assert.equal(actual.header[1].cells[1].style.color, "semantic-header-cell");
  assert.equal(actual.body[1].cells[0].append.paddingLeft, "15px");
  assert.ok(headerCalls.includes("number"));
});

test("original hidden recursion keeps empty groups and marks only its own all-hidden placeholder", () => {
  for (const columns of [
    [{ key: "hide", hidden: true }],
    [{ key: "empty-group", title: "Empty", children: [{ key: "hide", hidden: true }] }],
  ]) {
    const spec = { rows: [rows[0]], columns, pagination: false },
      native = oracle(spec),
      state = table.initial(spec),
      plan = table.plan(state, spec),
      actual = table.cellPresentation(state, spec);
    assert.equal(plan.leafColumns.length, native.leaves.length);
    assert.equal(actual.body[0].cells.length, native.bodyCells[0].length);
    if (columns[0].hidden) {
      assert.equal(native.columns.length, 1);
      assert.equal(native.columns[0].render(), null);
      assert.deepEqual(Object.keys(native.columns[0]), ["render"]);
      assert.equal(plan.leafColumns[0].kind, "placeholder");
      assert.equal(actual.body[0].cells[0].kind, "placeholder");
      assert.equal(actual.header[0].cells[0].kind, "placeholder");
    } else {
      assert.deepEqual(native.columns[0].children, []);
      assert.equal(plan.leafColumns[0].key, "empty-group");
      assert.equal(plan.leafColumns[0].kind, "data");
      assert.equal(actual.body[0].cells[0].kind, "data");
    }
  }
  const explicit = {
    rows: [rows[0]],
    columns: [{ key: "key-0", render: () => null }],
    pagination: false,
  };
  assert.equal(table.plan(table.initial(explicit), explicit).leafColumns[0].kind, "data");
});

test("original RowInfo calls expansion before onRow and retains selected/class/slot declarations", () => {
  const order = [],
    spec = {
      rows,
      columns: [{ key: "value", title: "Value" }],
      pagination: false,
      rowSelection: { defaultSelectedRowKeys: ["p"] },
      expandable: { expandRowByClick: true },
      rowClassName: "custom",
      onRow: () => ({ className: "extra", onClick: () => order.push("row") }),
    },
    native = oracle({ ...spec, rowSelection: undefined });
  native.context.expandRowByClick = true;
  native.context.expandableType = "nest";
  native.context.onTriggerExpand = () => order.push("expand");
  const info = native.load(path.join(rc, "lib/hooks/useRowInfo.js")).default(rows[0], "p", 0, 0);
  info.rowProps.onClick({});
  assert.deepEqual(order, ["expand", "row"]);
  order.length = 0;
  const state = table.initial(spec),
    result = table.transition(state, { type: "rowClick", key: "p" }, spec);
  assert.deepEqual(
    result.events.map((event) => event.type),
    ["expand", "expandedRowsChange"],
  );
  assert.deepEqual(order, ["row"]);
  const actual = table.cellPresentation(result.state, spec);
  assert.ok(actual.body[0].className.includes("ant-table-row-selected"));
  assert.ok(actual.body[0].className.includes("custom extra"));
  assert.equal(actual.body[0].cells[0].kind, "selection");
  assert.ok(actual.body[0].cells[0].className.includes("ant-table-selection-column"));
});

test("current-page presentation callbacks never run against initial or off-page rows", () => {
  const base = {
    rows: [2, 1, 3, 4].map((n) => ({ key: n, record: { n } })),
    columns: [{ key: "value", title: "Value", sorter: (a, b) => a.record.n - b.record.n }],
    pagination: { pageSize: 1 },
  };
  let state = table.transition(table.initial(base), { type: "sort", key: "value" }, base).state;
  for (const expected of [1, 3]) {
    if (expected === 3)
      state = table.transition(state, { type: "paginate", current: 3 }, base).state;
    const page = table.plan(state, base).flatRows;
    assert.deepEqual(
      page.map((row) => row.key),
      [expected],
    );
    const calls = [],
      headers = [];
    const current = (role, row, index) => {
      assert.equal(row.key, page[index]?.key, `${role} must use current page metadata`);
      calls.push([role, row.key, index]);
    };
    const spec = {
      ...base,
      onRow(row, index) {
        current("row", row, index);
        return { "data-row": row.key };
      },
      rowClassName(row, index, indent) {
        current("class", row, index);
        assert.equal(indent, 0);
        return "current-class";
      },
      onHeaderRow(_columns, index) {
        headers.push(["row", index]);
        return { "data-header": index };
      },
      columns: base.columns.map((column) => ({
        ...column,
        onCell(row, index) {
          current("cell", row, index);
          return { "data-cell": row.key };
        },
        onHeaderCell(column) {
          headers.push(["cell", column.key]);
          return { "data-header-cell": column.key };
        },
      })),
    };
    const actual = table.cellPresentation(state, spec);
    assert.equal(actual.body[0].attrs["data-row"], expected);
    assert.equal(actual.body[0].cells[0].attrs["data-cell"], expected);
    assert.ok(actual.body[0].className.includes("current-class"));
    for (const role of ["row", "class", "cell"]) assert.ok(calls.some(([name]) => name === role));
    assert.deepEqual(headers, [
      ["row", 0],
      ["cell", "value"],
    ]);
  }
});

test("synthetic headers retain SDK leaf identities through expand, selection, spans and scrollbar", () => {
  const columns = [
    {
      key: "group",
      title: "Group",
      children: [
        { key: "hidden-cell", title: "Hidden cell", colSpan: 0 },
        { key: "value", title: "Value" },
      ],
    },
  ];
  const raw = oracle({ rows: [rows[0]], columns, pagination: false });
  for (const fixed of [false, true]) {
    const spec = {
      rows: [rows[0]],
      columns,
      pagination: false,
      rowSelection: {},
      expandable: { expandedRowRender: true },
      scroll: { x: 500, ...(fixed ? { y: 120 } : {}) },
    };
    const state = table.initial(spec),
      p = table.plan(state, spec),
      actual = table.cellPresentation(state, spec, {
        widths: [20, 20, 100, 100],
        scrollbarSize: 15,
      }),
      headers = actual.header.flatMap((row) => row.cells);
    assert.deepEqual(p.leafColumns.map((column) => column.kind).sort(), [
      "data",
      "data",
      "expand",
      "selection",
    ]);
    for (const [index, leaf] of p.leafColumns.entries()) {
      assert.equal(actual.body[0].cells[index].columnKey, leaf.key);
      const header = headers.find((cell) => cell.columnKey === leaf.key);
      assert.ok(header, `missing header for actual leaf ${String(leaf.key)}`);
      assert.equal(header.kind, leaf.kind);
    }
    const group = headers.find((cell) => cell.columnKey === "group");
    assert.equal(group.kind, "data");
    assert.equal(group.className, raw.headerCells[0][0].props.className);
    assert.equal(group.attrs.scope, raw.headerCells[0][0].props.scope);
    assert.equal(headers.find((cell) => cell.columnKey === "hidden-cell").visible, false);
    const bar = headers.find((cell) => cell.kind === "scrollbar");
    assert.equal(!!bar, fixed);
    if (bar) {
      const keys = raw
        .load(path.join(rc, "lib/utils/valueUtil.js"))
        .getColumnsKey([...p.leafColumns, { scrollbar: true }]);
      assert.equal(bar.columnKey, keys.at(-1));
      assert.ok(bar.className.includes("ant-table-cell-scrollbar"));
    }
  }
  const empty = { rows: [rows[0]], columns: [{ key: "hidden", hidden: true }], pagination: false },
    state = table.initial(empty),
    p = table.plan(state, empty),
    actual = table.cellPresentation(state, empty);
  assert.equal(actual.header[0].cells[0].columnKey, p.leafColumns[0].key);
  assert.equal(actual.header[0].cells[0].kind, actual.body[0].cells[0].kind);
});
