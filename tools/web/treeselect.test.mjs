import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire, Module } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { build } from "esbuild";

const require = createRequire(import.meta.url),
  root = path.resolve(import.meta.dirname, "../.."),
  rc = path.dirname(require.resolve("@rc-component/tree-select/package.json")),
  util = path.dirname(require.resolve("@rc-component/util/package.json"));
const bundle = await build({
  stdin: {
    contents:
      'export * from "./components/treeselect/native_gen.mjs";export {readComputed} from "./internal/browser/shared/computed.ts";',
    resolveDir: root,
  },
  bundle: true,
  write: false,
  platform: "node",
  format: "esm",
  nodePaths: [path.join(root, "tools/web/node_modules")],
  metafile: true,
});
const native = await import(
  `data:text/javascript;base64,${Buffer.from(`${bundle.outputFiles[0].text}\n//# sourceURL=treeselect-test-native.mjs`).toString("base64")}`
);
const nodes = (node, type, out = []) => {
  if (Array.isArray(node)) for (const value of node) nodes(value, type, out);
  else if (node && typeof node === "object") {
    if (node.type === type) out.push(node);
    nodes(node.props?.children, type, out);
  }
  return out;
};
function normalized(value) {
  if (
    value &&
    typeof value === "object" &&
    (value.__treeselectNode || require("react").isValidElement(value))
  )
    return {
      type: typeof value.type === "string" ? value.type : "tree-node",
      key: value.key,
      props: normalized(value.props),
    };
  if (Array.isArray(value)) return value.map(normalized);
  if (value && typeof value === "object") {
    const out = {};
    for (const key of Object.getOwnPropertyNames(value)) {
      if (
        key === "__treeselectNode" ||
        (key === "props" && !Object.getOwnPropertyDescriptor(value, key).enumerable)
      )
        continue;
      const item = value[key];
      out[key] = key === "type" && typeof item !== "string" ? "tree-node" : normalized(item);
    }
    return out;
  }
  return value;
}
function oracle(initial) {
  let spec = initial,
    scope,
    cursor = 0,
    pending = [],
    dirty = false,
    view;
  const scopes = new Map(),
    cache = new Map(),
    events = [];
  const slot = (fn) => {
    const key = cursor++;
    if (!scope.has(key)) scope.set(key, fn());
    return scope.get(key);
  };
  const effect = (fn, deps, layout = false) => {
    const state = slot(() => ({}));
    if (
      !state.deps ||
      !deps ||
      state.deps.length !== deps.length ||
      deps.some((value, index) => !Object.is(value, state.deps[index]))
    ) {
      state.deps = deps;
      pending.push({ fn, state, layout });
    }
  };
  let contextID = 0;
  const React = {
    createElement: require("react").createElement,
    createContext: () => ({ Provider: `provider-${contextID++}` }),
    useContext: (context) => context.value,
    forwardRef: (fn) => fn,
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useRef: (value) => slot(() => ({ current: value })),
    useState(initial) {
      const state = slot(() => ({ value: typeof initial === "function" ? initial() : initial }));
      return [
        state.value,
        (value) => {
          const next = typeof value === "function" ? value(state.value) : value;
          if (!Object.is(next, state.value)) {
            state.value = next;
            dirty = true;
          }
        },
      ];
    },
    useEffect: (fn, deps) => effect(fn, deps),
    useLayoutEffect: (fn, deps) => effect(fn, deps, true),
    useImperativeHandle: (ref, fn) => {
      ref.current = fn();
    },
  };
  const unstable = { Provider: "unstable" },
    tree = {
      __esModule: true,
      default: "actual-tree",
      UnstableContext: unstable,
      convertDataToEntities: require("@rc-component/tree/lib/utils/treeUtil").convertDataToEntities,
      conductCheck: require("@rc-component/tree/lib/utils/conductUtil").conductCheck,
    };
  let baseProps;
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const module = new Module(file),
      local = createRequire(file);
    cache.set(file, module);
    module.require = (name) => {
      if (name === "react") return React;
      if (name === "@rc-component/tree") return tree;
      if (name === "@rc-component/select")
        return { BaseSelect: "base-select", useBaseProps: () => baseProps };
      if (name === "@rc-component/util")
        return {
          useControlledState: load(path.join(util, "lib/hooks/useControlledState.js")).default,
          useMemo: load(path.join(util, "lib/hooks/useMemo.js")).default,
          useEvent: (fn) => fn,
          useId: (id) => id,
          warning: () => {},
          KeyCode: require("@rc-component/util/lib/KeyCode").default,
        };
      const resolved = local.resolve(name);
      if (
        resolved.startsWith(path.join(rc, "lib")) ||
        resolved.startsWith(path.join(util, "lib/hooks"))
      )
        return load(resolved);
      return local(name);
    };
    module._compile(readFileSync(file, "utf8"), file);
    return module.exports;
  }
  const get = (name) => load(path.join(rc, "lib", `${name}.js`)).default,
    Root = get("TreeSelect"),
    List = get("OptionList"),
    TreeContext = get("TreeSelectContext"),
    Legacy = get("LegacyContext");
  function render(name, fn, props, ref) {
    scope = scopes.get(name) || new Map();
    scopes.set(name, scope);
    cursor = 0;
    return fn(props, ref);
  }
  function flush() {
    for (let pass = 0; pass < 30; pass++) {
      dirty = false;
      pending = [];
      const props = { ...spec };
      for (const [name, type] of [
        ["onChange", "change"],
        ["onSelect", "select"],
        ["onDeselect", "deselect"],
        ["onSearch", "search"],
        ["onPopupVisibleChange", "open"],
        ["onTreeExpand", "treeExpand"],
        ["onTreeLoad", "treeLoad"],
        ["onPopupScroll", "popupScroll"],
        ["loadData", "loadData"],
      ])
        props[name] = spec.callbacks?.[type] ? (...args) => events.push({ type, args }) : undefined;
      const root = render("root", Root, props, {});
      assert.equal(root.type, TreeContext.Provider);
      const legacy = nodes(root, Legacy.Provider)[0];
      assert.ok(legacy);
      TreeContext.value = root.props.value;
      Legacy.value = legacy.props.value;
      const base = nodes(root, "base-select")[0].props;
      assert.equal(base.OptionList, List);
      baseProps = {
        ...base,
        multiple: base.mode === "multiple",
        open: spec.open,
        toggleOpen: (open) => events.push({ type: "toggleOpen", open }),
      };
      const ref = { current: null };
      const list = spec.optionListMounted === false ? null : render("list", List, {}, ref);
      const actual = nodes(list, "actual-tree");
      assert.ok(actual.length <= 1);
      const unstableNode = nodes(list, unstable.Provider)[0];
      if (actual.length) {
        assert.equal(list.type, "div");
        assert.ok(unstableNode);
        assert.equal(actual[0].props.checkStrictly, true);
      }
      view = {
        base,
        list,
        tree: actual[0]?.props || null,
        disabled: unstableNode?.props.value.nodeDisabled,
        ref,
        treeContext: TreeContext.value,
        legacy: Legacy.value,
      };
      if (view.tree) {
        view.tree.ref.current = {
          onKeyDown: (event) => events.push({ type: "forwardTreeKeyDown", which: event.which }),
          scrollTo: (config) => events.push({ type: "scrollTo", config }),
        };
      }
      for (const item of pending.sort((a, b) => Number(b.layout) - Number(a.layout))) {
        item.state.cleanup?.();
        item.state.cleanup = item.fn();
      }
      if (!dirty) return;
    }
    throw Error("oracle effects did not settle");
  }
  flush();
  return {
    get view() {
      return view;
    },
    get events() {
      return events;
    },
    update(next) {
      spec = next;
      events.length = 0;
      flush();
    },
    run(action) {
      events.length = 0;
      let result;
      const flags = { preventDefault: false, stopPropagation: false },
        event = {
          which: action.which,
          preventDefault() {
            flags.preventDefault = true;
          },
          stopPropagation() {
            flags.stopPropagation = true;
          },
        };
      switch (action.type) {
        case "sync":
          break;
        case "search":
          view.base.onSearch(action.text, { source: action.source });
          break;
        case "clear":
          view.base.onDisplayValuesChange([], { type: "clear", values: view.base.displayValues });
          break;
        case "remove": {
          const item = view.base.displayValues.find(
            (item) => Object.is(item.value, action.value) || item.value === action.value,
          );
          view.base.onDisplayValuesChange(
            view.base.displayValues.filter((value) => value !== item),
            { type: "remove", values: [item] },
          );
          break;
        }
        case "popupVisible":
          view.base.onPopupVisibleChange(action.open);
          break;
        case "keyDown":
          view.ref.current.onKeyDown(event);
          break;
        case "keyUp":
          view.ref.current.onKeyUp(event);
          break;
        case "listMouseDown":
          view.list.props.onMouseDown(event);
          break;
        case "nodeDisabled":
          result = !!view.disabled(action.node);
          break;
        case "treeActive":
          view.tree.onActiveChange(action.key);
          break;
        case "treeSelect":
        case "treeCheck":
          view.tree[action.type === "treeSelect" ? "onSelect" : "onCheck"](
            action.keys,
            action.info,
          );
          break;
        case "treeExpand":
          view.tree.onExpand(action.keys, action.info);
          break;
        case "treeLoad":
          view.tree.onLoad(action.keys, action.info);
          break;
        case "treeScroll":
          view.tree.onScroll?.(action.event);
          break;
        default:
          throw Error("oracle action");
      }
      flush();
      return { effects: normalized(events), nodeDisabled: result, ...flags };
    },
  };
}
const data = [
  {
    value: "a",
    title: "Alpha",
    children: [
      { value: "a1", title: "One" },
      { value: "a2", title: "Two", disabled: true },
    ],
  },
  {
    value: "b",
    title: "Beta",
    children: [
      { value: "b1", title: "Three" },
      { value: "b2", title: "Four", disableCheckbox: true },
    ],
  },
];
const callbacks = {
  change: true,
  select: true,
  deselect: true,
  search: true,
  open: true,
  treeExpand: true,
  treeLoad: true,
  loadData: true,
};
function compare(actual, view) {
  const live = nodes(view.list, "span").find((node) => node.props["aria-live"] === "assertive");
  assert.deepEqual(
    actual.ariaLive,
    live ? { style: live.props.style, content: live.props.children } : null,
  );
  assert.deepEqual(native.readComputed(actual.encodedAriaLive), actual.ariaLive);
  for (const key of [
    "displayValues",
    "mode",
    "searchValue",
    "showSearch",
    "autoClearSearchValue",
    "popupMatchSelectWidth",
    "popupStyle",
    "notFoundContent",
    "emptyOptions",
    "maxCount",
  ])
    assert.deepEqual(normalized(actual.baseSelect[key]), normalized(view.base[key]), key);
  assert.deepEqual(
    native.readComputed(JSON.parse(JSON.stringify(actual.encodedBaseSelect))),
    actual.baseSelect,
  );
  if (view.tree) {
    assert.ok(actual.tree);
    const props = Object.fromEntries(
      Object.entries(view.tree).filter(
        ([key, value]) => key !== "ref" && typeof value !== "function",
      ),
    );
    assert.deepEqual(normalized(actual.tree.props), normalized(props), "actual Tree.props");
    assert.equal(actual.tree.loadDataEnabled, typeof view.tree.loadData === "function");
    const matches = [];
    const walk = (nodes) => {
      for (const node of nodes) {
        if (view.tree.filterTreeNode(node)) matches.push(node[view.tree.fieldNames.value]);
        const children = node[view.tree.fieldNames.children];
        if (children) walk(children);
      }
    };
    walk(view.tree.treeData);
    assert.deepEqual(actual.tree.filterMatches, matches);
  } else assert.equal(actual.tree, null);
  assert.deepEqual(actual.checkedKeys, view.legacy.checkedKeys);
  assert.deepEqual(actual.halfCheckedKeys, view.legacy.halfCheckedKeys);
}
function sequence(spec, actions) {
  const original = oracle(spec);
  let state = native.initial(spec);
  compare(native.presentation(state, spec), original.view);
  let pending = normalized(original.events);
  for (const action of actions) {
    const expected = original.run(action),
      result = native.transition(state, action, spec);
    state = result.state;
    assert.deepEqual(
      normalized(result.effects),
      [...pending, ...expected.effects],
      JSON.stringify(action),
    );
    pending = [];
    assert.equal(result.nodeDisabled, expected.nodeDisabled);
    assert.equal(result.preventDefault, expected.preventDefault);
    compare(result.presentation, original.view);
  }
  return { state, original };
}
test("single Root and actual OptionList Tree props retain callbacks, keyboard delegation and clear undefined", () => {
  const spec = {
    id: "single",
    treeData: data,
    open: true,
    showSearch: true,
    callbacks,
    defaultValue: "a1",
  };
  const result = sequence(spec, [
    { type: "keyDown", which: 40 },
    { type: "treeActive", key: "b1" },
    { type: "keyDown", which: 13 },
    { type: "clear" },
    { type: "popupVisible", open: false },
  ]);
  assert.deepEqual(native.readState(JSON.parse(JSON.stringify(result.state)), spec), result.state);
});

test("treeScroll calls the original Tree onScroll with unchanged popupScroll callback data", () => {
  const event = { type: "scroll", scrollTop: -0, scrollLeft: 18, detail: undefined };
  const spec = {
    id: "popup-scroll",
    treeData: data,
    open: true,
    callbacks: { popupScroll: true },
  };
  const original = oracle(spec);
  const expected = original.run({ type: "treeScroll", event });
  const result = native.transition(native.initial(spec), { type: "treeScroll", event }, spec);
  assert.deepEqual(normalized(result.effects), expected.effects);
  assert.equal(result.effects.length, 1);
  assert.equal(result.effects[0].type, "popupScroll");
  assert.equal(result.effects[0].args[0], event);
  assert.deepEqual(native.readComputed(result.encodedEffects[0]).args[0], event);
  compare(result.presentation, original.view);
});
test("checkable strategies, strict half values, select/deselect and original legacy getters", () => {
  for (const showCheckedStrategy of ["SHOW_ALL", "SHOW_PARENT", "SHOW_CHILD"])
    sequence(
      {
        id: "checks",
        treeData: data,
        open: true,
        showSearch: true,
        treeCheckable: true,
        callbacks,
        showCheckedStrategy,
        defaultValue: ["missing"],
      },
      [
        { type: "treeCheck", keys: [], info: { node: { key: "a", value: "a" }, checked: true } },
        { type: "remove", value: showCheckedStrategy === "SHOW_CHILD" ? "a1" : "a" },
        { type: "clear" },
      ],
    );
  sequence(
    {
      id: "strict",
      treeData: data,
      open: true,
      treeCheckStrictly: true,
      callbacks,
      defaultValue: [
        { value: "a", halfChecked: true },
        { value: "b1", label: "Cached" },
      ],
    },
    [{ type: "treeCheck", keys: [], info: { node: { key: "a1", value: "a1" } } }],
  );
});
test("search filters and original highlight/load gates retain distinct semantics and mapped keys", () => {
  const custom = { ...data[0], title: "Other" };
  sequence(
    {
      id: "search",
      treeData: [custom, data[1]],
      open: true,
      showSearch: { filterTreeNode: (_input, node) => node.value === "a" },
      callbacks,
    },
    [
      { type: "search", text: "b", source: "typing" },
      { type: "treeExpand", keys: ["a"] },
      { type: "search", text: "", source: "typing" },
    ],
  );
  sequence(
    {
      id: "fields",
      treeData: [{ code: 0, name: "Zero", nodes: [{ code: 1, name: "One" }] }],
      fieldNames: { value: "code", label: "name", children: "nodes" },
      open: true,
      showSearch: true,
      treeNodeFilterProp: "name",
      callbacks,
    },
    [
      { type: "search", text: "One" },
      { type: "keyDown", which: 13 },
    ],
  );
});
test("nodeDisabled is queried lazily with original Map cache and maxCount rules", () => {
  const spec = {
    id: "disabled",
    treeData: data,
    open: true,
    showSearch: true,
    treeCheckable: true,
    maxCount: 1,
    callbacks,
  };
  const result = sequence(spec, [
    { type: "nodeDisabled", node: data[0] },
    { type: "nodeDisabled", node: data[1] },
    { type: "treeCheck", keys: [], info: { node: { key: "a1", value: "a1" } } },
    { type: "nodeDisabled", node: data[1] },
  ]);
  assert.deepEqual(native.readState(JSON.parse(JSON.stringify(result.state)), spec), result.state);
});
test("simple mode, empty search, origin absence and lossless rich value transport", () => {
  const rich = new Array(4);
  rich[0] = { source: "go-label" };
  rich[2] = undefined;
  rich[3] = -0;
  const spec = {
    id: "rich",
    treeData: [{ id: 1, pId: 0, value: 1, title: rich }],
    treeDataSimpleMode: { rootPId: 0 },
    open: true,
    showSearch: true,
    notFoundContent: { source: "go-empty" },
    defaultValue: 1,
    callbacks,
  };
  const result = sequence(spec, [{ type: "search", text: "not-matched" }]);
  const view = native.presentation(result.state, spec);
  assert.equal(view.baseSelect.emptyOptions, false);
  assert.equal(view.empty, true);
  assert.deepEqual(native.readComputed(view.encodedDisplayValues[0]).label, rich);
  assert.deepEqual(native.readState(JSON.parse(JSON.stringify(result.state)), spec), result.state);
  const absent = { ...spec, optionListMounted: false };
  assert.equal(native.presentation(native.initial(absent), absent).tree, null);
  assert.ok(
    Object.keys(bundle.metafile.inputs).every(
      (file) => !/[\\/]node_modules[\\/](?:react|react-dom)[\\/]/.test(file),
    ),
  );
});
test("controlled update preserves closed tree memo, label cache and expanded/loaded property presence", () => {
  const spec = {
    id: "cache",
    treeData: data,
    open: true,
    showSearch: true,
    value: "a1",
    callbacks,
  };
  const { state, original } = sequence(spec, [{ type: "sync" }]);
  const closed = {
    ...spec,
    open: false,
    treeData: [{ value: "fresh", title: "Fresh" }],
    treeExpandedKeys: [],
    treeLoadedKeys: [],
  };
  original.update(closed);
  const retained = native.transition(state, { type: "sync" }, closed);
  compare(retained.presentation, original.view);
  assert.equal(retained.presentation.tree.props.treeData[0].value, "a");
  assert.equal(retained.presentation.baseSelect.displayValues[0].label, "a1");
  assert.ok(Object.hasOwn(retained.presentation.tree.props, "expandedKeys"));
  assert.ok(Object.hasOwn(retained.presentation.tree.props, "loadedKeys"));
  assert.equal(Object.hasOwn(retained.presentation.tree.props, "children"), false);
  const reopened = { ...closed, open: true };
  original.update(reopened);
  const updated = native.transition(retained.state, { type: "sync" }, reopened);
  compare(updated.presentation, original.view);
  assert.equal(updated.presentation.tree.props.treeData[0].value, "fresh");
});
test("SSR nodeDisabled queries preserve mount commands and legacy callbacks remain independently lossless", () => {
  const spec = {
    id: "pending",
    treeData: data,
    open: true,
    showSearch: true,
    defaultValue: "a1",
    callbacks,
  };
  const state = native.initial(spec),
    before = native.presentation(state, spec);
  assert.deepEqual(before.pendingEffects, [{ type: "scrollTo", config: { key: "a1" } }]);
  const query = native.transition(state, { type: "nodeDisabled", node: data[0] }, spec);
  assert.deepEqual(query.effects, []);
  assert.deepEqual(query.presentation.pendingEffects, before.pendingEffects);
  const drained = native.transition(query.state, { type: "sync" }, spec);
  assert.deepEqual(drained.effects, before.pendingEffects);
  const selected = native.transition(
    drained.state,
    { type: "treeSelect", keys: ["b1"], info: { node: { key: "b1", value: "b1" } } },
    spec,
  );
  const raw = selected.effects.find((effect) => effect.type === "select").args[1];
  assert.equal(raw.props, raw);
  const change = selected.encodedEffects
    .map((value) => native.readComputed(value))
    .find((effect) => effect.type === "change");
  assert.equal(change.args[2].triggerNode.type, "tree-node");
  assert.equal(change.args[2].triggerNode.props.value, "b1");
  assert.ok(Array.isArray(change.args[2].allCheckedNodes));
  const invalid = structuredClone(state);
  invalid.memory["root/forged"] = { t: "u" };
  assert.throws(() => native.readState(invalid, spec), /treeselect:/);
});
test("original BaseSelect input content keeps omitted showSearch readonly in both modes", () => {
  const file = require.resolve("@rc-component/select/lib/SelectInput/Content/index.js"),
    local = createRequire(file);
  for (const multiple of [false, true])
    for (const showSearch of [undefined, false, true]) {
      const spec = {
        id: "readonly",
        treeData: data,
        open: true,
        multiple,
        ...(showSearch === undefined ? {} : { showSearch }),
      };
      const original = oracle(spec),
        module = new Module(file),
        React = { ...require("react"), forwardRef: (fn) => fn };
      module.require = (name) => {
        if (name === "react") return React;
        if (name === "./SingleContent") return "actual-single-content";
        if (name === "./MultipleContent") return "actual-multiple-content";
        if (name === "../context")
          return {
            useSelectInputContext: () => ({ multiple, onInputKeyDown: undefined, tabIndex: 0 }),
          };
        if (name === "../../hooks/useBaseProps") return () => original.view.base;
        return local(name);
      };
      module._compile(readFileSync(file, "utf8"), file);
      const element = module.exports.default({}, {});
      assert.equal(element.type, multiple ? "actual-multiple-content" : "actual-single-content");
      assert.equal(element.props.inputProps.readOnly, !showSearch);
      assert.equal(
        native.presentation(native.initial(spec), spec).baseSelect.showSearch,
        showSearch,
      );
    }
});
test("renderContext captures original internal value order and actual Tree prop presence for cold SSR", () => {
  const raw = [
    { value: "a", halfChecked: true, label: { source: "go-half" } },
    { value: "b1", label: "Full", extra: undefined },
  ];
  const spec = {
    id: "context",
    treeData: data,
    open: false,
    optionListMounted: false,
    treeCheckStrictly: true,
    defaultValue: raw,
    showSearch: true,
    searchValue: "Needle",
  };
  const p = native.presentation(native.initial(spec), spec),
    original = oracle(spec);
  compare(p, original.view);
  assert.deepEqual(p.renderContext, {
    value: raw,
    searchValue: "Needle",
    open: false,
    optionListMounted: false,
  });
  assert.equal(p.renderContext.value[0].halfChecked, true);
  assert.equal(Object.hasOwn(p.renderContext, "expanded"), false);
  assert.equal(Object.hasOwn(p.renderContext, "loaded"), false);
  const mounted = {
    ...spec,
    open: true,
    optionListMounted: true,
    searchValue: "",
    treeExpandedKeys: [],
    treeLoadedKeys: [],
  };
  const current = native.presentation(native.initial(mounted), mounted),
    nativeView = oracle(mounted);
  compare(current, nativeView.view);
  assert.deepEqual(current.renderContext.expanded, nativeView.view.tree.expandedKeys);
  assert.deepEqual(current.renderContext.loaded, nativeView.view.tree.loadedKeys);
  assert.equal(Object.hasOwn(current.renderContext, "expanded"), true);
  assert.equal(Object.hasOwn(current.renderContext, "loaded"), true);
  const empty = { id: "undefined-context", treeData: data, open: false, optionListMounted: false };
  const initial = native.presentation(native.initial(empty), empty);
  assert.equal(Object.hasOwn(initial.renderContext, "value"), true);
  assert.equal(initial.renderContext.value, undefined);
});
