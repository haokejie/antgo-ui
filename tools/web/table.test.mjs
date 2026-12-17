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
  util = path.dirname(require.resolve("@rc-component/util/package.json"));
const marker = (name) => ({ __esModule: true, default: name });
function node(tree, predicate) {
  if (Array.isArray(tree)) {
    for (const child of tree) {
      const found = node(child, predicate);
      if (found) return found;
    }
  } else if (tree && typeof tree === "object") {
    if (predicate(tree)) return tree;
    return node(tree.props?.children, predicate);
  }
  return undefined;
}
// The oracle executes untouched CJS hooks. Private pure rc helpers are exposed
// by appending exports; InternalTable closures are read from its independent CJS.
function oracle(spec) {
  const cache = new Map(),
    scopes = new Map(),
    tableContext = { value: {} };
  let current,
    index,
    dirty = false,
    effects = [],
    selectionKeys = [],
    api;
  const slot = (initial) => {
    const i = index++;
    if (!current[i]) current[i] = initial();
    return current[i];
  };
  const effect = (fn, deps, layout) => {
    const state = slot(() => ({}));
    if (!state.deps || !deps || deps.some((v, i) => !Object.is(v, state.deps[i])))
      effects.push({ state, fn, deps, layout });
  };
  const React = {
    Fragment: "fragment",
    useState(initial) {
      const state = slot(() => ({ value: typeof initial === "function" ? initial() : initial }));
      return [
        state.value,
        (next) => {
          const value = typeof next === "function" ? next(state.value) : next;
          if (!Object.is(value, state.value)) {
            state.value = value;
            dirty = true;
          }
        },
      ];
    },
    useReducer(reducer, initial) {
      const [value, set] = React.useState(initial);
      return [value, (action) => set((previous) => reducer(previous, action))];
    },
    useRef: (value) => slot(() => ({ current: value })),
    useMemo(fn, deps) {
      const state = slot(() => ({}));
      if (!state.deps || !deps || deps.some((v, i) => !Object.is(v, state.deps[i]))) {
        state.value = fn();
        state.deps = deps;
      }
      return state.value;
    },
    useCallback(fn, deps) {
      return React.useMemo(() => fn, deps);
    },
    useEffect: (fn, deps) => effect(fn, deps, false),
    useLayoutEffect: (fn, deps) => effect(fn, deps, true),
    useContext: (context) => context.value ?? context._currentValue,
    createContext: (value) => ({ value }),
    createElement: (type, props, ...children) => ({
      type,
      props: { ...props, children: children.length === 1 ? children[0] : children },
    }),
    forwardRef: (fn) => fn,
    memo: (fn) => fn,
    isValidElement: (value) => !!value?.type,
  };
  let facade;
  function load(filename) {
    filename = require.resolve(filename);
    if (cache.has(filename)) return cache.get(filename).exports;
    const mod = new Module(filename);
    cache.set(filename, mod);
    mod.filename = filename;
    mod.paths = Module._nodeModulePaths(path.dirname(filename));
    const original = mod.require.bind(mod);
    mod.require = (name) => {
      if (name === "react") return React;
      if (name === "@rc-component/util") return facade;
      if (name === "@rc-component/context")
        return {
          useContext: (context, select) =>
            typeof select === "function" ? select(context.value) : context.value,
          createContext: () => tableContext,
        };
      const file = Module._resolveFilename(name, mod);
      if (file.endsWith("/Dom/canUseDom.js")) return () => true;
      if (file.includes("/@ant-design/icons/")) return marker(name);
      if (file === path.join(antd, "lib/config-provider/context.js"))
        return { ConfigContext: { value: { direction: "ltr", renderEmpty: () => null } } };
      if (file === path.join(antd, "lib/table/TableMeasureRowContext.js"))
        return marker({ value: false });
      if (file === path.join(rc, "lib/context/TableContext.js"))
        return {
          __esModule: true,
          default: tableContext,
          responseImmutable: (fn) => fn,
          makeImmutable: (fn) => fn,
        };
      if (file === path.join(rc, "lib/Cell/useCellRender.js"))
        return marker(() => [null, undefined]);
      if (file === path.join(rc, "lib/hooks/useHoverState.js"))
        return marker(() => [false, () => {}]);
      if (file === path.join(rc, "lib/hooks/useRenderTimes.js")) return marker(() => {});
      if (file === path.join(antd, "lib/_util/warning.js")) {
        const warn = () => {};
        warn.deprecated = () => {};
        return { devUseWarning: () => warn };
      }
      if (file === path.join(antd, "lib/_util/hooks/index.js"))
        return {
          useMultipleSelect: load(path.join(antd, "lib/_util/hooks/useMultipleSelect.js"))
            .useMultipleSelect,
          useSyncState: load(path.join(antd, "lib/_util/hooks/useSyncState.js")).useSyncState,
        };
      for (const [suffix, type] of [
        ["checkbox/index.js", "checkbox"],
        ["radio/index.js", "radio"],
        ["dropdown/index.js", "dropdown"],
        ["tooltip/index.js", "tooltip"],
        ["button/Button.js", "button"],
        ["empty/index.js", "empty"],
        ["menu/index.js", "menu"],
        ["tree/index.js", "tree"],
        ["table/hooks/useFilter/FilterSearch.js", "search"],
        ["table/hooks/useFilter/FilterWrapper.js", "filter-wrapper"],
      ])
        if (file === path.join(antd, "lib", suffix)) return marker(type);
      if (file === path.join(antd, "lib/menu/OverrideContext.js"))
        return { OverrideProvider: "override" };
      if (
        file.startsWith(path.join(antd, "lib/table/hooks")) ||
        file.startsWith(path.join(antd, "lib/_util/hooks")) ||
        file === path.join(antd, "lib/table/util.js") ||
        file === path.join(antd, "lib/_util/is.js") ||
        file.startsWith(path.join(util, "lib/hooks")) ||
        file.startsWith(path.join(rc, "lib/"))
      )
        return load(file);
      return original(name);
    };
    let text = readFileSync(filename, "utf8");
    if (filename === path.join(rc, "lib/Header/Header.js"))
      text += "\nexports.originalParseHeaderRows=parseHeaderRows;";
    if (filename === path.join(rc, "lib/hooks/useColumns/index.js"))
      text +=
        "\nexports.originalFlatColumns=flatColumns;exports.originalFilterHiddenColumns=filterHiddenColumns;";
    if (filename === path.join(antd, "lib/table/hooks/useSelection.js"))
      text = text.replaceAll(
        "keys.map(getSelectedRecord)",
        "observeKeys(keys).map(getSelectedRecord)",
      );
    if (filename.endsWith("/useSelection.js"))
      mod.observeKeys = (keys) => {
        selectionKeys = keys;
        return keys;
      };
    if (mod.observeKeys) text = `const observeKeys=module.observeKeys;\n${text}`;
    mod._compile(text, filename);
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
  const sorter = load(path.join(antd, "lib/table/hooks/useSorter.js")),
    filter = load(path.join(antd, "lib/table/hooks/useFilter/index.js")),
    pagination = load(path.join(antd, "lib/table/hooks/usePagination.js")),
    selection = load(path.join(antd, "lib/table/hooks/useSelection.js")),
    kv = load(path.join(antd, "lib/table/hooks/useLazyKVMap.js")).default,
    Filter = load(path.join(antd, "lib/table/hooks/useFilter/FilterDropdown.js")).default,
    columns = load(path.join(rc, "lib/hooks/useColumns/index.js")),
    headers = load(path.join(rc, "lib/Header/Header.js"));
  const source = ts.createSourceFile(
    "InternalTable.js",
    readFileSync(path.join(antd, "lib/table/InternalTable.js"), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  function expression(name, callback = false) {
    let found;
    function visit(n) {
      if (ts.isVariableDeclaration(n) && n.name.getText(source) === name) found = n;
      ts.forEachChild(n, visit);
    }
    visit(source);
    assert.ok(found, name);
    return (callback ? found.initializer.arguments[0] : found.initializer).getText(source);
  }
  const closures = Object.fromEntries(
    ["triggerOnChange", "onSorterChange", "onFilterChange", "onPaginationChange", "pageData"].map(
      (name) => [
        name,
        new Function(
          "context",
          `with(context){return (${expression(name, name === "pageData")});}`,
        ),
      ],
    ),
  );
  const events = [],
    rowRef = (row, key = row?.key) => (row === undefined ? { key } : { key, record: row.record }),
    rowRefs = (rows, keys = []) => rows.map((row, i) => rowRef(row, row?.key ?? keys[i])),
    sortInfo = (sorter) =>
      Array.isArray(sorter)
        ? sorter.map(sortInfo)
        : Object.fromEntries(Object.entries(sorter).filter(([key]) => key !== "column"));
  function call(scope, fn) {
    current = scopes.get(scope) || [];
    scopes.set(scope, current);
    index = 0;
    return fn();
  }
  function paint() {
    for (let cycle = 0; cycle < 12; cycle++) {
      dirty = false;
      effects = [];
      const p =
          spec.pagination === false
            ? false
            : {
                ...spec.pagination,
                onChange: (current, pageSize) =>
                  events.push({ type: "paginationChange", current, pageSize }),
              },
        getKey = (row) => row.key,
        [lookup] = call("kv", () => kv(spec.rows, "children", getKey)),
        changeEventInfo = {},
        context = {
          changeEventInfo,
          pagination: p,
          rawData: spec.rows,
          childrenColumnName: "children",
          mergedScroll: undefined,
          internalRef: { body: { current: null } },
          onChange: (p, f, s, extra) =>
            events.push({ type: "change", pagination: p, filters: f, sorter: sortInfo(s), extra }),
          _useSorter: sorter,
          _useFilter: filter,
          _usePagination: pagination,
          warning: () => {},
        };
      context.triggerOnChange = closures.triggerOnChange(context);
      const onSort = closures.onSorterChange(context),
        [injectSort, sortStates, , getSorters] = call("sort", () =>
          sorter.default({
            prefixCls: "ant-table",
            mergedColumns: spec.columns,
            baseColumns: spec.columns,
            onSorterChange: onSort,
            sortDirections: spec.sortDirections || ["ascend", "descend"],
            tableLocale: {},
            showSorterTooltip: false,
          }),
        );
      context.sortStates = sortStates;
      const sorted = sorter.getSortData(spec.rows, sortStates, "children");
      changeEventInfo.sorter = getSorters();
      changeEventInfo.sorterStates = sortStates;
      const onFilter = closures.onFilterChange(context),
        [injectFilter, filterStates, filters] = call("filter", () =>
          filter.default({
            prefixCls: "ant-table",
            dropdownPrefixCls: "ant-dropdown",
            mergedColumns: spec.columns,
            baseColumns: spec.columns,
            onFilterChange: onFilter,
            locale: {},
          }),
        ),
        merged = filter.getFilterData(sorted, filterStates, "children");
      changeEventInfo.filters = filters;
      changeEventInfo.filterStates = filterStates;
      context.mergedData = merged;
      context.pagination = p;
      const onPage = closures.onPaginationChange(context),
        [mergedPage, reset] = call("page", () => pagination.default(merged.length, onPage, p));
      context.mergedPagination = mergedPage;
      changeEventInfo.pagination = p === false ? {} : pagination.getPaginationParam(mergedPage, p);
      changeEventInfo.resetPagination = reset;
      const page = closures.pageData(context)();
      const raw = spec.rowSelection,
        select = raw
          ? {
              ...raw,
              selections: Array.isArray(raw.selections)
                ? raw.selections.map(
                    (k) =>
                      ({
                        all: selection.SELECTION_ALL,
                        invert: selection.SELECTION_INVERT,
                        none: selection.SELECTION_NONE,
                      })[k],
                  )
                : raw.selections,
              getTitleCheckboxProps: () => raw.titleCheckboxProps || {},
              onChange: (keys, rows, info) =>
                events.push({
                  type: "selectionChange",
                  keys,
                  rows: rowRefs(rows, keys),
                  method: info.type,
                }),
              onSelect: (row, selected, rows, e) =>
                events.push({
                  type: "select",
                  row: rowRef(row),
                  selected,
                  rows: rowRefs(rows, selectionKeys),
                  shiftKey: !!e.shiftKey,
                  nativeEvent: e,
                }),
              onSelectAll: (selected, rows, changed) =>
                events.push({
                  type: "selectAll",
                  selected,
                  rows: rowRefs(rows, selectionKeys),
                  changeRows: rowRefs(changed),
                }),
              onSelectMultiple: (selected, rows, changed) =>
                events.push({
                  type: "selectMultiple",
                  selected,
                  rows: rowRefs(rows, selectionKeys),
                  changeRows: rowRefs(changed),
                }),
              onSelectInvert: (keys) => events.push({ type: "selectInvert", keys }),
              onSelectNone: () => events.push({ type: "selectNone" }),
            }
          : undefined;
      const [injectSelection, selected] = call("selection", () =>
          selection.default(
            {
              prefixCls: "ant-table",
              data: merged,
              pageData: page,
              getRowKey: getKey,
              getRecordByKey: lookup,
              childrenColumnName: "children",
              expandType: null,
              locale: {},
            },
            select,
          ),
        ),
        cols = columns.originalFilterHiddenColumns(
          injectSelection(injectFilter(injectSort(spec.columns))),
        ),
        leaf = columns.originalFlatColumns(cols),
        drops = new Map(),
        sortHeaders = new Map();
      function walk(items) {
        for (const col of items) {
          if (col.onHeaderCell) sortHeaders.set(col.key, col.onHeaderCell(col));
          if (typeof col.title === "function") {
            const n = node(col.title({}), (n) => n.type === Filter);
            if (n) {
              const view = call(`drop:${col.key}`, () => Filter(n.props)),
                dropdown = node(view, (n) => n.type === "dropdown");
              drops.set(col.key, { dropdown, content: dropdown.props.popupRender() });
            }
          }
          if (col.children) walk(col.children);
        }
      }
      walk(cols);
      const sc = leaf.find((c) => c.className === "ant-table-selection-column"),
        header = node(sc?.title, (n) => n.type === "checkbox"),
        rows = new Map();
      if (sc)
        page.forEach((row, i) => {
          rows.set(
            row.key,
            node(sc.render(undefined, row, i), (n) => n.type === "checkbox"),
          );
        });
      api = {
        sorted,
        merged,
        page,
        cols,
        leaf,
        selected,
        sortHeaders,
        drops,
        header,
        sc,
        rows,
        pagination: mergedPage,
        headerRows: headers.originalParseHeaderRows(cols, {}, {}),
      };
      for (const e of effects.sort((a, b) => Number(b.layout) - Number(a.layout))) {
        e.state.deps = e.deps;
        e.fn();
      }
      if (!dirty) return;
    }
    throw Error("oracle hooks did not settle");
  }
  function snapshot() {
    function control(node) {
      assert.equal(node.type, "checkbox");
      return {
        type: node.type,
        attrs: Object.fromEntries(
          Object.entries(node.props).filter(
            ([name, value]) =>
              !["key", "ref", "children", "className", "style"].includes(name) &&
              typeof value !== "function" &&
              value !== undefined,
          ),
        ),
        className: node.props.className || "",
        style: Object.fromEntries(
          Object.entries(node.props.style || {}).filter(([, value]) => value !== undefined),
        ),
      };
    }
    return {
      sorted: api.sorted,
      page: api.page,
      filtered: api.merged,
      keys: Array.from(api.selected),
      header: api.header
        ? {
            checked: !!api.header.props.checked,
            indeterminate: !!api.header.props.indeterminate,
            disabled: !!api.header.props.disabled,
            control: control(api.header),
          }
        : undefined,
      rows: Array.from(api.rows, ([key, n]) => ({
        key,
        checked: !!n.props.checked,
        disabled: !!n.props.disabled,
        indeterminate: !!n.props.indeterminate,
        control: control(n),
      })),
      headerRows: api.headerRows.map((row) =>
        row.map((c) => ({
          colSpan: c.colSpan,
          rowSpan: c.rowSpan,
          colStart: c.colStart,
          colEnd: c.colEnd,
          isLeaf: !c.hasSubColumns,
        })),
      ),
    };
  }
  paint();
  events.length = 0;
  return {
    snapshot,
    transformedColumns: () => api.cols,
    source: (name) => load(path.join(rc, "lib", name)),
    antdSource: (name) => load(path.join(antd, "lib", name)),
    context: (value) => {
      tableContext.value = value;
    },
    hook(scope, fn) {
      for (let count = 0; count < 12; count++) {
        dirty = false;
        effects = [];
        const result = call(`proof:${scope}`, fn);
        for (const effect of effects.sort((a, b) => Number(b.layout) - Number(a.layout))) {
          effect.state.deps = effect.deps;
          effect.fn();
        }
        if (!dirty) return result;
      }
      throw Error("original hook proof did not settle");
    },
    step(action) {
      events.length = 0;
      if (action.type === "sort") api.sortHeaders.get(action.key).onClick({});
      else if (action.type === "paginate") api.pagination.onChange(action.current, action.pageSize);
      else if (action.type === "filterOpen")
        api.drops.get(action.key).dropdown.props.onOpenChange(action.open, { source: "trigger" });
      else if (action.type === "filterKeys")
        node(api.drops.get(action.key).content, (n) => n.type === "menu").props.onSelect({
          selectedKeys: action.keys,
        });
      else if (action.type === "filterConfirm")
        node(
          api.drops.get(action.key).content,
          (n) => n.type === "button" && n.props.type === "primary",
        ).props.onClick();
      else if (action.type === "filterReset")
        node(
          api.drops.get(action.key).content,
          (n) => n.type === "button" && n.props.type === "link",
        ).props.onClick();
      else if (action.type === "selectRow") {
        const n = api.rows.get(action.key);
        if (!n.props.disabled) n.props.onChange({ nativeEvent: { shiftKey: !!action.shiftKey } });
      } else if (action.type === "selectAll") {
        if (!api.header.props.disabled) api.header.props.onChange({});
      } else if (action.type === "selection")
        node(api.sc.title, (n) => n.type?.name === "SelectionMenu")
          .props.menu.items.find((item) => item.key === action.key)
          .onClick();
      else if (action.type !== "sync") throw Error("unsupported oracle action");
      paint();
      return { events: [...events], ...snapshot() };
    },
  };
}

const rows = [
  { key: 1, record: { name: "A", age: 30, group: "x" } },
  { key: "1", record: { name: "B", age: 10, group: "y" } },
  { key: 3, record: { name: "C", age: 20, group: "x" } },
];
const columns = () => [
  { key: "name", dataIndex: "name", title: "Name" },
  { key: "age", dataIndex: "age", title: "Age", sorter: (a, b) => a.record.age - b.record.age },
  {
    key: "group",
    dataIndex: "group",
    title: "Group",
    filters: [
      { value: "x", text: "X" },
      { value: "y", text: "Y" },
    ],
    onFilter: (value, row) => row.record.group === value,
  },
];
function flow(spec, actions) {
  const native = oracle(spec);
  let state = table.initial(spec);
  for (const action of actions) {
    const expected = native.step(action),
      actual = table.transition(state, action, spec);
    state = actual.state;
    assert.deepEqual(actual.events, expected.events, JSON.stringify(action));
    assert.deepEqual(actual.plan.pageRows, expected.page);
    assert.deepEqual(actual.plan.sortedRows, expected.sorted);
    assert.deepEqual(actual.plan.filteredRows, expected.filtered);
    if (spec.rowSelection) {
      assert.deepEqual(actual.plan.selection.keys, expected.keys);
      const { hidden: _hidden, ...header } = actual.plan.selection.header;
      assert.deepEqual(header, expected.header);
      assert.deepEqual(
        actual.plan.selection.rows.map(({ ariaLabel: _aria, ...row }) => row),
        expected.rows,
      );
    }
  }
  return state;
}

test("original CJS sorter, filter dropdown and pagination preserve local and remote transitions", () => {
  flow({ rows, columns: columns(), pagination: { pageSize: 1 } }, [
    { type: "sort", key: "age" },
    { type: "paginate", current: 2 },
    { type: "filterOpen", key: "group", open: true },
    { type: "filterKeys", key: "group", keys: ["x"] },
    { type: "filterConfirm", key: "group" },
    { type: "sort", key: "age" },
    { type: "sort", key: "age" },
  ]);
  flow(
    {
      rows: rows.slice(0, 1),
      columns: columns(),
      pagination: { total: 50, pageSize: 10, current: 3 },
    },
    [{ type: "paginate", current: 4, pageSize: 10 }],
  );
});
test("original CJS checkbox selection preserves typed keys, disabled rows, shift and unknown records", () => {
  flow(
    {
      rows,
      columns: columns(),
      pagination: false,
      rowSelection: { selections: true, getCheckboxProps: (row) => ({ disabled: row.key === 3 }) },
    },
    [
      { type: "selectRow", key: 1 },
      { type: "selectRow", key: "1", shiftKey: true },
      { type: "selectAll" },
      { type: "selection", key: "invert" },
      { type: "selection", key: "none" },
      { type: "selection", key: "all" },
    ],
  );
  flow(
    {
      rows,
      columns: columns(),
      pagination: false,
      rowSelection: {
        preserveSelectedRowKeys: true,
        selectedRowKeys: ["missing"],
        selections: true,
      },
    },
    [
      { type: "selectRow", key: 1 },
      { type: "selection", key: "none" },
    ],
  );
});
test("original CJS grouped header spans and DataIndex cell text match React server rendering", () => {
  const spec = {
      rows,
      columns: [
        {
          key: "identity",
          title: "Identity",
          children: [
            { key: "name", dataIndex: "name" },
            { key: "age", dataIndex: "age" },
          ],
        },
        { key: "group", dataIndex: "group" },
      ],
      pagination: false,
    },
    native = oracle(spec),
    plan = table.plan(table.initial(spec), spec);
  assert.deepEqual(
    plan.headerRows.map((row) =>
      row.map(({ colSpan, rowSpan, colStart, colEnd, isLeaf }) => ({
        colSpan,
        rowSpan,
        colStart,
        colEnd,
        isLeaf,
      })),
    ),
    native.snapshot().headerRows,
  );
  const React = require("react"),
    { renderToStaticMarkup } = require("react-dom/server"),
    Table = require("@rc-component/table").default;
  for (const value of [
    undefined,
    null,
    false,
    0,
    "",
    { a: 1 },
    [1, "x", false, null],
    [[2], "y"],
    [{ a: 1 }],
  ]) {
    let markup;
    try {
      markup = renderToStaticMarkup(
        React.createElement(Table, {
          columns: [{ key: "c", dataIndex: "value" }],
          data: [{ key: "r", value }],
        }),
      );
    } catch {
      assert.throws(() => table.cellText(value));
      continue;
    }
    const cell = /<tr[^>]*data-row-key="r"[^>]*>[\s\S]*?<td[^>]*>([\s\S]*?)<\/td>/.exec(
      markup,
    )?.[1];
    assert.equal(
      cell,
      renderToStaticMarkup(React.createElement(React.Fragment, null, table.cellText(value))),
    );
  }
  assert.equal(table.cellValue({ key: "r", x: 1 }, undefined).x, 1);
  assert.equal(table.cellValue({ a: [{ b: 0 }] }, ["a", 0, "b"]), 0);
});

test("serialized state rejects inconsistent sorter and filter column references", () => {
  const spec = {
    rows: [{ key: 1, record: { a: 1, b: 2 } }],
    columns: ["a", "b"].map((key) => ({
      key,
      sorter: (left, right) => left.record[key] - right.record[key],
      filters: [{ value: "x", text: "x" }],
    })),
    pagination: false,
  };
  const state = table.transition(table.initial(spec), { type: "sort", key: "a" }, spec).state;
  assert.deepEqual(table.readState(JSON.parse(JSON.stringify(state)), spec), state);
  const edit = (scope, change) => {
    const candidate = JSON.parse(JSON.stringify(state));
    const key = Object.keys(candidate.memory).find((key) => key.startsWith(`${scope}/`));
    change(candidate.memory[key].v[0].v);
    assert.throws(() => table.readState(candidate, spec), /inconsistent column state/);
  };
  for (const scope of ["sorter", "filter"]) {
    edit(scope, (fields) => {
      fields.find(([key]) => key === "column")[1] = { t: "c", k: "b" };
    });
    edit(scope, (fields) => {
      fields.find(([key]) => key === "column")[1] = { t: "o", v: [["key", "a"]] };
    });
    edit(scope, (fields) => fields.push(["unexpected", true]));
  }
});

const transportedRows = (records, field = "children") =>
  records.map((record) => ({
    key: record.key,
    record,
    ...(Array.isArray(record[field]) ? { children: transportedRows(record[field], field) } : {}),
  }));

test("original CJS expansion preserves controlled null, typed tree keys and mounted collapsed rows", () => {
  const native = oracle({ rows: [], columns: [], pagination: false });
  const useExpand = native.source("hooks/useExpand.js").default;
  const flatten = native.source("hooks/useFlattenRecords.js").default;
  const BodyRow = native.source("Body/BodyRow.js").default;
  const ExpandedRow = native.source("Body/ExpandedRow.js").default;
  const data = [{ key: "p", children: [{ key: 1 }, { key: "1" }] }],
    getKey = (record) => record.key,
    events = [];
  const options = {
    expandedRowKeys: null,
    defaultExpandedRowKeys: ["p"],
    onExpand: (expanded, record) => events.push({ type: "expand", expanded, key: record.key }),
    onExpandedRowsChange: (keys) => events.push({ type: "expandedRowsChange", keys }),
  };
  let spec = {
      rows: transportedRows(data),
      columns: [{ key: "key", dataIndex: "key" }],
      pagination: false,
      expandable: { expandedRowKeys: null, defaultExpandedRowKeys: ["p"] },
    },
    state = table.initial(spec);
  const render = () =>
    native.hook("expand-tree", () => {
      const result = useExpand({ expandable: options }, data, getKey);
      return { result, rows: flatten(data, result[4], result[2], getKey) };
    });
  let source = render();
  const check = (p) => {
    assert.deepEqual(p.expansion.keys, [...source.result[2]]);
    assert.deepEqual(
      p.flatRows.map((row) => [row.key, row.indent, row.renderIndex]),
      source.rows.map((row) => [row.rowKey, row.indent, row.index]),
    );
  };
  check(table.plan(state, spec));
  source.result[5](data[0]);
  source = render();
  let result = table.transition(state, { type: "expand", key: "p" }, spec);
  state = result.state;
  check(result.plan);
  assert.deepEqual(
    result.events.map((event) =>
      event.type === "expand"
        ? { type: event.type, expanded: event.expanded, key: event.row.key }
        : event,
    ),
    events,
  );
  options.expandedRowKeys = [];
  spec = { ...spec, expandable: { ...spec.expandable, expandedRowKeys: [] } };
  source = render();
  result = table.transition(state, { type: "sync" }, spec);
  check(result.plan);
  assert.deepEqual(table.readState(JSON.parse(JSON.stringify(result.state)), spec), result.state);
  const rowOptions = { expandedRowRender: () => "Go expanded", defaultExpandedRowKeys: [] },
    record = { key: "row" };
  const rowSpec = {
    rows: transportedRows([record]),
    columns: [{ key: "key" }],
    pagination: false,
    expandable: { expandedRowRender: true },
  };
  let rowState = table.initial(rowSpec);
  const renderRow = () => {
    const expanded = native.hook("expand-row", () =>
      useExpand({ expandable: rowOptions }, [record], getKey),
    );
    native.context({
      prefixCls: "ant-table",
      flattenColumns: [{ key: "key" }],
      fixedInfoList: [],
      expandableType: expanded[1],
      expandedKeys: expanded[2],
      childrenColumnName: "children",
      expandedRowRender: rowOptions.expandedRowRender,
      onTriggerExpand: expanded[5],
      indentSize: 15,
    });
    const view = native.hook("body-row", () =>
      BodyRow({
        record,
        classNames: {},
        styles: {},
        rowKey: "row",
        index: 0,
        renderIndex: 0,
        rowComponent: "tr",
        cellComponent: "td",
        scopeCellComponent: "th",
      }),
    );
    return { expanded, detail: node(view, (value) => value.type === ExpandedRow) };
  };
  let row = renderRow();
  assert.equal(!!row.detail, table.plan(rowState, rowSpec).flatRows[0].expandedMounted);
  for (const _ of [0, 1]) {
    row.expanded[5](record);
    row = renderRow();
    result = table.transition(rowState, { type: "expand", key: "row" }, rowSpec);
    rowState = result.state;
    assert.equal(result.plan.flatRows[0].expandedMounted, !!row.detail);
    assert.equal(result.plan.flatRows[0].expanded, row.detail.props.expanded);
  }
});

test("original CJS tree sort and filter project derived children while selection retains source records", () => {
  const sort = require("antd/lib/table/hooks/useSorter.js").getSortData,
    filter = require("antd/lib/table/hooks/useFilter/index.js").getFilterData;
  const data = [
    {
      key: "p",
      n: 9,
      nodes: [
        { key: "c", n: 3, keep: false },
        { key: 1, n: 2, keep: true },
        { key: "1", n: 1, keep: true },
      ],
    },
  ];
  const compare = (a, b) => a.n - b.n,
    accept = (_value, record) => !!record.keep || (record.nodes?.length ?? 0) > 0;
  const column = { key: "n", sorter: compare, onFilter: accept, filters: [{ value: "keep" }] };
  const sorted = sort(
      data,
      [{ key: "n", column, sortOrder: "ascend", multiplePriority: false }],
      "nodes",
    ),
    filtered = filter(sorted, [{ key: "n", column, filteredKeys: ["keep"] }], "nodes");
  const spec = {
    rows: transportedRows(data, "nodes"),
    childrenColumnName: "nodes",
    columns: [
      {
        ...column,
        sorter: (a, b) => compare(table.recordValue(a, "nodes"), table.recordValue(b, "nodes")),
        onFilter: (value, row) => accept(value, table.recordValue(row, "nodes")),
        defaultSortOrder: "ascend",
        defaultFilteredValue: ["keep"],
      },
    ],
    pagination: false,
    expandable: { defaultExpandAllRows: true },
    rowSelection: { preserveSelectedRowKeys: true },
  };
  const state = table.initial(spec),
    p = table.plan(state, spec);
  assert.deepEqual(
    p.sortedRows.map((row) => row.record),
    sorted,
  );
  assert.deepEqual(
    p.filteredRows.map((row) => row.record),
    filtered,
  );
  assert.deepEqual(
    p.pageRows.map((row) => row.record),
    filtered,
  );
  assert.deepEqual(
    p.flatRows.map((row) => row.key),
    ["p", "1", 1],
  );
  const result = table.transition(state, { type: "selectRow", key: "p" }, spec);
  assert.deepEqual(
    result.events.find((event) => event.type === "selectionChange").rows[0].record,
    data[0],
  );
  assert.equal(Object.hasOwn(table.recordValue(spec.rows[0].children[0], "nodes"), "nodes"), false);
});

function originalVariable(source, name) {
  let found;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === name) found = node;
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(found, name);
  return found;
}

test("original CJS fixed holder, cell styles and scroll measurements match SSR and measured layout", () => {
  const native = oracle({ rows: [], columns: [], pagination: false }),
    useColumns = native.source("hooks/useColumns/index.js").default,
    sticky = native.source("hooks/useStickyOffsets.js").default;
  const fixed = native.source("utils/fixUtil.js").getCellFixedInfo,
    FixedHolder = native.source("FixedHolder/index.js").default,
    ColGroup = native.source("ColGroup.js").default,
    Cell = native.source("Cell/index.js").default;
  const tableSource = ts.createSourceFile(
    "Table.js",
    readFileSync(path.join(rc, "lib/Table.js"), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const evaluate = (name, context, callback = false) =>
    new Function(
      "c",
      `with(c){return (${(callback ? originalVariable(tableSource, name).initializer.arguments[0] : originalVariable(tableSource, name).initializer).getText(tableSource)});}`,
    )(context);
  const holderSource = ts.createSourceFile(
    "FixedHolder.js",
    readFileSync(path.join(rc, "lib/FixedHolder/index.js"), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  let onWheel;
  const findWheel = (node) => {
    if (ts.isFunctionDeclaration(node) && node.name?.getText(holderSource) === "onWheel")
      onWheel = node;
    ts.forEachChild(node, findWheel);
  };
  findWheel(holderSource);
  assert.ok(onWheel);
  for (const direction of ["ltr", "rtl"]) {
    let next;
    const event = {
      currentTarget: {
        scrollLeft: direction === "rtl" ? -10 : 10,
        scrollWidth: 600,
        clientWidth: 420,
      },
      deltaX: direction === "rtl" ? -500 : 500,
      preventDefault() {},
    };
    const handler = new Function("c", `with(c){return (${onWheel.getText(holderSource)});}`)({
      direction,
      onScroll: (value) => {
        next = value.scrollLeft;
      },
    });
    handler(event);
    assert.equal(
      table.wheelScroll(event.currentTarget.scrollLeft, event.deltaX, 600, 420, direction),
      next,
    );
  }
  const columns = [
    {
      key: "g",
      fixed: "left",
      children: [
        { key: "a", width: 100 },
        { key: "b", width: 80 },
      ],
    },
    { key: "c", width: 120 },
    { key: "d", fixed: "right", width: 100 },
  ];
  const spec = {
      rows: [{ key: "r", record: { key: "r" } }],
      columns,
      pagination: false,
      scroll: { x: 600, y: 240 },
    },
    p = table.plan(table.initial(spec), spec);
  const [sourceColumns, leaves] = native.hook("columns-fixed", () =>
    useColumns({ columns, prefixCls: "ant-table", scrollWidth: null, clientWidth: 0 }),
  );
  for (const metrics of [
    {},
    {
      widths: [101, 79, 120, 100],
      componentWidth: 420,
      scrollbarSize: 15,
      scrollLeft: -47,
      scrollWidth: 600,
      clientWidth: 420,
    },
  ]) {
    const out = table.layout(p, spec, metrics),
      widths = leaves.map((_, i) => metrics.widths?.[i]),
      offsets = native.hook("sticky-fixed", () => sticky(widths, leaves));
    assert.deepEqual(out.stickyOffsets, offsets);
    const scrollBody = originalVariable(tableSource, "onInternalScroll").initializer.arguments[0]
      .body.statements;
    const measureIndex = scrollBody.findIndex((statement) =>
      statement.getText(tableSource).startsWith("const measureTarget"),
    );
    let sourceScroll = [0, 0],
      shadowStart = false,
      shadowEnd = false;
    new Function(
      "c",
      `with(c){${scrollBody
        .slice(measureIndex)
        .map((statement) => statement.getText(tableSource))
        .join("\n")}}`,
    )({
      currentTarget: {
        scrollWidth: metrics.scrollWidth || 0,
        clientWidth: metrics.clientWidth || 0,
      },
      mergedScrollLeft: metrics.scrollLeft || 0,
      useInternalHooks: false,
      tailor: false,
      _util: require("@rc-component/util"),
      setScrollInfo: (fn) => {
        sourceScroll = fn(sourceScroll);
      },
      setShadowStart: (value) => {
        shadowStart = value;
      },
      setShadowEnd: (value) => {
        shadowEnd = value;
      },
    });
    assert.deepEqual(out.scrollInfo, sourceScroll);
    assert.equal(out.shadowStart, shadowStart);
    assert.equal(out.shadowEnd, shadowEnd);
    const context = {
      scroll: spec.scroll,
      mergedScrollX: spec.scroll.x,
      expandableConfig: {},
      flattenColumns: leaves,
      tableLayout: undefined,
      isSticky: false,
      _util: require("@rc-component/util"),
    };
    context.fixHeader = evaluate("fixHeader", context);
    context.horizonScroll = evaluate("horizonScroll", context);
    context.fixColumn = evaluate("fixColumn", context);
    assert.equal(out.fixHeader, !!context.fixHeader);
    assert.equal(out.horizonScroll, !!context.horizonScroll);
    assert.equal(out.fixColumn, !!context.fixColumn);
    assert.equal(out.tableLayout, evaluate("mergedTableLayout", context, true)());
    native.context({
      prefixCls: "ant-table",
      scrollbarSize: metrics.scrollbarSize || 0,
      isSticky: false,
      getComponent: (_path, fallback) => fallback,
      tableLayout: out.tableLayout,
    });
    const bodyGroup = native.hook("body-colgroup", () =>
      ColGroup({ colWidths: leaves.map((col) => col.width), columns: leaves }),
    );
    let header;
    const holder = native.hook("fixed-holder", () =>
      FixedHolder({
        columns: sourceColumns,
        flattenColumns: leaves,
        colWidths: widths,
        columCount: leaves.length,
        stickyOffsets: offsets,
        fixHeader: context.fixHeader,
        noData: false,
        scrollX: spec.scroll.x,
        tableLayout: out.tableLayout,
        colGroup: bodyGroup,
        children: (value) => {
          header = value;
          return null;
        },
      }),
    );
    const tableNode = node(holder, (value) => value.type === "table");
    let group = tableNode.props.children[0];
    if (group?.type === ColGroup)
      group = native.hook("header-colgroup", () => ColGroup(group.props));
    const colPlans = (group?.props.children ?? []).map((col) => ({
      index: col.props.key,
      ...(col.props.style.width === undefined ? {} : { width: col.props.style.width }),
    }));
    assert.deepEqual(out.headerColGroup, colPlans);
    const parsed = native
      .source("Header/Header.js")
      .originalParseHeaderRows(header.columns, {}, {});
    assert.deepEqual(
      out.headerRows.map((row) =>
        row.map((cell) => [cell.colSpan, cell.rowSpan, cell.colStart, cell.colEnd]),
      ),
      parsed.map((row) =>
        row.map((cell) => [cell.colSpan, cell.rowSpan, cell.colStart, cell.colEnd]),
      ),
    );
    for (const [index, _col] of leaves.entries()) {
      const info = fixed(index, index, leaves, offsets);
      assert.deepEqual(out.bodyFixed[index].info, info);
      native.context({
        allColumnsFixedLeft: leaves.every((column) => column.fixed === "start"),
        scrollInfo: out.scrollInfo,
        rowHoverable: false,
      });
      const cell = native.hook(`fixed-cell-${index}`, () =>
        Cell({ ...info, prefixCls: "ant-table", component: "td" }),
      );
      assert.deepEqual(out.bodyFixed[index].style, cell.props.style);
      assert.deepEqual(
        Object.keys(out.bodyFixed[index].classes)
          .filter((key) => out.bodyFixed[index].classes[key])
          .sort(),
        cell.props.className
          .split(" ")
          .filter((key) => key !== "ant-table-cell")
          .sort(),
      );
    }
  }
});

test("original CJS scroll target lock and single retry remain owner scoped", () => {
  const scheduler = () => {
    let id = 0;
    const jobs = new Map();
    return {
      jobs,
      setTimeout(fn, delay) {
        const key = ++id;
        jobs.set(key, { fn, delay });
        return key;
      },
      clearTimeout(key) {
        jobs.delete(key);
      },
      run(delay) {
        for (const [key, job] of [...jobs])
          if (job.delay === delay) {
            jobs.delete(key);
            job.fn();
          }
      },
    };
  };
  const makeTarget = (left, ignoreFirst = false) => {
    let value = left;
    return {
      scrollWidth: 600,
      clientWidth: 420,
      get scrollLeft() {
        return value;
      },
      set scrollLeft(next) {
        if (ignoreFirst) ignoreFirst = false;
        else value = next;
      },
    };
  };
  const source = ts.createSourceFile(
    "Table.js",
    readFileSync(path.join(rc, "lib/Table.js"), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const frame = ts.createSourceFile(
    "useFrame.js",
    readFileSync(path.join(rc, "lib/hooks/useFrame.js"), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const fn = (file, name) => {
    let result;
    const visit = (node) => {
      if (ts.isFunctionDeclaration(node) && node.name?.getText(file) === name) result = node;
      ts.forEachChild(node, visit);
    };
    visit(file);
    assert.ok(result);
    return result.getText(file);
  };
  const nativeTimers = scheduler(),
    ownTimers = scheduler(),
    cleanups = [];
  const nativeHeader = makeTarget(0, true),
    nativeBody = makeTarget(35),
    ownHeader = makeTarget(0, true),
    ownBody = makeTarget(35);
  let nativeInfo = [0, 0],
    shadowStart = false,
    shadowEnd = false;
  const context = {
    ...nativeTimers,
    clearTimeout: nativeTimers.clearTimeout,
    setTimeout: nativeTimers.setTimeout,
    _react: {
      useRef: (value) => ({ current: value }),
      useEffect: (effect) => cleanups.push(effect()),
    },
    _util: require("@rc-component/util"),
    scrollRetryTimeoutMap: new WeakMap(),
    scrollHeaderRef: { current: nativeHeader },
    scrollBodyRef: { current: nativeBody },
    scrollSummaryRef: { current: null },
    stickyRef: { current: null },
    EMPTY_SCROLL_TARGET: {},
    useInternalHooks: false,
    tailor: false,
    setScrollInfo: (update) => {
      nativeInfo = update(nativeInfo);
    },
    setShadowStart: (value) => {
      shadowStart = value;
    },
    setShadowEnd: (value) => {
      shadowEnd = value;
    },
  };
  [context.setScrollTarget, context.getScrollTarget] = new Function(
    "c",
    `with(c){return (${fn(frame, "useTimeoutLock")})(null);}`,
  )(context);
  context.forceScroll = new Function("c", `with(c){return (${fn(source, "forceScroll")});}`)(
    context,
  );
  const scroll = new Function(
    "c",
    `with(c){return (${originalVariable(source, "onInternalScroll").initializer.arguments[0].getText(source)});}`,
  )(context);
  const own = table.createScrollController({
    header: () => ownHeader,
    body: () => ownBody,
    timers: ownTimers,
  });
  const step = (target) => {
    scroll({ currentTarget: target === "body" ? nativeBody : nativeHeader });
    const out = own.scroll({ currentTarget: target === "body" ? ownBody : ownHeader });
    assert.deepEqual(out, { scrollInfo: nativeInfo, shadowStart, shadowEnd });
    assert.equal(ownHeader.scrollLeft, nativeHeader.scrollLeft);
    assert.equal(ownBody.scrollLeft, nativeBody.scrollLeft);
  };
  step("body");
  assert.deepEqual([...ownTimers.jobs.values()].map((job) => job.delay).sort(), [0, 100]);
  step("header");
  nativeTimers.run(0);
  ownTimers.run(0);
  assert.equal(ownHeader.scrollLeft, nativeHeader.scrollLeft);
  nativeTimers.run(100);
  ownTimers.run(100);
  ownHeader.scrollLeft = 5;
  nativeHeader.scrollLeft = 5;
  step("header");
  own.dispose();
  assert.equal(ownTimers.jobs.size, 0);
  assert.throws(() => own.scroll({ currentTarget: ownBody }), /disposed/);
  for (const cleanup of cleanups) cleanup();
});

test("original CJS controlled props require resolved render context before cold SSR state admission", () => {
  const native = oracle({ rows: [], columns: [], pagination: false });
  const useExpand = native.source("hooks/useExpand.js").default;
  const usePagination = native.antdSource("table/hooks/usePagination.js").default;
  const records = ["a", "b", "c", "d"].map((key) => ({ key }));
  const rows = transportedRows(records),
    columns = [{ key: "key", dataIndex: "key" }];
  const cold = {
    rows,
    columns,
    pagination: { current: 1, pageSize: 2 },
    expandable: { expandedRowKeys: [], expandedRowRender: true },
  };
  let state = table.initial(cold);
  state = table.transition(state, { type: "paginate", current: 2, pageSize: 2 }, cold).state;
  const pageTwo = { ...cold, pagination: { current: 2, pageSize: 2 } };
  state = table.transition(state, { type: "sync" }, pageTwo).state;
  state = table.transition(state, { type: "expand", key: "c" }, pageTwo).state;
  const live = { ...pageTwo, expandable: { ...cold.expandable, expandedRowKeys: ["c"] } };
  state = table.transition(state, { type: "sync" }, live).state;
  const desired = table.plan(state, live),
    stale = table.plan(state, cold);
  assert.deepEqual(
    stale.pageRows.map((row) => row.key),
    ["a", "b"],
  );
  assert.deepEqual(stale.expansion.keys, []);
  const readSource = (name, spec) =>
    native.hook(name, () => {
      const [pagination] = usePagination(4, () => {}, spec.pagination);
      const source = useExpand(
        { expandable: { ...spec.expandable, expandedRowRender: () => "expanded" } },
        records.slice(
          (pagination.current - 1) * pagination.pageSize,
          pagination.current * pagination.pageSize,
        ),
        (row) => row.key,
      );
      return {
        current: pagination.current,
        pageSize: pagination.pageSize,
        expandedKeys: [...source[2]],
      };
    });
  const coldSource = readSource("cold-render-context", cold);
  assert.deepEqual(
    {
      current: stale.pagination.current,
      pageSize: stale.pagination.pageSize,
      expandedKeys: stale.expansion.keys,
    },
    coldSource,
  );
  const context = table.renderContext(desired);
  assert.deepEqual(context, { expandedKeys: ["c"], pagination: { current: 2, pageSize: 2 } });
  const resolved = table.resolvedSpec(cold, JSON.parse(JSON.stringify(context)));
  const prepared = table.plan(
    table.readState(JSON.parse(JSON.stringify(state)), resolved),
    resolved,
  );
  assert.deepEqual(
    prepared.flatRows.map((row) => [row.key, row.expanded, row.expandedMounted]),
    desired.flatRows.map((row) => [row.key, row.expanded, row.expandedMounted]),
  );
  assert.deepEqual(
    {
      current: prepared.pagination.current,
      pageSize: prepared.pagination.pageSize,
      expandedKeys: prepared.expansion.keys,
    },
    readSource("resolved-render-context", resolved),
  );
  assert.deepEqual(cold.pagination, { current: 1, pageSize: 2 });
  assert.deepEqual(cold.expandable.expandedRowKeys, []);
  assert.strictEqual(resolved.rows, cold.rows);
  assert.strictEqual(resolved.columns, cold.columns);
  for (const invalid of [
    { ...context, extra: true },
    { pagination: context.pagination },
    { ...context, expandedKeys: ["c", "c"] },
    { ...context, pagination: { current: 2, pageSize: 2, extra: true } },
  ])
    assert.throws(() => table.resolvedSpec(cold, invalid), /render context/);
});

test("original CJS selection ColGroup className is one clsx string for Go and DOM", () => {
  const spec = {
    rows: [{ key: "a", record: { key: "a" } }],
    columns: [{ key: "key", dataIndex: "key" }],
    pagination: false,
    rowSelection: { selections: true },
  };
  const native = oracle(spec),
    leaves = native
      .source("hooks/useColumns/index.js")
      .originalFlatColumns(native.transformedColumns());
  native.context({ tableLayout: "auto" });
  const ColGroup = native.source("ColGroup.js").default;
  const original = native.hook("selection-colgroup-class", () =>
    ColGroup({ columns: leaves, colWidths: leaves.map((column) => column.width) }),
  );
  const p = table.plan(table.initial(spec), spec),
    out = table.layout(p, spec);
  assert.equal(typeof out.bodyColGroup[0].className, "string");
  assert.equal(out.bodyColGroup[0].className, original.props.children[0].props.className);
  assert.equal(p.leafColumns[0].internal.className, original.props.children[0].props.className);
});

test("showExpandAll changes only expandable records on this page and preserves other keys", () => {
  const spec = {
    rows: ["a", "b", "c", "d"].map((key) => ({ key, record: { key } })),
    columns: [{ key: "name", dataIndex: "key" }],
    pagination: { pageSize: 3 },
    locale: { expandAll: "Expand all", collapseAll: "Collapse all" },
    expandable: {
      showExpandAll: true,
      expandedRowRender: true,
      defaultExpandedRowKeys: ["d"],
      rowExpandable: (r) => r.key !== "b",
    },
  };
  const state = table.initial(spec);
  assert.equal(table.plan(state, spec).expansion.all.ariaLabel, "Expand all");
  const expanded = table.transition(state, { type: "expandAll" }, spec);
  assert.deepEqual(expanded.events, [
    { type: "expandAll", expanded: true },
    { type: "expandedRowsChange", keys: ["d", "a", "c"] },
  ]);
  assert.equal(expanded.plan.expansion.all.ariaLabel, "Collapse all");
  const collapsed = table.transition(expanded.state, { type: "expandAll" }, spec);
  assert.deepEqual(collapsed.events, [
    { type: "expandAll", expanded: false },
    { type: "expandedRowsChange", keys: ["d"] },
  ]);
  const disabled = { ...spec, expandable: { ...spec.expandable, rowExpandable: () => false } };
  assert.deepEqual(
    table.transition(table.initial(disabled), { type: "expandAll" }, disabled).events,
    [],
  );
});
