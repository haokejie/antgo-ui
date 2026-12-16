import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { before, test } from "node:test";

const require = createRequire(import.meta.url),
  ts = require("typescript-ast"),
  React = require("react"),
  nativeUtil = require("@rc-component/mentions/lib/util"),
  rcUtil = require("@rc-component/util"),
  nativeInput = require("@rc-component/input"),
  nativeMentions = require("antd/lib/mentions").default,
  context = require("@rc-component/mentions/lib/MentionsContext").default,
  keyword = require("@rc-component/mentions/lib/KeywordTrigger").default;
const seed = () => ({
  measuring: false,
  measureText: "",
  measurePrefix: "",
  measureLocation: 0,
  activeIndex: 0,
});
let candidate, createNative, nativeEnabled, nativeInputKeyDown;

before(async () => {
  for (const [name, version] of [
    ["antd", "6.6.7"],
    ["@rc-component/mentions", "1.12.0"],
    ["@rc-component/input", "1.3.1"],
    ["@rc-component/util", "1.14.0"],
    ["react", "19.2.5"],
  ])
    assert.equal(require(`${name}/package.json`).version, version);
  candidate = await import("../../components/mentions/native_gen.mjs");
  assert.deepEqual(
    Object.keys(candidate).sort(),
    [
      "lastMeasure",
      "replaceWithMeasure",
      "validateSearch",
      "defaultFilter",
      "getMentions",
      "getOptions",
      "enabledIndex",
      "reconcileActive",
      "keyup",
      "keydown",
      "select",
    ].sort(),
  );
  async function source(name, file) {
    return ts.createSourceFile(
      file,
      await readFile(
        path.join(path.dirname(require.resolve(`${name}/package.json`)), file),
        "utf8",
      ),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.JS,
    );
  }
  const [mentions, textArea] = await Promise.all([
    source("@rc-component/mentions", "lib/Mentions.js"),
    source("@rc-component/input", "lib/TextArea.js"),
  ]);
  function find(tree, predicate) {
    const found = [];
    function visit(node) {
      if (predicate(node)) found.push(node);
      ts.forEachChild(node, visit);
    }
    visit(tree);
    assert.equal(found.length, 1);
    return found[0];
  }
  const internal = find(
    mentions,
    (node) => ts.isVariableDeclaration(node) && node.name.getText(mentions) === "InternalMentions",
  ).initializer.arguments[0];
  const enabled = find(
    internal,
    (node) =>
      ts.isVariableDeclaration(node) && node.name.getText(mentions) === "getEnabledActiveIndex",
  ).initializer.arguments[0];
  nativeEnabled = new Function("mergedOptions", `return (${enabled.getText(mentions)});`);
  const textareaHandler = find(
    textArea,
    (node) => ts.isVariableDeclaration(node) && node.name.getText(textArea) === "handleKeyDown",
  ).initializer;
  nativeInputKeyDown = new Function(
    "onPressEnter",
    "onKeyDown",
    `return (${textareaHandler.getText(textArea)});`,
  );
  // Run the original complete InternalMentions render function with controlled
  // hooks. Expected handlers come from its real returned TextArea/Context tree.
  createNative = new Function(
    "_react",
    "_util",
    "_util2",
    "_input",
    "_clsx",
    "_useEffectState",
    "_KeywordTrigger",
    "_MentionsContext",
    "_context",
    "_extends",
    `return (${internal.getText(mentions)});`,
  );
});

function nodeIn(tree, predicate) {
  if (Array.isArray(tree)) {
    for (const item of tree) {
      const found = nodeIn(item, predicate);
      if (found) return found;
    }
    return undefined;
  }
  if (!React.isValidElement(tree)) return undefined;
  if (predicate(tree)) return tree;
  return nodeIn(tree.props.children, predicate);
}

function native(state, options = [], extra = {}) {
  const cells = [
      state.measuring,
      state.measureText,
      state.measurePrefix,
      state.measureLocation,
      state.activeIndex,
      false,
    ],
    effects = [],
    selectionEffects = [],
    events = [],
    sideEffects = [],
    frontier = [];
  let cursor = 0,
    refIndex = 0,
    selectedLocation;
  const textarea = {
    value: extra.value ?? "@a",
    selectionStart: extra.selectionStart ?? 2,
    setSelectionRange(start, end) {
      selectedLocation = start;
      sideEffects.push(["selection", start, end]);
    },
    blur() {
      sideEffects.push(["blur"]);
    },
    focus() {
      sideEffects.push(["focus"]);
    },
  };
  const hooks = {
    useState(initial) {
      const index = cursor++;
      if (index >= cells.length) cells[index] = typeof initial === "function" ? initial() : initial;
      return [
        cells[index],
        (value) => {
          cells[index] = typeof value === "function" ? value(cells[index]) : value;
        },
      ];
    },
    useMemo: (run) => run(),
    useCallback: (run) => run,
    useEffect: (run) => {
      effects.push(run);
    },
    useImperativeHandle() {},
    useContext: () => ({}),
    useRef(initial) {
      return {
        current: refIndex++ === 1 ? { resizableTextArea: { textArea: textarea } } : initial,
      };
    },
  };
  const original = createNative(
    { ...React, ...hooks, default: { ...React, ...hooks } },
    {
      ...rcUtil,
      useId: (id) => id,
      useControlledState: (initial, value) => [value === undefined ? initial : value, () => {}],
    },
    nativeUtil,
    nativeInput,
    require("clsx"),
    {
      default: () => (callback) => {
        if (!callback) return;
        const record = { type: "selectionEffect", location: undefined };
        events.push(record);
        selectionEffects.push(() => {
          callback();
          record.location = selectedLocation;
        });
      },
    },
    { default: keyword },
    { default: context },
    { UnstableContext: {} },
    Object.assign,
  );
  const props = {
    id: "native-mentions",
    prefixCls: "rc-mentions",
    options,
    value: textarea.value,
    prefix: extra.prefixes ?? ["@"],
    split: extra.split ?? " ",
    ...(extra.filter === undefined ? {} : { filterOption: extra.filter }),
    ...(extra.validate === undefined ? {} : { validateSearch: extra.validate }),
    silent: extra.silent ?? false,
    onChange: (value) => events.push({ type: "change", value }),
    onSearch: (text, prefix) => {
      events.push({ type: "search", text, prefix });
      frontier.push("search");
    },
    onSelect: (option, prefix) => events.push({ type: "select", option, prefix }),
    onKeyUp: (event) => {
      frontier.push("keyup");
      extra.onKeyUp?.(event);
    },
    onKeyDown: () => frontier.push("keydown"),
    onPressEnter: () => frontier.push("pressEnter"),
  };
  const tree = original(props, null),
    input = nodeIn(tree, (node) => node.type === nativeInput.TextArea),
    provider = nodeIn(tree, (node) => node.type === context.Provider),
    trigger = nodeIn(tree, (node) => node.type === keyword);
  assert.ok(input, "real InternalMentions must return its real TextArea");
  const current = () => ({
    measuring: cells[0],
    measureText: cells[1],
    measurePrefix: cells[2],
    measureLocation: cells[3],
    activeIndex: cells[4],
  });
  return {
    events,
    sideEffects,
    frontier,
    current,
    options: trigger?.props.options,
    keyup(inputValue) {
      const event = {
        key: inputValue.key,
        which: inputValue.which,
        target: { value: inputValue.value, selectionStart: inputValue.selectionStart },
      };
      input.props.onKeyUp(event);
      return { state: current(), events };
    },
    keydown(which, composing = false) {
      let preventDefault = false;
      nativeInputKeyDown(
        input.props.onPressEnter,
        input.props.onKeyDown,
      )({
        which,
        key: which === 13 ? "Enter" : "",
        nativeEvent: { isComposing: composing },
        preventDefault() {
          preventDefault = true;
        },
      });
      return { state: current(), preventDefault, pressEnter: frontier.includes("pressEnter") };
    },
    select(option) {
      assert.ok(provider);
      provider.props.value.selectOption(option);
    },
    reconcile() {
      for (const run of effects) run();
      return current();
    },
    flushSelection() {
      for (const run of selectionEffects) run();
    },
  };
}

test("UTF-16 last-prefix frontier, validation and value filtering execute original utilities", () => {
  for (const text of ["", "plain", "😀 before @alice", "a@@中#last", "@a\n#b", "@😀é"])
    for (const prefixes of [[], ["@"], ["@", "#"], ["@@", "@"], ["#", "#"], ["", "@"]])
      for (let caret = 0; caret <= text.length; caret++) {
        const before = nativeUtil.getBeforeSelectionText({ value: text, selectionStart: caret });
        assert.deepEqual(
          candidate.lastMeasure(before, prefixes),
          nativeUtil.getLastMeasureIndex(before, prefixes),
        );
      }
  for (const text of ["", "a b", "a::b", "A\nB", "a,b", "中文"])
    for (const split of ["", " ", "::", ",", "\n", "\t"])
      assert.equal(candidate.validateSearch(text, split), nativeUtil.validateSearch(text, split));
  for (const text of ["", "AL", "中文", "missing"])
    for (const option of [{}, { value: "Alpha" }, { value: "中文值", label: "missing" }])
      assert.equal(candidate.defaultFilter(text, option), nativeUtil.filterOption(text, option));
});

test("replaceWithMeasure keeps suffix reuse, case, UTF-16 caret and multi-character split quirks", () => {
  const cases = [
    ["@alICE test", 0, "@", "alice", 3, " "],
    ["hello::@ali", 7, "@", "alice", 11, "::"],
    ["little@litest", 6, "@", "light", 9, " "],
    ["😀 before @@中 tail", 10, "@@", "中文😀", 13, " "],
    ["x@a\nrest", 1, "@", "alice", 3, "\n"],
    ["@valueREST", 0, "@", "value", 6, ""],
    ["@a,test", 0, "@", "ALICE", 2, ","],
  ];
  for (const [text, measureLocation, prefix, targetText, selectionStart, split] of cases) {
    const config = { measureLocation, prefix, targetText, selectionStart, split };
    assert.deepEqual(
      candidate.replaceWithMeasure(text, config),
      nativeUtil.replaceWithMeasure(text, config),
    );
  }
  assert.equal(
    candidate.replaceWithMeasure("hello::@ali", {
      measureLocation: 7,
      prefix: "@",
      targetText: "alice",
      selectionStart: 11,
      split: "::",
    }).text,
    "hello::::@alice::",
  );
});

test("GetMentions calls the independent antd parser and preserves prefix/split presence", () => {
  for (const text of [
    undefined,
    "",
    "@alice @bob",
    "word@alice #tag",
    "++name +short",
    "@中文\n@other",
    "😀 @emoji",
  ])
    for (const config of [
      undefined,
      {},
      { prefix: [] },
      { prefix: "" },
      { prefix: ["+", "++"] },
      { prefix: ["++", "+"] },
      { prefix: ["@", "#"], split: "::" },
      { split: "" },
      { split: "\n" },
    ])
      assert.deepEqual(
        candidate.getMentions(text, config),
        nativeMentions.getMentions(text, config),
      );
  assert.throws(() => candidate.getMentions("value", { prefix: null }), TypeError);
  assert.throws(() => nativeMentions.getMentions("value", { prefix: null }), TypeError);
});

test("original component generates option keys before filters and reconciles only invalid active items", () => {
  const options = [
    { value: "alice", key: 0, label: "A", disabled: true },
    { value: "bob", key: "", extra: "kept" },
    { value: "carol" },
    { label: "no value" },
    { value: "carol", key: null },
  ];
  const before = structuredClone(options);
  for (const filter of [undefined, false, (text, item) => item.key.includes(text)])
    for (const text of ["", "AL", "native", "carol", "no value"])
      assert.deepEqual(
        candidate.getOptions(options, "native-mentions", text, filter),
        native({ ...seed(), measuring: true, measureText: text }, options, { filter }).options,
      );
  assert.deepEqual(options, before);
  for (const list of [[], [{ disabled: true }], [{ disabled: true }, {}, { disabled: true }, {}]])
    for (const index of [-1, 0, 1, list.length])
      for (const offset of [-1, 1])
        assert.equal(
          candidate.enabledIndex(list, index, offset),
          nativeEnabled(list)(index, offset),
        );
  for (const measuring of [false, true])
    for (const activeIndex of [-1, 0, 1, 8]) {
      const state = { ...seed(), measuring, activeIndex };
      const props = { filter: false };
      assert.deepEqual(
        candidate.reconcileActive(state, options),
        native(state, options, props).reconcile(),
      );
    }
});

test("keyup preserves the old option frontier, modifier gates, ignored keys and remote search without matches", () => {
  const options = [{ value: "alice", disabled: true }, { value: "bob" }, { value: "中文" }];
  for (const measuring of [false, true])
    for (const measureText of ["", "a", "b"])
      for (const [value, selectionStart, key, which] of [
        ["@b", 2, "b", 66],
        ["@", 1, "@", 50],
        ["@", 1, "Shift", 16],
        ["@", 1, "AltGraph", 225],
        ["@", 1, "Alt", 18],
        ["@missing", 8, "g", 71],
        ["@a b", 4, "b", 66],
        ["plain", 5, "x", 88],
        ["😀#中", 4, "中", 229],
        ["@b", 2, "Enter", 13],
        ["@b", 2, "ArrowDown", 40],
        ["@b", 2, "Escape", 27],
      ]) {
        const state = { ...seed(), measuring, measureText, measurePrefix: "@", activeIndex: 1 };
        const input = {
          value,
          selectionStart,
          key,
          which,
          prefixes: ["@", "#"],
          split: " ",
          options,
          uniqueKey: "native-mentions",
        };
        const original = native(state, options, {
          value,
          selectionStart,
          prefixes: input.prefixes,
        });
        assert.deepEqual(candidate.keyup(state, input), original.keyup(input));
        assert.equal(original.frontier[0], "keyup");
      }
  const state = seed(),
    input = {
      value: "@missing",
      selectionStart: 8,
      key: "g",
      which: 71,
      prefixes: ["@"],
      split: " ",
      options: [],
      uniqueKey: "native-mentions",
    };
  assert.deepEqual(candidate.keyup(state, input).events, [
    { type: "search", text: "missing", prefix: "@" },
  ]);
  const original = native(state, [], {
    onKeyUp: (event) => {
      event.target.value = "rewritten";
    },
    value: input.value,
  });
  assert.deepEqual(
    candidate.keyup(state, input),
    original.keyup(input),
    "native keyup captures the caret frontier before the user callback",
  );
  assert.throws(() => candidate.keyup(state, { ...input, validate: null }), TypeError);
  assert.throws(() => native(state, [], { validate: null }).keyup(input), TypeError);
  const failure = new Error("filter rejected");
  const reject = () => {
    throw failure;
  };
  assert.throws(
    () => candidate.keyup(state, { ...input, options, filter: reject }),
    (error) => error === failure,
  );
  assert.throws(
    () => native(state, options, { filter: reject }),
    (error) => error === failure,
  );
  assert.deepEqual(state, seed(), "failed expression proposals cannot mutate the caller's state");
});

test("keydown and selection follow real TextArea/Context handlers with deferred caret then blur/focus", () => {
  for (const raw of [
    [],
    [{ value: "alice", disabled: true }],
    [{ value: "alice", disabled: true }, { value: "bob" }, { value: "carol" }],
  ])
    for (const measuring of [false, true])
      for (const activeIndex of [-1, 0, 1, 6])
        for (const which of [13, 27, 38, 40, 65])
          for (const silent of [false, true]) {
            const state = { ...seed(), measuring, measurePrefix: "@", activeIndex },
              original = native(state, raw, {
                filter: false,
                silent,
                value: "hello @b tail",
                selectionStart: 8,
              }),
              options = candidate.getOptions(raw, "native-mentions", "", false),
              result = candidate.keydown(state, which, options, silent),
              expected = original.keydown(which);
            let selection;
            if (result.selectIndex !== undefined)
              selection = candidate.select(
                result.state,
                "hello @b tail",
                8,
                options[result.selectIndex],
                " ",
              );
            original.flushSelection();
            assert.deepEqual(selection?.state ?? result.state, expected.state);
            assert.equal(result.preventDefault, expected.preventDefault);
            assert.equal(result.pressEnter, expected.pressEnter);
            assert.deepEqual(selection?.events ?? [], original.events);
          }
  const state = {
      ...seed(),
      measuring: true,
      measurePrefix: "@",
      measureLocation: 6,
      activeIndex: 0,
    },
    raw = [{ value: "alice" }],
    original = native(state, raw, { value: "hello @alICE tail", selectionStart: 9 }),
    option = original.options[0];
  const result = candidate.select(state, "hello @alICE tail", 9, option, " ");
  original.select(option);
  original.flushSelection();
  assert.deepEqual(result.state, original.current());
  assert.deepEqual(result.events, original.events);
  assert.deepEqual(original.sideEffects, [
    ["selection", result.selectionLocation, result.selectionLocation],
    ["blur"],
    ["focus"],
  ]);
  const composing = native(seed(), [], {});
  assert.equal(
    candidate.keydown(seed(), 13, [], false, true).pressEnter,
    composing.keydown(13, true).pressEnter,
  );
});
