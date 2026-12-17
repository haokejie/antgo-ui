import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { native as table } from "./table-native.mjs";

const require = createRequire(import.meta.url);
const antd = path.dirname(require.resolve("antd/package.json"));
assert.equal(require("antd/package.json").version, "6.7.4");
assert.equal(require("@rc-component/table/package.json").version, "1.12.1");
const realReact = require("react");
const leaf = Object.fromEntries(
  [
    "Checkbox",
    "Radio",
    "Dropdown",
    "Menu",
    "Tree",
    "Input",
    "Button",
    "Empty",
    "OverrideProvider",
    "FilterFilled",
    "SearchOutlined",
  ].map((name) => [
    name,
    name === "Empty"
      ? Object.assign(function emptyPlaceholder() {}, { PRESENTED_IMAGE_SIMPLE: "__empty_simple" })
      : name,
  ]),
);
function original(column, { direction = "ltr", locale = {}, filterOnClose = true } = {}) {
  const cache = new Map(),
    slots = [],
    changes = [],
    opens = [];
  let cursor = 0,
    dirty = false,
    effects = [],
    tree,
    filterState = {
      column,
      key: column.key,
      filteredKeys: column.filteredValue ?? column.defaultFilteredValue,
      forceFiltered: column.filtered,
    };
  const stateSlot = (initial) => {
    const index = cursor++;
    if (!Object.hasOwn(slots, index))
      slots[index] = typeof initial === "function" ? initial() : initial;
    return [
      slots[index],
      (value) => {
        const next = typeof value === "function" ? value(slots[index]) : value;
        if (JSON.stringify(next) !== JSON.stringify(slots[index])) {
          slots[index] = next;
          dirty = true;
        }
      },
    ];
  };
  const React = {
    ...realReact,
    useState: stateSlot,
    useReducer: (fn, initial) => {
      const [value, set] = stateSlot(initial);
      return [value, (action) => set((previous) => fn(previous, action))];
    },
    useRef: (initial) => {
      const [value] = stateSlot(() => ({ current: initial }));
      return value;
    },
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useContext: (ctx) => ctx.value,
    forwardRef: (fn) => fn,
    useEffect(fn, deps) {
      const index = cursor++,
        previous = slots[index];
      if (!previous || deps.some((value, i) => !Object.is(value, previous[i])))
        effects.push(() => {
          slots[index] = deps;
          fn();
        });
    },
  };
  const marker = (value) => ({ __esModule: true, default: value });
  let facade;
  function load(file) {
    file = require.resolve(file);
    if (cache.has(file)) return cache.get(file).exports;
    const mod = new Module(file);
    mod.filename = file;
    mod.paths = Module._nodeModulePaths(path.dirname(file));
    cache.set(file, mod);
    mod.require = (name) => {
      if (name === "react") return React;
      if (name === "@rc-component/util") return facade;
      if (name.endsWith("config-provider/context"))
        return { ConfigContext: { value: { direction } } };
      if (name.endsWith("TableMeasureRowContext")) return marker({ value: false });
      if (name.endsWith("OverrideContext")) return { OverrideProvider: leaf.OverrideProvider };
      if (name.endsWith("_util/warning"))
        return { devUseWarning: () => Object.assign(() => {}, { deprecated() {} }) };
      if (name.endsWith("_util/hooks"))
        return {
          useSyncState: load(path.join(antd, "lib/_util/hooks/useSyncState.js")).useSyncState,
        };
      for (const [suffix, type] of [
        ["button/Button", "Button"],
        ["checkbox", "Checkbox"],
        ["radio", "Radio"],
        ["dropdown", "Dropdown"],
        ["empty", "Empty"],
        ["menu", "Menu"],
        ["tree", "Tree"],
        ["input/Input", "Input"],
        ["/FilterFilled", "FilterFilled"],
        ["/SearchOutlined", "SearchOutlined"],
      ])
        if (name.endsWith(suffix)) return marker(leaf[type]);
      if (name.startsWith(".")) return load(path.resolve(path.dirname(file), name));
      return require(name);
    };
    mod._compile(readFileSync(file, "utf8"), file);
    return mod.exports;
  }
  facade = { ...require("@rc-component/util"), useEvent: (fn) => fn };
  const Filter = load(path.join(antd, "lib/table/hooks/useFilter/FilterDropdown.js")).default;
  const Search = load(path.join(antd, "lib/table/hooks/useFilter/FilterSearch.js")).default;
  const Wrapper = load(path.join(antd, "lib/table/hooks/useFilter/FilterWrapper.js")).default;
  const helpers = new Set([Search, Wrapper]);
  function expanded(value) {
    return realReact.isValidElement(value) && helpers.has(value.type)
      ? expanded(value.type(value.props))
      : value;
  }
  function nodes(value, type) {
    value = expanded(value);
    if (Array.isArray(value)) return value.flatMap((child) => nodes(child, type));
    if (!realReact.isValidElement(value)) return [];
    return [
      ...(value.type === leaf[type] || value.type === type ? [value] : []),
      ...nodes(value.props.children, type),
    ];
  }
  function encode(value) {
    value = expanded(value);
    if (value === undefined || typeof value === "function") return undefined;
    if (realReact.isValidElement(value)) {
      const type =
        value.type === realReact.Fragment
          ? "Fragment"
          : value.type === leaf.Empty
            ? "Empty"
            : value.type;
      assert.equal(typeof type, "string");
      const props = {};
      for (const [key, item] of Object.entries(value.props))
        if (key !== "children" && key !== "ref" && encode(item) !== undefined)
          props[key] = encode(item);
      return {
        type,
        props,
        ...(Object.hasOwn(value.props, "children")
          ? { children: encode(value.props.children) }
          : {}),
      };
    }
    if (Array.isArray(value)) return value.map((item) => encode(item) ?? null);
    if (value && typeof value === "object")
      return Object.fromEntries(
        Object.entries(value).flatMap(([key, item]) =>
          encode(item) === undefined ? [] : [[key, encode(item)]],
        ),
      );
    return value;
  }
  function render() {
    for (let n = 0; n < 12; n++) {
      cursor = 0;
      dirty = false;
      effects = [];
      tree = Filter({
        tablePrefixCls: "ant-table",
        prefixCls: "ant-table-filter",
        dropdownPrefixCls: "ant-dropdown",
        column: {
          ...column,
          filterDropdownProps: {
            ...column.filterDropdownProps,
            onOpenChange: (open) => {
              column.filterDropdownProps?.onOpenChange?.(open);
              opens.push(open);
            },
          },
        },
        columnKey: column.key,
        filterState,
        filterOnClose,
        filterMultiple: column.filterMultiple ?? true,
        filterMode: column.filterMode,
        filterSearch: column.filterSearch,
        triggerFilter(next) {
          changes.push(next.filteredKeys);
          filterState = next;
          dirty = true;
        },
        locale,
      });
      for (const effect of effects) effect();
      if (!dirty) return;
    }
    throw Error("oracle did not settle");
  }
  render();
  const dropdown = () => nodes(tree, "Dropdown")[0];
  const content = () => dropdown().props.popupRender();
  return {
    changes,
    opens,
    nodes: (type) => nodes(content(), type),
    render,
    snapshot() {
      const props = dropdown().props,
        reset = nodes(content(), "Button").find((button) => button.props.type === "link");
      const dp = encode(props);
      delete dp.children;
      return {
        dropdownProps: dp,
        trigger: encode(props.children),
        content: encode(content()),
        ...(reset ? { resetDisabled: reset.props.disabled } : {}),
      };
    },
    act(fn) {
      fn({
        dropdown: dropdown().props,
        content: content(),
        nodes: (type) => nodes(content(), type),
      });
      render();
    },
  };
}
const locale = {
  filterReset: "Reset",
  filterConfirm: "Confirm",
  filterEmptyText: "No filters",
  filterCheckAll: "All",
  filterSearchPlaceholder: "Find",
};
const filters = [
  { value: "a", text: "Alpha" },
  { value: "b", text: "Beta" },
];
function spec(column, extra = {}) {
  return {
    rows: [{ key: "a", record: { name: "Alpha" } }],
    columns: [column],
    pagination: false,
    locale,
    ...extra,
  };
}
function dropdown(state, input) {
  const plan = table.filterPresentation(state, input);
  assert.deepEqual(plan, table.plan(state, input).filterDropdowns);
  return plan[0];
}
function same(plan, oracle) {
  const expected = oracle.snapshot();
  for (const key of Object.keys(expected)) assert.deepEqual(plan[key], expected[key], key);
}
function find(value, type) {
  if (Array.isArray(value)) return value.flatMap((item) => find(item, type));
  if (!value || typeof value !== "object") return [];
  return [...(value.type === type ? [value] : []), ...find(value.children, type)];
}

test("FilterDropdown original menu VNodes, raw custom search, inert menu/empty, and single choice", () => {
  const seen = [],
    column = {
      key: "name",
      filters,
      filterMultiple: false,
      filterSearch: (input, item) => {
        seen.push([input, item]);
        return item.value === "a";
      },
    },
    input = spec(column, { direction: "rtl" }),
    oracle = original(column, { direction: "rtl", locale });
  let state = table.initial(input);
  same(dropdown(state, input), oracle);
  state = table.transition(
    state,
    [
      { type: "filterOpen", key: "name", open: true },
      { type: "filterSearch", key: "name", search: "  AL  " },
    ],
    input,
  ).state;
  oracle.act(({ dropdown }) => dropdown.onOpenChange(true, { source: "trigger" }));
  oracle.act(({ nodes }) => nodes("Input")[0].props.onChange({ target: { value: "  AL  " } }));
  const plan = dropdown(state, input);
  same(plan, oracle);
  assert.equal(plan.content.type, "div");
  assert.equal(plan.content.props.role, "presentation");
  assert.equal(find(plan.content, "Menu")[0].props.items[0].label.children[0].type, "Radio");
  assert.equal(plan.menuTemplate.type, "Menu");
  assert.equal(plan.menuTemplate.props.items.length, 2);
  assert.equal(plan.emptyTemplate.type, "Empty");
  assert.ok(seen.length > 0);
  assert.ok(seen.every(([value]) => value === "  AL  "));
  assert.strictEqual(seen[0][1], filters[0]);
  state = table.transition(
    state,
    { type: "filterSearch", key: "name", search: "none" },
    { ...input, columns: [{ ...column, filterSearch: true }] },
  ).state;
  const empty = dropdown(state, { ...input, columns: [{ ...column, filterSearch: true }] });
  assert.equal(find(empty.content, "Menu").length, 0);
  assert.equal(find(empty.content, "Empty").length, 1);
});

test("FilterDropdown original tree raw search, checkable shape, single/multiple handlers", () => {
  for (const multiple of [false, true]) {
    const seen = [],
      column = {
        key: "name",
        filters: [{ value: "p", text: "Parent", children: filters }],
        filterMode: "tree",
        filterMultiple: multiple,
        filterSearch: (value, item) => {
          seen.push([value, item]);
          return item.value === "a";
        },
      },
      input = spec(column),
      oracle = original(column, { locale });
    let state = table.initial(input);
    state = table.transition(
      state,
      [
        { type: "filterOpen", key: "name", open: true },
        { type: "filterSearch", key: "name", search: "  AL  " },
      ],
      input,
    ).state;
    oracle.act(({ dropdown }) => dropdown.onOpenChange(true, { source: "trigger" }));
    oracle.act(({ nodes }) => nodes("Input")[0].props.onChange({ target: { value: "  AL  " } }));
    const tree = oracle.nodes("Tree")[0],
      expected = [];
    const walk = (items) =>
      items.forEach((item) => {
        if (tree.props.filterTreeNode(item)) expected.push(item.key);
        if (item.children) walk(item.children);
      });
    walk(tree.props.treeData);
    const plan = dropdown(state, input);
    same(plan, oracle);
    assert.deepEqual(plan.treeFilterKeys, expected);
    assert.deepEqual(plan.treeFilterKeys, ["a"]);
    assert.equal(plan.menuTemplate, undefined);
    assert.equal(find(plan.content, "Tree")[0].props.checkStrictly, !multiple);
    assert.ok(seen.every(([value]) => value === "  AL  "));
    assert.equal(seen[0][1].text, "Parent");
    assert.equal(seen[0][1].value, "p");
    assert.deepEqual(seen[1][1].children, []);
    const checkedKeys = tree.props.checkStrictly
      ? { checked: ["a", "b"], halfChecked: ["p"] }
      : ["a", "b"];
    state = table.transition(
      state,
      { type: "filterTreeCheck", key: "name", keys: checkedKeys, nodeKey: "b", checked: true },
      input,
    ).state;
    oracle.act(({ nodes }) =>
      nodes("Tree")[0].props.onCheck(checkedKeys, { node: { key: "b" }, checked: true }),
    );
    same(dropdown(state, input), oracle);
    assert.deepEqual(dropdown(state, input).selectedKeys, multiple ? ["a", "b"] : ["b"]);
  }
});

test("FilterDropdown original reset/confirm/close defaults, controlled visibility, nil and empty filters", () => {
  for (const filterOnClose of [false, true]) {
    const column = {
        key: "name",
        filters,
        defaultFilteredValue: ["a"],
        filterResetToDefaultFilteredValue: true,
        filterOnClose,
      },
      input = spec(column),
      oracle = original(column, { locale, filterOnClose });
    let state = table.initial(input);
    for (const [action, act] of [
      [
        { type: "filterOpen", key: "name", open: true },
        ({ dropdown }) => dropdown.onOpenChange(true, { source: "trigger" }),
      ],
      [
        { type: "filterKeys", key: "name", keys: ["b"] },
        ({ nodes }) => nodes("Menu")[0].props.onSelect({ selectedKeys: ["b"] }),
      ],
      [
        { type: "filterOpen", key: "name", open: false },
        ({ dropdown }) => dropdown.onOpenChange(false, { source: "trigger" }),
      ],
      [{ type: "filterReset", key: "name" }, ({ nodes }) => nodes("Button")[0].props.onClick()],
      [{ type: "filterConfirm", key: "name" }, ({ nodes }) => nodes("Button")[1].props.onClick()],
    ]) {
      const result = table.transition(state, action, input);
      state = result.state;
      oracle.act(act);
      same(dropdown(state, input), oracle);
      assert.deepEqual(result.plan.filters.name, oracle.changes.at(-1) ?? ["a"]);
    }
    assert.equal(dropdown(state, input).resetDisabled, true);
  }
  assert.equal(
    table.plan(
      table.initial(spec({ key: "name", filters: null })),
      spec({ key: "name", filters: null }),
    ).filterDropdowns.length,
    0,
  );
  const empty = spec({ key: "name", filters: [] });
  const plan = dropdown(table.initial(empty), empty);
  assert.equal(plan.emptyTemplate.type, "Empty");
  assert.equal(plan.menuTemplate.props.items.length, 0);
  assert.equal(find(plan.content, "Empty").length, 1);
});

test("FilterDropdown explicit rich marker, factory parameters and falsey icon result keep native presence", () => {
  const args = [],
    iconArgs = [],
    column = {
      key: "name",
      filtered: true,
      filterDropdown: (props) => {
        args.push(props);
        return { type: "AntgoFilterContent", props: {} };
      },
      filterIcon: (filtered) => {
        iconArgs.push(filtered);
        return 0;
      },
      filterDropdownProps: {
        open: true,
        trigger: ["hover"],
        placement: "topLeft",
        rootClassName: "custom",
      },
    },
    input = spec(column),
    state = table.initial(input),
    plan = dropdown(state, input);
  assert.equal(plan.custom, true);
  assert.equal(plan.filtered, true);
  assert.equal(plan.trigger.children, 0);
  assert.equal(plan.dropdownProps.open, true);
  assert.equal(plan.dropdownProps.placement, "topLeft");
  assert.deepEqual(plan.dropdownProps.trigger, ["hover"]);
  assert.equal(plan.content.children.type, "OverrideProvider");
  assert.equal(plan.content.children.children.type, "AntgoFilterContent");
  assert.deepEqual(plan.customProps, {
    prefixCls: "ant-dropdown-custom",
    selectedKeys: [],
    visible: true,
  });
  assert.equal(args[0].filters, undefined);
  assert.equal(typeof args[0].setSelectedKeys, "function");
  assert.equal(typeof args[0].clearFilters, "function");
  assert.ok(iconArgs.every((value) => value === true));
  const closed = table.transition(state, { type: "filterClose", key: "name" }, input).plan
    .filterDropdowns[0];
  assert.equal(closed.open, true);
  const staticInput = spec({
    key: "name",
    filterDropdown: { type: "AntgoFilterContent", props: {} },
    filterIcon: { type: "AntgoFilterIcon", props: {} },
  });
  const staticPlan = dropdown(table.initial(staticInput), staticInput);
  assert.equal(staticPlan.trigger.children.type, "AntgoFilterIcon");
  assert.throws(
    () =>
      table.plan(
        table.initial(
          spec({ key: "name", filters: [], filterIcon: { type: "UnknownComponent", props: {} } }),
        ),
        spec({ key: "name", filters: [], filterIcon: { type: "UnknownComponent", props: {} } }),
      ),
    /unknown filter VNode/,
  );
});

test("custom filter selected numeric keys keep the original callback values", () => {
  let nativeProps, originalProps;
  const column = {
      key: "name",
      filterDropdown: (props) => {
        nativeProps = props;
        return { type: "AntgoFilterContent", props: {} };
      },
    },
    input = spec(column),
    initial = table.initial(input);
  const oracle = original(
    {
      ...column,
      filterDropdown: (props) => {
        originalProps = props;
        return realReact.createElement("AntgoFilterContent");
      },
    },
    { locale },
  );
  const result = table.transition(
    initial,
    { type: "filterKeys", key: "name", keys: [0, 3] },
    input,
  );
  oracle.act(() => originalProps.setSelectedKeys([0, 3]));
  assert.deepEqual(
    result.plan.filterDropdowns[0].customProps.selectedKeys,
    originalProps.selectedKeys,
  );
  assert.deepEqual(nativeProps.selectedKeys, [0, 3]);
  const confirmed = table.transition(
    result.state,
    { type: "filterConfirm", key: "name", closeDropdown: false },
    input,
  );
  oracle.act(() => originalProps.confirm({ closeDropdown: false }));
  assert.deepEqual(confirmed.plan.filters.name, oracle.changes.at(-1));
  assert.deepEqual(confirmed.plan.filters.name, [0, 3]);
  const reset = table.transition(
    confirmed.state,
    { type: "filterReset", key: "name", confirm: true, closeDropdown: true },
    input,
  );
  oracle.act(() => originalProps.clearFilters({ confirm: true, closeDropdown: true }));
  assert.deepEqual(reset.plan.filters.name, oracle.changes.at(-1));
  assert.deepEqual(reset.plan.filterDropdowns[0].selectedKeys, originalProps.selectedKeys);
  assert.equal(reset.plan.filterDropdowns[0].open, false);
  const controlled = spec({ ...column, filteredValue: [false, 0] });
  const controlledOracle = original(
    {
      ...column,
      filteredValue: [false, 0],
      filterDropdown: (props) => {
        originalProps = props;
        return realReact.createElement("AntgoFilterContent");
      },
    },
    { locale },
  );
  assert.deepEqual(
    dropdown(table.initial(controlled), controlled).customProps.selectedKeys,
    originalProps.selectedKeys,
  );
  assert.deepEqual(originalProps.selectedKeys, [false, 0]);
  assert.ok(controlledOracle);
});

test("custom clear with confirm keeps the panel open and synchronizes its draft to the applied empty filter", () => {
  let originalProps;
  const column = {
      key: "name",
      defaultFilteredValue: ["a"],
      filterResetToDefaultFilteredValue: true,
      filterDropdown: () => ({ type: "AntgoFilterContent", props: {} }),
    },
    input = spec(column),
    oracle = original(
      {
        ...column,
        filterDropdown: (props) => {
          originalProps = props;
          return realReact.createElement("AntgoFilterContent");
        },
      },
      { locale },
    );
  let state = table.initial(input);
  for (const [action, act] of [
    [
      { type: "filterOpen", key: "name", open: true },
      ({ dropdown }) => dropdown.onOpenChange(true, { source: "trigger" }),
    ],
    [{ type: "filterKeys", key: "name", keys: ["b"] }, () => originalProps.setSelectedKeys(["b"])],
    [
      { type: "filterConfirm", key: "name", closeDropdown: false },
      () => originalProps.confirm({ closeDropdown: false }),
    ],
    [
      { type: "filterReset", key: "name", confirm: true },
      () => originalProps.clearFilters({ confirm: true }),
    ],
  ]) {
    state = table.transition(state, action, input).state;
    oracle.act(act);
    assert.deepEqual(dropdown(state, input).customProps.selectedKeys, originalProps.selectedKeys);
  }
  assert.equal(dropdown(state, input).open, true);
  assert.deepEqual(oracle.changes.at(-1), null);
  assert.deepEqual(dropdown(state, input).selectedKeys, []);
});

test("FilterDropdown open callback runs in the original chain before filter change", () => {
  const nativeCalls = [],
    originalCalls = [];
  const column = {
      key: "name",
      filters,
      filterDropdownProps: { onOpenChange: (open) => nativeCalls.push(open) },
    },
    input = spec(column),
    oracle = original(
      { ...column, filterDropdownProps: { onOpenChange: (open) => originalCalls.push(open) } },
      { locale },
    );
  let state = table.initial(input);
  for (const [action, invoke] of [
    [
      { type: "filterOpen", key: "name", open: true },
      ({ dropdown }) => dropdown.onOpenChange(true, { source: "trigger" }),
    ],
    [
      { type: "filterKeys", key: "name", keys: ["b"] },
      ({ nodes }) => nodes("Menu")[0].props.onSelect({ selectedKeys: ["b"] }),
    ],
    [{ type: "filterConfirm", key: "name" }, ({ nodes }) => nodes("Button")[1].props.onClick()],
  ]) {
    const result = table.transition(state, action, input);
    state = result.state;
    oracle.act(invoke);
    assert.deepEqual(nativeCalls, originalCalls);
    assert.deepEqual(
      result.events.filter((event) => event.type === "filterOpen").map((event) => event.open),
      action.type === "filterKeys" ? [] : [action.type === "filterOpen"],
    );
    if (action.type === "filterConfirm")
      assert.ok(
        result.events.findIndex((event) => event.type === "filterOpen") <
          result.events.findIndex((event) => event.type === "change"),
      );
  }
  const plain = spec({ key: "name", filters });
  assert.equal(
    table
      .transition(table.initial(plain), { type: "filterOpen", key: "name", open: true }, plain)
      .events.some((event) => event.type === "filterOpen"),
    false,
  );
});

test("hidden Header does not mount filter factories or slots while original filtering remains active", () => {
  const calls = [];
  const column = {
    key: "name",
    dataIndex: "name",
    filters,
    defaultFilteredValue: ["a"],
    onFilter: (value, row) => row.record.name === (value === "a" ? "Alpha" : "Beta"),
    filterDropdown: () => {
      calls.push("panel");
      return "Panel";
    },
    filterIcon: () => {
      calls.push("icon");
      return "Icon";
    },
  };
  const input = {
    ...spec(column),
    showHeader: false,
    rows: [
      { key: "a", record: { name: "Alpha" } },
      { key: "b", record: { name: "Beta" } },
    ],
  };
  const originalColumn = {
    ...column,
    onFilter: (value, row) => row.name === (value === "a" ? "Alpha" : "Beta"),
  };
  const html = require("react-dom/server").renderToString(
    realReact.createElement(require("antd").Table, {
      columns: [originalColumn],
      dataSource: input.rows.map((row) => ({ key: row.key, ...row.record })),
      pagination: false,
      showHeader: false,
    }),
  );
  assert.deepEqual(calls, []);
  assert.doesNotMatch(html, /<thead/);
  assert.match(html, />Alpha<\/td>/);
  assert.doesNotMatch(html, />Beta<\/td>/);
  const state = table.initial(input),
    plan = table.plan(state, input);
  assert.deepEqual(calls, []);
  assert.deepEqual(plan.filterDropdowns, []);
  assert.deepEqual(plan.filters.name, ["a"]);
  assert.deepEqual(
    plan.filteredRows.map((row) => row.key),
    ["a"],
  );
  assert.ok(!Object.keys(state.memory).some((key) => key.startsWith("dropdown:")));
  assert.deepEqual(
    table.transition(state, { type: "sync" }, input).plan.filteredRows,
    plan.filteredRows,
  );
  assert.deepEqual(calls, []);
  const shown = { ...input, showHeader: true };
  const visibleState = table.initial(shown);
  assert.ok(calls.includes("panel"));
  assert.ok(calls.includes("icon"));
  assert.equal(table.plan(visibleState, shown).filterDropdowns.length, 1);
  assert.throws(() => table.readState(visibleState, input), /stale or incomplete state slots/);
});
