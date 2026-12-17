import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { before, test } from "node:test";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast"),
  React = require("react"),
  { renderToString } = require("react-dom/server"),
  common = require("@rc-component/select/lib/utils/commonUtil"),
  valueUtil = require("@rc-component/select/lib/utils/valueUtil"),
  nativeClear = require("@rc-component/select/lib/hooks/useAllowClear").useAllowClear,
  nativeSearchConfig = require("@rc-component/select/lib/hooks/useSearchConfig").default,
  dependency = path.dirname(require.resolve("@rc-component/select/package.json"));
let candidate, oracle;

function Probe({ hook, args, capture }) {
  capture(hook(...args));
  return null;
}
function renderHook(hook, ...args) {
  let result;
  renderToString(
    React.createElement(Probe, {
      hook,
      args,
      capture: (value) => {
        result = value;
      },
    }),
  );
  return result;
}

// The oracle reads the untouched CommonJS package, not generated adapters or
// generator metadata. Only React memo/callback wrappers and setters are bound.
before(async () => {
  for (const [name, version] of [
    ["antd", "6.7.4"],
    ["@rc-component/select", "1.12.1"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    assert.equal(require(`${name}/package.json`).version, version);
  candidate = await import("../../components/autocomplete/native_gen.mjs");
  assert.deepEqual(
    Object.keys(candidate).sort(),
    [
      "comboAriaSelected",
      "comboBackfill",
      "comboClear",
      "comboInput",
      "comboNoValue",
      "comboSearch",
      "comboSearchGate",
      "normalizeSearchFilter",
    ].sort(),
  );
  const read = async (file) =>
    ts.createSourceFile(
      file,
      await readFile(path.join(dependency, "lib", file), "utf8"),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.JS,
    );
  const [base, select, single, list, input] = await Promise.all(
    [
      "BaseSelect/index.js",
      "Select.js",
      "SelectInput/Content/SingleContent.js",
      "OptionList.js",
      "SelectInput/Input.js",
    ].map(read),
  );
  assert.equal(require("@rc-component/input/package.json").version, "1.4.2");
  const inputDependency = path.dirname(require.resolve("@rc-component/input/package.json"));
  const readControl = async (name) =>
    ts.createSourceFile(
      name,
      await readFile(path.join(inputDependency, "lib", name), "utf8"),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.JS,
    );
  const [textArea, ordinaryInput] = await Promise.all(["TextArea.js", "Input.js"].map(readControl));
  function find(source, match) {
    const found = [];
    function visit(node) {
      if (match(node)) found.push(node);
      ts.forEachChild(node, visit);
    }
    visit(source);
    assert.equal(found.length, 1, `ambiguous native shape: ${source.fileName}`);
    return found[0];
  }
  const named = (source, name) =>
    find(source, (node) => ts.isVariableDeclaration(node) && node.name.getText(source) === name)
      .initializer;
  function callback(source, name) {
    const call = named(source, name);
    assert.ok(ts.isCallExpression(call) && ts.isArrowFunction(call.arguments[0]));
    return call.arguments[0].getText(source);
  }
  const compile = (args, source) => new Function(...args, `return (${source});`);
  const value = compile(
    ["mode", "searchValue", "displayValues"],
    callback(base, "mergedSearchValue"),
  );
  const inputText = compile(
    ["combobox", "showSearch", "searchValue", "activeValue", "inputChanged", "triggerOpen"],
    callback(single, "mergedSearchValue"),
  );
  const aria = compile(["mode", "searchValue", "rawValues"], callback(list, "isAriaSelected"));
  const selected = compile(["mode", "rawValues"], callback(list, "isSelected"));
  const filter = compile(["mode", "filterOption"], callback(select, "mergedFilterOption"));
  const active = compile(
    ["mode", "backfill", "setAccessibilityIndex", "setActiveValue", "activeEventRef", "onActive"],
    callback(select, "onActiveValue"),
  );
  const baseSearch = compile(
    [
      "mode",
      "multiple",
      "maxCount",
      "displayValues",
      "_valueUtil",
      "mergedSearchValue",
      "onActiveValueChange",
      "splitByTokenSeparators",
      "onSearchSplit",
      "triggerOpen",
      "onSearch",
    ],
    named(base, "onInternalSearch").getText(base),
  );
  const selectSearch = compile(
    [
      "mode",
      "setSearchValue",
      "setActiveValue",
      "triggerChange",
      "onSearch",
      "valueOptions",
      "rawValues",
      "triggerSelect",
    ],
    named(select, "onInternalSearch").getText(select),
  );
  const selectOption = compile(
    [
      "mode",
      "multiple",
      "mergedValues",
      "triggerChange",
      "triggerSelect",
      "setActiveValue",
      "setSearchValue",
      "isMultiple",
      "autoClearSearchValue",
    ],
    callback(select, "onInternalSelect"),
  );
  const inputChange = compile(
    ["tokenWithEnter", "pastedTextRef", "compositionStatusRef", "onSearch", "onChange"],
    named(input, "handleChange").getText(input),
  );
  const compositionEnd = compile(
    ["mode", "compositionStatusRef", "onSearch"],
    named(input, "handleCompositionEnd").getText(input),
  );
  const controlUtils = require("@rc-component/input/lib/utils/commonUtils"),
    textAreaTrigger = compile(
      ["compositionRef", "getExceedValue", "setValue", "_commonUtils", "onChange"],
      named(textArea, "triggerChange").getText(textArea),
    ),
    inputTrigger = compile(
      ["compositionRef", "getExceedValue", "setValue", "inputRef", "_commonUtils", "onChange"],
      named(ordinaryInput, "triggerChange").getText(ordinaryInput),
    ),
    textAreaEnd = compile(
      ["compositionRef", "triggerChange", "onCompositionEnd"],
      named(textArea, "onInternalCompositionEnd").getText(textArea),
    ),
    inputEnd = compile(
      ["compositionRef", "triggerChange", "onCompositionEnd"],
      named(ordinaryInput, "onInternalCompositionEnd").getText(ordinaryInput),
    );
  const mergeHandlers = new Function(
    "existingProps",
    "sharedInputProps",
    "props",
    "placeholder",
    `const mergedProps=${named(input, "mergedProps").getText(input)};${find(input, (node) => ts.isExpressionStatement(node) && node.getText(input).startsWith("Object.keys(existingProps).forEach")).getText(input)};return mergedProps;`,
  );
  oracle = {
    value: (raw) => value("combobox", "ignored search prop", [{ value: raw }])(),
    input: (search, activeValue, changed, open) =>
      inputText(true, true, search, activeValue, changed, open)(),
    aria: (raw, search) => aria("combobox", search, new Set([raw]))(raw),
    selected: (raw) => selected("combobox", new Set([raw]))(raw),
    filter: (supplied) => filter("combobox", supplied)(),
    backfill(backfill, raw, source) {
      let result;
      active(
        "combobox",
        backfill,
        () => {},
        (next) => {
          result = next;
        },
        { current: undefined },
        undefined,
      )(raw, 3, source === undefined ? undefined : { source });
      return result;
    },
    search(previous, next, typing, composing) {
      const calls = [];
      baseSearch(
        "combobox",
        false,
        undefined,
        [],
        valueUtil,
        previous,
        (active) => calls.push(["active", active]),
        () => ["token deliberately ignored"],
        (values) => calls.push(["split", values]),
        (open) => calls.push(["open", open]),
        (value, info) => calls.push(["search", value, info.source]),
      )(next, typing, composing);
      return calls;
    },
    typing(next, composing) {
      const calls = [],
        composition = { current: composing };
      const search = selectSearch(
        "combobox",
        (value) => calls.push(["search-state", value]),
        (value) => calls.push(["active-state", value]),
        (value) => calls.push(["change", value]),
        (value) => calls.push(["search", value]),
        new Map(),
        new Set(),
        () => {},
      );
      const onSearch = (value, typing, isCompositing) => {
        for (const entry of oracle.search("previous", value, typing, isCompositing))
          if (entry[0] === "search") search(entry[1], { source: entry[2] });
      };
      inputChange(false, { current: null }, composition, onSearch, () =>
        calls.push(["input-change"]),
      )({ target: { value: next } });
      compositionEnd("combobox", composition, onSearch)({ currentTarget: { value: next } });
      assert.equal(composition.current, false);
      return calls;
    },
    choose(raw) {
      const calls = [];
      selectOption(
        "combobox",
        false,
        [{ value: "previous" }],
        (value) => calls.push(["change", value]),
        (value, select) => calls.push(["select", value, select]),
        (value) => calls.push(["active", value]),
        (value) => calls.push(["search", value]),
        () => false,
        true,
      )(raw, { selected: false });
      return calls;
    },
    customCompositionEnd(area, previous, next, cutValue = next) {
      const calls = [],
        controlComposition = { current: true },
        selectComposition = { current: true },
        target = {
          type: area ? "textarea" : "text",
          value: next,
          cloneNode() {
            return { ...this };
          },
        },
        event = { type: "compositionend", target, currentTarget: target },
        onSearch = (value, typing, composing) => {
          calls.push(["proposal", value, composing]);
          for (const entry of oracle.search(previous, value, typing, composing))
            if (entry[0] === "search") calls.push(entry);
        },
        merged = mergeHandlers(
          {
            onChange: () => calls.push(["child-change"]),
            onCompositionEnd: () => calls.push(["child-compositionend"]),
          },
          {
            onChange: inputChange(false, { current: null }, selectComposition, onSearch, undefined),
            onCompositionEnd: compositionEnd("combobox", selectComposition, onSearch),
          },
          {},
          undefined,
        ),
        trigger = area
          ? textAreaTrigger(
              controlComposition,
              () => cutValue,
              () => {},
              controlUtils,
              merged.onChange,
            )
          : inputTrigger(
              controlComposition,
              () => cutValue,
              () => {},
              { current: target },
              controlUtils,
              merged.onChange,
            );
      (area ? textAreaEnd : inputEnd)(controlComposition, trigger, merged.onCompositionEnd)(event);
      assert.equal(controlComposition.current, false);
      assert.equal(selectComposition.current, false);
      return calls;
    },
  };
});

test("combobox raw absence and BaseSelect input text retain zero and free values", () => {
  for (const value of [
    undefined,
    null,
    "",
    false,
    0,
    -0,
    10,
    NaN,
    Infinity,
    "free input",
    "中文",
    {},
    { value: "x" },
  ]) {
    assert.equal(candidate.comboNoValue(value), common.isComboNoValue(value));
    assert.equal(candidate.comboSearch(value), oracle.value(value));
  }
  assert.equal(candidate.comboSearch(0), "0");
  assert.equal(candidate.comboSearch(false), "");
  assert.equal(candidate.comboSearch("not an option"), "not an option");
  for (const supplied of [undefined, false, true])
    assert.equal(candidate.normalizeSearchFilter(supplied), oracle.filter(supplied));
  for (const showSearch of [undefined, false, true, {}])
    assert.equal(renderHook(nativeSearchConfig, showSearch, {}, "combobox")[0], true);
});

test("backfill only writes keyboard active values and inputChanged/open select the real display", async () => {
  for (const backfill of [false, true])
    for (const value of [null, undefined, "", "option", 0, "0", false])
      for (const source of [undefined, "keyboard", "mouse"])
        assert.equal(
          candidate.comboBackfill(backfill, value, source),
          oracle.backfill(backfill, value, source),
        );
  for (const search of ["", "typed", "中文"])
    for (const active of [null, "", "option", "0"])
      for (const changed of [false, true])
        for (const open of [false, true])
          assert.equal(
            candidate.comboInput(search, active, changed, open),
            oracle.input(search, active, changed, open),
          );
  await Promise.resolve();
});

test("option aria matching uses input text while combobox never paints selected options", () => {
  for (const value of [undefined, null, 0, "0", "Alpha", "中文", "İ"])
    for (const search of ["", "undefined", "null", "0", "alpha", "ALPHA", "中文", "i̇"])
      assert.equal(candidate.comboAriaSelected(value, search), oracle.aria(value, search));
  for (const value of [0, "Alpha", "free"]) assert.equal(oracle.selected(value), false);
  for (const value of [0, "not an option", "Alpha"])
    assert.deepEqual(oracle.choose(value), [
      ["change", [value]],
      ["select", value, true],
      ["active", ""],
    ]);
});

test("clear visibility executes the original hook including empty combo search and object presence", () => {
  const configs = [
    undefined,
    null,
    false,
    true,
    {},
    { allowClear: false },
    { allowClear: true },
    { clearIcon: false },
    { clearIcon: 0 },
    { clearIcon: "" },
    { label: "" },
  ];
  for (const count of [0, 1, 2])
    for (const search of ["", "0", "free"])
      for (const allowClear of configs)
        for (const disabled of [false, true]) {
          const expected = renderHook(
            nativeClear,
            "ant-select",
            { length: count },
            allowClear,
            undefined,
            disabled,
            search,
            "combobox",
          );
          assert.equal(
            candidate.comboClear(count, search, allowClear, disabled),
            Boolean(expected.allowClear),
          );
        }
});

test("BaseSelect gate keeps typing/effect order and composing input changes without compositionend duplicates", () => {
  for (const previous of ["", "same", "previous"])
    for (const next of ["", "same", "free", "输入"])
      for (const typing of [false, true])
        for (const composing of [false, true]) {
          const expected = oracle.search(previous, next, typing, composing),
            result = candidate.comboSearchGate(previous, next, typing, composing),
            search = expected.find((entry) => entry[0] === "search");
          assert.deepEqual(expected[0], ["active", null]);
          assert.equal(
            expected.some((entry) => entry[0] === "split"),
            false,
          );
          assert.deepEqual(result, {
            search: search ? { value: search[1], source: search[2] } : null,
            open: expected.some((entry) => entry[0] === "open" && entry[1]),
          });
        }
  for (const composing of [false, true])
    assert.deepEqual(oracle.typing("输入", composing), [
      ["search-state", "输入"],
      ["active-state", null],
      ["change", "输入"],
      ["search", "输入"],
      ["input-change"],
    ]);
});

test("custom TextArea compositionend change reaches search before SelectInput compositionend without a second search", () => {
  assert.deepEqual(oracle.customCompositionEnd(true, "旧", "新"), [
    ["child-change"],
    ["proposal", "新", true],
    ["search", "新", "typing"],
    ["child-compositionend"],
  ]);
  assert.deepEqual(oracle.customCompositionEnd(true, "新", "新"), [
    ["child-change"],
    ["proposal", "新", true],
    ["child-compositionend"],
  ]);
  assert.deepEqual(oracle.customCompositionEnd(false, "旧", "新"), [["child-compositionend"]]);
  assert.deepEqual(oracle.customCompositionEnd(false, "旧", "新值", "新"), [
    ["child-change"],
    ["proposal", "新", true],
    ["search", "新", "typing"],
    ["child-compositionend"],
  ]);
});
