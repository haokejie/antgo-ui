import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
const ts = require("typescript-ast");
const root = fileURLToPath(new URL("../../", import.meta.url));
const candidateSource = path.resolve(
  process.env.ANTGO_SELECT_OVERFLOW_SOURCE ||
    path.join(root, "internal/browser/shared/overflow.ts"),
);
let candidate, temp, nativeData, nativeCalculate, nativeItemStyle;

function findOne(source, predicate, description) {
  const matches = [];
  function visit(node) {
    if (predicate(node)) matches.push(node);
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.equal(matches.length, 1, `one native ${description}`);
  return matches[0];
}
function declaration(source, name) {
  return findOne(
    source,
    (node) =>
      ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === name,
    `declaration ${name}`,
  ).initializer;
}
function memo(source, name) {
  const node = declaration(source, name);
  assert.ok(
    (ts.isCallExpression(node) && node.expression.getText(source) === "(0, _react.useMemo)") ||
      (ts.isCallExpression(node) && node.expression.getText(source) === "React.useMemo"),
  );
  assert.ok(ts.isArrowFunction(node.arguments[0]));
  return node.arguments[0].getText(source);
}
async function sourceFile(relative) {
  const filename = require.resolve(`@rc-component/overflow/lib/${relative}.js`);
  return ts.createSourceFile(
    filename,
    await readFile(filename, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
}

// These are the actual locked memo/effect and Item style bodies. The adapters
// only supply their closure inputs and React setters; no fit algorithm is copied.
before(async () => {
  assert.equal(require("@rc-component/overflow/package.json").version, "1.0.1");
  assert.equal(require("@rc-component/select/package.json").version, "1.10.1");
  const source = await sourceFile("Overflow");
  const text = (name) => declaration(source, name).getText(source);
  nativeData = new Function(
    "data",
    "maxCount",
    "containerWidth",
    "displayCount",
    "restReady",
    "fullySSR",
    "itemWidth",
    `
    const RESPONSIVE=${text("RESPONSIVE")},INVALIDATE=${text("INVALIDATE")};
    const mergedContainerWidth=${text("mergedContainerWidth")};
    const mergedDisplayCount=(${memo(source, "mergedDisplayCount")})();
    const isResponsive=${text("isResponsive")};
    const shouldResponsive=${text("shouldResponsive")};
    const invalidate=${text("invalidate")};
    const showRest=${text("showRest")};
    const mergedData=(${memo(source, "mergedData")})();
    const omittedItems=(${memo(source, "omittedItems")})();
    const displayRest=${text("displayRest")};
    return {mergedData,omittedItems,mergedDisplayCount,isResponsive,shouldResponsive,showRest,invalidate,displayRest};`,
  );
  const functionText = (name) =>
    findOne(
      source,
      (node) => ts.isFunctionDeclaration(node) && node.name?.text === name,
      `function ${name}`,
    ).getText(source);
  const effect = findOne(
    source,
    (node) =>
      ts.isCallExpression(node) &&
      node.expression.getText(source) === "(0, _useLayoutEffect.default)" &&
      node.arguments[0]?.getText(source).includes("let totalWidth = prefixWidth + suffixWidth"),
    "overflow layout effect",
  );
  nativeCalculate = new Function(
    "measurement",
    "previous",
    `
    const {mergedData,dataCount,itemWidths,getKey,restWidth,prefixWidth,suffixWidth,suffix,fullySSR,containerWidth}=measurement;
    const data={length:dataCount},prevRestWidth=measurement.previousRestWidth;
    const {displayCount,suffixFixedStart,restReady}=previous;
    const output={displayCount,suffixFixedStart,restReady};
    const setDisplayCount=value=>{output.displayCount=value};
    const setRestReady=value=>{output.restReady=value};
    const setSuffixFixedStart=value=>{output.suffixFixedStart=value};
    const onVisibleChange=()=>{};
    const mergedContainerWidth=${text("mergedContainerWidth")};
    const mergedRestWidth=${text("mergedRestWidth")};
    ${functionText("getItemWidth")}
    ${functionText("updateDisplayCount")}
    (${effect.arguments[0].getText(source)})();return output;`,
  );
  const item = await sourceFile("Item");
  const styleBranch = findOne(
    item,
    (node) => ts.isIfStatement(node) && node.expression.getText(item) === "!invalidate",
    "Item overflow style",
  );
  nativeItemStyle = new Function(
    "responsive",
    "display",
    "order",
    "invalidate",
    `
    const UNDEFINED=undefined;
    const mergedHidden=${declaration(item, "mergedHidden").getText(item)};
    let overflowStyle;${styleBranch.getText(item)};return overflowStyle;`,
  );
  temp = await mkdtemp(path.join(os.tmpdir(), "antgo-select-overflow-"));
  const output = path.join(temp, "overflow.mjs");
  await build({
    entryPoints: [candidateSource],
    outfile: output,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "es2022",
  });
  candidate = await import(pathToFileURL(output).href);
});
after(async () => {
  if (temp) await rm(temp, { recursive: true, force: true });
});

const initial = () => ({ displayCount: null, suffixFixedStart: null, restReady: false });
const data = ["a", "b", "c", "d", "e"];
function compareData(values, maxCount, width, state = initial(), fullySSR = false, itemWidth = 10) {
  const actual = candidate.getOverflowData(values, maxCount, width, state, fullySSR, itemWidth);
  const expected = nativeData(
    values,
    maxCount,
    width,
    state.displayCount,
    state.restReady,
    fullySSR,
    itemWidth,
  );
  assert.deepEqual(actual, expected);
  assert.equal(
    actual.mergedData === values,
    expected.mergedData === values,
    "native source array identity",
  );
  return expected;
}
function measurement(overrides = {}) {
  return {
    mergedData: data,
    dataCount: data.length,
    containerWidth: 120,
    itemWidths: new Map(data.map((value) => [value, 30])),
    getKey: (item) => item,
    previousRestWidth: 20,
    restWidth: 20,
    prefixWidth: 0,
    suffixWidth: 4,
    suffix: true,
    fullySSR: false,
    ...overrides,
  };
}
function compareLayout(input, previous = initial()) {
  const before = structuredClone(previous);
  const actual = candidate.calculateOverflow(input, previous),
    expected = nativeCalculate(input, previous);
  assert.deepEqual(actual, expected);
  assert.deepEqual(previous, before, "previous React render snapshot is immutable");
  return expected;
}

test("Overflow unbounded and invalidate preserve the original data identity", () => {
  for (const max of [undefined, "invalidate"])
    for (const values of [[], data]) compareData(values, max, null);
});
test("Overflow responsive SSR follows missing width and explicit fullySSR independently", () => {
  for (const full of [false, true])
    for (const values of [[], data]) compareData(values, "responsive", null, initial(), full);
});
test("Overflow responsive measurement cap preserves fractional slice boundaries and live source objects", () => {
  for (const width of [0, 9.99999, 10, 29.99999, 30, 50, 501])
    compareData(data, "responsive", width);
});
test("Overflow numeric counts preserve native zero, fraction and negative slice behavior", () => {
  for (const count of [0, 1, 2.75, -1, 99, Number.POSITIVE_INFINITY, Number.NaN])
    compareData(data, count, 100);
});
test("Overflow omitted values use display count and restReady without assuming hidden means removed", () => {
  for (const count of [null, -1, 0, 1, 4, 99])
    for (const ready of [false, true])
      compareData(data, "responsive", 100, {
        displayCount: count,
        suffixFixedStart: 6,
        restReady: ready,
      });
});
test("Overflow missing item measurements stop at the native unready frontier", () => {
  for (const known of [0, 1, 2, 5]) {
    const widths = new Map(data.slice(0, known).map((key) => [key, 30]));
    for (const fullySSR of [false, true])
      compareLayout(measurement({ itemWidths: widths, fullySSR }));
  }
});
test("Overflow exact fit and final pair optimization honor prefix, suffix and rest widths", () => {
  for (const width of [39, 40, 69, 70, 99, 100, 129, 130, 159, 160, 190])
    compareLayout(measurement({ containerWidth: width, prefixWidth: 5, suffixWidth: 5 }));
  for (const values of [["a"], ["a", "b"]])
    for (const width of [29, 30, 34, 35, 59, 60, 64, 65])
      compareLayout(
        measurement({ mergedData: values, dataCount: values.length, containerWidth: width }),
      );
});
test("Overflow retains max previous rest width for fitting but uses current rest width for suffix position", () => {
  for (const oldWidth of [0, 20, 80])
    for (const currentWidth of [0, 10, 30, 90])
      compareLayout(
        measurement({ previousRestWidth: oldWidth, restWidth: currentWidth, containerWidth: 100 }),
      );
});
test("Overflow same-count same-suffix update leaves the old restReady unchanged", () => {
  const values = ["a", "b", "c"],
    input = measurement({
      mergedData: values,
      dataCount: 3,
      containerWidth: 80,
      itemWidths: new Map(values.map((value) => [value, 40])),
      suffixWidth: 10,
    });
  const result = compareLayout(input),
    previous = { ...result, restReady: false };
  assert.equal(compareLayout(input, previous).restReady, false);
});
test("Overflow oversized suffix resets positioning after its display-count calculation", () => {
  for (const suffix of [false, true])
    compareLayout(measurement({ containerWidth: 50, suffixWidth: 80, suffix }), {
      displayCount: 1,
      suffixFixedStart: 13,
      restReady: true,
    });
});
test("Overflow empty measured data resets count and suffix through the real layout effect", () => {
  compareLayout(measurement({ mergedData: [], dataCount: 0, itemWidths: new Map() }), {
    displayCount: 4,
    suffixFixedStart: 30,
    restReady: true,
  });
});
test("Overflow hidden zero-width and unknown-width phases preserve previous layout state", () => {
  for (const width of [0, null])
    compareLayout(measurement({ containerWidth: width }), {
      displayCount: 2,
      suffixFixedStart: 23,
      restReady: true,
    });
});
test("Overflow measurement history preserves typed Map keys, reordering, shrinking and removed size entries", () => {
  const keyObject = {},
    values = [1, "1", keyObject, "tail"],
    widths = new Map([
      [1, 21],
      ["1", 31],
      [keyObject, 41],
      ["tail", 51],
    ]);
  let state = initial();
  for (const width of [210, 100, 60, 0, 130, 55, 210])
    state = compareLayout(
      measurement({
        mergedData: values,
        dataCount: values.length,
        itemWidths: widths,
        containerWidth: width,
      }),
      state,
    );
  widths.delete("1");
  state = compareLayout(
    measurement({ mergedData: [keyObject, "1", 1], dataCount: 3, itemWidths: widths }),
    state,
  );
  widths.set("1", 17.03125);
  compareLayout(
    measurement({ mergedData: [keyObject, "1", 1], dataCount: 3, itemWidths: widths }),
    state,
  );
});
test("Overflow hidden Item style retains every undefined field and exact order/opacity/position", () => {
  for (const responsive of [false, 0, true, 3])
    for (const display of [false, true])
      for (const order of [-1, 0, 7, Number.MAX_SAFE_INTEGER])
        for (const invalidate of [false, true])
          assert.deepEqual(
            candidate.getOverflowItemStyle(responsive, display, order, invalidate),
            nativeItemStyle(responsive, display, order, invalidate),
          );
});
