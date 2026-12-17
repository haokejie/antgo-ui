import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
const React = require("react");
const { renderToString } = require("react-dom/server");
const ts = require("typescript-ast");
const nativeValue = require("@rc-component/select/lib/utils/valueUtil");
const nativeFilter = require("@rc-component/select/lib/hooks/useFilterOptions").default;
const nativeOptions = require("@rc-component/select/lib/hooks/useOptions").default;
const nativeCache = require("@rc-component/select/lib/hooks/useCache").default;
const nativeCommon = require("@rc-component/select/lib/utils/commonUtil");
const nativeUtil = require("@rc-component/util");
const root = fileURLToPath(new URL("../../", import.meta.url));
const candidateSource = path.resolve(
  process.env.ANTGO_SELECT_DATA_SOURCE || path.join(root, "components/selectbox/data.ts"),
);
let candidate;
let temp;
let nativeSort;
let nativeConvert;

// Execute the installed rc functions, including the two closures not exported by Select.
// Their bodies come from the locked package AST, rather than a test implementation.
before(async () => {
  assert.equal(require("@rc-component/select/package.json").version, "1.12.1");
  assert.equal(require("react/package.json").version, "19.2.5");
  assert.equal(require("react-dom/package.json").version, "19.2.5");
  const selectPath = require.resolve("@rc-component/select/lib/Select");
  const source = ts.createSourceFile(
    selectPath,
    await readFile(selectPath, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  const declarations = new Map();
  function visit(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
      const name = node.name.text;
      if (["sorter", "orderedFilteredOptions", "convert2LabelValues"].includes(name)) {
        assert.equal(declarations.has(name), false, `ambiguous native declaration ${name}`);
        declarations.set(name, node.initializer);
      }
    }
    if (ts.isFunctionDeclaration(node) && node.name?.text === "isRawValue") {
      assert.equal(declarations.has("isRawValue"), false);
      declarations.set("isRawValue", node);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  function nativeCallback(name, hook) {
    const node = declarations.get(name);
    assert.ok(node && ts.isCallExpression(node), `native ${name} is still a hook call`);
    assert.equal(node.expression.getText(source), `React.${hook}`);
    assert.ok(ts.isArrowFunction(node.arguments[0]));
    return node.arguments[0].getText(source);
  }
  const sorter = declarations.get("sorter");
  assert.ok(sorter && ts.isArrowFunction(sorter));
  nativeSort = new Function(
    "filledSearchOptions",
    "filterSort",
    "mergedSearchValue",
    `const sorter = ${sorter.getText(source)}; return (${nativeCallback("orderedFilteredOptions", "useMemo")})();`,
  );
  const rawValue = declarations.get("isRawValue");
  assert.ok(rawValue && ts.isFunctionDeclaration(rawValue));
  const convert = new Function(
    "draftValues",
    "valueOptions",
    "mergedFieldNames",
    "optionLabelProp",
    "React",
    "_commonUtil",
    "_util",
    `${rawValue.getText(source)}; return (${nativeCallback("convert2LabelValues", "useCallback")})(draftValues);`,
  );
  nativeConvert = (values, options, fields, labelProp) =>
    convert(values, options, fields, labelProp, React, nativeCommon, nativeUtil);

  temp = await mkdtemp(path.join(os.tmpdir(), "antgo-select-data-"));
  const output = path.join(temp, "data.mjs");
  await build({
    entryPoints: [candidateSource],
    outfile: output,
    bundle: true,
    platform: "node",
    format: "esm",
    logLevel: "silent",
  });
  candidate = await import(pathToFileURL(output).href);
  for (const name of [
    "fillFieldNames",
    "flattenOptions",
    "getSeparatedContent",
    "filterOptions",
    "sortFilteredOptions",
    "collectOptions",
    "convert2LabelValues",
    "createValueCache",
    "updateValueCache",
    "getCachedOption",
  ]) {
    assert.equal(typeof candidate[name], "function", `candidate export ${name}`);
  }
});

after(async () => {
  if (temp) await rm(temp, { recursive: true, force: true });
});

function HookProbe({ hook, args, capture }) {
  capture(hook(...args));
  return null;
}

function renderHook(hook, ...args) {
  let result;
  renderToString(
    React.createElement(HookProbe, {
      hook,
      args,
      capture(value) {
        result = value;
      },
    }),
  );
  return result;
}

function freezeOptions(value) {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) freezeOptions(child);
    Object.freeze(value);
  }
  return value;
}

function compareFilter(options, fields, search, filter, props) {
  freezeOptions(options);
  const expected = renderHook(nativeFilter, options, fields, search, filter, props);
  const actual = candidate.filterOptions(options, fields, search, filter, props);
  assert.deepEqual(actual, expected);
  return { actual, expected };
}

test("field names preserve rc defaults, children labels and explicit group labels", () => {
  for (const [fields, children] of [
    [undefined, undefined],
    [null, false],
    [{}, true],
    [{ label: "children" }, false],
    [{ label: "text", value: "id", options: "items", groupLabel: "heading" }, true],
    [{ label: "", value: "", options: "", groupLabel: "" }, true],
    [{ label: "text", groupLabel: "" }, false],
  ]) {
    assert.deepEqual(
      candidate.fillFieldNames(fields, children),
      nativeValue.fillFieldNames(fields, children),
    );
  }
});

test("flatten preserves opaque labels, key precedence and one-level group semantics", () => {
  const label = React.createElement("b", null, "opaque");
  const options = [
    { key: 0, value: "zero-key", label },
    { key: "", value: 0, label: "empty key" },
    { key: null, value: null, label: null },
    { value: 1, label: "number" },
    { value: "1", label: "string" },
    { value: "", label: "" },
    { label: "missing" },
    {
      key: "group",
      label: "group",
      options: [{ value: "child" }, { options: [{ value: "deep" }] }],
    },
    { label: "empty group", options: [] },
    { label: "null group", options: null },
  ];
  freezeOptions(options);
  const actual = candidate.flattenOptions(options);
  const expected = nativeValue.flattenOptions(options);
  assert.deepEqual(actual, expected);
  assert.equal(actual[0].label, label);
  assert.equal(actual[0].data, options[0]);
  assert.equal(actual[2].key, null);
  assert.equal(actual[6].key, "rc-index-key-6");
  assert.equal(
    actual.some((item) => item.value === "deep"),
    false,
  );
});

test("flatten custom value fields do not change native literal-value key fallback", () => {
  const options = [
    { id: 1, text: "one" },
    { id: 2, value: "literal", text: "two" },
    { heading: "heading", label: "legacy", items: [{ id: "x", text: "child" }] },
    { label: "legacy fallback", items: [{ id: null, text: null }] },
  ];
  freezeOptions(options);
  for (const config of [
    { fieldNames: { label: "text", value: "id", options: "items", groupLabel: "heading" } },
    { fieldNames: { label: "text", value: "id", options: "items" }, childrenAsData: true },
  ]) {
    assert.deepEqual(
      candidate.flattenOptions(options, config),
      nativeValue.flattenOptions(options, config),
    );
  }
  assert.equal(
    candidate.flattenOptions(options, { fieldNames: { value: "id" } })[0].key,
    "rc-index-key-0",
  );
  for (const options of [undefined, null, {}, "not an array"]) {
    assert.deepEqual(candidate.flattenOptions(options), nativeValue.flattenOptions(options));
  }
});

test("default filtering matches groups first and checks only their direct children", () => {
  const fields = nativeValue.fillFieldNames();
  const group = {
    label: "Group match",
    options: [
      { value: "unrelated", label: "match only in label" },
      { label: "nested match", options: [{ value: "deep-match" }] },
      { value: "Straße", disabled: true },
    ],
  };
  const options = [group, { value: "match-flat" }, { value: null }, { value: 12 }, { value: "" }];
  for (const search of [undefined, "", "match", "DEEP", "strasse", "12", "null", "absent"]) {
    compareFilter(options, fields, search);
  }
  compareFilter(options, fields, "match", true);
  const match = compareFilter(options, fields, "match");
  assert.equal(match.actual[0], group);
  const child = compareFilter(options, fields, "strasse");
  assert.notEqual(child.actual[0], group);
  assert.equal(child.actual[0].options[0], group.options[2]);
  assert.equal(compareFilter(options, fields, "anything", false).actual, options);
  assert.equal(compareFilter(options, fields, "").actual, options);
});

test("children field labels and multi-property search follow the actual rc filter", () => {
  const options = [
    {
      label: "group label",
      children: "not a group label",
      options: [{ value: "a", children: "child needle" }],
    },
    { value: "b", children: ["ne", "edle"], alias: null },
    { value: "c", children: "other", alias: ["Need", "le"] },
    { value: "d", children: 0, alias: undefined },
    { value: "e", children: false },
  ];
  const fields = nativeValue.fillFieldNames({ label: "children" });
  for (const search of ["group", "not a group", "needle", "0", "false", "null"]) {
    for (const props of [undefined, [], ["children"], ["alias", "children"]]) {
      compareFilter(options, fields, search, undefined, props);
    }
  }
});

test("custom filtering preserves callback order, group short-circuit and legacy props descriptors", () => {
  const options = [
    { value: "group", options: [{ value: "skip-child" }] },
    { value: "other-group", options: [{ value: "keep-child" }, { value: "drop-child" }] },
    { value: "keep-flat", props: { sentinel: true } },
    { value: "drop-flat" },
  ];
  freezeOptions(options);
  const fields = nativeValue.fillFieldNames();
  function run(filter) {
    const calls = [];
    const callback = (search, option) => {
      const descriptor = Object.getOwnPropertyDescriptor(option, "props");
      calls.push({
        search,
        value: option.value,
        keys: Object.keys(option),
        cloned: !options.includes(option) && !options[1].options.includes(option),
        props: {
          enumerable: descriptor.enumerable,
          configurable: descriptor.configurable,
          getter: typeof descriptor.get,
          value: descriptor.value,
        },
      });
      return option.value === "group" || option.value.startsWith("keep");
    };
    return { result: filter(options, fields, "MiXeD", callback, ["unused"]), calls };
  }
  const expected = run((...args) => renderHook(nativeFilter, ...args));
  const actual = run(candidate.filterOptions);
  assert.deepEqual(actual, expected);
  assert.equal(
    actual.calls.some((call) => call.value === "skip-child"),
    false,
  );
  assert.deepEqual(options[0], { value: "group", options: [{ value: "skip-child" }] });
});

test("sorting is stable, recursive through literal options, and passes the exact search info", () => {
  const fields = nativeValue.fillFieldNames();
  const options = [
    { value: "c", rank: 2 },
    {
      label: "group",
      rank: 1,
      options: [
        { value: "z", rank: 4 },
        { value: "y", rank: 0 },
        { value: "x", rank: 0 },
      ],
    },
    {
      label: "nested",
      rank: 1,
      options: [
        {
          rank: 2,
          options: [
            { value: "b", rank: 1 },
            { value: "a", rank: 0 },
          ],
        },
      ],
    },
    {
      label: "custom",
      rank: 0,
      items: [
        { value: "unsorted", rank: 2 },
        { value: "first", rank: 0 },
      ],
    },
    { label: "empty", rank: 3, options: [] },
  ];
  const before = structuredClone(options);
  function run(sort) {
    const calls = [];
    const comparator = (a, b, info) => {
      calls.push({ a: a.value ?? a.label, b: b.value ?? b.label, info });
      return a.rank - b.rank;
    };
    return { result: sort(options, comparator, "MiXeD"), calls };
  }
  assert.deepEqual(run(candidate.sortFilteredOptions), run(nativeSort));
  assert.deepEqual(options, before);
  assert.equal(candidate.sortFilteredOptions(options), options);
  assert.equal(
    candidate.sortFilteredOptions(options, undefined, "query"),
    nativeSort(options, undefined, "query"),
  );
  const filtered = compareFilter(options, fields, "", false).actual;
  assert.deepEqual(
    candidate.sortFilteredOptions(filtered, () => 0),
    nativeSort(filtered, () => 0, ""),
  );
});

test("token separation preserves recursion order, empty tokens and end slicing", () => {
  for (const [text, tokens] of [
    ["a,b;c", undefined],
    ["a,b;c", null],
    ["a,b;c", []],
    ["a,b;c", [",", ";"]],
    [",a,,b;", [",", ";"]],
    ["a--b-c", ["--", "-"]],
    ["a--b-c", ["-", "--"]],
    ["a,b;c", ["", ",", ";"]],
    ["a,b;c", [",", "", ";"]],
    ["a\nb\t0", ["\n", "\t"]],
    ["alpha", [",", ";"]],
    ["", [","]],
    ["🍎|🍐||0", ["|", "||"]],
  ]) {
    for (const end of [undefined, 0, 1, 2, -1]) {
      assert.deepEqual(
        candidate.getSeparatedContent(text, tokens, end),
        nativeValue.getSeparatedContent(text, tokens, end),
        `${JSON.stringify({ text, tokens, end })}`,
      );
    }
  }
});

test("option collection preserves typed keys, duplicates, empty and null values", () => {
  const options = [
    { value: 1, label: "number", alias: "shared" },
    { value: "1", label: "string", alias: "shared" },
    { value: "", label: "", alias: null },
    { value: null, label: null },
    { label: "undefined" },
    { value: 1, label: "replacement", title: "title" },
    {
      label: "group",
      options: [
        { value: "child", label: "child" },
        { value: "nested", options: [{ value: "unreachable" }] },
      ],
    },
  ];
  freezeOptions(options);
  const fields = nativeValue.fillFieldNames();
  for (const [filterProps, labelProp] of [
    [[], undefined],
    [["alias", "title"], "title"],
  ]) {
    const expected = renderHook(nativeOptions, options, undefined, fields, filterProps, labelProp);
    const actual = candidate.collectOptions(options, fields, filterProps, labelProp);
    assert.deepEqual(actual, expected);
    assert.equal(actual.options, options);
    assert.equal(actual.valueOptions.get(1), options[5]);
    assert.equal(actual.valueOptions.get("1"), options[1]);
    assert.equal(actual.valueOptions.has("unreachable"), false);
  }
});

test("custom option fields and label indexes retain native overwrite and group rules", () => {
  const options = [
    {
      text: "heading",
      items: [
        { id: "a", text: "A", alias: "same" },
        { id: "b", text: "B", alias: "same" },
      ],
    },
    { id: "c", text: "C", alias: "same", title: "T" },
    { id: "d", text: "D", items: null },
  ];
  freezeOptions(options);
  const fields = nativeValue.fillFieldNames({ label: "text", value: "id", options: "items" });
  const expected = renderHook(
    nativeOptions,
    options,
    undefined,
    fields,
    ["alias", "title"],
    "title",
  );
  const actual = candidate.collectOptions(options, fields, ["alias", "title"], "title");
  assert.deepEqual(actual, expected);
  assert.equal(actual.labelOptions.get("same"), options[1]);
});

test("label conversion matches the native closure for typed, missing and explicit labels", () => {
  const fields = nativeValue.fillFieldNames({ label: "text", value: "id" });
  const element = React.createElement("em", null, "label");
  const options = new Map([
    [1, { id: 1, text: "one", title: "One", disabled: false }],
    ["1", { id: "1", text: element, disabled: true }],
    ["", { id: "", text: "", title: "" }],
    [null, { id: null, text: null }],
    [undefined, { text: "missing" }],
  ]);
  for (const values of [
    undefined,
    null,
    "",
    0,
    1,
    "1",
    [],
    [1, "1", "", null],
    [{ value: 1 }, { value: "1", label: element }],
    [{ value: "absent" }],
  ]) {
    assert.deepEqual(
      candidate.convert2LabelValues(values, options, fields),
      nativeConvert(values, options, fields),
    );
  }
  const values = [
    { value: 1, label: "explicit" },
    { value: "1", label: null },
    { value: "", label: "" },
  ];
  assert.deepEqual(
    candidate.convert2LabelValues(values, options, fields, "title"),
    nativeConvert(values, options, fields, "title"),
  );
});

function CacheProbe({ sequence, queries, output }) {
  const [step, setStep] = React.useState(0);
  const input = sequence[step];
  const [values, getOption] = nativeCache(input.values, input.options);
  output.push({ values, options: queries.map((value) => getOption(value)) });
  if (step + 1 < sequence.length) setStep(step + 1);
  return null;
}

function compareCache(sequence, queries) {
  for (const input of sequence) {
    freezeOptions(input.values);
    for (const option of input.options.values()) freezeOptions(option);
  }
  const expected = [];
  renderToString(React.createElement(CacheProbe, { sequence, queries, output: expected }));
  assert.equal(expected.length, sequence.length, "native cache uses one persistent hook instance");
  let cache = candidate.createValueCache();
  assert.deepEqual(cache, { values: new Map(), options: new Map() });
  const actual = sequence.map((input) => {
    const originalOptions = [...input.options];
    const result = candidate.updateValueCache(input.values, input.options, cache);
    cache = result.cache;
    assert.deepEqual([...input.options], originalOptions);
    return {
      values: result.labeledValues,
      options: queries.map((value) => candidate.getCachedOption(value, input.options, cache)),
    };
  });
  assert.deepEqual(actual, expected);
  return actual;
}

test("label cache preserves undefined labels, replaces null/empty labels and expires unselected entries", () => {
  const number = { value: 1, label: "number option" };
  const string = { value: "1", label: "string option" };
  const replacement = { value: 1, label: "updated option" };
  const sequence = [
    {
      values: [
        { value: 1, label: "number" },
        { value: "1", label: "string" },
      ],
      options: new Map([
        [1, number],
        ["1", string],
      ]),
    },
    { values: [{ value: 1 }, { value: "1" }], options: new Map() },
    {
      values: [
        { value: 1, label: null },
        { value: "1", label: "" },
      ],
      options: new Map([[1, replacement]]),
    },
    { values: [{ value: 1 }, { value: "1" }], options: new Map() },
    { values: [], options: new Map() },
    { values: [{ value: 1 }, { value: "1" }], options: new Map() },
  ];
  const output = compareCache(sequence, [1, "1", "absent"]);
  assert.equal(output[1].options[0], number);
  assert.equal(output[3].options[0], replacement);
  assert.equal(output[3].values[0].label, null);
  assert.equal(output[3].values[1].label, "");
  assert.equal(output[5].values[0].label, undefined);
  assert.equal(output[5].options[0], undefined);
});

test("cache handles duplicate, null, missing and empty keys with native Map identity", () => {
  const empty = { value: "", label: "empty" };
  const nullOption = { value: null, label: "null" };
  const undefinedOption = { label: "undefined" };
  const sequence = [
    {
      values: [
        { value: 1, label: "first" },
        { value: 1, label: "last" },
        { value: "", label: "" },
        { value: null, label: null },
        { value: undefined, label: "missing" },
      ],
      options: new Map([
        ["", empty],
        [null, nullOption],
        [undefined, undefinedOption],
      ]),
    },
    {
      values: [{ value: 1 }, { value: "" }, { value: null }, { value: undefined }],
      options: new Map(),
    },
    {
      values: [{ value: "", label: "new" }],
      options: new Map([
        ["", { value: "", label: "new option" }],
        ["unselected", { value: "unselected" }],
      ]),
    },
  ];
  const output = compareCache(sequence, [1, "1", "", null, undefined, "unselected"]);
  assert.equal(output[1].values[0].label, "last");
  assert.equal(output[2].options[5].value, "unselected");
});
