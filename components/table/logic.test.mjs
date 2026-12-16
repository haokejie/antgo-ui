import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { before, test } from "node:test";
import { native as tableNative } from "../../tools/web/table-native.mjs";

const { initial, plan, renderContext, transition } = tableNative;

const require = createRequire(new URL("../../tools/web/package.json", import.meta.url));
const { build } = require("esbuild");
let api;
before(async () => {
  const result = await build({
    entryPoints: [new URL("./logic.ts", import.meta.url).pathname],
    nodePaths: [new URL("../../tools/web/node_modules", import.meta.url).pathname],
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
  });
  api = await import(
    `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
  );
});
const literal = (value) => ({ op: "literal", value });
const field = (name) => ({ op: "get", args: [{ op: "value" }, literal(name)] });
const property = (target, name) => ({ op: "get", args: [target, literal(name)] });
const column = (key, dataIndex, extra = {}) => ({
  key,
  dataIndex,
  render: false,
  title: key,
  width: "",
  align: "",
  class: "",
  filterResetToDefaultFilteredValue: false,
  ...extra,
});
const config = (extra) => ({
  prefix: "acme-data",
  rows: [],
  columns: [],
  cells: [],
  callerClass: "caller",
  rootClass: "root",
  rootPrefix: "acme",
  iconPrefix: "acmeicon",
  hashClass: "hash",
  zeroRuntime: false,
  rtl: false,
  bordered: false,
  size: "middle",
  showHeader: true,
  loading: false,
  semantics: [{ key: "static", classNames: {}, styles: [] }],
  locale: {},
  ...extra,
});

test("Table expressions receive original records and model pagination reads its current source", () => {
  const c = config({
    rows: [
      { key: 1, record: { score: 2, active: true } },
      { key: "1", record: { score: 0, active: false } },
    ],
    columns: [
      column("score", "score", {
        sorter: {
          op: "subtract",
          args: [property(field("record1"), "score"), property(field("record2"), "score")],
        },
        defaultSortOrder: "ascend",
        onFilter: { op: "equal", args: [field("value"), property(field("record"), "active")] },
        filters: [{ text: "Active", value: true }],
      }),
    ],
    pagination: {
      current: 1,
      pageSize: 1,
      total: 7,
      currentControlled: false,
      pageSizeControlled: false,
      currentBinding: { model: "page", path: [] },
      position: "bottomRight",
    },
  });
  let current = 2;
  const context = { models: { source: () => ({ value: current }) } };
  const spec = api.tableSpec(c, context);
  assert.equal(spec.columns[0].sorter(spec.rows[0], spec.rows[1], "ascend"), 2);
  assert.equal(spec.columns[0].onFilter(false, spec.rows[1]), true);
  assert.equal(spec.pagination.current, 2);
  assert.equal(spec.pagination.total, 7);
  current = 1;
  assert.equal(api.tableSpec(c, context).pagination.current, 1);
  assert.equal(c.pagination.current, 1);
  assert.notEqual(spec.rows[0].key, spec.rows[1].key);
});

test("Table SSR preserves missing/null cell values and object Go input without text coercion", () => {
  const c = config({
    rows: [{ key: "r", record: { empty: null, details: { label: "Go" } } }],
    columns: [
      column("missing", "missing"),
      column("empty", "empty"),
      column("go", "details", { render: true }),
      column("object", "details"),
    ],
  });
  const result = api.prepare({ config: c, prefix: "acme-data" });
  const cells = new Map(result.cells.map((cell) => [cell.column, cell]));
  assert.equal(cells.get("missing").value.kind, "undefined");
  assert.equal(cells.get("empty").value.kind, "null");
  assert.equal(cells.get("go").value.kind, "object");
  assert.equal(Object.hasOwn(cells.get("go"), "text"), false);
  assert.equal(cells.get("object").text, "");
  assert.deepEqual(result.classes, [
    "acme-data-css-var",
    "acme-data-wrapper",
    "caller",
    "root",
    "hash",
  ]);
});

test("Table pagination callback retains declared options without inventing default properties", () => {
  const c = config({
    prefix: "ant-table",
    rows: [{ key: "r", record: { score: 0 } }],
    columns: [column("score", "score")],
    pagination: {
      current: 1,
      pageSize: 2,
      defaultPageSize: 2,
      currentControlled: false,
      pageSizeControlled: false,
      showSizeChanger: false,
      position: "bottomRight",
    },
  });
  const result = api.prepare({ config: c, prefix: "ant-table" });
  assert.deepEqual(result.plan.pagination.param, {
    current: 1,
    pageSize: 2,
    defaultPageSize: 2,
    showSizeChanger: false,
  });
  assert.equal(Object.hasOwn(result.plan.pagination.param, "defaultCurrent"), false);
  assert.equal(Object.hasOwn(result.plan.pagination.param, "total"), false);
});

test("Table tree expressions use derived children while default expanded-key presence stays exact", () => {
  const child = { key: "c", score: 0 };
  const c = config({
    rows: [
      { key: "p", record: { score: 3, nodes: [child] }, children: [{ key: "c", record: child }] },
    ],
    columns: [
      column("score", "score", {
        onFilter: {
          op: "greater",
          args: [{ op: "length", args: [property(field("record"), "nodes")] }, literal(0)],
        },
      }),
    ],
    expandable: {
      keys: null,
      codec: { kind: "array", nullable: true, items: { kind: "string" } },
      controlled: false,
      defaultKeys: [],
      defaultExpandAllRows: true,
      childrenColumnName: "nodes",
      expandedRowRender: false,
      expandRowByClick: false,
    },
  });
  const spec = api.tableSpec(c);
  assert.equal(spec.columns[0].onFilter(true, { ...spec.rows[0], children: [] }), false);
  assert.deepEqual(spec.expandable.defaultExpandedRowKeys, []);
  assert.deepEqual(
    api.prepare({ config: c, prefix: c.prefix }).plan.flatRows.map((row) => row.key),
    ["p"],
  );
  c.expandable.defaultKeys = null;
  const expanded = api.prepare({ config: c, prefix: c.prefix });
  assert.deepEqual(
    expanded.plan.flatRows.map((row) => row.key),
    ["p", "c"],
  );
  assert.deepEqual(expanded.plan.pageRows[0].record.nodes, [child]);
  c.expandable.controlled = true;
  assert.equal(api.tableSpec(c).expandable.expandedRowKeys, null);
});

test("Table layout CSS follows React scalar units and keeps scroll/width zero presence", () => {
  const React = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const style = {
    width: 0,
    maxHeight: 240,
    zIndex: 5,
    overflowX: "auto",
    marginInlineEnd: "12px",
    "--table-number": 2,
  };
  const native = renderToStaticMarkup(React.createElement("div", { style })).match(
    /style="([^"]*)"/,
  )[1];
  assert.equal(api.layoutStyle(style).replace(/;$/, ""), native);
  const c = config({
    rows: [{ key: "r", record: { score: 0 } }],
    columns: [column("score", "score", { width: 0, fixed: false })],
    scroll: { x: true, y: 0, scrollToFirstRowOnChange: false },
  });
  const spec = api.tableSpec(c);
  assert.deepEqual(spec.scroll, { x: true, y: 0 });
  assert.equal(spec.scrollToFirstRowOnChange, false);
  assert.equal(spec.columns[0].width, 0);
  assert.equal(spec.columns[0].fixed, false);
  const result = api.prepare({ config: c, prefix: c.prefix });
  assert.equal(result.layout.fixHeader, true);
  assert.match(result.serializedLayout.scrollYStyle, /max-height:0;/);
  assert.throws(() => api.layoutStyle({ width: "1px;color:red" }));
});

test("Table Renderer prepares resolved controlled pagination and expansion without changing live props", () => {
  const c = config({
    rows: ["a", "b", "c", "d"].map((key) => ({ key, record: { key } })),
    columns: [column("key", "key", { render: true })],
    pagination: {
      current: 1,
      pageSize: 2,
      currentControlled: true,
      pageSizeControlled: true,
      position: "bottomRight",
    },
    expandable: {
      keys: [],
      codec: { kind: "array", nullable: true, items: { kind: "string" } },
      controlled: true,
      childrenColumnName: "children",
      expandedRowRender: true,
      expandRowByClick: false,
    },
  });
  const live = api.tableSpec(c);
  live.pagination.current = 2;
  live.expandable.expandedRowKeys = ["c"];
  const result = transition(initial(live), { type: "sync" }, live);
  const response = {
    ...c,
    renderState: result.state,
    renderContext: renderContext(result.plan),
  };
  const prepared = api.prepare({ config: response, prefix: c.prefix });
  assert.deepEqual(
    prepared.plan.flatRows.map((row) => row.key),
    ["c", "d"],
  );
  assert.equal(prepared.plan.flatRows[0].expandedMounted, true);
  assert.deepEqual(prepared.plan.expansion.keys, ["c"]);
  assert.equal(prepared.plan.pagination.current, 2);
  assert.deepEqual(
    plan(result.state, api.tableSpec(response)).pageRows.map((row) => row.key),
    ["a", "b"],
  );
  assert.equal(c.pagination.current, 1);
  assert.deepEqual(c.expandable.keys, []);
});

test("Table virtual Renderer keeps full UI metrics out of ordinary layout and cell presentation", () => {
  const c = config({
    virtual: true,
    elementProps: {
      body: [],
      header: [],
      onRow: false,
      onHeaderRow: false,
      rowClassCallback: false,
      rowClassName: "",
      dynamicRows: false,
    },
    virtualToken: {
      fontSize: 14,
      lineHeight: 22 / 14,
      lineWidth: 1,
      padding: 16,
      paddingXS: 8,
      paddingSM: 12,
    },
    rows: Array.from({ length: 30 }, (_, index) => ({
      key: `r${index}`,
      record: { score: index },
    })),
    columns: [column("score", "score", { width: 700, render: true })],
    scroll: { x: 700, y: 120 },
  });
  const spec = api.tableSpec(c),
    state = initial(spec),
    nativePlan = plan(state, spec),
    response = {
      ...c,
      renderState: state,
      renderContext: {
        ...renderContext(nativePlan),
        virtual: {
          scrollTop: 180,
          scrollLeft: 11,
          heights: [{ key: "r0", height: 77 }],
          fillerHeight: 1400,
          holderWidth: 400,
          holderHeight: 120,
          componentWidth: 400,
        },
      },
    },
    before = structuredClone(response),
    ordinaryMetrics = { componentWidth: 400, scrollLeft: 11 },
    virtualMetrics = {
      scrollTop: 180,
      scrollLeft: 11,
      heights: [["r0", 77]],
      fillerHeight: 1400,
      holderWidth: 400,
      holderHeight: 120,
      componentWidth: 400,
    };
  const prepared = api.prepare({ config: response, prefix: c.prefix }),
    presentation = api.preparePresentation({ config: response, prefix: c.prefix }),
    virtual = api.prepareVirtual({ config: response, prefix: c.prefix });
  assert.deepEqual(prepared.layout, tableNative.layout(nativePlan, spec, ordinaryMetrics));
  assert.deepEqual(
    presentation,
    api.serializePresentation(tableNative.cellPresentation(state, spec, ordinaryMetrics)),
  );
  const expected = tableNative.virtualPresentation(state, spec, virtualMetrics);
  assert.equal(virtual.virtual.bodyKind, "virtual");
  assert.ok(expected.range.start > 0);
  assert.equal(prepared.virtualBody, true);
  const fromSSR = api.prepareVirtual({ config: response, prefix: c.prefix, state: prepared.state });
  assert.deepEqual(fromSSR.virtual.range, expected.range);
  assert.deepEqual(fromSSR, virtual);
  assert.deepEqual(virtual.virtual.range, expected.range);
  assert.deepEqual(
    virtual.virtual.rows.map((row) => row.key),
    expected.rows.map((row) => row.key),
  );
  assert.deepEqual(response, before);
});
