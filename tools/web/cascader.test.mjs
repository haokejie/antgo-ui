import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire, Module } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { build } from "esbuild";

const require = createRequire(import.meta.url),
  root = path.resolve(import.meta.dirname, "../..");
const rc = path.dirname(require.resolve("@rc-component/cascader/package.json"));
const result = await build({
  stdin: {
    contents:
      'export * from "./components/cascader/native_gen.mjs"; export {readComputed} from "./internal/browser/shared/computed.ts";',
    resolveDir: root,
  },
  nodePaths: [path.join(root, "tools/web/node_modules")],
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
  metafile: true,
});
const native = await import(
  `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
);
function clean(value) {
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => key !== "__cascaderNode")
        .map(([key, value]) => [key, clean(value)]),
    );
  return value;
}
const nodes = (node, type, result = []) => {
  if (Array.isArray(node)) for (const value of node) nodes(value, type, result);
  else if (node && typeof node === "object") {
    if (node.type === type) result.push(node);
    nodes(node.props?.children, type, result);
  }
  return result;
};

// Execute the original CJS default render and wrapper search memo without the generator's AST.
function originalSearchProps(React) {
  const file = require.resolve("antd/lib/cascader/index.js"),
    text = readFileSync(file, "utf8");
  const start = text.indexOf("const highlightKeyword ="),
    end = text.indexOf("const Cascader =", start);
  const mergeStart = text.indexOf("const mergedShowSearch ="),
    mergeEnd = text.indexOf("}, [showSearch]);", mergeStart) + "}, [showSearch]);".length;
  assert.ok(start > 0 && end > start && mergeStart > end && mergeEnd > mergeStart);
  const module = new Module(file),
    local = createRequire(file);
  module.require = (name) => (name === "react" ? React : local(name));
  module._compile(
    `const React=require('react');const _is=require('../_util/is');const _toConsumableArray2={default:require('@babel/runtime/helpers/toConsumableArray').default};\n${text.slice(start, end)}\nexports.merge=function(showSearch){${text.slice(mergeStart, mergeEnd)}return mergedShowSearch;};`,
    file,
  );
  return module.exports.merge;
}

/** Independent unmodified CJS component/hook execution, without the serialized math host. */
function oracle(initialSpec) {
  let current = initialSpec,
    scope,
    cursor = 0,
    pending = [],
    dirty = false,
    view;
  const scopes = new Map(),
    cache = new Map(),
    events = [];
  const depsEqual = (a, b) =>
    a !== undefined &&
    b !== undefined &&
    a.length === b.length &&
    a.every((value, index) => Object.is(value, b[index]));
  const slot = (initial) => {
    const key = cursor++;
    if (!scope.has(key)) scope.set(key, initial());
    return scope.get(key);
  };
  const effect = (fn, deps, layout) => {
    const state = slot(() => ({}));
    if (!depsEqual(state.deps, deps)) {
      state.deps = deps;
      pending.push({ state, fn, layout });
    }
  };
  const React = {
    createElement: reactElement,
    cloneElement: (node, props) => ({ ...node, props: { ...node.props, ...props } }),
    isValidElement: (value) =>
      !!value && typeof value === "object" && "type" in value && "props" in value,
    createContext: (value) => ({ value, Provider: "context" }),
    useContext: (context) => context.value,
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    forwardRef: (fn) => fn,
    memo: (fn) => fn,
    useRef: (initial) => slot(() => ({ current: initial })),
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
    useEffect: (fn, deps) => effect(fn, deps, false),
    useLayoutEffect: (fn, deps) => effect(fn, deps, true),
    useImperativeHandle: (ref, fn) => {
      ref.current = fn();
    },
  };
  function reactElement(type, props, ...children) {
    return { type, props: { ...props, children: children.length === 1 ? children[0] : children } };
  }
  const mergeSearch = originalSearchProps(React);
  const util = path.dirname(require.resolve("@rc-component/util/package.json"));
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const module = new Module(file),
      local = createRequire(file);
    cache.set(file, module);
    module.require = (name) => {
      if (name === "react") return React;
      if (name === "@rc-component/select")
        return { BaseSelect: "base-select", useBaseProps: () => ({}) };
      if (name === "@rc-component/util")
        return {
          isReactRenderable: require("@rc-component/util").isReactRenderable,
          useControlledState: load(path.join(util, "lib/hooks/useControlledState.js")).default,
          useMemo: load(path.join(util, "lib/hooks/useMemo.js")).default,
          useEvent: (fn) => fn,
          useId: (id) => id,
          warning: () => {},
          KeyCode: require("@rc-component/util/lib/KeyCode").default,
          pickAttrs: require("@rc-component/util/lib/pickAttrs").default,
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
  const get = (name) => load(path.join(rc, "lib", `${name}.js`)).default;
  const Cascader = get("Cascader"),
    Panel = get("Panel"),
    RawList = get("OptionList/List"),
    Column = get("OptionList/Column"),
    Checkbox = get("OptionList/Checkbox"),
    context = get("context");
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
      const props = {
        ...current,
        checkable: !!current.multiple,
        showSearch: mergeSearch(current.showSearch),
        onChange: current.callbacks?.change
          ? (value, options) =>
              events.push({
                type: "change",
                value: structuredClone(value),
                options: structuredClone(options),
              })
          : undefined,
        onSearch: current.callbacks?.search
          ? (text) => events.push({ type: "search", text })
          : undefined,
        onPopupVisibleChange: current.callbacks?.open
          ? (open) => events.push({ type: "open", open })
          : undefined,
        loadData: current.callbacks?.loadData
          ? (options) => events.push({ type: "loadData", options: structuredClone(options) })
          : undefined,
      };
      const rootNode = render("root", current.panel ? Panel : Cascader, props, {});
      assert.equal(rootNode.type, context.Provider);
      context.value = rootNode.props.value;
      const base = current.panel ? null : nodes(rootNode, "base-select")[0].props,
        keyboard = { current: null };
      const rawProps = current.panel
        ? nodes(rootNode, RawList)[0]?.props
        : {
            prefixCls: current.prefixCls || "rc-cascader",
            multiple: !!current.multiple,
            searchValue: base.searchValue,
            open: current.open,
            disabled: !!current.disabled,
            direction: current.direction,
            lockOptions: !!current.lockOptions,
            notFoundContent: current.notFoundContent,
            toggleOpen: (open) => events.push({ type: "toggleOpen", open }),
          };
      const list = rawProps ? render("list", RawList, rawProps, keyboard) : null;
      if (base) assert.equal(base.OptionList, get("OptionList/index"));
      if (list) assert.equal(list.type, "div");
      const columns = nodes(list, Column).map((node, index) => ({
        props: node.props,
        node: render(`column:${index}`, Column, node.props),
      }));
      for (const column of columns) {
        assert.equal(column.node.type, "ul");
        assert.equal(column.node.props.role, "menu");
        for (const row of column.node.props.children) {
          assert.equal(row.type, "li");
          assert.equal(row.props.role, "menuitemcheckbox");
        }
      }
      view = { root: rootNode, base, list, columns, keyboard, props: context.value, Checkbox };
      for (const item of pending.sort((a, b) => Number(b.layout) - Number(a.layout))) {
        item.state.cleanup?.();
        item.state.cleanup = item.fn();
      }
      if (!dirty) return;
    }
    throw Error("original CJS effects did not settle");
  }
  flush();
  return {
    get view() {
      return view;
    },
    run(action) {
      events.length = 0;
      const flags = { preventDefault: false, stopPropagation: false },
        event = {
          preventDefault() {
            flags.preventDefault = true;
          },
          stopPropagation() {
            flags.stopPropagation = true;
          },
        };
      if (action.type === "sync") {
      } else if (action.type === "search")
        view.base.onSearch(action.text, { source: action.source });
      else if (action.type === "clear") view.base.onDisplayValuesChange([], { type: "clear" });
      else if (action.type === "remove")
        view.base.onDisplayValuesChange([], {
          type: "remove",
          values: [{ valueCells: action.path }],
        });
      else if (action.type === "popupVisible") view.base.onPopupVisibleChange(action.open);
      else if (action.type === "keyDown" || action.type === "keyUp")
        view.keyboard.current[action.type === "keyDown" ? "onKeyDown" : "onKeyUp"]({
          ...event,
          which: action.which,
        });
      else if (action.type === "row") {
        const li = nodes(view.columns[action.column].node, "li")[action.index];
        if (action.event === "checkbox") nodes(li, Checkbox)[0].props.onClick(event);
        else
          li.props[
            {
              click: "onClick",
              hover: "onMouseEnter",
              doubleclick: "onDoubleClick",
              mousedown: "onMouseDown",
            }[action.event]
          ](event);
      } else throw Error("unsupported oracle action");
      flush();
      return { effects: structuredClone(events), ...flags };
    },
    update(spec) {
      current = spec;
      flush();
    },
  };
}
const options = [
  {
    value: "a",
    label: "Alpha",
    children: [
      { value: 1, label: "One" },
      { value: 2, label: "Two", disabled: true },
    ],
  },
  {
    value: "b",
    label: "Beta",
    children: [
      { value: "x", label: "X" },
      { value: "y", label: "Y", disableCheckbox: true },
    ],
  },
  { value: "lazy", label: "Lazy", isLeaf: false },
];
const callbacks = { change: true, search: true, open: true, loadData: true };
function compare(actual, original) {
  if (original.base) {
    const keys = [
      "displayValues",
      "mode",
      "searchValue",
      "showSearch",
      "autoClearSearchValue",
      "popupMatchSelectWidth",
      "popupStyle",
      "notFoundContent",
      "emptyOptions",
    ];
    for (const key of keys)
      assert.deepEqual(clean(actual.baseSelect[key]), clean(original.base[key]), key);
    assert.deepEqual(
      native.readComputed(JSON.parse(JSON.stringify(actual.encodedBaseSelect))),
      actual.baseSelect,
    );
    assert.deepEqual(
      actual.encodedDisplayValues.map((value) => native.readComputed(value)),
      actual.baseSelect.displayValues,
    );
    assert.deepEqual(actual.checkedValues, original.props.values);
    assert.deepEqual(actual.halfCheckedValues, original.props.halfValues);
  } else {
    assert.equal(actual.baseSelect, null);
    assert.deepEqual(actual.encodedBaseSelect, { kind: "null" });
    assert.deepEqual(actual.encodedDisplayValues, []);
  }
  assert.equal(actual.columns.length, original.columns.length);
  for (const [index, column] of original.columns.entries()) {
    const rendered = nodes(column.node, "li");
    assert.equal(actual.columns[index].rows.length, rendered.length);
    for (const [rowIndex, row] of rendered.entries()) {
      const projected = actual.columns[index].rows[rowIndex];
      assert.equal(projected.pathKey, row.props["data-path-key"]);
      assert.equal(projected.title, row.props.title);
      assert.equal(projected.checked, row.props["aria-checked"]);
      assert.equal(projected.className, row.props.className);
      const content = row.props.children.find(
        (child) => child?.props?.className === `${column.props.prefixCls}-menu-item-content`,
      );
      assert.equal(content.type, "div");
      assert.deepEqual(clean(projected.content), clean(content.props.children));
      const option = column.props.options[rowIndex];
      assert.deepEqual(clean(projected.option), clean(option));
      assert.deepEqual(
        clean(projected.label),
        clean(option.__cascader_fix_label__ ?? option[original.props.fieldNames.label]),
      );
      assert.equal(projected.value, option[original.props.fieldNames.value]);
      assert.ok(Array.isArray(projected.path));
      assert.equal(typeof projected.leaf, "boolean");
    }
  }
}
function sequence(spec, actions) {
  const original = oracle(spec);
  let state = native.initial(spec);
  compare(native.presentation(state, spec), original.view);
  for (const action of actions) {
    const expected = original.run(action),
      actual = native.transition(state, action, spec);
    state = actual.state;
    assert.deepEqual(actual.effects, expected.effects, JSON.stringify(action));
    assert.equal(actual.preventDefault, expected.preventDefault);
    assert.equal(actual.stopPropagation, expected.stopPropagation);
    compare(actual.presentation, original.view);
  }
  return { state, original };
}

test("original CJS single columns, hover/changeOnSelect, clear and controlled proposals preserve callback boundaries", () => {
  for (const changeOnSelect of [false, true])
    sequence(
      { id: "single", options, open: true, callbacks, expandTrigger: "hover", changeOnSelect },
      [
        { type: "row", column: 0, index: 0, event: "hover" },
        { type: "row", column: 1, index: 0, event: "click" },
        { type: "clear" },
        { type: "popupVisible", open: false },
      ],
    );
  const spec = { id: "controlled", options, open: true, callbacks, value: ["b", "x"] };
  const { state } = sequence(spec, [
    { type: "row", column: 0, index: 0, event: "click" },
    { type: "row", column: 1, index: 0, event: "click" },
    { type: "clear" },
  ]);
  assert.deepEqual(native.presentation(state, spec).rawValues, [["b", "x"]]);
});

test("original CJS multiple conduction, disabled checkbox, missing path removal and both strategies stay distinct", () => {
  for (const showCheckedStrategy of ["SHOW_PARENT", "SHOW_CHILD"]) {
    const spec = {
      id: "multiple",
      options,
      open: true,
      multiple: true,
      callbacks,
      showCheckedStrategy,
      defaultValue: [["missing"]],
    };
    const { state } = sequence(spec, [
      { type: "row", column: 0, index: 0, event: "checkbox" },
      { type: "remove", path: ["missing"] },
      { type: "row", column: 0, index: 1, event: "click" },
      { type: "row", column: 1, index: 1, event: "checkbox" },
      { type: "row", column: 1, index: 0, event: "checkbox" },
    ]);
    assert.ok(native.presentation(state, spec).checkedValues.length > 0);
    assert.deepEqual(native.readState(structuredClone(state), spec), state);
  }
});

test("original CJS keyboard/RTL and standalone Panel retain actual active columns and loading frontier", () => {
  for (const direction of ["ltr", "rtl"]) {
    const forward = direction === "rtl" ? 37 : 39;
    sequence({ id: "keyboard", options, open: true, callbacks, direction }, [
      { type: "keyDown", which: 40 },
      { type: "keyDown", which: forward },
      { type: "keyDown", which: 13 },
      { type: "keyDown", which: 27 },
    ]);
  }
  const panel = { id: "panel", panel: true, options, open: true, multiple: true, callbacks };
  const { state } = sequence(panel, [
    { type: "row", column: 0, index: 2, event: "click" },
    { type: "row", column: 0, index: 0, event: "checkbox" },
  ]);
  assert.equal(native.presentation(state, panel).baseSelect, null);
  assert.deepEqual(native.presentation(state, panel).loadingKeys, ["lazy"]);
  const invalid = structuredClone(state);
  invalid.memory["forged/not-a-source"] = { t: "u" };
  assert.throws(() => native.readState(invalid, panel), /cascader:/);
});

test("original CJS custom search filter/sort/limit and raw display presence keep typed paths", () => {
  const config = {
    limit: 1,
    matchInputWidth: false,
    autoClearSearchValue: false,
    filter: (text, path) =>
      path.some((option) => String(option.label).toLowerCase().includes(text)),
    sort: (a, b) => String(b.at(-1).label).localeCompare(String(a.at(-1).label)),
    render: (_text, path) => path.map((option) => option.label).join("|"),
  };
  const spec = {
    id: "search",
    options,
    open: true,
    multiple: true,
    callbacks,
    showSearch: config,
    defaultValue: [["unknown", 0]],
  };
  const { state } = sequence(spec, [
    { type: "search", text: "a", source: "typing" },
    { type: "row", column: 0, index: 0, event: "checkbox" },
    { type: "search", text: "a", source: "blur" },
  ]);
  assert.equal(native.presentation(state, spec).columns[0].rows.length, 1);
  const display = native.presentation(state, spec).baseSelect.displayValues;
  assert.ok(display.every((value) => Object.hasOwn(value, "disabled")));
  assert.deepEqual(native.toRawValues(["unknown", 0]), [["unknown", 0]]);
  assert.equal(native.toPathKey([1]), native.toPathKey(["1"]));
});

test("locked source graph reuses Tree conduction without a React runtime", () => {
  assert.equal(require("antd/package.json").version, "6.7.4");
  assert.equal(require("@rc-component/cascader/package.json").version, "1.26.0");
  assert.ok(
    Object.keys(result.metafile.inputs).some((file) =>
      file.endsWith("components/tree/native_gen.mjs"),
    ),
  );
  assert.ok(
    Object.keys(result.metafile.inputs).every(
      (file) => !/[\\/]node_modules[\\/](?:react|react-dom)[\\/]/.test(file),
    ),
  );
  const source = readFileSync(path.join(root, "components/cascader/native_gen.mjs"), "utf8");
  const imported = source.match(/import \{ ([^}]+) \} from "\.\.\/tree\/native_gen\.mjs"/);
  assert.deepEqual(
    imported?.[1]
      .split(",")
      .map((name) => name.trim())
      .sort(),
    ["conductCheck", "convertDataToEntities"],
  );
  assert.doesNotMatch(source, /function conductCheck\(/);
});

test("original native notFoundContent reaches BaseSelect unchanged for empty and unmatched options", () => {
  for (const notFoundContent of [undefined, null, false, "", 0, "Empty", { source: "go-empty" }]) {
    for (const values of [[], options]) {
      const spec = {
        id: "empty-content",
        options: values,
        open: true,
        showSearch: true,
        notFoundContent,
      };
      const { state } = sequence(spec, [
        { type: "search", text: "no-such-option", source: "typing" },
      ]);
      const actual = native.presentation(state, spec);
      assert.equal(actual.baseSelect.emptyOptions, true);
      assert.equal(Object.hasOwn(actual.baseSelect, "notFoundContent"), true);
      assert.deepEqual(actual.baseSelect.notFoundContent, notFoundContent);
      assert.deepEqual(
        native.readComputed(JSON.parse(JSON.stringify(actual.encodedBaseSelect))).notFoundContent,
        notFoundContent,
      );
    }
  }
});

test("original antd default search renders actual keyword spans and suppresses loading during search", () => {
  const spec = {
    id: "default-search",
    options,
    open: true,
    callbacks,
    showSearch: true,
    popupPrefixCls: "custom-cascader",
  };
  const { state } = sequence(spec, [{ type: "search", text: "al", source: "typing" }]);
  const result = native.presentation(state, spec),
    row = result.columns[0].rows[0];
  assert.deepEqual(row.path, ["a", 1]);
  assert.equal(row.content[0][1].type, "span");
  assert.equal(row.content[0][1].props.className, "custom-cascader-menu-item-keyword");
  assert.equal(row.content[0][1].props.children, "Al");
  assert.equal(row.content[1], " / ");
  assert.deepEqual(row.content[2], ["One"]);
  assert.equal(Object.hasOwn(row.option, "children"), true);
  assert.equal(row.option.children, undefined);
  assert.deepEqual(result.baseSelect.popupStyle, {});
  const searched = { ...spec, multiple: true };
  const after = sequence(searched, [
    { type: "search", text: "lazy", source: "typing" },
    { type: "row", column: 0, index: 0, event: "click" },
  ]);
  assert.deepEqual(native.presentation(after.state, searched).loadingKeys, []);
});

test("mapped fields, rich Go source references and sparse labels survive JSON state and ComputedValue transport", () => {
  const label = new Array(4);
  label[0] = { source: "go-label", part: "option" };
  label[2] = undefined;
  label[3] = -0;
  const spec = {
    id: "rich",
    options: [
      {
        code: 0,
        name: label,
        nodes: [{ code: "z", name: "Zero", title: "explicit", disabled: true }],
      },
    ],
    fieldNames: { value: "code", label: "name", children: "nodes" },
    open: true,
    callbacks,
    defaultValue: [0],
  };
  const { state } = sequence(spec, []),
    restored = native.readState(JSON.parse(JSON.stringify(state)), spec);
  assert.deepEqual(restored, state);
  const view = native.presentation(restored, spec),
    display = native.readComputed(JSON.parse(JSON.stringify(view.encodedDisplayValues[0])));
  assert.deepEqual(display.label, [label]);
  assert.equal(1 in display.label[0], false);
  assert.equal(2 in display.label[0], true);
  assert.equal(display.label[0][2], undefined);
  assert.equal(Object.is(display.label[0][3], -0), true);
  assert.equal(Object.hasOwn(display, "disabled"), true);
  assert.equal(display.disabled, undefined);
  assert.equal(Object.hasOwn(display, "title"), false);
  assert.deepEqual(display.valueCells, [0]);
  const originalTree = require("@rc-component/cascader/lib/utils/treeUtil");
  const fields = native.fillFieldNames(spec.fieldNames),
    path = [0, "missing", "after"];
  const missing = native.toPathOptions(path, spec.options, fields);
  assert.deepEqual(missing, originalTree.toPathOptions(path, spec.options, fields));
  assert.equal(missing[1].option, null);
  assert.equal(missing[2].option, undefined);
  const cleared = native.transition(state, { type: "clear" }, spec);
  assert.equal(cleared.effects[0].value, undefined);
  assert.equal(cleared.effects[0].options, undefined);
  const richDisplay = {
    ...spec,
    displayRender: () => ({ source: "go-display", part: "display", path: [0] }),
  };
  const rendered = sequence(richDisplay, []);
  assert.deepEqual(
    native.presentation(rendered.state, richDisplay).baseSelect.displayValues[0].label,
    { source: "go-display", part: "display", path: [0] },
  );
});

test("original source loading completion and closed option cache follow actual mergedOpen updates", () => {
  const spec = { id: "loading", panel: true, options, open: true, callbacks };
  const { state, original } = sequence(spec, [
    { type: "row", column: 0, index: 2, event: "click" },
  ]);
  const updated = {
    ...spec,
    options: [
      ...options.slice(0, 2),
      { value: "lazy", label: "Lazy", children: [{ value: "loaded", label: "Loaded" }] },
    ],
  };
  original.update(updated);
  const complete = native.transition(state, { type: "sync" }, updated);
  compare(complete.presentation, original.view);
  assert.deepEqual(complete.presentation.loadingKeys, []);
  const popup = { id: "cached", options, open: true, multiple: true, callbacks };
  const before = sequence(popup, [{ type: "row", column: 0, index: 0, event: "click" }]);
  const closed = { ...popup, open: false, options: [{ value: "fresh", label: "Fresh" }] };
  before.original.update(closed);
  const retained = native.transition(before.state, { type: "sync" }, closed);
  compare(retained.presentation, before.original.view);
  assert.equal(retained.presentation.columns[0].rows[0].value, "a");
  const reopened = { ...closed, open: true };
  before.original.update(reopened);
  const next = native.transition(retained.state, { type: "sync" }, reopened);
  compare(next.presentation, before.original.view);
  assert.equal(next.presentation.columns[0].rows[0].value, "fresh");
  assert.equal(
    Object.keys(next.state.memory).some((key) => /open/i.test(key)),
    false,
  );
});

test("closing a search keeps the chosen result in the retained list until the next open", () => {
  const spec = { id: "search", options, showSearch: true, open: true, callbacks };
  const search = native.transition(
    native.initial(spec),
    { type: "search", text: "One", source: "typing" },
    spec,
  );
  const selected = native.transition(
    search.state,
    { type: "row", event: "click", column: 0, index: 0 },
    spec,
  );
  assert.equal(
    selected.effects.some((item) => item.type === "toggleOpen" && !item.open),
    true,
  );
  const closed = native.presentation(selected.state, { ...spec, open: false });
  assert.equal(closed.baseSelect.searchValue, "");
  assert.equal(closed.columns.length, 1);
  assert.deepEqual(
    closed.columns[0].rows.map((row) => row.pathKey),
    search.presentation.columns[0].rows.map((row) => row.pathKey),
  );
  const reopened = native.presentation(selected.state, spec);
  assert.equal(reopened.columns[0].rows.length, options.length);
});

test("checkStrictly keeps parent and child selections independent on panels and popups", () => {
  for (const panel of [true, false]) {
    const spec = {
      id: "independent",
      options,
      open: true,
      callbacks,
      multiple: true,
      panel,
      checkStrictly: true,
    };
    const selectParent = { type: "row", column: 0, index: 0, event: "checkbox" };
    const child = { type: "row", column: 1, index: 0, event: "checkbox" };
    const actions = [selectParent, { type: "row", column: 0, index: 0, event: "click" }, child];
    const together = sequence(spec, actions);
    assert.deepEqual(native.presentation(together.state, spec).checkedValues, [["a"], ["a", 1]]);
    const removed = sequence(spec, [...actions, selectParent]);
    assert.deepEqual(native.presentation(removed.state, spec).checkedValues, [["a", 1]]);
  }
});
