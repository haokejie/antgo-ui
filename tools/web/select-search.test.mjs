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
const nativeFilter = require("@rc-component/select/lib/hooks/useFilterOptions").default;
const nativeOptions = require("@rc-component/select/lib/hooks/useOptions").default;
const root = fileURLToPath(new URL("../../", import.meta.url));
let candidate, temporary, tagOptions, searchOptions, nativeSort;
const fields = { label: "label", value: "value", options: "options", groupLabel: "label" };
const literal = (value) => ({ op: "literal", value });
const call = (op, ...args) => ({ op, args });
const input = (key) => call("get", { op: "value" }, literal(key));
const property = (arg, key) => call("get", input(arg), literal(key));

function HookProbe({ fn, args, capture }) {
  capture(fn(...args));
  return null;
}
function hook(fn, ...args) {
  let result;
  renderToString(
    React.createElement(HookProbe, {
      fn,
      args,
      capture(value) {
        result = value;
      },
    }),
  );
  return result;
}

before(async () => {
  for (const [name, version] of [
    ["@rc-component/select", "1.12.1"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    assert.equal(require(`${name}/package.json`).version, version);
  const sourcePath = require.resolve("@rc-component/select/lib/Select");
  const source = ts.createSourceFile(
    sourcePath,
    await readFile(sourcePath, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  const wanted = new Set([
    "createTagOption",
    "filledTagOptions",
    "filledSearchOptions",
    "sorter",
    "orderedFilteredOptions",
  ]);
  const declarations = new Map();
  function visit(node) {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      wanted.has(node.name.text)
    ) {
      assert.equal(
        declarations.has(node.name.text),
        false,
        `ambiguous locked declaration ${node.name.text}`,
      );
      declarations.set(node.name.text, node.initializer);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  function body(name, hookName) {
    const node = declarations.get(name);
    assert.ok(node && ts.isCallExpression(node));
    if (hookName) assert.equal(node.expression.getText(source), `React.${hookName}`);
    assert.ok(ts.isArrowFunction(node.arguments[0]));
    return node.arguments[0].getText(source);
  }
  const creator = body("createTagOption");
  tagOptions = new Function(
    "mode",
    "mergedOptions",
    "mergedValues",
    "valueOptions",
    "mergedFieldNames",
    `const createTagOption=${creator};return (${body("filledTagOptions", "useMemo")})();`,
  );
  searchOptions = new Function(
    "mode",
    "filteredOptions",
    "mergedSearchValue",
    "normalizedOptionFilterProp",
    "valueOptions",
    "mergedFieldNames",
    `const createTagOption=${creator};return (${body("filledSearchOptions", "useMemo")})();`,
  );
  const sorter = declarations.get("sorter");
  assert.ok(sorter && ts.isArrowFunction(sorter));
  nativeSort = new Function(
    "filledSearchOptions",
    "filterSort",
    "mergedSearchValue",
    `const sorter=${sorter.getText(source)};return (${body("orderedFilteredOptions", "useMemo")})();`,
  );
  temporary = await mkdtemp(path.join(os.tmpdir(), "antgo-select-search-"));
  const output = path.join(temporary, "search.mjs");
  await build({
    entryPoints: [
      process.env.ANTGO_SELECT_SEARCH_SOURCE || path.join(root, "components/selectbox/search.ts"),
    ],
    outfile: output,
    bundle: true,
    platform: "node",
    format: "esm",
    logLevel: "silent",
  });
  candidate = await import(pathToFileURL(output).href);
  assert.equal(typeof candidate.resolveSearchOptions, "function");
  assert.equal(typeof candidate.searchSSR, "function");
});
after(async () => {
  if (temporary) await rm(temporary, { recursive: true, force: true });
});

const choices = () => [
  {
    label: "Group",
    title: "group",
    options: [
      { value: "b", label: "Beta", title: "2" },
      { value: "a", label: "Alpha", title: "1" },
      { value: "d", label: "Disabled", title: "4", disabled: true },
    ],
  },
  { value: "z", label: "Zulu", title: "0" },
  { value: "e", label: "Echo", title: "3" },
];
const labelFilter = call(
  "includes",
  call("lower", property("option", "label")),
  call("lower", input("inputValue")),
);
const titleSort = call(
  "subtract",
  call("number", call("coalesce", property("optionA", "title"), literal(""))),
  call("number", call("coalesce", property("optionB", "title"), literal(""))),
);
function pipeline(options, search, enabled, props, filter, sort, tags) {
  const valueOptions = hook(
    nativeOptions,
    options,
    undefined,
    fields,
    props,
    undefined,
  ).valueOptions;
  const filled = tagOptions(
    tags ? "tags" : undefined,
    options,
    tags?.labels || [],
    valueOptions,
    fields,
  );
  const filtered = hook(nativeFilter, filled, fields, search, filter || enabled, props);
  const searched = searchOptions(
    tags ? "tags" : undefined,
    filtered,
    search,
    props,
    valueOptions,
    fields,
  );
  return nativeSort(searched, sort, search);
}
function compare({
  options = choices(),
  search = "",
  enabled = true,
  props = [],
  filterExpr,
  filter,
  sortExpr,
  sort,
  tags,
}) {
  const original = structuredClone(options);
  const expected = pipeline(options, search, enabled, props, filter, sort, tags);
  const valueOptions = hook(
    nativeOptions,
    options,
    undefined,
    fields,
    props,
    undefined,
  ).valueOptions;
  const actual = candidate.resolveSearchOptions(
    options,
    search,
    enabled,
    props,
    filterExpr,
    sortExpr,
    tags ? { ...tags, valueOptions } : undefined,
  );
  assert.deepEqual(actual, expected);
  if (!tags)
    assert.deepEqual(
      candidate.searchSSR({ options, search, filter: enabled, props, filterExpr, sortExpr }),
      expected,
    );
  assert.deepEqual(options, original, "search must not mutate caller records or child order");
  return actual;
}

test("locked rc default filtering preserves OR fields, group-first and empty/disabled filtering", () => {
  for (const search of ["", "a", "GROUP", "z", "2", "missing"])
    for (const props of [[], ["label"], ["value", "label"], ["title"]])
      for (const enabled of [false, true]) compare({ search, props, enabled });
});
test("custom filter receives original group and option payload plus the deprecated props getter", () => {
  const expr = call(
    "includes",
    call("lower", call("get", call("get", input("option"), literal("props")), literal("label"))),
    call("lower", input("inputValue")),
  );
  for (const search of ["Group", "Beta", "a", "missing"])
    compare({
      search,
      filterExpr: expr,
      filter: (query, option) => option.props.label.toLowerCase().includes(query.toLowerCase()),
    });
});
test("custom group rejection filters only matching children and custom predicate results use Boolean", () => {
  const expression = call(
    "if",
    call("has", input("option"), literal("options")),
    literal(false),
    labelFilter,
  );
  const filter = (query, option) =>
    "options" in option ? false : option.label.toLowerCase().includes(query.toLowerCase());
  for (const search of ["", "Group", "a", "disabled"])
    compare({ search, filterExpr: expression, filter });
  for (const value of [0, 1, "", "match", null, false, true])
    compare({ search: "anything", filterExpr: literal(value), filter: () => value });
});
test("sort runs with empty search, recursively sorts literal options and receives current searchValue", () => {
  const conditional = call(
    "multiply",
    titleSort,
    call("if", call("equal", input("searchValue"), literal("reverse")), literal(-1), literal(1)),
  );
  for (const search of ["", "reverse", "other"])
    compare({
      search,
      enabled: false,
      sortExpr: conditional,
      sort: (a, b, info) =>
        (Number(a.title ?? "") - Number(b.title ?? "")) * (info.searchValue === "reverse" ? -1 : 1),
    });
  compare({
    search: "a",
    filterExpr: labelFilter,
    filter: (query, option) => option.label.toLowerCase().includes(query.toLowerCase()),
    sortExpr: titleSort,
    sort: (a, b) => Number(a.title ?? "") - Number(b.title ?? ""),
  });
});
test("NaN and both zero signs preserve native stable sort order", () => {
  for (const [expression, comparator] of [
    [literal(0), () => 0],
    [call("divide", literal(0), literal(-1)), () => -0],
    [call("divide", literal(0), literal(0)), () => NaN],
  ])
    compare({ sortExpr: expression, sort: comparator });
});
test("tags fill cached selections and temporary search items before the comparator sorts them", () => {
  const expression = call(
    "subtract",
    call("length", call("string", property("optionA", "label"))),
    call("length", call("string", property("optionB", "label"))),
  );
  const sort = (a, b) => String(a.label).length - String(b.label).length;
  for (const search of ["", "XY", "d", "Alpha"])
    compare({
      search,
      enabled: false,
      props: ["label"],
      sortExpr: expression,
      sort,
      tags: {
        labels: [
          { value: "retained", label: "Retained tag" },
          { value: "a", label: "Alpha" },
        ],
      },
    });
});
test("invalid synchronous comparator output and malformed expression fail explicitly", () => {
  assert.throws(
    () => candidate.resolveSearchOptions(choices(), "", true, [], undefined, literal("1")),
    /number|sort|comparator/i,
  );
  assert.throws(
    () => candidate.resolveSearchOptions(choices(), "x", true, [], { op: "not-an-operation" }),
    /expression|operation|operator/i,
  );
});

test("dynamic suffix evaluates local and Provider rules with the pinned useIcons precedence", async () => {
  const { outputFiles } = await build({
    entryPoints: [path.join(root, "components/selectbox/suffix.ts")],
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
  });
  const { suffixKey, suffixSSR } = await import(
    `data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString("base64")}`
  );
  const useIcons = require("antd/lib/select/useIcons").default;
  const conditions = [
    input("loading"),
    call("equal", input("searchValue"), literal("hide")),
    call("boolean", input("searchValue")),
    input("open"),
    input("focused"),
    input("showSearch"),
  ];
  const slots = {
    "suffix-case-0": "wait",
    "suffix-case-1": null,
    "suffix-case-2": 0,
    "suffix-case-3": "open",
    "suffix-case-4": "focus",
    "suffix-case-5": "ready",
    loading: "loading",
    search: "search",
    down: null,
    suffix: null,
  };
  function dynamic({ loading, searchValue, open, focused, showSearch }) {
    if (loading) return "wait";
    if (searchValue === "hide") return null;
    if (searchValue) return 0;
    if (open) return "open";
    if (focused) return "focus";
    if (showSearch) return "ready";
    return null;
  }
  for (const provider of [false, true])
    for (const loading of [true, false]) {
      const native = hook(useIcons, {
        [provider ? "contextSuffix" : "suffix"]: dynamic,
        loading,
        loadingIcon: "loading",
        searchIcon: "search",
        showSuffix: true,
      });
      for (const open of [false, true])
        for (const focused of [false, true])
          for (const showSearch of [false, true])
            for (const searchValue of ["", "hide", "上海", "😄"]) {
              const props = { loading, searchValue, open, focused, showSearch };
              const expected =
                typeof native.suffix === "function" ? native.suffix(props) : native.suffix;
              const key = suffixKey(conditions, provider, props);
              assert.ok(Object.hasOwn(slots, key));
              assert.equal(
                renderToString(slots[key]),
                renderToString(expected),
                JSON.stringify({ provider, ...props }),
              );
              if (!focused && !open)
                assert.equal(
                  suffixSSR({ conditions, provider, loading, showSearch, searchValue }),
                  key,
                );
            }
    }
});
