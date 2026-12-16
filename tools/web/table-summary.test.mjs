import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { native as table } from "./table-native.mjs";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast"),
  rc = path.dirname(require.resolve("@rc-component/table/package.json"));
assert.equal(require("antd/package.json").version, "6.6.7");
assert.equal(require("@rc-component/table/package.json").version, "1.11.1");

function originalVariable(file, name) {
  const matches = [];
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(file) === name) matches.push(node);
    ts.forEachChild(node, visit);
  };
  visit(file);
  assert.equal(matches.length, 1, name);
  return matches[0];
}
const tableSource = ts.createSourceFile(
  "Table.js",
  readFileSync(path.join(rc, "lib/Table.js"), "utf8"),
  ts.ScriptTarget.Latest,
  true,
);

// Untouched CJS Footer, Summary.Cell, Cell and FixedHolder execute independently
// of the generated projections. The facade supplies only hooks and DOM refs.
function originalSummary(prefixCls, leaves, widths, scrollbarSize, scrollInfo) {
  let summaryValue;
  const SummaryContext = { Provider: "summary-context" },
    PerfContext = {},
    context = {
      prefixCls,
      scrollbarSize,
      isSticky: false,
      allColumnsFixedLeft: leaves.every((column) => column.fixed === "left"),
      rowHoverable: false,
      scrollInfo,
      getComponent: (_path, fallback) => fallback,
    },
    React = {
      Fragment: "fragment",
      createElement: (type, props, ...children) => ({
        type,
        props: { ...props, children: children.length === 1 ? children[0] : children },
      }),
      isValidElement: (value) => !!value && typeof value === "object" && "type" in value,
      useMemo: (callback) => callback(),
      useCallback: (callback) => callback,
      useRef: (value) => ({ current: value }),
      useEffect: () => {},
      useContext: (target) => (target === SummaryContext ? summaryValue : target),
      memo: (value) => value,
      forwardRef: (value) => value,
    },
    cache = new Map();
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
        return { ...require(name), useMemo: (fn) => fn(), useEvent: (fn) => fn };
      if (name.endsWith("context/TableContext"))
        return {
          __esModule: true,
          default: context,
          responseImmutable: (value) => value,
          useImmutableMark: () => undefined,
        };
      if (name.endsWith("SummaryContext")) return { __esModule: true, default: SummaryContext };
      if (name.endsWith("PerfContext")) return { __esModule: true, default: PerfContext };
      if (name.endsWith("useRenderTimes")) return { __esModule: true, default: () => {} };
      if (name === "./useHoverState") return { __esModule: true, default: () => [false, () => {}] };
      return name.startsWith(".")
        ? load(path.resolve(path.dirname(filename), name))
        : require(name);
    };
    mod._compile(readFileSync(filename, "utf8"), filename);
    return mod.exports;
  }
  const Footer = load(path.join(rc, "lib/Footer")).default,
    Summary = load(path.join(rc, "lib/Footer/Summary")).default,
    Cell = load(path.join(rc, "lib/Cell")).default,
    Holder = load(path.join(rc, "lib/FixedHolder")).default,
    offsets = load(path.join(rc, "lib/hooks/useStickyOffsets")).default(widths, leaves),
    ColGroup = load(path.join(rc, "lib/ColGroup")).default;
  return {
    Summary,
    React,
    render(summary, fixed) {
      const element = React.createElement(Summary, { fixed: summary.fixed }, summary.rows),
        renderFooter = (props) => Footer({ ...props, children: element });
      let footer, holder;
      if (fixed) {
        holder = Holder(
          {
            columns: leaves,
            flattenColumns: leaves,
            colWidths: widths,
            columCount: leaves.length,
            noData: false,
            fixHeader: true,
            stickyOffsets: offsets,
            className: `${prefixCls}-summary`,
            tableLayout: "fixed",
            scrollX: 600,
            colGroup: ColGroup({ colWidths: leaves.map((leaf) => leaf.width), columns: leaves }),
            children: renderFooter,
          },
          { current: null },
        );
        assert.equal(holder.type, "div");
        assert.equal(holder.props.children.type, "table");
        footer = holder.props.children.props.children[1];
      } else footer = renderFooter({ stickyOffsets: offsets, flattenColumns: leaves });
      assert.equal(footer.type, SummaryContext.Provider);
      assert.equal(footer.props.children.type, "tfoot");
      assert.equal(footer.props.children.props.children.type, Summary);
      summaryValue = footer.props.value;
      const rows = Summary(footer.props.children.props.children.props).map((row) => {
        const tr = Summary.Row({ "data-original-row": true, children: row.cells });
        assert.equal(tr.type, "tr");
        assert.equal(tr.props["data-original-row"], true);
        return tr.props.children.map((props) => {
          const cell = Summary.Cell(props);
          assert.equal(cell.type, Cell);
          assert.equal(cell.props.component, "td");
          const td = Cell(cell.props);
          assert.ok(td === null || td.type === "td");
          return td;
        });
      });
      return { rows, holder, foot: footer.props.children };
    },
  };
}

const base = {
  rows: [1, 2, 3].map((n) => ({ key: n, record: { n } })),
  columns: [
    { key: "a", width: 120, fixed: "left", sorter: (a, b) => a.record.n - b.record.n },
    { key: "b", width: 80, fixed: "right" },
  ],
  pagination: { pageSize: 2 },
  scroll: { x: 600, y: 150 },
};

test("Summary uses actual Footer/Cell types, fixed offsets and scrollbar span from locked CJS", () => {
  const spec = { ...base, expandable: { expandedRowRender: true }, rowSelection: {} },
    plan = table.plan(table.initial(spec), spec),
    widths = plan.leafColumns.map((_, i) => 50 + i * 10);
  assert.deepEqual(
    plan.leafColumns.map((col) => col.kind),
    ["expand", "selection", "data", "data"],
  );
  const summary = {
    fixed: true,
    rows: [
      {
        cells: [
          { index: 0, colSpan: 2 },
          { index: 2 },
          { index: 3, align: "right", className: "total" },
          { index: 0, rowSpan: 0 },
        ],
      },
    ],
  };
  for (const fixed of [true, false]) {
    const input = { ...summary, fixed },
      native = originalSummary("ant-table", plan.leafColumns, widths, 15, [20, 300]).render(
        input,
        fixed,
      ),
      actual = table.summaryLayout(plan, spec, input, {
        widths,
        scrollbarSize: 15,
        scrollLeft: 20,
        scrollWidth: 900,
        clientWidth: 600,
      });
    assert.equal(actual.placement, fixed ? "bottom" : "body");
    assert.equal(actual.tfootClass, native.foot.props.className);
    for (const [i, td] of native.rows[0].entries()) {
      const cell = actual.rows[0].cells[i];
      assert.equal(cell.visible, td !== null);
      if (td) {
        assert.equal(cell.className, td.props.className);
        assert.deepEqual(cell.style, td.props.style);
        assert.equal(cell.colSpan, td.props.colSpan ?? 1);
        assert.equal(cell.rowSpan ?? 1, td.props.rowSpan ?? 1);
      }
    }
    assert.equal(actual.rows[0].cells[2].colSpan, fixed ? 2 : 1);
    // The last cell includes the scrollbar itself, so its fixed end remains zero.
    assert.equal(actual.rows[0].cells[2].style.insetInlineEnd, 0);
    if (fixed) {
      assert.deepEqual(actual.holderStyle, native.holder.props.style);
      assert.deepEqual(actual.tableStyle, native.holder.props.children.props.style);
      assert.equal(actual.colGroup.at(-1).width, 15);
    }
  }
});

test("Summary root gate and callback use the original current page closure", () => {
  const oracle = originalSummary("ant-table", base.columns, [120, 80], 0, [0, 0]),
    summaryInitializer = originalVariable(tableSource, "summaryNode").initializer.getText(
      tableSource,
    ),
    gate = originalVariable(tableSource, "fixFooter").initializer.getText(tableSource);
  let state = table.initial(base);
  for (const action of [undefined, { type: "paginate", current: 2 }, { type: "sort", key: "a" }]) {
    if (action) state = table.transition(state, action, base).state;
    const page = table.plan(state, base).pageRows,
      received = [],
      node = new Function("React", "summary", "mergedData", `return ${summaryInitializer};`)(
        oracle.React,
        (rows) => {
          received.push(rows);
          return oracle.React.createElement(oracle.Summary, { fixed: "top" });
        },
        page,
      );
    assert.equal(received[0], page);
    for (const fixHeader of [true, false]) {
      const fixed = new Function(
        "React",
        "summaryNode",
        "fixHeader",
        "isSticky",
        "_Summary",
        `return ${gate};`,
      )(oracle.React, node, fixHeader, false, { default: oracle.Summary });
      assert.equal(fixed, fixHeader && "top");
      const spec = { ...base, ...(fixHeader ? {} : { scroll: { x: 600 } }) },
        plan = table.plan(table.initial(spec), spec);
      for (const showHeader of [true, false])
        assert.equal(
          table.summaryLayout(plan, { ...spec, showHeader }, { fixed: "top", rows: [] }).placement,
          fixed ? (showHeader ? "top" : "none") : "body",
        );
    }
  }
});

test("Summary shares original scroll synchronization with header and body", () => {
  const scheduler = () => {
    const pending = new Map();
    return {
      pending,
      setTimeout(fn) {
        const id = {};
        pending.set(id, () => {
          pending.delete(id);
          fn();
        });
        return id;
      },
      clearTimeout(id) {
        pending.delete(id);
      },
      flush() {
        for (const fn of [...pending.values()]) fn();
      },
    };
  };
  const ownTimers = scheduler(),
    originalTimers = scheduler(),
    cleanups = [],
    targets = () =>
      [0, 35, 0].map((scrollLeft) => ({ scrollLeft, scrollWidth: 600, clientWidth: 200 })),
    own = targets(),
    original = targets(),
    frame = ts.createSourceFile(
      "useFrame.js",
      readFileSync(path.join(rc, "lib/hooks/useFrame.js"), "utf8"),
      ts.ScriptTarget.Latest,
      true,
    ),
    declaration = (file, name) => {
      let result;
      const visit = (node) => {
        if (ts.isFunctionDeclaration(node) && node.name?.text === name) result = node;
        ts.forEachChild(node, visit);
      };
      visit(file);
      assert.ok(result);
      return result.getText(file);
    },
    context = {
      ...originalTimers,
      _react: { useRef: (value) => ({ current: value }), useEffect: (fn) => cleanups.push(fn()) },
      _util: require("@rc-component/util"),
      scrollRetryTimeoutMap: new WeakMap(),
      scrollHeaderRef: { current: original[0] },
      scrollBodyRef: { current: original[1] },
      scrollSummaryRef: { current: original[2] },
      stickyRef: { current: null },
      EMPTY_SCROLL_TARGET: {},
      useInternalHooks: false,
      tailor: false,
      setScrollInfo: () => {},
      setShadowStart: () => {},
      setShadowEnd: () => {},
    };
  [context.setScrollTarget, context.getScrollTarget] = new Function(
    "c",
    `with(c){return (${declaration(frame, "useTimeoutLock")})(null);}`,
  )(context);
  context.forceScroll = new Function(
    "c",
    `with(c){return (${declaration(tableSource, "forceScroll")});}`,
  )(context);
  const originalScroll = new Function(
      "c",
      `with(c){return (${originalVariable(tableSource, "onInternalScroll").initializer.arguments[0].getText(tableSource)});}`,
    )(context),
    controller = table.createScrollController({
      header: () => own[0],
      body: () => own[1],
      summary: () => own[2],
      timers: ownTimers,
    });
  for (const [index, left] of [
    [1, 35],
    [2, 70],
    [0, 110],
  ]) {
    original[index].scrollLeft = left;
    own[index].scrollLeft = left;
    originalScroll({ currentTarget: original[index] });
    controller.scroll({ currentTarget: own[index] });
    assert.deepEqual(own, original);
    assert.deepEqual(
      own.map((target) => target.scrollLeft),
      [left, left, left],
    );
    ownTimers.flush();
    originalTimers.flush();
  }
  controller.dispose();
  for (const cleanup of cleanups) cleanup();
  assert.equal(ownTimers.pending.size, 0);
  assert.equal(originalTimers.pending.size, 0);
});
