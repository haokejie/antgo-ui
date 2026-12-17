import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url),
  React = require("react"),
  { renderToStaticMarkup } = require("react-dom/server"),
  native = require("@rc-component/input-number").default,
  mini = require("@rc-component/mini-decimal"),
  ts = require("typescript-ast");
let directory, candidate, nativeStep, nativeWheel;
before(async () => {
  assert.equal(require("antd/package.json").version, "6.7.4");
  assert.equal(require("@rc-component/input-number/package.json").version, "1.8.1");
  assert.equal(require("@rc-component/mini-decimal/package.json").version, "1.1.4");
  directory = await mkdtemp(path.join(tmpdir(), "antgo-inputnumber-"));
  const output = path.join(directory, "logic.mjs");
  await build({
    entryPoints: [new URL("../../components/inputnumber/logic.ts", import.meta.url).pathname],
    outfile: output,
    bundle: true,
    platform: "node",
    format: "esm",
    nodePaths: [new URL("node_modules", import.meta.url).pathname],
  });
  candidate = await import(pathToFileURL(output).href);
  const source = await readFile(
      require.resolve("@rc-component/input-number/es/InputNumber.js"),
      "utf8",
    ),
    tree = ts.createSourceFile("InputNumber.js", source, ts.ScriptTarget.Latest, true),
    declarations = new Map(),
    functions = new Map();
  function visit(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer)
      declarations.set(node.name.text, node.initializer.getText(tree));
    if (ts.isFunctionDeclaration(node) && node.name)
      functions.set(node.name.text, node.getText(tree));
    ts.forEachChild(node, visit);
  }
  visit(tree);
  const names = [
    "getDecimalValue",
    "getDecimalIfValidate",
    "getPrecision",
    "getRangeValue",
    "isInRange",
    "upDisabled",
    "downDisabled",
    "triggerValueUpdate",
    "onInternalStep",
  ];
  for (const name of names) assert.ok(declarations.has(name), `missing locked ${name}`);
  for (const name of ["setUncontrolledDecimalValue", "setInputValue"])
    assert.ok(functions.has(name));
  const wheelNames = [
    "WHEEL_STEP_DISTANCE",
    "WHEEL_LINE_HEIGHT",
    "WHEEL_PAGE_HEIGHT",
    "WHEEL_DELTA_RESET_INTERVAL",
    "getWheelDeltaY",
    "onInternalWheel",
  ];
  for (const name of wheelNames) assert.ok(declarations.has(name), `missing locked ${name}`);
  nativeWheel = new Function(`
    const wheelDeltaRef={current:0},wheelTimestampRef={current:0},useEvent=fn=>fn;
    let direction;
    const onInternalStep=up=>{direction=up};
    ${wheelNames.map((name) => `const ${name}=${declarations.get(name)};`).join("\n")}
    return event=>{direction=undefined;onInternalWheel(event);return direction;}
  `);
  nativeStep = new Function(
    "getMiniDecimal",
    "getNumberPrecision",
    "toFixed",
    "getDecupleSteps",
    "props",
    "up",
    "emitter",
    "shift",
    `
    const {value,defaultValue,min,max,step=1,precision,stringMode,readOnly,disabled}=props;
    const React={useCallback:fn=>fn,useMemo:fn=>fn()},useEvent=fn=>fn;
    const events=[];let decimalValue=getMiniDecimal(value??defaultValue);
    const setDecimalValue=next=>{decimalValue=next},setInternalInputValue=()=>{},mergedFormatter=value=>value;
    const shiftKeyRef={current:shift},userTypingRef={current:false},inputRef={current:{focus(){}}};
    const onChange=value=>events.push({kind:'change',value}),onStep=(value,info)=>events.push({kind:'step',value,...info});
    const getDecimalValue=${declarations.get("getDecimalValue")},getDecimalIfValidate=${declarations.get("getDecimalIfValidate")};
    const maxDecimal=getDecimalIfValidate(max),minDecimal=getDecimalIfValidate(min);
    ${["setUncontrolledDecimalValue", "setInputValue"].map((name) => functions.get(name)).join("\n")}
    ${names
      .slice(2)
      .map((name) => `const ${name}=${declarations.get(name)};`)
      .join("\n")}
    onInternalStep(up,emitter);return events;
  `,
  ).bind(
    null,
    mini.default,
    mini.getNumberPrecision,
    mini.toFixed,
    require("@rc-component/input-number/lib/utils/numberUtil").getDecupleSteps,
  );
});
after(async () => {
  if (directory) await rm(directory, { recursive: true, force: true });
});
const defaults = {
  value: undefined,
  defaultValue: undefined,
  min: undefined,
  max: undefined,
  step: 1,
  stringMode: false,
  disabled: false,
  readOnly: false,
};
function attr(html, name) {
  return html.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null;
}
test("SSR初值直接对照锁定rc真实渲染，stringMode不经过浮点数", () => {
  const cases = [
    {},
    {
      defaultValue: "9007199254740993.0000000000000000001",
      stringMode: true,
      step: "0.0000000000000000001",
    },
    { value: "0.10000000000000000000001", stringMode: true, precision: 23 },
    { value: -1.555, precision: 2 },
    { value: null, defaultValue: 5 },
    { defaultValue: "abc" },
    { defaultValue: "1." },
    { defaultValue: 100, min: 1, max: 9 },
    { value: 1e-105, step: 1e-106 },
    { value: "-0.00", decimalSeparator: "," },
  ];
  for (const entry of cases) {
    const options = { ...defaults, ...entry },
      view = candidate.createNumberState(options).view(),
      html = renderToStaticMarkup(React.createElement(native, entry)),
      input = html.match(/<input\s[^>]*>/)?.[0];
    assert.ok(input);
    const expected = renderToStaticMarkup(
      React.createElement("input", { value: view.input, readOnly: true }),
    );
    assert.equal(attr(input, "value"), attr(expected, "value"), JSON.stringify(entry));
    assert.equal(attr(input, "aria-valuenow"), view.value, JSON.stringify(entry));
    assert.equal(html.includes("rc-input-number-not-a-number"), view.nan);
    assert.equal(html.includes("rc-input-number-out-of-range"), view.outOfRange);
  }
});
test("private parent formatter follows the native formatter boundary and retains typing info", () => {
  const calls = [];
  const formatter = (value, info) => {
    calls.push({ value, ...info });
    return info.userTyping ? info.input : `${value}%`;
  };
  const state = candidate.createNumberState({
    ...defaults,
    value: 25,
    parentFormatter: formatter,
    hasParentFormatter: () => true,
  });
  const nativeInput = renderToStaticMarkup(
    React.createElement(native, { value: 25, formatter }),
  ).match(/<input\s[^>]*>/)?.[0];
  assert.ok(nativeInput);
  assert.equal(state.view().input, attr(nativeInput, "value"));
  state.typing(true);
  state.collect("2.");
  assert.equal(state.view().input, "2.");
  state.external(25);
  assert.equal(state.view().input, "2.");
  state.external(2);
  assert.equal(state.view().input, "2.");
  state.flush();
  assert.equal(state.view().input, "2%");
  assert.ok(calls.some((call) => call.userTyping && call.input === "2."));
});

test("精确步进、shift、范围与舍入事件直接执行锁定原函数", () => {
  const cases = [
    { defaultValue: 0.1, step: 0.2 },
    {
      defaultValue: "9007199254740993.0000000000000000001",
      step: "0.0000000000000000001",
      stringMode: true,
    },
    { value: 3, max: 3.8, precision: 0 },
    { defaultValue: -3, min: -3.8, precision: 0 },
    { defaultValue: null },
    { defaultValue: 2, readOnly: true },
    { defaultValue: 2, disabled: true },
    { value: 0, min: 0, max: 1 },
    { defaultValue: "1.25", step: "0.05", stringMode: true },
  ];
  for (const entry of cases)
    for (const up of [false, true])
      for (const shift of [false, true]) {
        const options = { ...defaults, ...entry };
        const actual = candidate.createNumberState(options).step(up, "keyboard", shift),
          expected = nativeStep(options, up, "keyboard", shift);
        assert.deepEqual(actual, expected, JSON.stringify({ entry, up, shift }));
      }
});
test("输入保未完成小数、空值、组合态与受控effect，snapshot不播种另一值源", () => {
  const state = candidate.createNumberState({ ...defaults, value: 1 });
  state.typing(true);
  assert.deepEqual(state.collect("1."), [{ kind: "input", value: "1." }]);
  state.external(1);
  assert.equal(state.view().input, "1.");
  const saved = state.snapshot(),
    newProps = candidate.createNumberState({ ...defaults, value: 2 });
  newProps.restore(saved);
  newProps.external(2);
  assert.equal(newProps.view().input, "2");
  const oldFormat = candidate.createNumberState({ ...defaults, value: 1.2, precision: 1 }),
    newFormat = candidate.createNumberState({ ...defaults, value: 1.2, precision: 3 });
  newFormat.restore(oldFormat.snapshot());
  newFormat.external(1.2);
  assert.equal(newFormat.view().input, "1.200");
  state.composition(true);
  assert.deepEqual(state.collect("12"), [{ kind: "input", value: "12" }]);
  state.composition(false);
  assert.deepEqual(state.collect("12"), [
    { kind: "change", value: 12 },
    { kind: "input", value: "12" },
  ]);
  state.external(12);
  assert.deepEqual(state.collect(""), [
    { kind: "change", value: null },
    { kind: "input", value: "" },
  ]);
  assert.throws(() => state.restore({ ...saved, unexpected: true }), /invalid/);
});
test("formatter/parser复用expr并明确拒绝错返回，不截断精度或吞异常", () => {
  const get = (name) => ({ op: "get", args: [{ op: "value" }, { op: "literal", value: name }] }),
    format = { op: "string", args: [get("value")] };
  const state = candidate.createNumberState({
    ...defaults,
    defaultValue: "10000000000000001.1",
    stringMode: true,
    formatter: format,
    parser: { op: "trim", args: [{ op: "value" }] },
  });
  assert.equal(state.view().input, "10000000000000001.1");
  assert.deepEqual(state.collect(" 2.1 "), [
    { kind: "change", value: "2.1" },
    { kind: "input", value: " 2.1 " },
  ]);
  assert.equal(state.view().input, "2.1");
  assert.throws(
    () => candidate.createNumberState({ ...defaults, formatter: { op: "literal", value: false } }),
    /formatter must return/,
  );
  const malformed = candidate.createNumberState({
    ...defaults,
    parser: { op: "literal", value: { bad: 1 } },
  });
  assert.throws(() => malformed.collect("1"), /expected number/);
});

test("exact model input never coerces scientific notation or fractional IDs through Number", () => {
  for (const [kind, text, step, next, drafts] of [
    ["bigint", "9007199254740993", "1", "9007199254740994", ["1.5", "9007199254740993e2"]],
    [
      "decimal",
      "0.000000000000000001",
      "0.000000000000000001",
      "0.000000000000000002",
      ["1e-9", "NaN"],
    ],
  ]) {
    const codec = { kind, nullable: true };
    const raw = { kind, text };
    const model = candidate.createNumberState({
      valueCodec: codec,
      value: candidate.readNumber(codec, raw),
      step,
      stringMode: true,
    });
    for (const draft of drafts) {
      assert.deepEqual(model.collect(draft), [{ kind: "input", value: draft }]);
      assert.deepEqual(model.flush(), []);
      assert.equal(model.view().input, text);
    }
    const change = model.step(true, "keyboard")[0];
    assert.equal(change.kind, "change");
    assert.deepEqual(candidate.changeValue(codec, change.value), { kind, text: next });
    assert.equal(candidate.changeValue(codec, null), null);
    assert.throws(() => candidate.changeValue(codec, 1.5));
    assert.throws(() => candidate.readNumber(codec, text));
  }
});

test("clear emits null once for numeric input and restores a controlled display", () => {
  const empty = [{ kind: "change", value: null }];
  const input = candidate.createNumberState({ ...defaults, defaultValue: 8 });
  assert.deepEqual(input.clear(), empty);
  assert.equal(input.view().input, "");
  input.collect("-");
  assert.deepEqual(input.clear(), []);
  assert.equal(input.view().input, "");
  const controlled = candidate.createNumberState({ ...defaults, value: "123", stringMode: true });
  assert.deepEqual(controlled.clear(), empty);
  assert.equal(controlled.view().input, "123");
  for (const prop of ["disabled", "readOnly"]) {
    const state = candidate.createNumberState({ ...defaults, defaultValue: 8, [prop]: true });
    assert.deepEqual(state.clear(), []);
    assert.equal(state.view().input, "8");
  }
});

test("滚轮逐事件对照锁定实现的单位换算、方向切换、余量和超时", () => {
  const state = candidate.createNumberState(defaults);
  const native = nativeWheel();
  for (const [timeStamp, deltaMode, deltaY] of [
    [10, 0, 45],
    [20, 0, 50],
    [30, 0, 0],
    [40, 0, 10],
    [50, 1, 2],
    [60, 0, -20],
    [70, 1, -2],
    [80, 2, -1],
    [90, 0, -1],
    [300, 0, -40],
    [500, 0, -60],
    [501, 0, 80],
  ]) {
    const event = { timeStamp, deltaMode, deltaY };
    assert.equal(state.wheel(event), native(event), JSON.stringify(event));
  }
  const partial = state.snapshot();
  state.resetWheel();
  const small = { timeStamp: 502, deltaMode: 0, deltaY: 20 };
  assert.equal(state.wheel(small), undefined);
  state.restore(partial);
  assert.equal(state.wheel(small), false);
});
