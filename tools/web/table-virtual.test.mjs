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
  rc = path.dirname(require.resolve("@rc-component/table/package.json")),
  vl = path.dirname(require.resolve("@rc-component/virtual-list/package.json"));
assert.equal(require("@rc-component/table/package.json").version, "1.12.1");
assert.equal(require("@rc-component/virtual-list/package.json").version, "1.6.0");
function variable(file, name) {
  const nodes = [];
  const visit = (node) => {
    if (
      ts.isVariableDeclaration(node) &&
      (node.name.getText(file) === name ||
        (ts.isObjectBindingPattern(node.name) &&
          node.name.elements.some((element) => element.name.getText(file) === name)))
    )
      nodes.push(node);
    ts.forEachChild(node, visit);
  };
  visit(file);
  assert.equal(nodes.length, 1, name);
  return nodes[0];
}
function nativeRange(data, metrics, height, itemHeight, scrollWidth) {
  const file = ts.createSourceFile(
    "List.js",
    readFileSync(path.join(vl, "lib/List.js"), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const decl = variable(file, "start"),
    expression = decl.initializer;
  // CJS destructuring is emitted as a memo result followed by indexed variables.
  const memo = ts.isCallExpression(expression)
    ? expression
    : variable(file, expression.expression?.getText(file) || "_React$useMemo").initializer;
  assert.ok(ts.isCallExpression(memo));
  const fn = memo.arguments[0];
  const heights = new Map(metrics.heights || []),
    offsetTop = metrics.scrollTop || 0;
  return new Function("env", `with(env){return (${fn.getText(file)})();}`)({
    mergedData: data,
    useVirtual: !!(height && itemHeight),
    inVirtual: !!(height && itemHeight && (itemHeight * data.length > height || scrollWidth)),
    getKey: (item) => item.rowKey,
    heights,
    height,
    itemHeight,
    offsetTop,
    fillerInnerRef: { current: { offsetHeight: metrics.fillerHeight || 0 } },
  });
}
function original(spec, metrics = {}) {
  const cache = new Map(),
    context = { prefixCls: "ant-table" },
    staticContext = {},
    gridContext = { Provider: "grid" },
    perf = { Provider: "perf" },
    realReact = require("react"),
    React = {
      ...realReact,
      createElement: realReact.createElement,
      useMemo: (fn) => fn(),
      useCallback: (fn) => fn,
      useRef: (current) => ({ current }),
      useEffect: () => {},
      useImperativeHandle: (ref, create) => {
        if (ref) ref.current = create();
      },
      useContext: (value) => value,
      forwardRef: (fn) => fn,
      memo: (fn) => fn,
    },
    listMarker = "list";
  function load(filename) {
    filename = require.resolve(filename);
    if (cache.has(filename)) return cache.get(filename).exports;
    const mod = new Module(filename);
    cache.set(filename, mod);
    mod.filename = filename;
    mod.paths = Module._nodeModulePaths(path.dirname(filename));
    mod.require = (name) => {
      if (name === "react") return React;
      if (name === "@rc-component/virtual-list") return { __esModule: true, default: listMarker };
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
      if (name.endsWith("VirtualTable/context") || name === "./context")
        return { StaticContext: staticContext, GridContext: gridContext };
      if (name.endsWith("PerfContext")) return { __esModule: true, default: perf };
      if (name.endsWith("useHoverState"))
        return { __esModule: true, default: () => [false, () => {}] };
      if (name.endsWith("useRenderTimes")) return { __esModule: true, default: () => {} };
      if (name.startsWith(".")) return load(path.resolve(path.dirname(filename), name));
      return require(name);
    };
    mod._compile(readFileSync(filename, "utf8"), filename);
    return mod.exports;
  }
  const getRowKey = (row) => row.key,
    expandedKeys = new Set(spec.expandable?.defaultExpandedRowKeys || []),
    columnsHook = load(path.join(rc, "lib/hooks/useColumns/index.js")).default,
    [columns, leaves, scrollX] = columnsHook(
      {
        prefixCls: "ant-table",
        columns: spec.columns,
        scrollWidth: typeof spec.scroll?.x === "number" ? spec.scroll.x : 1,
        clientWidth: metrics.componentWidth || 0,
        getRowKey,
        expandedKeys,
      },
      null,
    ),
    widths = leaves.map((column) => Math.max(column.width || 0, column.minWidth || 0)),
    offsets = load(path.join(rc, "lib/hooks/useStickyOffsets.js")).default(widths, leaves),
    fixed = load(path.join(rc, "lib/utils/fixUtil.js")).getCellFixedInfo;
  Object.assign(context, {
    prefixCls: "ant-table",
    getRowKey,
    childrenColumnName: "children",
    expandedKeys,
    flattenColumns: leaves,
    onColumnResize: () => {},
    scrollX,
    direction: spec.direction,
    componentWidth: metrics.componentWidth || 0,
    fixColumn: leaves.some((column) => column.fixed),
    fixedInfoList: leaves.map((_, index) => fixed(index, index, leaves, offsets)),
    rowClassName: spec.rowClassName,
    onRow: spec.onRow,
    rowHoverable: false,
    scrollInfo: [0, 0],
    allColumnsFixedLeft: leaves.every((column) => column.fixed === "start"),
    expandableType: spec.rows.some((row) => row.children) ? "nest" : false,
    indentSize: 15,
    expandIconColumnIndex: 0,
    expandIcon: () => React.createElement("button", {}),
    onTriggerExpand: () => {},
  });
  const scrollY = typeof spec.scroll?.y === "number" ? spec.scroll.y : 500,
    itemHeight = spec.listItemHeight || 24;
  Object.assign(staticContext, {
    sticky: spec.sticky,
    scrollY,
    listItemHeight: spec.listItemHeight,
    getComponent: (_path, fallback) => fallback,
    onScroll: () => {},
  });
  const Grid = load(path.join(rc, "lib/VirtualTable/BodyGrid.js")).default,
    BodyLine = load(path.join(rc, "lib/VirtualTable/BodyLine.js")).default,
    VirtualCell = load(path.join(rc, "lib/VirtualTable/VirtualCell.js")).default,
    Cell = load(path.join(rc, "lib/Cell/index.js")).default,
    grid = Grid({ data: spec.rows, onScroll: () => {} }, null);
  assert.equal(grid.type, gridContext.Provider);
  assert.equal(grid.props.children.type, listMarker);
  Object.assign(gridContext, grid.props.value);
  const list = grid.props.children.props,
    data = list.data,
    range = nativeRange(data, metrics, scrollY, itemHeight, scrollX),
    getSizeNative = load(path.join(vl, "lib/hooks/useGetSize.js")).useGetSize,
    getSize = getSizeNative(
      data,
      (item) => item.rowKey,
      new Map(metrics.heights || []),
      itemHeight,
    ),
    extra = list.extraRender({ ...range, offsetY: range.offset, getSize });
  const cleanStyle = (style) =>
    Object.fromEntries(Object.entries(style || {}).filter(([, value]) => value !== undefined));
  const view = (vnode) => ({
    component: vnode.type,
    className: vnode.props.className || "",
    style: cleanStyle(vnode.props.style),
  });
  const row = (node) => {
    assert.equal(node.type, BodyLine);
    const body = BodyLine(node.props),
      main = Object.hasOwn(body.props, "data-row-key") ? body : body.props.children[0];
    assert.equal(main.type, "div");
    return {
      key: node.props.rowKey,
      extra: !!node.props.extra,
      row: view(main),
      cells: main.props.children.map((vnode) => {
        assert.equal(vnode.type, VirtualCell);
        const value = VirtualCell(vnode.props);
        assert.equal(value.type, Cell);
        const cell = Cell(value.props);
        assert.equal(cell.type, "div");
        return { ...view(cell), colSpan: cell.props.colSpan, rowSpan: cell.props.rowSpan };
      }),
    };
  };
  return {
    columns,
    leaves,
    range,
    columnsOffset: gridContext.columnsOffset,
    rows: data
      .slice(range.start, range.end + 1)
      .map((item, index) =>
        row(list.children(item, index + range.start, { style: { width: scrollX } })),
      ),
    extraRows: (extra || []).map(row),
  };
}
const rows = (length) =>
  Array.from({ length }, (_, index) => ({ key: `r${index}`, record: { text: `Row${index}` } }));
function comparable(presentation) {
  const view = (element) => ({
    component: element.component,
    className: element.className,
    style: element.style,
  });
  const row = (row) => ({
    key: row.key,
    extra: row.extra,
    row: view(row.row),
    cells: row.cells.map((cell) => ({
      ...view(cell),
      colSpan: cell.colSpan === 1 ? null : cell.colSpan,
      rowSpan: cell.rowSpan === 1 ? null : cell.rowSpan,
    })),
  });
  return { rows: presentation.rows.map(row), extraRows: presentation.extraRows.map(row) };
}

test("reuse scalar virtual rows across measured heights, both scroll axes and reverse scroll", () => {
  const spec = {
    virtual: true,
    rows: rows(100),
    columns: [
      { key: "first", dataIndex: ["record", "text"], width: 80, fixed: "start" },
      { key: "second" },
    ],
    pagination: false,
    scroll: { x: 600, y: 180 },
  };
  const state = table.initial(spec);
  const project = table.prepareVirtualPresentation(state, spec, 350);
  for (const position of [
    { scrollTop: 0 },
    {
      scrollTop: 512,
      scrollLeft: 90,
      heights: [
        ["r1", 35],
        ["r22", 50],
      ],
    },
    { scrollTop: 60, scrollLeft: 120 },
    { scrollTop: 0 },
  ]) {
    const metrics = { componentWidth: 350, holderWidth: 340, ...position };
    assert.deepEqual(project(metrics, {}), table.virtualPresentation(state, spec, metrics));
  }
  assert.throws(() => project({ componentWidth: 360 }, {}), /width changed/);
});

test("real virtual BodyGrid/BodyLine/Cell preserves filled widths, spans and variable-height range", () => {
  const spec = {
      virtual: true,
      rows: rows(40),
      columns: [
        { key: "first", dataIndex: ["record", "text"], width: 80, fixed: "start" },
        {
          key: "second",
          width: "20%",
          onCell: (_row, index) => ({ colSpan: index === 9 ? 0 : 1 }),
        },
        { key: "third" },
      ],
      pagination: false,
      scroll: { x: 500, y: 100 },
    },
    metrics = { componentWidth: 600, holderWidth: 400, scrollTop: 210, heights: [["r1", 40]] },
    actual = table.virtualPresentation(table.initial(spec), spec, metrics),
    expected = original(spec, metrics);
  assert.deepEqual(actual.columnsOffset, expected.columnsOffset);
  const geometry = table.layout(table.plan(table.initial(spec), spec), spec, {
    componentWidth: metrics.componentWidth,
    clientWidth: metrics.holderWidth,
    widths: [3, 4, 5],
  });
  assert.deepEqual(
    geometry.headerColGroup.slice(0, expected.leaves.length).map((column) => column.width),
    expected.leaves.map((column) => column.width),
  );
  assert.deepEqual(
    { start: actual.range.start, end: actual.range.end, offset: actual.range.offset },
    { start: expected.range.start, end: expected.range.end, offset: expected.range.offset },
  );
  assert.deepEqual(comparable(actual), { rows: expected.rows, extraRows: expected.extraRows });
  assert.equal(actual.root.component, "div");
  assert.equal(actual.holder.component, "div");
  assert.equal(actual.inner.style.display, "flex");
  assert.ok(actual.rows.every((row) => row.cells.every((cell) => cell.domPresent)));
  assert.ok(actual.rows.some((row) => row.cells.some((cell) => !cell.contentRequired)));
});

test("rowSpan extraRender scans outside the window and retains the published end clamp", () => {
  const called = [],
    calledCells = [],
    spec = {
      virtual: true,
      rows: rows(20),
      columns: [
        {
          key: "text",
          onCell: (_row, index) => {
            calledCells.push(index);
            return { rowSpan: index === 0 ? 50 : 0 };
          },
        },
      ],
      pagination: false,
      scroll: { x: 500, y: 100 },
      onRow: (_row, index) => {
        called.push(index);
        return {};
      },
    },
    state = table.initial(spec);
  assert.deepEqual(called, []);
  assert.deepEqual(calledCells, []);
  assert.deepEqual(table.cellPresentation(state, spec).body, []);
  assert.deepEqual(called, []);
  assert.deepEqual(calledCells, []);
  assert.ok(Object.keys(state.memory).every((slot) => !slot.startsWith("body:")));
  const metrics = {
      scrollTop: 150,
      heights: [
        ["r0", 30],
        ["r19", 45],
      ],
    },
    actual = table.virtualPresentation(state, spec, metrics),
    expected = original({ ...spec, onRow: undefined }, metrics);
  assert.deepEqual(comparable(actual), { rows: expected.rows, extraRows: expected.extraRows });
  assert.deepEqual(actual.renderContext.extra, ["r0"]);
  assert.ok(called.every((index) => index === 0 || index >= actual.range.start));
  assert.ok(actual.rows.every((row) => row.cells[0].domPresent && !row.cells[0].contentRequired));
  assert.equal(actual.extraRows[0].cells[0].contentRequired, true);
  assert.equal(actual.extraRows[0].cells[0].style.height, 507);
});

test("virtual body gates Summary, sticky bars, empty body and native token item height", () => {
  const spec = {
      virtual: true,
      rows: rows(15),
      columns: [{ key: "text" }],
      pagination: false,
      scroll: { x: 500, y: 100 },
      sticky: { offsetScroll: 17 },
    },
    state = table.initial(spec),
    presentation = table.virtualPresentation(state, spec, { holderWidth: 200 }),
    plan = table.plan(state, spec);
  assert.equal(presentation.scrollbars.horizontal.style.bottom, 17);
  assert.equal(table.summaryLayout(plan, spec, { rows: [] }).placement, "none");
  assert.equal(table.summaryLayout(plan, spec, { fixed: "bottom", rows: [] }).placement, "bottom");
  const fallback = { ...spec, sticky: undefined, scroll: undefined };
  const fallbackState = table.initial(fallback);
  assert.equal(table.virtualPresentation(fallbackState, fallback).bodyKind, "table");
  assert.ok(Object.keys(fallbackState.memory).some((slot) => slot.startsWith("body:")));
  const migrated = table.readState(fallbackState, spec);
  assert.ok(Object.keys(migrated.memory).every((slot) => !slot.startsWith("body:")));
  assert.equal(table.virtualPresentation(migrated, spec).bodyKind, "virtual");
  assert.equal(table.cellPresentation(fallbackState, fallback).body.length, fallback.rows.length);
  assert.equal(
    table.summaryLayout(table.plan(fallbackState, fallback), fallback, { rows: [] }).placement,
    "body",
  );
  assert.equal(
    table.virtualPresentation(table.initial({ ...spec, rows: [] }), { ...spec, rows: [] }).bodyKind,
    "table",
  );
  const token = {
    fontSize: 14,
    lineHeight: 1.5714285714,
    lineWidth: 1,
    padding: 16,
    paddingXS: 8,
    paddingSM: 12,
  };
  assert.equal(table.virtualItemHeight(token, "small"), 38);
  assert.equal(table.virtualItemHeight(token), 54);
});

test("SSR defers only virtual selection controls, preserving rows and visible choices", () => {
  for (const virtual of [false, true]) {
    const spec = {
      virtual,
      rows: rows(75),
      columns: [{ key: "text", dataIndex: ["record", "text"] }],
      pagination: false,
      scroll: { x: 300, y: 90 },
      rowSelection: { defaultSelectedRowKeys: ["r5", "r6", "r7"] },
    };
    const { state, plan } = table.initialPlan(spec);
    assert.deepEqual(state, table.initial(spec));
    const full = table.plan(state, spec);
    assert.equal(full.selection.rows.length, spec.rows.length);
    if (!virtual) {
      assert.deepEqual(plan, full);
      continue;
    }
    assert.deepEqual(plan, { ...full, selection: { ...full.selection, rows: [] } });
    for (const metrics of [{}, { componentWidth: 580, scrollbarSize: 14 }]) {
      const frame = table.initialPlan(spec, metrics);
      assert.deepEqual(frame.layout, table.layout(full, spec, metrics));
      assert.deepEqual(frame.plan, plan);
      assert.deepEqual(frame.state, state);
    }
    const seen = [];
    const view = table.virtualPresentation(state, spec, { scrollTop: 165 }, {}, (row, choice) => {
      seen.push(row.key);
      assert.deepEqual(
        row,
        spec.rows.find((item) => item.key === row.key),
      );
      assert.deepEqual(
        choice,
        full.selection.rows.find((item) => item.key === row.key),
      );
    });
    assert.deepEqual(
      seen,
      view.rows.map((row) => row.key),
    );
    assert.ok(seen.length > 0 && seen.length < spec.rows.length);
    assert.ok(seen.some((key) => spec.rowSelection.defaultSelectedRowKeys.includes(key)));
  }
});

test("virtual selection/tree rows and expanded details use current BodyLine gates", () => {
  const spec = {
      virtual: true,
      rows: [{ key: "parent", record: {}, children: rows(12) }],
      columns: [{ key: "text" }],
      pagination: false,
      scroll: { x: 300, y: 60 },
      rowSelection: { defaultSelectedRowKeys: ["r0"] },
      expandable: { defaultExpandedRowKeys: ["parent"] },
    },
    result = table.virtualPresentation(table.initial(spec), spec);
  assert.equal(result.leafColumns[0].kind, "selection");
  assert.equal(result.rows[1].indent, 1);
  assert.ok(result.rows[1].cells.some((cell) => cell.append?.icon));
  const details = {
      ...spec,
      rows: rows(15),
      rowSelection: undefined,
      expandable: { expandedRowRender: true, defaultExpandedRowKeys: ["r0"] },
    },
    initial = table.initial(details),
    open = table.virtualPresentation(initial, details);
  assert.ok(open.rows[0].expanded);
  const closed = table.transition(initial, { type: "expand", key: "r0" }, details);
  assert.equal(table.virtualPresentation(closed.state, details).rows[0].expanded, undefined);
  assert.ok(Object.keys(closed.state.memory).every((slot) => !slot.startsWith("body:")));
});

test("native virtual Ref proxy preserves align/index/top and remains cold without React/DOM", async () => {
  const calls = [],
    list = {
      nativeElement: {},
      getScrollInfo: () => ({ x: 20, y: 30 }),
      scrollTo: (config) => calls.push(config),
    },
    proxy = table.createVirtualBodyRef(() => list);
  proxy.scrollTo({ index: 4, align: "end", offset: 12 });
  proxy.scrollTo({ index: 7, align: "center" });
  proxy.scrollLeft = 40;
  proxy.scrollTop = 60;
  assert.deepEqual(calls, [
    { index: 4, offset: 12, align: "bottom" },
    { index: 7, offset: undefined, align: "auto" },
    { left: 40 },
    { top: 60 },
  ]);
  assert.equal(proxy.scrollLeft, 20);
  assert.equal(proxy.scrollTop, 30);
  const file = ts.createSourceFile(
    "BodyGrid.js",
    readFileSync(path.join(rc, "lib/VirtualTable/BodyGrid.js"), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  let imperative;
  const visit = (node) => {
    if (ts.isCallExpression(node) && node.expression.getText(file).endsWith(".useImperativeHandle"))
      imperative = node;
    ts.forEachChild(node, visit);
  };
  visit(file);
  assert.ok(imperative);
  const originalCalls = [],
    originalList = { ...list, scrollTo: (value) => originalCalls.push(value) },
    originalProxy = new Function(
      "listRef",
      "ALIGN_MAP",
      `return (${imperative.arguments[1].getText(file)})();`,
    )({ current: originalList }, { start: "top", end: "bottom", nearest: "auto" });
  originalProxy.scrollTo({ index: 4, align: "end", offset: 12 });
  originalProxy.scrollTo({ index: 7, align: "center" });
  originalProxy.scrollLeft = 40;
  originalProxy.scrollTop = 60;
  assert.deepEqual(calls, originalCalls);
  assert.ok(!nativeInputs.some((input) => /node_modules\/(react|react-dom)\//.test(input)));
  const bundle = await build({
    entryPoints: [new URL("../../components/table/native_gen.mjs", import.meta.url).pathname],
    bundle: true,
    platform: "browser",
    format: "iife",
    globalName: "Native",
    write: false,
    nodePaths: [new URL("./node_modules", import.meta.url).pathname],
  });
  const cold = {};
  vm.runInNewContext(bundle.outputFiles[0].text, cold);
  assert.equal(typeof cold.Native.virtualPresentation, "function");
  const coldResult = vm.runInNewContext(
    "(()=>{const spec={virtual:true,rows:[{key:'r',record:1}],columns:[{key:'n'}],pagination:false,scroll:{x:400,y:100}};return Native.virtualPresentation(Native.initial(spec),spec);})()",
    cold,
  );
  assert.equal(coldResult.bodyKind, "virtual");
  assert.equal(coldResult.rows[0].row.component, "div");
});

test("original virtual scrollbar drag/RTL and timer/listener disposal remain platform scoped", async () => {
  class Target {
    listeners = new Map();
    addEventListener(name, callback) {
      const values = this.listeners.get(name) || new Set();
      values.add(callback);
      this.listeners.set(name, values);
    }
    removeEventListener(name, callback) {
      this.listeners.get(name)?.delete(callback);
    }
    fire(name, event) {
      for (const callback of this.listeners.get(name) || []) callback(event);
    }
    contains(node) {
      return node === this;
    }
    getBoundingClientRect() {
      return { left: 0, right: 200, top: 0, width: 200, height: 100 };
    }
  }
  for (const rtl of [false, true]) {
    const window = new Target(),
      pending = new Map(),
      timers = new Map(),
      element = new Target(),
      thumb = new Target();
    let sequence = 0;
    Object.assign(window, {
      scrollX: 0,
      scrollY: 0,
      requestAnimationFrame: (fn) => {
        pending.set(++sequence, fn);
        return sequence;
      },
      cancelAnimationFrame: (id) => pending.delete(id),
      setTimeout: (fn) => {
        timers.set(++sequence, fn);
        return sequence;
      },
      clearTimeout: (id) => timers.delete(id),
    });
    element.ownerDocument = thumb.ownerDocument = { defaultView: window };
    const values = [],
      props = {
        prefixCls: "test",
        scrollOffset: 40,
        scrollRange: 600,
        rtl,
        spinSize: 40,
        containerSize: 200,
        horizontal: true,
        showScrollBar: "optional",
      },
      controller = table.createVirtualScrollbar({
        element: () => element,
        thumb: () => thumb,
        props: () => props,
        onScroll: (offset) => values.push(offset),
        onChange: () => {},
      });
    assert.deepEqual(controller.snapshot(), table.virtualScrollbarPresentation(props));
    controller.thumbMouseDown({ pageX: 100, stopPropagation() {}, preventDefault() {} });
    await Promise.resolve();
    window.fire("mousemove", { pageX: 130 });
    for (const [id, fn] of pending) {
      pending.delete(id);
      fn();
    }
    // The expected mapping is evaluated directly from the locked CJS function.
    const file = ts.createSourceFile(
      "ScrollBar.js",
      readFileSync(path.join(vl, "lib/ScrollBar.js"), "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    let declaration;
    const visit = (node) => {
      if (
        ts.isFunctionDeclaration(node) &&
        node.name?.getText(file) === "getScrollOffsetByThumbTop"
      )
        declaration = node;
      ts.forEachChild(node, visit);
    };
    visit(file);
    assert.ok(declaration);
    const nativeOffset = new Function(`return (${declaration.getText(file)});`)(),
      nativeTop = (40 / 400) * 160;
    assert.deepEqual(values, [nativeOffset(nativeTop + (rtl ? -30 : 30), 400, 160)]);
    assert.ok(timers.size);
    controller.dispose();
    assert.equal(timers.size, 0);
    assert.equal(pending.size, 0);
    for (const target of [element, thumb, window])
      for (const listeners of target.listeners.values()) assert.equal(listeners.size, 0);
  }
});

test("original input hooks preserve X/RTL, frame wheel, touch inertia and owner cleanup", () => {
  class Surface extends EventTarget {
    listeners = new Map();
    clientWidth = 200;
    offsetWidth = 200;
    scrollTop = 25;
    addEventListener(name, callback, options) {
      super.addEventListener(name, callback, options);
      const values = this.listeners.get(name) || new Set();
      values.add(callback);
      this.listeners.set(name, values);
    }
    removeEventListener(name, callback, options) {
      super.removeEventListener(name, callback, options);
      this.listeners.get(name)?.delete(callback);
    }
    getBoundingClientRect() {
      return { top: 0, bottom: 100, width: 200, height: 100 };
    }
    contains(node) {
      return node === this;
    }
    get listenerCount() {
      return [...this.listeners.values()].reduce((sum, value) => sum + value.size, 0);
    }
  }
  function setup(extracted, rtl) {
    const holder = new Surface(),
      owner = new Surface(),
      window = new Surface();
    Object.assign(window, { navigator: { userAgent: "Chrome" }, scrollX: 0, scrollY: 0 });
    owner.defaultView = window;
    holder.ownerDocument = owner;
    let sequence = 0,
      top = 25,
      left = 60;
    const frames = new Map(),
      timers = new Map(),
      intervals = new Map(),
      values = [];
    const clock = {
      raf(fn, count = 1) {
        frames.set(++sequence, { fn, count });
        return sequence;
      },
      cancelRaf(id) {
        frames.delete(id);
      },
      setTimeout(fn) {
        timers.set(++sequence, fn);
        return sequence;
      },
      clearTimeout(id) {
        timers.delete(id);
      },
      setInterval(fn) {
        intervals.set(++sequence, fn);
        return sequence;
      },
      clearInterval(id) {
        intervals.delete(id);
      },
      frame() {
        for (const [id, job] of [...frames]) {
          frames.delete(id);
          if (job.count > 1) frames.set(id, { ...job, count: job.count - 1 });
          else job.fn();
        }
      },
      tick() {
        for (const fn of [...intervals.values()]) fn();
      },
    };
    const record = () => values.push([left, top]);
    let control;
    if (extracted)
      control = table.mountVirtualInput(holder, {
        enabled: () => true,
        inVirtual: () => true,
        top: () => top,
        max: () => 400,
        left: () => left,
        scrollWidth: () => 600,
        rtl: () => rtl,
        height: () => 100,
        itemHeight: () => 20,
        scroll: (value) => {
          top = value;
          record();
        },
        scrollHorizontal: (value) => {
          left = value;
        },
        triggerScroll: record,
        scheduler: clock,
      });
    else {
      const refs = [],
        cleanups = [],
        cache = new Map();
      let cursor = 0;
      const React = {
        useRef(initial) {
          const index = cursor++;
          if (!refs[index]) refs[index] = { current: initial };
          return refs[index];
        },
        useEffect(fn) {
          const cleanup = fn();
          if (cleanup) cleanups.push(cleanup);
        },
      };
      const raf = clock.raf;
      raf.cancel = clock.cancelRaf;
      const util = { raf, useLayoutEffect: React.useEffect };
      function load(filename) {
        filename = require.resolve(filename);
        if (cache.has(filename)) return cache.get(filename).exports;
        const mod = { exports: {} };
        cache.set(filename, mod);
        const customRequire = (name) => {
          if (name === "react") return React;
          if (name === "@rc-component/util") return util;
          if (name.endsWith("isFirefox")) return { __esModule: true, default: false };
          if (name.startsWith(".")) return load(path.resolve(path.dirname(filename), name));
          return require(name);
        };
        new Function(
          "require",
          "module",
          "exports",
          "window",
          "setTimeout",
          "clearTimeout",
          "setInterval",
          "clearInterval",
          readFileSync(filename, "utf8"),
        )(
          customRequire,
          mod,
          mod.exports,
          window,
          clock.setTimeout,
          clock.clearTimeout,
          clock.setInterval,
          clock.clearInterval,
        );
        return mod.exports;
      }
      const file = ts.createSourceFile(
          "List.js",
          readFileSync(path.join(vl, "lib/List.js"), "utf8"),
          ts.ScriptTarget.Latest,
          true,
        ),
        context = {
          get offsetTop() {
            return top;
          },
          get offsetLeft() {
            return left;
          },
          isRTL: rtl,
          size: { width: 200 },
          scrollWidth: 600,
          componentRef: { current: holder },
          maxScrollHeightRef: { current: 400 },
          flushSync: (fn) => fn(),
          _reactDom: { flushSync: (fn) => fn() },
          setOffsetTop: (next) => {
            top = typeof next === "function" ? next(top) : next;
            record();
          },
          setOffsetLeft: (next) => {
            left = typeof next === "function" ? next(left) : next;
          },
          triggerScroll: record,
        };
      let sync, clampY;
      const visit = (node) => {
        if (ts.isFunctionDeclaration(node) && node.name?.getText(file) === "syncScrollTop")
          sync = node;
        if (ts.isFunctionDeclaration(node) && node.name?.getText(file) === "keepInRange")
          clampY = node;
        ts.forEachChild(node, visit);
      };
      visit(file);
      assert.ok(sync && clampY);
      context.keepInRange = new Function("env", `with(env){return (${clampY.getText(file)});}`)(
        context,
      );
      context.syncScrollTop = new Function("env", `with(env){return (${sync.getText(file)});}`)(
        context,
      );
      context.keepInHorizontalRange = new Function(
        "env",
        `with(env){return (${variable(file, "keepInHorizontalRange").initializer.getText(file)});}`,
      )(context);
      const delta = new Function(
          "env",
          `with(env){return (${variable(file, "onWheelDelta").initializer.arguments[0].getText(file)});}`,
        )(context),
        origin = load(path.join(vl, "lib/hooks/useOriginScroll.js")).default(
          false,
          false,
          false,
          false,
        ),
        [wheel] = load(path.join(vl, "lib/hooks/useFrameWheel.js")).default(
          true,
          false,
          false,
          false,
          false,
          true,
          delta,
        );
      let touch;
      const visitTouch = (node) => {
        if (
          ts.isCallExpression(node) &&
          node.expression.getText(file).includes("_useMobileTouchMove.default")
        )
          touch = node.arguments[2];
        ts.forEachChild(node, visitTouch);
      };
      visitTouch(file);
      assert.ok(touch);
      const callback = new Function(
        "originScroll",
        "onRawWheel",
        `return (${touch.getText(file)});`,
      )(origin, wheel);
      load(path.join(vl, "lib/hooks/useMobileTouchMove.js")).default(
        true,
        { current: holder },
        callback,
      );
      holder.addEventListener("wheel", wheel, { passive: false });
      control = {
        dispose() {
          holder.removeEventListener("wheel", wheel);
          for (const fn of cleanups) fn();
          frames.clear();
          timers.clear();
          intervals.clear();
        },
      };
    }
    return {
      holder,
      owner,
      window,
      clock,
      values,
      control,
      get pending() {
        return frames.size + timers.size + intervals.size;
      },
    };
  }
  const event = (name, properties) =>
    Object.assign(new Event(name, { cancelable: true }), properties);
  for (const rtl of [false, true]) {
    const actual = setup(true, rtl),
      expected = setup(false, rtl);
    for (const side of [actual, expected]) {
      side.holder.dispatchEvent(event("wheel", { deltaX: 30, deltaY: 0, shiftKey: false }));
      side.clock.frame();
      side.clock.frame();
      side.holder.dispatchEvent(event("wheel", { deltaX: 0, deltaY: 20, shiftKey: false }));
      side.clock.frame();
      side.clock.frame();
      side.holder.dispatchEvent(event("touchstart", { touches: [{ pageX: 80, pageY: 80 }] }));
      side.holder.dispatchEvent(event("touchmove", { touches: [{ pageX: 60, pageY: 80 }] }));
      side.clock.frame();
      side.clock.tick();
      side.clock.frame();
    }
    assert.deepEqual(actual.values, expected.values);
    assert.ok(actual.values.length >= 3);
    assert.equal(actual.values[0][0], rtl ? 30 : 90);
    actual.control.dispose();
    expected.control.dispose();
    assert.equal(actual.pending, 0);
    assert.equal(actual.holder.listenerCount, 0);
    assert.equal(actual.owner.listenerCount, 0);
    assert.equal(actual.window.listenerCount, 0);
  }
});
