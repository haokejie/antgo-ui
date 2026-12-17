import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { build } from "esbuild";
import * as time from "../../internal/pickertime/native_gen.mjs";

const require = createRequire(import.meta.url);
const dayjs = require("dayjs");
dayjs.extend(require("dayjs/plugin/utc"));
const adapter = require("@rc-component/picker/generate/dayjs").default;
const pickerRoot = path.resolve(path.dirname(require.resolve("@rc-component/picker")), "..");
const locale = require("@rc-component/picker/locale/en_US").default;
const value = (hour = 13, minute = 14, second = 15, millisecond = 123, day = 12) => ({
  kind: "local-datetime",
  civil: { year: 2026, month: 11, day, hour, minute, second, millisecond },
});
const now = value();
const native = (date) =>
  date &&
  dayjs
    .utc(`${date.civil.year}-${date.civil.month}-${date.civil.day}`)
    .hour(date.civil.hour)
    .minute(date.civil.minute)
    .second(date.civil.second)
    .millisecond(date.civil.millisecond);
const wire = (date) =>
  date === null
    ? null
    : {
        kind: "local-datetime",
        civil: {
          year: date.year(),
          month: date.month() + 1,
          day: date.date(),
          hour: date.hour(),
          minute: date.minute(),
          second: date.second(),
          millisecond: date.millisecond(),
        },
      };

function scheduler() {
  let next = 0;
  const frames = new Map(),
    timers = new Map();
  return {
    frames,
    timers,
    requestFrame(fn) {
      const id = ++next;
      frames.set(id, fn);
      return id;
    },
    cancelFrame(id) {
      frames.delete(id);
    },
    setDelay(fn, ms) {
      const id = ++next;
      timers.set(id, { fn, ms });
      return id;
    },
    clearDelay(id) {
      timers.delete(id);
    },
    isVisible: (element) => element.visible,
    frame() {
      for (const [id, fn] of [...frames]) {
        frames.delete(id);
        fn();
      }
    },
    timeout() {
      for (const [id, item] of [...timers]) {
        timers.delete(id);
        item.fn();
      }
    },
  };
}
// Original CJS modules run unchanged. Only React hooks and host scheduling/DOM
// are supplied here; source functions own unit, selection and scrolling rules.
function original(info = {}, clock = scheduler()) {
  const cache = new Map(),
    refs = [],
    slots = [];
  let cursor = 0,
    pending = [];
  const React = {
    useState: (value) => [value, () => {}],
    useEffect() {},
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useContext: (context) => context,
    useRef(initial) {
      const index = cursor++;
      if (!refs[index]) refs[index] = { current: initial };
      return refs[index];
    },
    forwardRef: (fn) => fn,
    isValidElement: () => false,
    createElement(type, props, ...children) {
      const { key, ...rest } = props || {};
      return {
        type,
        key,
        props: { ...rest, children: children.length === 1 ? children[0] : children },
      };
    },
  };
  const layout = (callback, deps) => {
    const index = cursor++,
      signature = JSON.stringify(deps);
    if (slots[index]?.signature !== signature) pending.push({ index, signature, callback });
  };
  const raf = (fn) => clock.requestFrame(fn);
  raf.cancel = (id) => clock.cancelFrame(id);
  const util = {
    isReactRenderable: require("@rc-component/util").isReactRenderable,
    warning() {},
    useEvent: (fn) => fn,
    useLayoutEffect: layout,
    raf,
    isVisible: clock.isVisible,
    isNonNullable: (value) => value !== null && value !== undefined,
  };
  function load(filename) {
    if (filename.endsWith("/PickerPanel/context.js"))
      return {
        PickerHackContext: {},
        usePanelContext: () => info,
        SharedPanelContext: {},
        useInfo: () => [info],
      };
    if (filename.endsWith("/PickerInput/context.js")) return { default: info, __esModule: true };
    if (filename.endsWith("/PickerPanel/DatePanel/index.js"))
      return { default: "date-panel", __esModule: true };
    if (cache.has(filename)) return cache.get(filename).exports;
    const module = { exports: {} },
      req = createRequire(filename);
    cache.set(filename, module);
    const localRequire = (name) => {
      if (name === "react") return React;
      if (name === "@rc-component/util") return util;
      const resolved = req.resolve(name);
      return resolved.startsWith(pickerRoot) ? load(resolved) : req(name);
    };
    new Function(
      "require",
      "module",
      "exports",
      "setTimeout",
      "clearTimeout",
      readFileSync(filename, "utf8"),
    )(localRequire, module, module.exports, clock.setDelay, clock.clearDelay);
    return module.exports;
  }
  util.useAllowClear = load(require.resolve("@rc-component/util/lib/hooks/useAllowClear")).default;
  const entry = (file) => load(path.join(pickerRoot, "lib", file)).default;
  return {
    entry,
    renderColumn(props, element) {
      cursor = 0;
      pending = [];
      const tree = entry("PickerPanel/TimePanel/TimePanelBody/TimeColumn.js")(props);
      tree.props.ref.current = element;
      for (const item of pending) {
        slots[item.index]?.cleanup?.();
        slots[item.index] = { signature: item.signature, cleanup: item.callback() };
      }
      return tree;
    },
    dispose() {
      for (const slot of slots) slot?.cleanup?.();
    },
  };
}
function configNative(spec) {
  const source = original();
  const filled = source.entry("PickerInput/hooks/useFilledProps.js")({
    ...spec.time,
    picker: spec.picker,
    showTime: spec.showTime,
    format: spec.format,
    needConfirm: spec.needConfirm,
    locale: spec.locale,
    generateConfig: adapter,
  });
  return {
    picker: filled[0].picker,
    internalPicker: filled[1],
    complexPicker: filled[2],
    needConfirm: filled[0].needConfirm,
    locale: filled[0].locale,
    showTime: filled[0].showTime,
    formatList: filled[3],
  };
}
function panelNative(input) {
  const events = [],
    info = {
      prefixCls: "ant-picker",
      classNames: {},
      styles: {},
      values: input.values.map(native),
      pickerValue: native(input.pickerValue),
      now: native(input.now),
      locale: input.locale,
      generateConfig: { ...adapter, getNow: () => native(input.now) },
      onSelect: (date) => events.push({ type: "select", value: wire(date) }),
      onHover: (date) => events.push({ type: "hover", value: wire(date) }),
    };
  const source = original(info),
    body = source.entry("PickerPanel/TimePanel/TimePanelBody/index.js")(input.time),
    columns = body.props.children.filter(Boolean);
  function tree(column) {
    return source.renderColumn(column.props, {
      addEventListener() {},
      removeEventListener() {},
      querySelector() {
        return null;
      },
    });
  }
  return {
    snapshot: columns.map((column) => ({
      type: column.props.type,
      value: column.props.value,
      ...(column.props.optionalValue === undefined
        ? {}
        : { optionalValue: column.props.optionalValue }),
      units: tree(column).props.children.map((li) => ({
        label: String(li.props.children.props.children),
        value: li.props["data-value"],
        disabled: li.props.className.split(" ").includes("ant-picker-time-panel-cell-disabled"),
        selected: li.props.className.split(" ").includes("ant-picker-time-panel-cell-selected"),
      })),
    })),
    step(action) {
      events.length = 0;
      const column = columns.find((c) => c.props.type === action.column);
      if (action.type === "leave") column.props.onHover(null);
      else {
        const li = tree(column).props.children.find(
          (li) => li.props["data-value"] === action.value,
        );
        if (action.type === "select") li.props.onClick();
        else li.props.onMouseEnter();
      }
      return [...events];
    },
  };
}
test("original useFilledProps controls time format, visibility and confirmation presence", () => {
  for (const props of [
    { picker: "time" },
    { picker: "time", format: "hh:mm A", needConfirm: false },
    { picker: "time", time: { showSecond: false, showMillisecond: true } },
    { picker: "date", showTime: true },
    {
      picker: "date",
      format: ["YYYY-MM-DD HH:mm", "YYYY/M/D HH:mm"],
      showTime: { minuteStep: 7, use12Hours: false },
    },
  ]) {
    const spec = { now, locale, ...props };
    assert.deepEqual(time.resolveTimeConfig(spec), configNative(spec));
  }
});
test("original TimePanelBody and TimeColumn own 12h, steps, disabled units and selection", () => {
  for (const options of [
    { use12Hours: true, minuteStep: 7, millisecondStep: 250, showMillisecond: true },
    { hourStep: 3, minuteStep: 15, secondStep: 10, hideDisabledOptions: true },
  ]) {
    const resolved = time.resolveTimeConfig({ now, locale, picker: "time", time: options });
    const disabledTime = () => ({
      disabledHours: () => [12, 15],
      disabledMinutes: (hour) => (hour === 13 ? [0, 14] : []),
      disabledSeconds: (_hour, minute) => (minute === 14 ? [15] : []),
      disabledMilliseconds: () => [0, 250],
    });
    const input = {
      now,
      locale: resolved.locale,
      values: [now],
      pickerValue: value(9),
      time: { ...resolved.showTime, disabledTime },
    };
    const oracle = panelNative(input),
      actual = time.buildTimePanel(input);
    assert.deepEqual(actual.columns, oracle.snapshot);
    for (const column of actual.columns)
      for (const unit of column.units.slice(0, 2)) {
        for (const type of ["select", "hover"]) {
          const action = { type, column: column.type, value: unit.value };
          assert.deepEqual(time.timeEvent(input, action), oracle.step(action));
        }
      }
  }
});
test("original DateTimePanel preserves clock before disabled-time alignment", () => {
  const options = time.resolveTimeConfig({
    now,
    locale,
    picker: "date",
    showTime: { minuteStep: 15 },
  }).showTime;
  const input = { now, locale, values: [value(13, 29)], pickerValue: value(8), time: options };
  const events = [],
    config = { ...adapter, getNow: () => native(now) },
    info = {};
  const tree = original(info).entry("PickerPanel/DateTimePanel/index.js")({
    generateConfig: config,
    showTime: options,
    value: native(input.values[0]),
    pickerValue: native(input.pickerValue),
    onSelect: (date) => events.push({ type: "select", value: wire(date) }),
    onHover: (date) => events.push({ type: "hover", value: wire(date) }),
  });
  for (const type of ["select", "hover"]) {
    events.length = 0;
    tree.props.children[0].props[type === "select" ? "onSelect" : "onHover"](
      native(value(0, 0, 0, 0, 20)),
    );
    assert.deepEqual(time.dateTimeEvent(input, { type, value: value(0, 0, 0, 0, 20) }), events);
  }
});
function columnElement() {
  const listeners = new Map(),
    items = [0, 1, 2, 3].map((n) => ({ value: n, offsetTop: n * 28 }));
  return {
    visible: true,
    scrollTop: 0,
    listeners,
    querySelector(query) {
      return query === "li"
        ? items[0]
        : items.find((item) => `[data-value="${item.value}"]` === query);
    },
    querySelectorAll() {
      return items;
    },
    addEventListener(name, fn) {
      listeners.set(name, fn);
    },
    removeEventListener(name) {
      listeners.delete(name);
    },
  };
}
test("original TimeColumn and useScrollTo own RAF, 300ms scroll selection and cleanup", () => {
  const actualElement = columnElement(),
    expectedElement = columnElement(),
    actualClock = scheduler(),
    expectedClock = scheduler(),
    actualEvents = [],
    expectedEvents = [];
  const make = (events) => ({
    type: "hour",
    locale,
    value: 3,
    units: [0, 1, 2, 3].map((n) => ({ value: n, label: String(n), disabled: n === 1 })),
    changeOnScroll: true,
    onChange: (value) => events.push(value),
  });
  const actual = time.mountTimeColumn(actualElement, make(actualEvents), actualClock),
    oracle = original(
      { prefixCls: "ant-picker", classNames: {}, styles: {}, locale },
      expectedClock,
    );
  let expectedTree = oracle.renderColumn(make(expectedEvents), expectedElement);
  const equal = () => {
    assert.equal(actualElement.scrollTop, expectedElement.scrollTop);
    assert.deepEqual(actualEvents, expectedEvents);
    assert.deepEqual(
      [...actualClock.timers.values()].map((item) => item.ms),
      [...expectedClock.timers.values()].map((item) => item.ms),
    );
    assert.equal(actualClock.frames.size, expectedClock.frames.size);
  };
  equal();
  for (let n = 0; n < 15; n++) {
    actualClock.frame();
    expectedClock.frame();
    equal();
  }
  actualElement.scrollTop = expectedElement.scrollTop = 30;
  actualElement.listeners.get("scroll")({ target: actualElement });
  expectedTree.props.onScroll({ target: expectedElement });
  equal();
  actualClock.timeout();
  expectedClock.timeout();
  equal();
  actualElement.scrollTop = expectedElement.scrollTop = 70;
  actualElement.listeners.get("scroll")({ target: actualElement });
  expectedTree.props.onScroll({ target: expectedElement });
  const changed = { ...make(actualEvents), value: 2 },
    changedExpected = { ...make(expectedEvents), value: 2 };
  actual.update(changed);
  expectedTree = oracle.renderColumn(changedExpected, expectedElement);
  equal();
  actual.dispose();
  oracle.dispose();
  equal();
  assert.equal(actualClock.frames.size, 0);
  assert.equal(actualClock.timers.size, 0);
});
test("settling popup scale preserves the scroll direction, wheel choice and optional target", () => {
  for (const [value, origin] of [
    [3, 82.483333],
    [1, 29.516667],
  ]) {
    const element = columnElement(),
      clock = scheduler(),
      chosen = [];
    const props = {
      type: "hour",
      locale,
      value,
      units: [0, 1, 2, 3].map((n) => ({ value: n, label: String(n) })),
      changeOnScroll: true,
      onChange: (next) => chosen.push(next),
    };
    // A scaled scroll container may keep the same fractional origin after
    // the hook writes a position nearer to the selected row.
    element.scrollTop = origin;
    const control = time.mountTimeColumn(element, props, clock);
    assert.equal(clock.frames.size, 1);
    element.scrollTop = origin;
    control.settleScroll();
    clock.frame();
    assert.equal(element.scrollTop, value * 28);
    assert.equal(clock.frames.size, 0);
    element.scrollTop = value * 28 + 0.5;
    control.settleScroll();
    assert.equal(element.scrollTop, value * 28);
    element.scrollTop = 55.75;
    control.settleScroll();
    assert.equal(element.scrollTop, 55.75);
    element.listeners.get("scroll")({ target: element });
    clock.timeout();
    assert.deepEqual(chosen, [2]);
    control.update({ ...props, value: null, optionalValue: 2 });
    element.scrollTop = 56.5;
    control.settleScroll();
    assert.equal(element.scrollTop, 56);
    control.dispose();
    element.scrollTop = 27.75;
    control.settleScroll();
    assert.equal(element.scrollTop, 27.75);
  }
});
test("settling does not turn a user's fractional scroll into a tie across enabled rows", () => {
  for (const [value, position, disabled] of [
    [3, 42.25, false],
    [3, 28.25, true],
    [null, 28.25, true],
  ]) {
    const element = columnElement(),
      clock = scheduler(),
      chosen = [];
    const control = time.mountTimeColumn(
      element,
      {
        type: "hour",
        locale,
        value,
        optionalValue: 1,
        units: [0, 1, 2, 3].map((n) => ({
          value: n,
          label: String(n),
          disabled: disabled && n === 1,
        })),
        changeOnScroll: true,
        onChange: (next) => chosen.push(next),
      },
      clock,
    );
    for (let n = 0; n < 15; n++) clock.frame();
    element.scrollTop = position;
    element.listeners.get("scroll")({ target: element });
    control.settleScroll();
    assert.equal(element.scrollTop, position);
    clock.timeout();
    assert.deepEqual(chosen, [2]);
    control.dispose();
  }
});
test("time panel program executes identically in Goja", async () => {
  const bundle = await build({
    entryPoints: [new URL("../../internal/pickertime/native_gen.mjs", import.meta.url).pathname],
    bundle: true,
    format: "iife",
    globalName: "PickerTime",
    write: false,
  });
  const temporary = await mkdtemp(path.join(os.tmpdir(), "antgo-picker-time-"));
  try {
    const filename = path.join(temporary, "main.go");
    await writeFile(
      filename,
      `package main\nimport("encoding/json";"fmt";"io";"os";"github.com/dop251/goja")\nfunc main(){raw,_:=io.ReadAll(os.Stdin);var in struct{Program string;Input json.RawMessage};if err:=json.Unmarshal(raw,&in);err!=nil{panic(err)};v:=goja.New();if _,err:=v.RunString(in.Program);err!=nil{panic(err)};out,err:=v.RunString("JSON.stringify(PickerTime.buildTimePanel("+string(in.Input)+"))");if err!=nil{panic(err)};fmt.Print(out.String())}`,
    );
    const input = {
      now,
      locale,
      values: [now],
      pickerValue: now,
      time: time.resolveTimeConfig({ now, locale, picker: "time" }).showTime,
    };
    const run = spawnSync("go", ["run", filename], {
      cwd: new URL("../..", import.meta.url).pathname,
      input: JSON.stringify({ Program: bundle.outputFiles[0].text, Input: input }),
      encoding: "utf8",
    });
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(JSON.parse(run.stdout), time.buildTimePanel(input));
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("keyboard focus skips disabled units and resets on blur or external selection", () => {
  const el = columnElement();
  const selections = [];
  const events = [];
  const props = {
    type: "hour",
    locale,
    value: 0,
    units: [0, 1, 2, 3].map((n) => ({ value: n, label: String(n), disabled: n === 1 })),
    onChange(value) {
      selections.push(value);
    },
  };
  const oracle = original({ prefixCls: "ant-picker", locale, classNames: {}, styles: {} });
  const originalTree = oracle.renderColumn(props, columnElement());
  const names = originalTree.props.children.map(({ props: p }) => p["aria-label"]);
  const display = [];
  let current = 0;
  el.contains = (target) => target?.parentElement === el;
  const mount = time.mountTimeColumn(el, props, {
    ...scheduler(),
    render(view) {
      assert.equal(view.role, "listbox");
      assert.equal(view["aria-label"], originalTree.props["aria-label"]);
      assert.deepEqual(
        view.children.map(({ props: p }) => p["aria-label"]()),
        names,
      );
      for (const { props: p } of view.children) {
        const value = p["data-value"];
        p.ref?.({
          focus() {
            current = value;
            events.push(value);
          },
        });
        display[value] = p.tabIndex;
      }
    },
  });
  function key(name) {
    let prevented = false;
    el.listeners.get("keydown")({
      type: "keydown",
      target: { dataset: { value: String(current) }, parentElement: el },
      key: name,
      preventDefault() {
        prevented = true;
      },
    });
    assert.equal(prevented, true);
  }
  key("ArrowDown");
  assert.equal(current, 2);
  assert.deepEqual(display, [-1, -1, 0, -1]);
  key("ArrowDown");
  key("ArrowDown");
  key("ArrowUp");
  key("Enter");
  assert.deepEqual(events, [2, 3, 0, 3]);
  assert.deepEqual(selections, [3]);
  el.listeners.get("focusout")({ type: "focusout", relatedTarget: null });
  assert.deepEqual(display, [0, -1, -1, -1]);
  mount.update({ ...props, value: 2 });
  assert.deepEqual(display, [-1, -1, 0, -1]);
  mount.dispose();
  oracle.dispose();
  assert.equal(el.listeners.size, 0);
});
