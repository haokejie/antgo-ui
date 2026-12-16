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
const NativeCache = require("@rc-component/virtual-list/lib/utils/CacheMap").default;
const { useGetSize } = require("@rc-component/virtual-list/lib/hooks/useGetSize");
const {
  getSpinSize: nativeSpinSize,
} = require("@rc-component/virtual-list/lib/utils/scrollbarUtil");
const root = fileURLToPath(new URL("../../", import.meta.url));
const candidateSource = path.resolve(
  process.env.ANTGO_SELECT_VIRTUAL_SOURCE ||
    path.join(root, "internal/browser/shared/virtual-list.ts"),
);
let candidate;
let temp;
let nativeRange;
let nativeClamp;
let nativeHorizontalClamp;
let nativeHeightCorrection;
let nativeScrollStep;

async function parseNative(relative) {
  const filename = require.resolve(`@rc-component/virtual-list/lib/${relative}`);
  return ts.createSourceFile(
    filename,
    await readFile(filename, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
}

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

function hookCallback(source, node, hook) {
  assert.ok(node && ts.isCallExpression(node));
  assert.equal(node.expression.getText(source), `React.${hook}`);
  assert.ok(ts.isArrowFunction(node.arguments[0]));
  return node.arguments[0].getText(source);
}

// The range, clamp and scroll-step bodies below are taken from the installed
// locked package, including its boundary comparisons and retry decisions.
before(async () => {
  assert.equal(require("@rc-component/virtual-list/package.json").version, "1.6.0");
  assert.equal(require("react/package.json").version, "19.2.5");
  const source = await parseNative("List");
  const rangeNode = findOne(
    source,
    (node) =>
      ts.isVariableDeclaration(node) &&
      ts.isObjectBindingPattern(node.name) &&
      node.name.elements.some((element) => element.name.getText(source) === "fillerOffset"),
    "visible-range memo",
  );
  const sizeState = findOne(
    source,
    (node) =>
      ts.isVariableDeclaration(node) &&
      ts.isArrayBindingPattern(node.name) &&
      node.name.elements[0]?.getText(source) === "size",
    "initial holder size",
  );
  function scrollbarCondition(spinSize) {
    const render = findOne(
      source,
      (node) =>
        ts.isCallExpression(node) &&
        node.expression.getText(source) === "React.createElement" &&
        node.arguments[0]?.getText(source) === "_ScrollBar.default" &&
        node.arguments[1]?.getText(source).includes(`spinSize: ${spinSize}`),
      `${spinSize} render condition`,
    );
    assert.ok(ts.isBinaryExpression(render.parent));
    assert.equal(render.parent.operatorToken.kind, ts.SyntaxKind.AmpersandAmpersandToken);
    return render.parent.left.getText(source);
  }
  nativeRange = new Function(
    "data",
    "virtual",
    "height",
    "itemHeight",
    "scrollWidth",
    "offsetTop",
    "heights",
    "fillerInnerRef",
    "itemKey",
    "holderWidth",
    `const EMPTY_DATA = ${declaration(source, "EMPTY_DATA").getText(source)};
     const getKey = ${hookCallback(source, declaration(source, "getKey"), "useCallback")};
     const useVirtual = ${declaration(source, "useVirtual").getText(source)};
     const containerHeight = (${hookCallback(source, declaration(source, "containerHeight"), "useMemo")})();
     const inVirtual = ${declaration(source, "inVirtual").getText(source)};
     const mergedData = ${declaration(source, "mergedData").getText(source)};
     const range = (${hookCallback(source, rangeNode.initializer, "useMemo")})();
     const {scrollHeight} = range;
     const maxScrollHeight = ${declaration(source, "maxScrollHeight").getText(source)};
     const size = ${sizeState.initializer.arguments[0].getText(source)};
     if (holderWidth !== undefined) size.width = holderWidth;
     return {useVirtual, inVirtual, containerHeight, ...range, maxScrollHeight,
       verticalScrollbar: !!(${scrollbarCondition("verticalScrollBarSpinSize")}),
       horizontalScrollbar: !!(${scrollbarCondition("horizontalScrollBarSpinSize")})};`,
  );
  const clamp = findOne(
    source,
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "keepInRange",
    "keepInRange function",
  );
  nativeClamp = new Function(
    "newTop",
    "maxScrollHeight",
    `const maxScrollHeightRef = {current: maxScrollHeight};
     ${clamp.getText(source)}; return keepInRange(newTop);`,
  );
  nativeHorizontalClamp = new Function(
    "newLeft",
    "scrollWidth",
    "holderWidth",
    `const size = {width: holderWidth};
     const keepInHorizontalRange = ${declaration(source, "keepInHorizontalRange").getText(source)};
     return keepInHorizontalRange(newLeft);`,
  );
  const heightCorrection = findOne(
    source,
    (node) =>
      ts.isCallExpression(node) &&
      node.expression.getText(source) === "React.useLayoutEffect" &&
      node.arguments[0]?.getText(source).includes("const changedRecord = heights.getRecord()"),
    "first measured height correction",
  );
  nativeHeightCorrection = new Function(
    "heights",
    "mergedData",
    "start",
    "getKey",
    "itemHeight",
    "syncScrollTop",
    `return (${heightCorrection.arguments[0].getText(source)})();`,
  );

  const scrollSource = await parseNative("hooks/useScrollTo");
  const effect = findOne(
    scrollSource,
    (node) =>
      ts.isCallExpression(node) &&
      node.expression.getText(scrollSource) === "(0, _util.useLayoutEffect)",
    "scrollTo layout effect",
  );
  const getOffset = findOne(
    scrollSource,
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "getOffset",
    "getOffset function",
  );
  nativeScrollStep = new Function(
    "syncState",
    "containerRef",
    "data",
    "heights",
    "itemHeight",
    "getKey",
    "getSize",
    "collectHeight",
    "syncScrollTop",
    "setSyncState",
    "_util",
    "process",
    `const MAX_TIMES = ${declaration(scrollSource, "MAX_TIMES").getText(scrollSource)};
     ${getOffset.getText(scrollSource)}; return (${effect.arguments[0].getText(scrollSource)})();`,
  );

  temp = await mkdtemp(path.join(os.tmpdir(), "antgo-select-virtual-"));
  const output = path.join(temp, "virtual.mjs");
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
    "calculateRange",
    "keepInRange",
    "keepInHorizontalRange",
    "getHeightCorrection",
    "getSpinSize",
    "createSizeGetter",
    "calculateScrollTarget",
  ]) {
    assert.equal(typeof candidate[name], "function", `candidate export ${name}`);
  }
});

after(async () => {
  if (temp) await rm(temp, { recursive: true, force: true });
});

function SizeProbe({ data, getKey, heights, itemHeight, capture }) {
  capture(useGetSize(data, getKey, heights, itemHeight));
  return null;
}

function nativeSizeGetter(data, getKey, heights, itemHeight) {
  let result;
  renderToString(
    React.createElement(SizeProbe, {
      data,
      getKey,
      heights,
      itemHeight,
      capture(value) {
        result = value;
      },
    }),
  );
  return result;
}

function inputData(input) {
  const count = input.itemCount;
  if (count === null || count === undefined) return count;
  return Array.from({ length: count }, (_, index) => ({
    key: input.itemKeys === undefined ? index : input.itemKeys[index],
  }));
}

function heightCache(heights) {
  const cache = new NativeCache();
  if (heights instanceof Map) {
    for (const [key, value] of heights) cache.set(key, value);
  } else if (heights) {
    // Reflect keys preserves symbol cache entries, which native Object.values
    // intentionally excludes from containerHeight.
    for (const key of Reflect.ownKeys(heights)) cache.set(key, heights[key]);
  }
  return cache;
}

function rangeExpected(input) {
  return nativeRange(
    inputData(input),
    input.virtual,
    input.height,
    input.itemHeight,
    input.scrollWidth,
    input.scrollTop,
    heightCache(input.heights),
    { current: { offsetHeight: input.fillerHeight } },
    "key",
    input.holderWidth,
  );
}

function compareRange(input) {
  const expected = rangeExpected(input);
  if (input.itemKeys) Object.freeze(input.itemKeys);
  const originalHeights = input.heights instanceof Map ? [...input.heights] : input.heights;
  const actual = candidate.calculateRange(input);
  assert.deepEqual(actual, expected, `range ${JSON.stringify(input)}`);
  if (input.heights instanceof Map) assert.deepEqual([...input.heights], originalHeights);
  return actual;
}

test("range boundaries preserve inclusive start, strict end and the extra motion item", () => {
  const base = { itemCount: 12, height: 50, itemHeight: 20, scrollTop: 0 };
  for (const scrollTop of [
    -5, 0, 19.999, 20, 20.001, 40, 60, 189.999, 190, 220, 240, 240.001, 500,
  ]) {
    compareRange({ ...base, scrollTop });
  }
  assert.deepEqual(
    [compareRange(base).start, compareRange(base).end, compareRange(base).offset],
    [0, 3, 0],
  );
  assert.equal(compareRange({ ...base, scrollTop: 20 }).start, 0);
  assert.equal(compareRange({ ...base, scrollTop: 20.001 }).start, 1);
  const outside = compareRange({ ...base, itemCount: 4, scrollTop: 500 });
  assert.equal(outside.start, 0);
  assert.equal(outside.offset, 0);
});

test("virtual disabled, zero dimensions and nonoverflow paths use the native filler height", () => {
  const base = { itemCount: 2, height: 60, itemHeight: 20, scrollTop: 40, fillerHeight: 43.25 };
  for (const patch of [
    {},
    { virtual: false },
    { virtual: true },
    { height: 0 },
    { height: undefined },
    { itemHeight: 0 },
    { itemHeight: undefined },
    { fillerHeight: 0 },
    { fillerHeight: undefined },
    { height: 40 },
    { height: 39.999 },
    { scrollWidth: 120, holderWidth: 80 },
    { scrollWidth: 80, holderWidth: 120 },
  ]) {
    compareRange({ ...base, ...patch });
  }
  assert.equal(compareRange(base).scrollHeight, 43.25);
  assert.equal(compareRange({ ...base, virtual: false }).scrollHeight, undefined);
});

test("missing, null and empty data preserve distinct native virtual states", () => {
  for (const itemCount of [undefined, null, 0, 1]) {
    for (const scrollWidth of [undefined, 0, 200]) {
      for (const virtual of [undefined, false]) {
        compareRange({
          itemCount,
          height: 40,
          itemHeight: 20,
          scrollTop: 50,
          scrollWidth,
          virtual,
          fillerHeight: 17,
          holderWidth: 100,
        });
      }
    }
  }
  const empty = compareRange({ itemCount: 0, height: 40, itemHeight: 20, scrollTop: 0 });
  assert.equal(empty.end, -1);
  const horizontal = compareRange({
    itemCount: 0,
    height: 40,
    itemHeight: 20,
    scrollTop: 0,
    scrollWidth: 100,
  });
  assert.equal(horizontal.end, -1);
  assert.equal(horizontal.offset, 0);
});

test("measured, fractional and zero heights replace estimates without rounding", () => {
  const heights = new Map([
    ["a", 10.03125],
    ["b", 0],
    ["c", 43.75],
    ["e", 16.5],
  ]);
  const base = {
    itemCount: 6,
    itemKeys: ["a", "b", "c", "d", "e", "f"],
    height: 32.125,
    itemHeight: 24,
    heights,
  };
  for (const scrollTop of [
    0, 10.03124, 10.03125, 10.03126, 53.78124, 53.78125, 53.78126, 94.28125, 118.28125, 200,
  ]) {
    compareRange({ ...base, scrollTop });
  }
  assert.equal(compareRange({ ...base, scrollTop: 0 }).scrollHeight, 118.28125);
});

test("height cache key coercion, residual measurements and missing item keys match native CacheMap", () => {
  const collision = new Map([
    [1, 12],
    ["1", 36],
    ["__proto__", 9],
    ["toString", 18],
    ["removed", 100],
  ]);
  const base = {
    itemCount: 5,
    itemKeys: [1, "1", "__proto__", "toString", "missing"],
    height: 80,
    itemHeight: 20,
    scrollTop: 32,
  };
  compareRange({ ...base, heights: collision });
  const object = Object.assign(Object.create(null), {
    1: 36,
    __proto__: 9,
    toString: 18,
    removed: 100,
  });
  Object.defineProperty(object, "__proto__", { value: 9, enumerable: true });
  compareRange({ ...base, heights: object });
  compareRange({
    ...base,
    itemKeys: [1],
    heights: new Map([
      [undefined, 7],
      ["removed", 100],
    ]),
  });
  compareRange({ ...base, heights: new Map([[1, undefined]]) });
  const symbol = Symbol("measured");
  compareRange({
    ...base,
    itemKeys: [symbol, "1", "a", "b", "c"],
    heights: new Map([[symbol, 32]]),
  });
  const residual = compareRange({
    itemCount: 1,
    height: 60,
    itemHeight: 20,
    scrollTop: 0,
    heights: new Map([["removed", 100]]),
  });
  assert.equal(residual.inVirtual, true);
  assert.equal(residual.scrollHeight, 20);
});

test("dynamic measurements, data shrink and item reorder retain the same range computation", () => {
  const heights = new Map();
  const base = {
    itemCount: 8,
    itemKeys: ["a", "b", "c", "d", "e", "f", "g", "h"],
    height: 70,
    itemHeight: 24,
    scrollTop: 96,
    heights,
  };
  compareRange(base);
  for (const entry of [
    ["a", 12],
    ["c", 42.5],
    ["d", 0],
    ["a", 28],
    ["h", 80],
  ]) {
    heights.set(...entry);
    compareRange(base);
  }
  compareRange({ ...base, itemCount: 2, itemKeys: ["a", "c"] });
  compareRange({ ...base, itemCount: 4, itemKeys: ["h", "c", "a", "new"] });
  compareRange({ ...base, height: 100, itemHeight: 32, scrollTop: 0 });
});

test("vertical and horizontal clamp retain the native ordering and nonfinite boundaries", () => {
  for (const max of [-20, 0, 0.125, 50, Number.NaN, Number.POSITIVE_INFINITY]) {
    for (const top of [-10, 0, 0.03125, 40, 100, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.deepEqual(candidate.keepInRange(top, max), nativeClamp(top, max));
    }
  }
  for (const [width, holder] of [
    [undefined, 80],
    [0, 80],
    [40, 80],
    [80, 80],
    [100.125, 80],
  ]) {
    for (const left of [-10, 0, 0.03125, 20, 100, Number.NaN]) {
      assert.deepEqual(
        candidate.keepInHorizontalRange(left, width, holder),
        nativeHorizontalClamp(left, width, holder),
      );
    }
  }
  assert.equal(candidate.keepInHorizontalRange(10, 40, 80), -40);
});

test("first measured start-item correction respects strict keys and native record conditions", () => {
  const base = {
    start: 1,
    itemCount: 3,
    itemKeys: ["a", "b", "c"],
    itemHeight: 24,
    heights: new Map([["b", 37.5]]),
  };
  for (const patch of [
    { changes: new Map([["b", undefined]]) },
    { changes: new Map([["b", 24]]) },
    { changes: new Map([["a", undefined]]) },
    {
      changes: new Map([
        ["b", undefined],
        ["a", undefined],
      ]),
    },
    { changes: new Map() },
    { changes: new Map([["b", undefined]]), itemCount: 0 },
    { changes: new Map([["b", undefined]]), start: 5 },
    { changes: new Map([[1, undefined]]), itemKeys: [0, "1", 2], heights: new Map([[1, 37.5]]) },
    {
      changes: new Map([[undefined, undefined]]),
      itemKeys: ["a"],
      heights: new Map([[undefined, 10]]),
    },
  ]) {
    const input = { ...base, ...patch };
    const cache = heightCache(input.heights);
    cache.diffRecords = new Map(input.changes);
    let expected;
    nativeHeightCorrection(
      cache,
      inputData(input),
      input.start,
      (item) => item.key,
      input.itemHeight,
      (update) => {
        expected = update(0);
      },
    );
    assert.deepEqual(candidate.getHeightCorrection(input), expected);
    assert.equal(cache.getRecord().size, 0, "native consumes each measured-change record");
  }
});

test("size getter preserves cumulative heights, missing endpoints and same-render query caching", () => {
  for (const itemHeight of [0, 20, 24.125, undefined]) {
    const itemKeys = ["a", "b", "c", "d", "e"];
    const heights = new Map([
      ["a", 10.03125],
      ["c", 0],
      ["e", 37.5],
    ]);
    const data = itemKeys.map((key) => ({ key }));
    const expected = nativeSizeGetter(data, (item) => item.key, heightCache(heights), itemHeight);
    const actual = candidate.createSizeGetter(itemKeys, heights, itemHeight);
    for (const args of [
      ["a"],
      ["a", "c"],
      ["d", "e"],
      ["b"],
      ["e", "a"],
      ["missing"],
      ["a", "missing"],
      ["missing", "e"],
      ["b", undefined],
    ]) {
      assert.deepEqual(actual(...args), expected(...args));
    }
  }
});

test("size getter retains duplicate and NaN key behavior, then resets for a new render", () => {
  for (const itemKeys of [[1, "1", 1, "x"], [Number.NaN, "x", undefined, "x"], []]) {
    const heights = new Map([
      [1, 16],
      ["1", 23.5],
      ["x", 30],
      [undefined, 11],
    ]);
    const data = itemKeys.map((key) => ({ key }));
    const expected = nativeSizeGetter(data, (item) => item.key, heightCache(heights), 20);
    const actual = candidate.createSizeGetter(itemKeys, heights, 20);
    for (const args of [
      [1],
      ["1"],
      [Number.NaN],
      [Number.NaN],
      ["x"],
      [1],
      [undefined],
      ["x", undefined],
      ["absent"],
    ]) {
      assert.deepEqual(actual(...args), expected(...args));
    }
    heights.set("x", 45.125);
    const nextKeys = [...itemKeys].reverse();
    const nextExpected = nativeSizeGetter(
      nextKeys.map((key) => ({ key })),
      (item) => item.key,
      heightCache(heights),
      24,
    );
    const nextActual = candidate.createSizeGetter(nextKeys, heights, 24);
    for (const args of [["x"], [1], [undefined], ["absent"]]) {
      assert.deepEqual(nextActual(...args), nextExpected(...args));
    }
  }
});

test("scrollbar thumb size retains native flooring, minimum and zero-range behavior", () => {
  assert.equal(candidate.getSpinSize(), nativeSpinSize());
  for (const containerSize of [undefined, 0, 1, 24.125, 100, 400]) {
    for (const scrollRange of [undefined, 0, 30, 100, 399.5, 1000, Number.POSITIVE_INFINITY]) {
      assert.deepEqual(
        candidate.getSpinSize(containerSize, scrollRange),
        nativeSpinSize(containerSize, scrollRange),
      );
    }
  }
});

function scrollExpected(input) {
  const data = input.itemKeys.map((key) => ({ key }));
  const heights = heightCache(input.heights);
  const getKey = (item) => item.key;
  const getSize = nativeSizeGetter(data, getKey, heights, input.itemHeight);
  const result = {
    collectHeight: false,
    targetTop: null,
    nextState: undefined,
    reachedLimit: false,
  };
  nativeScrollStep(
    input.state,
    {
      current:
        input.containerAvailable === false
          ? null
          : { clientHeight: input.height, scrollTop: input.scrollTop },
    },
    data,
    heights,
    input.itemHeight,
    getKey,
    getSize,
    () => {
      result.collectHeight = true;
    },
    (top) => {
      result.targetTop = top;
    },
    (update) => {
      result.nextState = typeof update === "function" ? update(input.state) : update;
    },
    {
      warning: (valid) => {
        assert.equal(valid, false);
        result.reachedLimit = true;
      },
    },
    { env: { NODE_ENV: "test" } },
  );
  return result;
}

function scrollActual(input) {
  if (input.state) Object.freeze(input.state);
  Object.freeze(input.itemKeys);
  const getSize = candidate.createSizeGetter(input.itemKeys, input.heights, input.itemHeight);
  return candidate.calculateScrollTarget({ ...input, getSize });
}

function compareScroll(input) {
  const expected = scrollExpected(input);
  const actual = scrollActual(input);
  assert.deepEqual(actual, expected);
  return actual;
}

test("scroll target matches actual top, bottom and auto effects across measured and estimated rows", () => {
  const base = {
    itemKeys: ["a", "b", "c", "d", "e"],
    heights: new Map([
      ["a", 10],
      ["b", 35.5],
      ["d", 0],
    ]),
    itemHeight: 24,
    height: 50,
    scrollTop: 20,
  };
  for (const originAlign of [undefined, "auto", "top", "bottom"]) {
    for (const index of [0, 1, 2, 4, 99, -1]) {
      for (const offset of [0, -3, 0.03125, 12, Number.NaN, Number.POSITIVE_INFINITY]) {
        compareScroll({ ...base, state: { times: 0, index, offset, originAlign } });
      }
    }
  }
  compareScroll({
    ...base,
    heights: new Map(),
    state: { times: 0, index: 2, offset: 0, originAlign: "top" },
  });
  compareScroll({
    ...base,
    itemKeys: [],
    state: { times: 0, index: 0, offset: 0, originAlign: "bottom" },
  });
  compareScroll({
    ...base,
    height: 0,
    state: { times: 0, index: 1, offset: 3, originAlign: "top" },
  });
});

test("scroll state retries preserve key identity, previous top, container absence and the fixed limit", () => {
  const base = {
    itemKeys: [1, "1", "a", "b"],
    heights: new Map([
      [1, 20],
      ["1", 30],
      ["a", 40],
      ["b", 20],
    ]),
    itemHeight: 24,
    height: 50,
    scrollTop: 0,
  };
  const states = [
    null,
    { times: 0, index: -1, key: 1, offset: 0, originAlign: "top" },
    { times: 0, index: -1, key: "1", offset: 0, originAlign: "top" },
    { times: 0, index: -1, key: "missing", offset: 0 },
    { times: 1, index: 2, offset: 5, originAlign: "auto", targetAlign: "bottom", lastTop: 50 },
    { times: 2, index: 2, offset: 5, originAlign: "auto", targetAlign: "bottom", lastTop: 55 },
    { times: 9, index: 2, offset: 5, originAlign: "top" },
    { times: 10, index: 2, offset: 5, originAlign: "top" },
    { times: 11, index: 2, offset: 5, originAlign: "top" },
  ];
  for (const state of states) {
    compareScroll({ ...base, state });
    compareScroll({ ...base, state, containerAvailable: false });
  }
  let state = { times: 0, index: 3, offset: 2, originAlign: "auto" };
  let scrollTop = 0;
  for (let pass = 0; pass < 4; pass++) {
    const result = compareScroll({ ...base, state, scrollTop });
    if (result.targetTop !== null) scrollTop = result.targetTop;
    if (result.nextState === undefined) break;
    state = result.nextState;
  }
});

test("scroll offset callback sees original align and a real cached size getter on every pass", () => {
  const calls = [];
  const offset = (info) => {
    assert.equal(typeof info.getSize, "function");
    const first = info.getSize("b");
    const group = info.getSize("a", "c");
    calls.push({ align: info.align, first, group });
    return (group.bottom - group.top) / 8;
  };
  const base = {
    itemKeys: ["a", "b", "c", "d"],
    heights: new Map([
      ["a", 10.03125],
      ["b", 30],
      ["c", 42.5],
    ]),
    itemHeight: 24,
    height: 50,
    scrollTop: 0,
  };
  for (const patch of [
    {},
    { originAlign: "auto" },
    { originAlign: "top" },
    { originAlign: "bottom" },
    { originAlign: "auto", targetAlign: "bottom", times: 1 },
  ]) {
    const input = { ...base, state: { times: 0, index: 2, offset, ...patch } };
    calls.length = 0;
    const expected = scrollExpected(input);
    const expectedCalls = [...calls];
    calls.length = 0;
    const actual = scrollActual(input);
    assert.deepEqual(actual, expected);
    assert.deepEqual(calls, expectedCalls);
    assert.equal(calls.length, 1);
    if (actual.nextState) assert.equal(actual.nextState.offset, offset);
  }
});
