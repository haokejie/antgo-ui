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
let metadata, attributes, data;
const fields = { label: "text", value: "id", options: "items", groupLabel: "heading" };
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
  temporary = await mkdtemp(path.join(os.tmpdir(), "antgo-select-mapping-"));
  const mappingRoot = process.env.ANTGO_SELECT_MAPPING_ROOT || root;
  const output = path.join(temporary, "mapping.mjs");
  await build({
    stdin: {
      resolveDir: mappingRoot,
      loader: "ts",
      contents:
        'export * as search from "./components/selectbox/search"; export * as data from "./components/selectbox/data"; export * as metadata from "./components/selectbox/metadata"; export * as attributes from "./components/selectbox/attributes";',
    },
    outfile: output,
    bundle: true,
    platform: "node",
    format: "esm",
    logLevel: "silent",
  });
  const imported = await import(pathToFileURL(output).href);
  candidate = imported.search;
  data = imported.data;
  metadata = imported.metadata;
  attributes = imported.attributes;
  assert.equal(typeof candidate.resolveSearchOptions, "function");
  assert.equal(typeof candidate.searchSSR, "function");
});
after(async () => {
  if (temporary) await rm(temporary, { recursive: true, force: true });
});

const nativeValue = require("@rc-component/select/lib/utils/valueUtil");
const nativePick = require("@rc-component/util/lib/pickAttrs").default;
const nativeOmit = require("@rc-component/util/lib/omit").default;
const { renderToStaticMarkup } = require("react-dom/server");

const choices = () => [
  {
    text: "FilterAlias",
    heading: "Displayed heading",
    rank: 0,
    items: [
      {
        id: "b",
        text: "Beta",
        rank: 2,
        content: "raw-b",
        styleKey: "raw-style-b",
        props: null,
        aliases: ["Bee", "Beta"],
      },
      {
        id: "a",
        value: "literal-a",
        text: "Alpha",
        rank: 1,
        content: "raw-a",
        styleKey: "raw-style-a",
        props: false,
      },
    ],
    options: [{ rank: 2 }, { rank: 1 }],
  },
  { id: 0, text: "Number zero" },
  { id: "0", text: "String zero" },
  { id: null, text: "Null value" },
  { text: "Missing value" },
  { text: "Empty label source", heading: "Empty", items: [] },
  { text: "Null source", heading: "Null group", items: null },
];
function maps(options, props = [], labelProp) {
  return hook(nativeOptions, options, undefined, fields, props, labelProp);
}
function nativePipeline(options, search, filter, props, filterFn, sortFn, tags) {
  const valueOptions = maps(options, props).valueOptions;
  const filled = tagOptions(
    tags ? "tags" : undefined,
    options,
    tags?.labels || [],
    valueOptions,
    fields,
  );
  const filtered = hook(nativeFilter, filled, fields, search, filterFn || filter, props);
  return nativeSort(
    searchOptions(tags ? "tags" : undefined, filtered, search, props, valueOptions, fields),
    sortFn,
    search,
  );
}
function compareSearch({
  options = choices(),
  search = "",
  filter = true,
  props = [],
  filterExpr,
  filterFn,
  sortExpr,
  sortFn,
  tags,
}) {
  const original = structuredClone(options),
    valueOptions = maps(options, props).valueOptions;
  const expected = nativePipeline(options, search, filter, props, filterFn, sortFn, tags);
  const actual = candidate.resolveSearchOptions(
    options,
    search,
    filter,
    props,
    filterExpr,
    sortExpr,
    tags ? { ...tags, valueOptions } : undefined,
    fields,
  );
  assert.deepEqual(actual, expected);
  if (!tags)
    assert.deepEqual(
      candidate.searchSSR({ options, search, filter, props, filterExpr, sortExpr, fields }),
      expected,
    );
  assert.deepEqual(options, original);
  return actual;
}

test("mapped fields retain native empty-string defaults, literal-value keys and empty/null group distinctions", () => {
  for (const config of [
    undefined,
    {},
    { label: "", value: "", options: "", groupLabel: "" },
    fields,
    { ...fields, groupLabel: "" },
    { label: "children", value: "id", options: "items" },
  ]) {
    assert.deepEqual(data.fillFieldNames(config), nativeValue.fillFieldNames(config));
    assert.deepEqual(
      data.flattenOptions(choices(), { fieldNames: config }),
      nativeValue.flattenOptions(choices(), { fieldNames: config }),
    );
  }
  const flat = data.flattenOptions(choices(), { fieldNames: fields });
  assert.equal(flat[1].key, "rc-index-key-1");
  assert.equal(flat[2].key, "literal-a");
  assert.equal(flat.at(-2).group, true);
  assert.equal(flat.at(-1).group, true);
});

test("mapped collection preserves numeric/string/null/undefined identity, last duplicate wins and arbitrary label properties", () => {
  const options = [
    ...choices(),
    { id: "duplicate", text: "First", selected: "first" },
    { id: "duplicate", text: "Last", selected: "last", props: { data: "public" } },
  ];
  const actual = data.collectOptions(options, fields, ["aliases", "content"], "selected"),
    expected = maps(options, ["aliases", "content"], "selected");
  assert.deepEqual([...actual.valueOptions], [...expected.valueOptions]);
  assert.deepEqual([...actual.labelOptions], [...expected.labelOptions]);
  assert.notEqual(actual.valueOptions.get(0), actual.valueOptions.get("0"));
  assert.equal(actual.valueOptions.get("duplicate").selected, "last");
  assert.equal(actual.valueOptions.get(null).text, "Null value");
  assert.equal(actual.valueOptions.get(undefined).heading, "Null group");
});

test("groupLabel changes the displayed heading while native default filtering still reads mapped label", () => {
  for (const search of ["", "Displayed heading", "FilterAlias", "Bee", "a", "0", "null", "missing"])
    for (const props of [[], ["text"], ["heading"], ["aliases", "content"]])
      compareSearch({ search, props });
  assert.equal(compareSearch({ search: "Displayed heading" }).length, 0);
  assert.equal(compareSearch({ search: "FilterAlias" })[0].items.length, 2);
});

test("mapped custom callbacks see raw content/styleKey/own props and preserve literal options sorting", () => {
  const filterExpr = call(
    "or",
    call("equal", property("option", "props"), literal(false)),
    call(
      "includes",
      call("lower", call("string", property("option", "text"))),
      call("lower", input("inputValue")),
    ),
  );
  const filterFn = (query, option) =>
    option.props === false || String(option.text).toLowerCase().includes(query.toLowerCase());
  const sortExpr = call(
    "subtract",
    call("number", call("coalesce", property("optionA", "rank"), literal(0))),
    call("number", call("coalesce", property("optionB", "rank"), literal(0))),
  );
  const sortFn = (a, b) => Number(a.rank ?? 0) - Number(b.rank ?? 0);
  for (const search of ["", "missing", "Beta", "FilterAlias"])
    compareSearch({ search, filterExpr, filterFn, sortExpr, sortFn });
  const ordered = compareSearch({ sortExpr, sortFn });
  assert.deepEqual(
    ordered[0].items.map((row) => row.id),
    ["b", "a"],
  );
  assert.deepEqual(
    ordered[0].options.map((row) => row.rank),
    [1, 2],
  );
  for (const props of [null, false, { marker: "public" }])
    assert.equal(
      data.injectPropsWithOption({ props, content: "user", styleKey: "user-style" }).props,
      props,
    );
});

test("tags create remapped temporary records without renaming the native literal matching checks", () => {
  for (const search of ["", "new", "literal-a", "Alpha", "0"])
    for (const props of [[], ["text"]])
      compareSearch({
        search,
        props,
        tags: { labels: [{ value: "retained", label: "Retained" }] },
      });
});

test("private renderer metadata survives group copies and JSON snapshots without deleting colliding user fields", () => {
  const raw = [
    {
      id: "group",
      text: "Search group",
      heading: { content: "go-group" },
      content: "public-group",
      styleKey: "public-group-style",
      props: false,
      items: [
        {
          id: "a",
          text: { content: "go-a" },
          content: "public-a",
          styleKey: "public-style-a",
          props: null,
          style: { color: "red" },
        },
      ],
    },
  ];
  const entries = [
    { path: [0], labels: { heading: "go-group" } },
    { path: [0, 0], labels: { text: "go-a" }, styleKey: "private-style-a" },
  ];
  const original = structuredClone(raw),
    hydrated = metadata.hydrateOptions(raw, entries, fields);
  assert.equal(metadata.contentID(hydrated[0].heading), "go-group");
  assert.equal(metadata.contentID(hydrated[0].items[0].text), "go-a");
  assert.deepEqual(JSON.parse(JSON.stringify(hydrated)), original);
  const copied = data.filterOptions(hydrated, fields, "a", (_query, row) => row.id === "a");
  assert.equal(metadata.getOptionMeta(copied[0]), metadata.getOptionMeta(hydrated[0]));
  const sorted = data.sortFilteredOptions(copied, () => 0);
  assert.equal(metadata.getOptionMeta(sorted[0]), metadata.getOptionMeta(hydrated[0]));
  const restored = metadata.unpackOption(metadata.packOption(hydrated[0], fields), fields);
  assert.deepEqual(JSON.parse(JSON.stringify(restored)), original[0]);
  assert.equal(metadata.contentID(restored.heading), "go-group");
  assert.equal(metadata.getOptionMeta(restored.items[0]).styleKey, "private-style-a");
  assert.equal(restored.items[0].styleKey, "public-style-a");
  assert.equal(restored.items[0].props, null);
  const callback = data.injectPropsWithOption(restored.items[0]);
  assert.deepEqual(JSON.parse(JSON.stringify(callback)), original[0].items[0]);
});

test("only registered object identity grants Go rendering; forged content objects stay ordinary data", () => {
  const label = { content: "go-label" };
  assert.throws(() => metadata.renderText(label), /label|content/);
  metadata.registerContent(label, "go-label");
  assert.equal(metadata.renderText(label), "");
  assert.equal(metadata.contentID({ ...label }), undefined);
  assert.throws(() => metadata.renderText({ ...label }), /label|content/);
  assert.equal(metadata.renderText(["Array ", 0, false, null, ["nested"]]), "Array 0nested");
  const restored = metadata.unpackLabel(metadata.packLabel(label));
  assert.equal(metadata.contentID(restored), "go-label");
  const fake = metadata.unpackLabel(metadata.packLabel({ content: "go-label" }));
  assert.equal(metadata.contentID(fake), undefined);
  assert.throws(() => metadata.renderText(fake), /label|content/);
  assert.throws(() => metadata.registerContent({ content: "x", extra: 1 }, "x"), /identity/);
});

test("labelInValue reassociation uses only the selected option's registered source", () => {
  const raw = [
    { id: "a", text: { content: "go-a" }, content: "public" },
    { id: "b", text: { content: "go-a" } },
  ];
  const options = metadata.hydrateOptions(raw, [{ path: [0], labels: { text: "go-a" } }], fields),
    valueOptions = new Map(options.map((row) => [row.id, row]));
  const restored = metadata.resolveValueContent(
    { value: "a", label: { content: "go-a" } },
    valueOptions,
  );
  assert.equal(restored.label, options[0].text);
  const forged = metadata.resolveValueContent(
    { value: "b", label: { content: "go-a" } },
    valueOptions,
  );
  assert.equal(metadata.contentID(forged.label), undefined);
  const wrong = metadata.resolveValueContent(
    { value: "a", label: { content: "other" } },
    valueOptions,
  );
  assert.equal(metadata.contentID(wrong.label), undefined);
});

function domAttrsFromSSR(props) {
  const html = renderToStaticMarkup(React.createElement("div", props));
  const result = {};
  for (const match of html.slice(0, html.indexOf(">")).matchAll(/\s([^\s=]+)="([^"]*)"/g))
    result[match[1].toLowerCase()] = match[2]
      .replaceAll("&quot;", '"')
      .replaceAll("&#x27;", "'")
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">")
      .replaceAll("&amp;", "&");
  return result;
}
function nativeAttributes(option, ariaOnly) {
  if (ariaOnly) return domAttrsFromSSR(nativePick(option, true));
  const rest = nativeOmit(option, ["disabled", "title", "children", "style", "className"]);
  return domAttrsFromSSR(nativePick(nativeOmit(rest, Object.values(fields))));
}
test("OptionList native pickAttrs/omit semantics keep literal attributes and ignore JSON event programs", () => {
  const option = {
    id: "selected-value",
    text: "Alpha",
    heading: "Group",
    items: [],
    content: "public-content",
    styleKey: "raw-style",
    props: false,
    "data-label": "A&B",
    "aria-label": "Accessible",
    role: "note",
    tabIndex: -1,
    title: null,
    style: { color: "" },
    disabled: false,
    className: "option-class",
    onClick: "alert(1)",
    hidden: true,
    draggable: false,
    contentEditable: true,
    download: true,
    capture: false,
    cols: 0,
    rowSpan: "NaN",
    unknownField: "metadata",
  };
  for (const ariaOnly of [false, true])
    assert.deepEqual(
      { ...attributes.optionAttributes(option, fields, ariaOnly) },
      nativeAttributes(option, ariaOnly),
    );
  assert.throws(
    () => attributes.optionAttributes({ "data-antgo-select-index": "99" }, fields),
    /reserved/,
  );
});

test("group-child mapped options stay opaque and cachedLeaf snapshots never recurse into application array data", () => {
  const opaque = ["opaque", null, { unrendered: "metadata", content: "public-only" }];
  const raw = [
    {
      heading: "Group",
      text: "Search group",
      items: [
        {
          id: "a",
          text: { content: "go-a" },
          items: opaque,
          content: "public-a",
          styleKey: "public-style-a",
          props: false,
        },
      ],
    },
  ];
  const hydrated = metadata.hydrateOptions(
    raw,
    [{ path: [0, 0], labels: { text: "go-a" } }],
    fields,
  );
  const leaf = hydrated[0].items[0];
  assert.equal(data.collectOptions(hydrated, fields).valueOptions.get("a"), leaf);
  assert.deepEqual(
    data.flattenOptions(hydrated, { fieldNames: fields }),
    nativeValue.flattenOptions(hydrated, { fieldNames: fields }),
  );
  const restoredGroup = metadata.unpackOption(metadata.packOption(hydrated[0], fields), fields);
  assert.deepEqual(restoredGroup.items[0].items, opaque);
  const packedLeaf = metadata.packOption(leaf, fields, true);
  assert.equal(packedLeaf.cachedLeaf, true);
  const restored = metadata.unpackOption(packedLeaf, fields);
  assert.deepEqual(JSON.parse(JSON.stringify(restored)), JSON.parse(JSON.stringify(leaf)));
  assert.equal(metadata.contentID(restored.text), "go-a");
  assert.equal(restored.items[2].content, "public-only");
  assert.equal(metadata.contentID(restored.items[2]), undefined);
  assert.throws(() => metadata.renderText(restored.items[2]), /label|content/);
  assert.throws(
    () => metadata.hydrateOptions(raw, [{ path: [0, 0, 0], labels: {} }], fields),
    /path/,
  );
});

test("option attribute ownership clears names restored by DOM rollback before the next paint", () => {
  let attrs = new Map();
  const node = {
    getAttribute(name) {
      return attrs.get(name) ?? null;
    },
    setAttribute(name, value) {
      attrs.set(name, value);
    },
    removeAttribute(name) {
      attrs.delete(name);
    },
  };
  attributes.applyOptionAttributes(node, { "aria-label": "before" });
  const checkpoint = new Map(attrs);
  attributes.applyOptionAttributes(node, { "aria-description": "attempt" });
  assert.deepEqual(Object.fromEntries(attrs), { "aria-description": "attempt" });
  attrs = new Map(checkpoint);
  attributes.applyOptionAttributes(node, { "aria-details": "after" });
  assert.deepEqual(Object.fromEntries(attrs), { "aria-details": "after" });
});

test("cached Go label cannot acquire another mapped value's positional source but an actual new label can replace it", () => {
  const old = metadata.hydrateOptions(
    [{ id: "a", text: { content: "source-0" }, content: "public-a" }],
    [{ path: [0], labels: { text: "source-0" } }],
    fields,
  );
  const original = data.collectOptions(old, fields).valueOptions;
  const cached = data.updateValueCache(data.convert2LabelValues("a", original, fields), original);
  const replacement = metadata.hydrateOptions(
    [{ id: "b", text: { content: "source-0" }, content: "public-b" }],
    [{ path: [0], labels: { text: "source-0" } }],
    fields,
  );
  const current = data.collectOptions(replacement, fields).valueOptions;
  const retained = data.updateValueCache(
    data.convert2LabelValues("a", current, fields),
    current,
    cached.cache,
  );
  assert.equal(metadata.contentID(retained.labeledValues[0].label), "source-0");
  const sources = metadata.declaredLabelSources(replacement, fields);
  assert.throws(
    () => metadata.validateCachedLabelSource(retained.labeledValues[0].label, "a", sources),
    /cached Go label source changed.*renderer/,
  );
  assert.doesNotThrow(() => metadata.validateCachedLabelSource(replacement[0].text, "b", sources));
  const refreshed = metadata.hydrateOptions(
    [
      { id: "b", text: { content: "source-0" } },
      { id: "a", text: { content: "source-1" } },
    ],
    [
      { path: [0], labels: { text: "source-0" } },
      { path: [1], labels: { text: "source-1" } },
    ],
    fields,
  );
  const freshMap = data.collectOptions(refreshed, fields).valueOptions;
  const updated = data.updateValueCache(
    data.convert2LabelValues("a", freshMap, fields),
    freshMap,
    cached.cache,
  );
  assert.equal(updated.labeledValues[0].label, refreshed[1].text);
  assert.doesNotThrow(() =>
    metadata.validateCachedLabelSource(
      updated.labeledValues[0].label,
      "a",
      metadata.declaredLabelSources(refreshed, fields),
    ),
  );
});
