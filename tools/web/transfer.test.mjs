import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import * as actual from "../../components/transfer/native_gen.mjs";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast"),
  base = path.dirname(require.resolve("antd/package.json")),
  util = path.dirname(require.resolve("@rc-component/util/package.json"));
assert.equal(require("antd/package.json").version, "6.6.7");
assert.equal(require("@rc-component/util/package.json").version, "1.14.0");
const source = async (file, directory = base) =>
  ts.createSourceFile(
    file,
    await readFile(path.join(directory, file), "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
const [
  transfer,
  data,
  selection,
  multiple,
  keySource,
  section,
  list,
  predicates,
  controlled,
  layout,
] = await Promise.all([
  source("es/transfer/index.js"),
  source("es/transfer/hooks/useData.js"),
  source("es/transfer/hooks/useSelection.js"),
  source("es/_util/hooks/useMultipleSelect.js"),
  source("es/_util/transKeys.js"),
  source("es/transfer/Section.js"),
  source("es/transfer/ListBody.js"),
  source("es/_util/is.js"),
  source("es/hooks/useControlledState.js", util),
  source("es/hooks/useLayoutEffect.js", util),
]);
const named = (file, name) => {
  let result;
  const visit = (node) => {
    if (
      !result &&
      (ts.isVariableDeclaration(node) || ts.isFunctionDeclaration(node)) &&
      node.name?.getText(file) === name
    )
      result = node;
    ts.forEachChild(node, visit);
  };
  visit(file);
  assert.ok(result, `${file.fileName}: missing ${name}`);
  return result;
};
const expression = (file, name) => named(file, name).initializer.getText(file);
const evaluate = (text, dependencies = {}) =>
  new Function(
    ...Object.keys(dependencies),
    `return (${text.replace(/^export\s+default\s+/, "")});`,
  )(...Object.values(dependencies));
const keyFunctions = Object.fromEntries(
  ["groupKeysMap", "groupDisabledKeysMap"].map((name) => [
    name,
    evaluate(expression(keySource, name)),
  ]),
);
const checks = Object.fromEntries(
  ["isFunction", "isString", "isNumber", "isPlainObject"].map((name) => [
    name,
    evaluate(expression(predicates, name)),
  ]),
);
const spread = require("@babel/runtime/helpers/toConsumableArray");

// Calls the original, unchanged hooks/components. The shim only provides React
// state, memo and effect boundaries; no Transfer selection mathematics lives here.
function original(initial, mode = "transfer") {
  let props = initial,
    cursor = 0,
    slots = [],
    effects = [],
    rawIndex = -1,
    anchors = [],
    frontier,
    tree,
    writes = [],
    events = [];
  const same = (a, b) =>
    a?.length === b?.length && a?.every((value, index) => Object.is(value, b[index]));
  const React = {
    Fragment: "Fragment",
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useContext: (context) => (context === "disabled" ? false : {}),
    useImperativeHandle() {},
    useRef(value) {
      const index = cursor++;
      slots[index] ??= { current: value };
      if (value && Array.isArray(value.left) && Array.isArray(value.right)) frontier = slots[index];
      return slots[index];
    },
    useState(value) {
      const index = cursor++;
      if (!Object.hasOwn(slots, index)) slots[index] = { value };
      return [
        slots[index].value,
        (next) => {
          slots[index].value = typeof next === "function" ? next(slots[index].value) : next;
          if (index === rawIndex) writes.push(structuredClone(slots[index].value));
        },
      ];
    },
    useMemo(run, deps) {
      const index = cursor++;
      if (!slots[index] || !same(slots[index].deps, deps)) slots[index] = { value: run(), deps };
      return slots[index].value;
    },
    useEffect(run, deps) {
      const index = cursor++;
      if (!slots[index] || !same(slots[index].deps, deps)) effects.push(run);
      slots[index] = { deps };
    },
  };
  const eventHook = (run) => run,
    useLayoutEffect = evaluate(expression(layout, "useLayoutEffect"), {
      React,
      useInternalLayoutEffect: (...args) => React.useEffect(...args),
    }),
    nativeControlled = evaluate(named(controlled, "useControlledState").getText(controlled), {
      useState: (...args) => React.useState(...args),
      useLayoutEffect,
    }),
    controlledHook = (...args) => {
      rawIndex = cursor;
      return nativeControlled(...args);
    },
    useData = evaluate(expression(data, "useData"), { React, ...keyFunctions }),
    filterKeys = evaluate(named(selection, "filterKeys").getText(selection)),
    flattenKeys = evaluate(named(selection, "flattenKeys").getText(selection)),
    useSelection = evaluate(named(selection, "useSelection").getText(selection), {
      React,
      useControlledState: controlledHook,
      useEvent: eventHook,
      EMPTY_KEYS: [],
      filterKeys,
      flattenKeys,
      _toConsumableArray: spread,
    }),
    nativeMultiple = evaluate(expression(multiple, "useMultipleSelect"), {
      useState: (...args) => React.useState(...args),
      useEvent: eventHook,
    }),
    multipleHook = (...args) => {
      anchors.push(cursor);
      return nativeMultiple(...args);
    };
  const dependencies = {
    React,
    useRef: (...args) => React.useRef(...args),
    useContext: (...args) => React.useContext(...args),
    useCallback: (run) => run,
    useEvent: eventHook,
    useData,
    useSelection,
    useMultipleSelect: multipleHook,
    ...checks,
    ...keyFunctions,
    _toConsumableArray: spread,
    isNonNullable: (value) => value !== undefined && value !== null,
    useComponentConfig: () => ({
      getPrefixCls: () => "ant-transfer",
      direction: props.rtl ? "rtl" : "ltr",
    }),
    useStyle: () => ["", ""],
    DisabledContext: "disabled",
    FormItemInputContext: "form",
    useLocale: () => [{ titles: ["", ""] }],
    defaultLocale: {},
    useMergeSemantic: () => [
      { source: {}, target: {} },
      { source: {}, target: {} },
    ],
    useSemanticRootStyle: (value) => value,
    getMergedStatus: () => "",
    getStatusClassNames: () => "",
    clsx: () => "",
    pickAttrs: () => ({}),
    DefaultRenderEmpty: "Empty",
    Section: "Section",
    Actions: "Actions",
    Search: "Search",
    process: { env: { NODE_ENV: "production" } },
  };
  const component =
    mode === "transfer"
      ? evaluate(expression(transfer, "InternalTransfer"), dependencies)
      : evaluate(expression(list, "TransferListBody"), {
          React,
          useControlledState: controlledHook,
          isPlainObject: checks.isPlainObject,
          parsePagination: evaluate(expression(list, "parsePagination")),
          clsx: () => "",
          Pagination: "Pagination",
          ListItem: "Item",
        });
  const render = (next) => {
    if (next) props = next;
    cursor = 0;
    anchors = [];
    effects = [];
    tree = component(
      {
        ...props,
        onSelectChange: (sourceSelectedKeys, targetSelectedKeys) =>
          events.push({ type: "select", sourceSelectedKeys, targetSelectedKeys }),
        onChange: (targetKeys, direction, moveKeys) =>
          events.push({ type: "change", targetKeys, direction, moveKeys }),
      },
      null,
    );
    return tree;
  };
  const flush = () => {
    for (const run of effects.splice(0)) run();
  };
  render();
  return {
    render,
    flush,
    get tree() {
      return tree;
    },
    clear() {
      writes = [];
      events = [];
    },
    result() {
      return { selectedKeys: writes.at(-1) ?? null, events };
    },
    state() {
      return {
        sourceSelectedKeys: tree.children[0].props.checkedKeys,
        targetSelectedKeys: tree.children[2].props.checkedKeys,
        prevSelectedIndex: { left: slots[anchors[0]].value, right: slots[anchors[1]].value },
        prevDataKeys: structuredClone(frontier.current),
        controlled: props.selectedKeys !== undefined,
      };
    },
    raw() {
      return slots[rawIndex].value;
    },
  };
}

const records = [
  { key: 1, title: "Apple" },
  { key: "1", title: "apple" },
  { key: "b", title: "Banana", disabled: true },
  { key: "c", title: "Apple two" },
  { key: "d", title: "Delta" },
];
test("data order and selection preserve typed, unknown and duplicate target keys", () => {
  for (const targetKeys of [[], ["unknown", "b", 1, 1], ["1", "d", "missing"], ["c", "b"]]) {
    const raw = ["missing", 1, "1", "b", "d"],
      native = original({ dataSource: records, targetKeys, selectedKeys: raw });
    const split = actual.splitData(records, targetKeys);
    assert.deepEqual(split.left, native.tree.children[0].props.dataSource);
    assert.deepEqual(split.right, native.tree.children[2].props.dataSource);
    assert.deepEqual(split.merged, records);
    const selection = actual.selection(split.left, split.right, raw);
    assert.deepEqual(selection.sourceSelectedKeys, native.state().sourceSelectedKeys);
    assert.deepEqual(selection.targetSelectedKeys, native.state().targetSelectedKeys);
    native.flush();
    assert.deepEqual(selection.cleanedSelectedKeys, native.raw());
    assert.notEqual(
      actual.selection([{ key: 1 }], [], []).leftFingerprint,
      actual.selection([{ key: "1" }], [], []).leftFingerprint,
    );
  }
  const keyed = records.map(({ key, ...rest }) => ({ ...rest, key: "ignored", uid: key }));
  assert.deepEqual(
    actual.splitData(keyed, ["1", 1], (item) => item.uid).right.map((item) => item.key),
    ["1", 1],
  );
});

function compareOperation(native, operation, args, data = records, targetKeys = ["b", "d"]) {
  const before = native.state();
  native.clear();
  let result;
  if (operation === "move") {
    result = actual.move(data, targetKeys, before, args[0]);
    native.tree.children[1].props[args[0] === "right" ? "moveToRight" : "moveToLeft"]();
  } else if (operation === "selectAll") {
    result = actual.selectAll(before, ...args);
    native.tree.children[args[0] === "left" ? 0 : 2].props.onItemSelectAll(...args.slice(1));
  } else if (operation === "remove") {
    result = actual.remove(targetKeys, before, ...args);
    native.tree.children[2].props.onItemRemove(...args);
  } else {
    result = actual.selectItem(data, targetKeys, before, ...args);
    const [direction, key, checked, shiftKey, filteredItems] = args;
    native.tree.children[direction === "left" ? 0 : 2].props.onItemSelect(
      key,
      checked,
      { shiftKey },
      filteredItems,
    );
  }
  assert.deepEqual(result.events, native.result().events);
  assert.deepEqual(result.selectedKeys, native.result().selectedKeys);
  assert.deepEqual(result.state.prevSelectedIndex, native.state().prevSelectedIndex);
  assert.deepEqual(result.state.prevDataKeys, native.state().prevDataKeys);
  assert.deepEqual(
    before.sourceSelectedKeys,
    native.state().sourceSelectedKeys,
    "math leaves the render closure immutable",
  );
  return result;
}

test("move, select-all and one-way removal match callback order and controlled writes", () => {
  for (const controlled of [false, true]) {
    for (const [operation, args] of [
      ["move", ["right"]],
      ["move", ["left"]],
      ["selectAll", ["left", [1, "c", 1], true]],
      ["selectAll", ["right", ["d"], false]],
      ["selectAll", ["left", ["unknown", "c"], "replace"]],
      ["remove", [["d"]]],
    ]) {
      const props = {
          dataSource: records,
          targetKeys: ["b", "d"],
          ...(controlled ? { selectedKeys: [1, "b", "d"] } : {}),
        },
        native = original(props);
      native.flush();
      if (!controlled) {
        compareOperation(native, "selectAll", ["left", [1], true]);
        native.render();
        compareOperation(native, "selectAll", ["right", ["b", "d"], true]);
        native.render();
      }
      compareOperation(native, operation, args);
    }
  }
  const result = actual.move(
    records,
    ["d"],
    {
      sourceSelectedKeys: ["b", 1, "1"],
      targetSelectedKeys: [],
      prevSelectedIndex: { left: 1, right: 2 },
      prevDataKeys: { left: [], right: [] },
      controlled: false,
    },
    "right",
  );
  assert.deepEqual(result.targetKeys, [1, "1", "d"]);
  assert.deepEqual(
    result.events.map((event) => event.type),
    ["select", "change"],
  );
});

test("single and Shift selection retain anchors, filtered frontiers and controlled presence", () => {
  for (const controlled of [false, true]) {
    const native = original({
      dataSource: records,
      targetKeys: ["b", "d"],
      ...(controlled ? { selectedKeys: [1] } : {}),
    });
    native.flush();
    for (const args of [
      ["left", 1, true, false],
      ["left", "c", true, true],
      ["left", 1, false, true],
      ["left", "c", true, true, [records[3]]],
      ["right", "d", true, true],
      ["right", "d", false, false],
    ]) {
      const result = compareOperation(native, "selectItem", args);
      if (controlled) assert.equal(result.selectedKeys, null);
      native.render();
      native.flush();
    }
  }
});

test("rendered text, case-sensitive search, disabled counts and RTL use original expressions", () => {
  const text = evaluate(named(section, "getTextFromRenderResult").getText(section), checks);
  for (const item of records)
    for (const value of [null, true, "", 0, 2, "Label", { label: "Go content" }])
      assert.equal(actual.renderedText(value, item), text(value, item));
  const search = evaluate(expression(section, "getShowSearchOption"), checks);
  for (const value of [
    false,
    true,
    {},
    { defaultValue: "", placeholder: "" },
    { defaultValue: "Apple", placeholder: "Find" },
  ])
    assert.deepEqual(actual.showSearch(value), search(value));
  const filterMemo = named(
      section,
      "[filteredItems, filteredRenderItems]",
    ).initializer.arguments[0].getText(section),
    match = expression(section, "matchFilter");
  for (const rtl of [false, true])
    for (const side of ["left", "right"]) {
      const native = original({ dataSource: records, targetKeys: ["d"], rtl });
      const direction = native.tree.children[side === "left" ? 0 : 2].props.direction;
      assert.equal(actual.sectionDirection(rtl, side), direction);
      for (const query of ["", "Apple", "apple", "😀"])
        for (const custom of [
          undefined,
          (value, item, current) => current === "right" && item.title.includes(value),
        ]) {
          const texts = records.map((item) => String(item.title)),
            renderItem = (item) => ({ item, renderedText: texts[records.indexOf(item)] });
          const expected = evaluate(`()=>{const matchFilter=${match};return (${filterMemo})();}`, {
            ...checks,
            dataSource: records,
            filterValue: query,
            direction,
            filterOption: custom,
            renderItem,
          })();
          assert.deepEqual(
            actual.filterItems(records, query, texts, direction, custom).items,
            expected[0],
          );
        }
    }
  const enabled = evaluate(named(section, "getEnabledItemKeys").getText(section));
  for (const checkedKeys of [[], [1], [1, "1", "c", "d"], ["b"]]) {
    const checkedActiveItems = evaluate(
      named(section, "checkedActiveItems").initializer.arguments[0].getText(section),
      { filteredItems: records, checkedKeys },
    )();
    const expected = evaluate(
      named(section, "checkStatus").initializer.arguments[0].getText(section),
      { filteredItems: records, checkedKeys, checkedActiveItems, ...keyFunctions },
    )();
    assert.deepEqual(actual.checkStatus(records, checkedKeys), {
      status: expected,
      selectedCount: checkedActiveItems.length,
      totalCount: records.length,
      enabledKeys: enabled(records),
    });
  }
});

test("pagination defaults, effect clamp and page-size presence match original ListBody hook", () => {
  const items = Array.from({ length: 27 }, (_, index) => ({
    item: { key: index },
    renderedText: String(index),
    renderedEl: String(index),
  }));
  for (const config of [
    undefined,
    false,
    true,
    {},
    { pageSize: 4, simple: false, showSizeChanger: true },
    { pageSize: 0 },
    { pageSize: 7.5 },
  ]) {
    const props = {
        pagination: config,
        filteredItems: items.map((item) => item.item),
        filteredRenderItems: items,
        selectedKeys: [],
        classNames: {},
        styles: {},
      },
      native = original(props, "list");
    native.flush();
    native.render();
    let current = 1,
      inner = 10;
    if (config) {
      native.tree.children[1].props.onShowSizeChange(9, 3);
      current = 9;
      inner = 3;
      native.render();
    }
    const math = actual.pagination(config, current, inner, items.length),
      page = native.tree.children[1];
    assert.equal(math.pageSize, page ? page.props.pageSize : inner);
    assert.equal(math.current, page ? page.props.current : current);
    assert.deepEqual(
      items.slice(math.start, math.end).map((item) => item.item.key),
      native.tree.children[0].children[0].map((item) => item.props.item.key),
    );
    // The native clamp runs on a data/config/page-size dependency change, not
    // merely because current changed. Refresh the filtered input explicitly.
    native.render({ ...props, filteredRenderItems: [...items] });
    native.flush();
    native.render();
    assert.equal(math.clampedCurrent, native.tree.children[1]?.props.current ?? current);
    if (page) {
      assert.equal(math.config.simple, page.props.simple);
      assert.equal(math.config.showSizeChanger, page.props.showSizeChanger);
      assert.equal(math.config.showLessItems, page.props.showLessItems);
    }
  }
});

test("invert-current keeps outside selection and typed Set order from the original menu", () => {
  let item;
  const visit = (node) => {
    if (
      ts.isObjectLiteralExpression(node) &&
      node.properties.some(
        (property) =>
          ts.isPropertyAssignment(property) &&
          property.name.getText(section) === "key" &&
          property.initializer.getText(section) === "'selectInvert'",
      )
    )
      item = node;
    ts.forEachChild(node, visit);
  };
  visit(section);
  assert.ok(item);
  const click = item.properties.find(
    (property) => ts.isMethodDeclaration(property) && property.name.getText(section) === "onClick",
  );
  assert.ok(click);
  const enabled = evaluate(named(section, "getEnabledItemKeys").getText(section));
  for (const checkedKeys of [[], [1], [1, 1, "1", "outside"], ["b", "d"]]) {
    let expected;
    new Function(
      "checkedKeys",
      "listBodyRef",
      "getEnabledItemKeys",
      "onItemSelectAll",
      "_toConsumableArray",
      click.body.getText(section).slice(1, -1),
    )(
      checkedKeys,
      { current: { items: records.map((item) => ({ item })) } },
      enabled,
      (keys, mode) => {
        expected = keys;
        assert.equal(mode, "replace");
      },
      spread,
    );
    assert.deepEqual(actual.invertKeys(checkedKeys, enabled(records)), expected);
  }
});
