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
const { renderToString, renderToStaticMarkup } = require("react-dom/server");
const ts = require("typescript-ast");
const nativeUseOptions = require("@rc-component/select/lib/hooks/useOptions").default;
const nativeUseCache = require("@rc-component/select/lib/hooks/useCache").default;
const common = require("@rc-component/select/lib/utils/commonUtil");
const root =
  process.env.ANTGO_SELECT_MODEL_ROOT || fileURLToPath(new URL("../../", import.meta.url));
let temporary, sparse, ssr, convertNative, displayNative;
const dynamic = { kind: "value" };
const fields = { value: "id", label: "text", options: "items", groupLabel: "heading" };
const labelled = {
  kind: "object",
  properties: { value: dynamic, label: dynamic },
  required: ["value", "label"],
};
const u = { kind: "undefined" },
  n = { kind: "null" };
const str = (scalar) => ({ kind: "string", scalar });
const num = (number) => ({ kind: "number", number });
const obj = (fields) => ({ kind: "object", object: { fields } });
const arr = (length, items) => ({ kind: "array", array: { length, items } });

function Probe({ fn, args, capture }) {
  capture(fn(...args));
  return null;
}
function hook(fn, ...args) {
  let result;
  renderToString(
    React.createElement(Probe, {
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
    ["antd", "6.7.4"],
    ["@rc-component/select", "1.12.1"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    assert.equal(require(`${name}/package.json`).version, version);
  temporary = await mkdtemp(path.join(os.tmpdir(), "antgo-select-model-"));
  const output = path.join(temporary, "model.mjs");
  await build({
    stdin: {
      resolveDir: root,
      loader: "ts",
      contents:
        'export * as sparse from "./internal/browser/shared/sparse"; export * as ssr from "./components/selectbox/ssr";',
    },
    outfile: output,
    bundle: true,
    platform: "node",
    format: "esm",
    logLevel: "silent",
  });
  ({ sparse, ssr } = await import(pathToFileURL(output).href));
  const sourcePath = require.resolve("@rc-component/select/lib/Select");
  const source = ts.createSourceFile(
    sourcePath,
    await readFile(sourcePath, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  const declarations = new Map();
  let rawChecker;
  const visit = (node) => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === "isRawValue")
      rawChecker = node.getText(source);
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      ["convert2LabelValues", "displayValues"].includes(node.name.text)
    ) {
      assert.equal(declarations.has(node.name.text), false);
      declarations.set(node.name.text, node.initializer);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  const closure = (name, expectedHook) => {
    const node = declarations.get(name);
    assert.ok(node && ts.isCallExpression(node));
    assert.equal(node.expression.getText(source), `React.${expectedHook}`);
    assert.ok(ts.isArrowFunction(node.arguments[0]));
    return node.arguments[0].getText(source);
  };
  assert.equal(typeof rawChecker, "string");
  convertNative = new Function(
    "draftValues",
    "mergedFieldNames",
    "optionLabelProp",
    "valueOptions",
    "_commonUtil",
    "process",
    ` ${rawChecker};return (${closure("convert2LabelValues", "useCallback")})(draftValues);`,
  );
  displayNative = new Function(
    "mode",
    "mergedValues",
    "labelRender",
    "_util",
    `return (${closure("displayValues", "useMemo")})();`,
  );
});
after(async () => {
  if (temporary) await rm(temporary, { recursive: true, force: true });
});

function roundtrip(codec, logical, expected) {
  const stored = sparse.storedValue(codec, logical);
  assert.deepEqual(stored, expected);
  const transported = stored === undefined ? undefined : JSON.parse(JSON.stringify(stored));
  assert.deepEqual(sparse.logicalValue(codec, transported), logical);
  assert.deepEqual(sparse.storedValue(codec, sparse.logicalValue(codec, transported)), expected);
  return transported;
}

test("codec value keeps undefined, explicit null, negative zero and nonfinite payloads tagged across JSON", () => {
  for (const [logical, stored] of [
    [undefined, u],
    [null, n],
    [-0, num("-0")],
    [0, num("0")],
    [NaN, num("NaN")],
    [Infinity, num("Infinity")],
    [-Infinity, num("-Infinity")],
    [false, { kind: "boolean", scalar: false }],
    ["", str("")],
  ])
    roundtrip(dynamic, logical, stored);
  assert.equal(Object.is(sparse.logicalValue(dynamic, num("-0")), -0), true);
  assert.equal(Object.is(sparse.logicalValue(dynamic, num("0")), -0), false);
});
test("codec nullable outer pointer null and inner dynamic null retain different storage shapes", () => {
  const nullable = { kind: "value", nullable: true };
  roundtrip(nullable, null, null);
  assert.equal(sparse.logicalValue(nullable, n), null);
  roundtrip(nullable, undefined, u);
  roundtrip(
    { kind: "object", nullable: true, properties: { value: dynamic }, required: ["value"] },
    null,
    null,
  );
  roundtrip(
    { kind: "object", properties: { value: dynamic }, required: ["value"] },
    { value: null },
    { value: n },
  );
});
test("codec holey nested values distinguish missing slots, own undefined, null and negative zero", () => {
  const holey = new Array(5);
  holey[1] = undefined;
  holey[2] = null;
  holey[4] = -0;
  const logical = {
    absentLabel: undefined,
    label: null,
    list: holey,
    nested: { zero: -0, empty: "", flag: false },
  };
  const expected = obj({
    absentLabel: u,
    label: n,
    list: arr(5, { 1: u, 2: n, 4: num("-0") }),
    nested: obj({ zero: num("-0"), empty: str(""), flag: { kind: "boolean", scalar: false } }),
  });
  const stored = roundtrip(dynamic, logical, expected),
    restored = sparse.logicalValue(dynamic, stored);
  assert.equal(Object.hasOwn(restored.list, 0), false);
  assert.equal(Object.hasOwn(restored.list, 1), true);
  assert.equal(Object.hasOwn(restored.list, 3), false);
  assert.equal(Object.hasOwn(restored, "absentLabel"), true);
});
test("codec typed labelled objects keep dynamic field envelopes and omit only ordinary undefined fields", () => {
  roundtrip(labelled, { value: 0, label: undefined }, { value: num("0"), label: u });
  roundtrip(
    labelled,
    { value: "0", label: ["Array ", 0, false, null] },
    {
      value: str("0"),
      label: arr(4, { 0: str("Array "), 1: num("0"), 2: { kind: "boolean", scalar: false }, 3: n }),
    },
  );
  const mixed = {
    kind: "object",
    properties: { label: dynamic, ordinary: { kind: "string" } },
    additional: dynamic,
  };
  roundtrip(
    mixed,
    { label: undefined, other: { missing: undefined } },
    { label: u, other: obj({ missing: u }) },
  );
  assert.deepEqual(sparse.storedValue(mixed, { label: undefined, ordinary: undefined }), {
    label: u,
  });
});
test("codec sparse arrays preserve holes independently of explicit dynamic undefined elements", () => {
  const codec = { kind: "array", format: "sparse", items: dynamic };
  const logical = new Array(6);
  logical[0] = undefined;
  logical[2] = null;
  logical[5] = { value: -0, label: undefined };
  const stored = roundtrip(codec, logical, {
    length: 6,
    entries: { 0: u, 2: n, 5: obj({ value: num("-0"), label: u }) },
  });
  const restored = sparse.logicalValue(codec, stored);
  assert.equal(restored.length, 6);
  assert.equal(Object.hasOwn(restored, 0), true);
  assert.equal(Object.hasOwn(restored, 1), false);
  assert.throws(
    () => sparse.storedValue({ kind: "array", items: { kind: "string" } }, new Array(1)),
    /ordinary array.*holes/,
  );
  assert.throws(
    () => sparse.storedValue({ kind: "array", items: { kind: "string" } }, [undefined]),
    /ordinary array.*undefined/,
  );
});
test("codec malformed tagged payloads and sparse indices fail without normalizing them into defaults", () => {
  for (const wire of [
    { kind: "number", number: "bad" },
    { kind: "undefined", scalar: false },
    { kind: "array", array: { length: 1, items: { 1: n } } },
    { kind: "object", object: { fields: { a: { kind: "number", number: "1e999" } } } },
  ])
    assert.throws(() => sparse.logicalValue(dynamic, wire));
  for (const entries of [{ "01": n }, { "-1": n }, { 2: n }])
    assert.throws(
      () =>
        sparse.logicalValue(
          { kind: "array", format: "sparse", items: dynamic },
          { length: 2, entries },
        ),
      /sparse/,
    );
  assert.throws(
    () => sparse.storedValue({ kind: "object", properties: {} }, { unknown: null }),
    /unknown object key/,
  );
});

function nativeSelection(options, value, multiple) {
  const { valueOptions } = hook(nativeUseOptions, options, undefined, fields, [], undefined);
  const converted = convertNative(
    multiple && value === null ? [] : value,
    fields,
    undefined,
    valueOptions,
    common,
    { env: { NODE_ENV: "production" } },
  );
  const [cached] = hook(nativeUseCache, converted, valueOptions);
  return displayNative(
    multiple ? "multiple" : undefined,
    cached,
    undefined,
    require("@rc-component/util"),
  );
}
function nativeText(label) {
  return renderToStaticMarkup(React.createElement("span", null, label))
    .replace(/<[^>]+>/g, "")
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}
function prepare(options, value, valueCodec, multiple = false) {
  return ssr.prepareSSR({
    options,
    optionMetadata: [],
    fieldNames: fields,
    value,
    valueCodec,
    multiple,
    tags: false,
    labelInValue: true,
    optionLabelProp: "",
    search: "",
    filter: true,
    props: [],
  });
}
function compareInitial(options, logical, codec, multiple = false) {
  const stored = sparse.storedValue(codec, logical);
  const expected = nativeSelection(options, logical, multiple).map((item) => ({
    value: item.value,
    text: nativeText(item.label),
  }));
  const actual = prepare(options, JSON.parse(JSON.stringify(stored)), codec, multiple).map(
    (item) => ({ value: item.Value, text: item.Text }),
  );
  assert.deepEqual(actual, expected);
}
test("SSR nullable labelled initial models match locked native before any client adaptation", () => {
  const options = [
      { id: "a", text: "Alpha" },
      { id: "b", text: "Beta" },
    ],
    nullable = { ...labelled, nullable: true };
  for (const multiple of [false, true]) {
    compareInitial(options, null, nullable, multiple);
    compareInitial([...options, { id: null, text: "Null choice" }], null, nullable, multiple);
  }
  for (const label of [undefined, null, false, 0, "", ["A", 0, false, null]])
    compareInitial(options, { value: "a", label }, labelled);
  compareInitial(options, { value: undefined, label: undefined }, labelled);
  compareInitial(options, { value: null, label: null }, labelled);
});
test("SSR dynamic stored wrappers and typed labelled arrays decode exactly once with native numeric/string identity", () => {
  const options = [
    { id: 0, text: "Number zero" },
    { id: "0", text: "String zero" },
    { id: null, text: null },
  ];
  for (const logical of [
    undefined,
    null,
    { value: 0, label: undefined },
    { value: "0", label: undefined },
    { value: 0, label: null },
    { value: "0", label: false },
  ])
    compareInitial(options, logical, dynamic);
  const logical = [
    { value: 0, label: undefined },
    { value: "0", label: null },
  ];
  compareInitial(options, logical, { kind: "array", nullable: true, items: labelled }, true);
  compareInitial(options, logical, dynamic, true);
  assert.throws(
    () => prepare(options, obj({ value: num("NaN"), label: u }), dynamic),
    /selected value must be a safe string, number, null or undefined/,
  );
});
