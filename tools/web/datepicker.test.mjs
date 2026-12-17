import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import Module, { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { build } from "esbuild";
import * as math from "../../components/datepicker/native_gen.mjs";
import { buildPanel, eventPlan } from "../../internal/pickerpanel/native_gen.mjs";
import { timeEvent } from "../../internal/pickertime/native_gen.mjs";

const require = createRequire(import.meta.url),
  dayjs = require("dayjs");
dayjs.extend(require("dayjs/plugin/utc"));
const adapter = require("@rc-component/picker/generate/dayjs").default;
const pickerRoot = path.resolve(path.dirname(require.resolve("@rc-component/picker")), ".."),
  utilRoot = path.dirname(require.resolve("@rc-component/util/package.json"));
const locale = require("@rc-component/picker/locale/en_US").default;
const date = (day) => ({ kind: "date-only", civil: { year: 2026, month: 11, day } }),
  now = {
    kind: "local-datetime",
    civil: { year: 2026, month: 11, day: 12, hour: 12, minute: 0, second: 0, millisecond: 123 },
  };
const spec = (extra = {}) => ({
  now,
  locale,
  valueKind: "date-only",
  valueKindExplicit: false,
  valueOffsetExplicit: false,
  defaultValue: date(12),
  ...extra,
});
const native = (value) => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (value.kind === "undefined") return undefined;
  if (value.kind === "null") return null;
  if (Array.isArray(value)) return value.map(native);
  let result;
  if (value.kind === "offset-datetime") {
    const minutes = value.offsetSeconds / 60;
    result = dayjs
      .utc(value.epochMs)
      .utcOffset(Math.abs(minutes) <= 16 ? value.offsetSeconds / 3600 : minutes);
  } else
    result = dayjs
      .utc(
        `${value.civil.year}-${String(value.civil.month).padStart(2, "0")}-${String(value.civil.day).padStart(2, "0")}T00:00:00Z`,
      )
      .hour(value.civil.hour ?? 0)
      .minute(value.civil.minute ?? 0)
      .second(value.civil.second ?? 0)
      .millisecond(value.civil.millisecond ?? 0);
  // Dayjs clone carries $x. This private marker records the input DTO domain,
  // never an index-based association or a date calculation.
  result.$x.antgoDateKind = value.kind;
  return result;
};
const wire = (value) =>
  value === null
    ? null
    : value === undefined
      ? undefined
      : {
          kind: "date-only",
          civil: { year: value.year(), month: value.month() + 1, day: value.date() },
        };

// The oracle loads the untouched CJS SinglePicker, Selector, Input and hooks.
// This small renderer supplies only React hooks, refs, effects and frame queues;
// all date/commit/parse/open/keyboard decisions remain inside those modules.
function oracle(configuration, normalizedValue) {
  const toWire = (value, kind = configuration.valueKind) => {
    if (Array.isArray(value)) return value.map((item) => toWire(item, kind));
    if (configuration.range && value === undefined) return { kind: "undefined" };
    if (value === null || value === undefined || kind === "date-only") return wire(value);
    return {
      kind: kind === "offset-datetime" ? "offset-datetime" : "local-datetime",
      ...(kind === "offset-datetime"
        ? { epochMs: value.valueOf(), offsetSeconds: value.utcOffset() * 60 }
        : {}),
      civil: {
        year: value.year(),
        month: value.month() + 1,
        day: value.date(),
        hour: value.hour(),
        minute: value.minute(),
        second: value.second(),
        millisecond: value.millisecond(),
      },
    };
  };
  const timeOptions = (options) =>
    options && typeof options === "object"
      ? {
          ...options,
          ...(options.defaultOpenValue
            ? { defaultOpenValue: native(options.defaultOpenValue) }
            : {}),
        }
      : options;
  const cache = new Map(),
    scopes = new Map(),
    frames = new Map(),
    callbacks = [];
  let current,
    currentScope,
    cursor,
    dirty = false,
    effects = [],
    nextFrame = 0,
    focusedWithin = false,
    focusRequests = 0,
    tree,
    selector,
    input,
    popup,
    footer,
    timeColumns,
    multipleNode,
    multipleTree;
  let selectorView, popupView;
  let rangeInputs = [],
    rangeInputNodes = [],
    rangePopupPanel,
    focusScope = "outside";
  const slot = (initial) => {
    const index = cursor++;
    if (!current[index]) current[index] = initial();
    return current[index];
  };
  const register = (callback, deps, layout) => {
    const state = slot(() => ({ deps: undefined }));
    if (!state.deps || deps.some((v, i) => !Object.is(v, state.deps[i]))) {
      effects.push({ state, callback, deps, layout });
    }
  };
  const fakeNode = () => ({
    scope: currentScope,
    contains(target) {
      return configuration.range
        ? !!target &&
            (target.scope === this.scope ||
              (this.scope === "selector" && target.scope?.startsWith("input-")))
        : !!target && focusedWithin;
    },
    getRootNode: () => ({ activeElement: { scope: focusScope } }),
    getBoundingClientRect: () => ({ left: 0, right: 100, width: 100, height: 100 }),
    offsetWidth: 1,
    hasAttribute: () => false,
    focus() {
      focusRequests++;
    },
    blur() {},
    setSelectionRange() {},
    querySelector() {
      return null;
    },
  });
  const React = {
    Fragment: "fragment",
    memo: (fn) => fn,
    createContext(value) {
      const context = { value };
      context.Provider = { context };
      return context;
    },
    useContext: (context) => context.value,
    useReducer(reducer, initial) {
      const [value, set] = React.useState(initial);
      return [value, (action) => set((previous) => reducer(previous, action))];
    },
    useState(initial) {
      const state = slot(() => ({ value: typeof initial === "function" ? initial() : initial }));
      return [
        state.value,
        (next) => {
          const value = typeof next === "function" ? next(state.value) : next;
          if (!Object.is(state.value, value)) {
            state.value = value;
            dirty = true;
          }
        },
      ];
    },
    useRef: (value) => slot(() => ({ current: value })),
    useMemo(fn, deps) {
      const state = slot(() => ({}));
      if (!state.deps || deps.some((v, i) => !Object.is(v, state.deps[i]))) {
        state.value = fn();
        state.deps = deps;
      }
      return state.value;
    },
    useCallback(fn, deps) {
      return React.useMemo(() => fn, deps);
    },
    useEffect: (fn, deps) => register(fn, deps, false),
    useLayoutEffect: (fn, deps) => register(fn, deps, true),
    useImperativeHandle(ref, fn) {
      if (configuration.range) {
        const state = slot(() => ({ deps: undefined }));
        effects.push({
          state,
          callback: () => {
            if (ref) ref.current = fn();
          },
          deps: [],
          layout: true,
          imperative: true,
          order: effects.length,
        });
      } else if (ref) ref.current = fn();
    },
    forwardRef: (fn) => fn,
    createElement(type, props, ...children) {
      if (type?.context) type.context.value = props.value;
      if (typeof type === "string" && props?.ref) props.ref.current = fakeNode();
      return {
        type,
        props: { ...props, children: children.length === 1 ? children[0] : children },
      };
    },
  };
  const actualUtil = require("@rc-component/util"),
    raf = (fn) => {
      const id = ++nextFrame;
      frames.set(id, fn);
      return id;
    };
  raf.cancel = (id) => frames.delete(id);
  let facade;
  function load(filename) {
    filename = require.resolve(filename);
    if (cache.has(filename)) return cache.get(filename).exports;
    const module = new Module(filename);
    cache.set(filename, module);
    module.filename = filename;
    module.paths = Module._nodeModulePaths(path.dirname(filename));
    const original = module.require.bind(module);
    module.require = (name) => {
      if (name === "react") return React;
      if (name === "@rc-component/util") return facade;
      const resolved = Module._resolveFilename(name, module);
      if (resolved.endsWith("/Dom/canUseDom.js")) return () => true;
      if (resolved === path.join(pickerRoot, "lib/PickerTrigger/index.js")) return "__trigger";
      if (resolved === path.join(pickerRoot, "lib/hooks/useSemantic.js"))
        return () => [
          { root: "", popup: {} },
          { root: {}, popup: { root: {} } },
        ];
      if (
        resolved.startsWith(`${pickerRoot}/lib/`) ||
        resolved.startsWith(`${utilRoot}/lib/hooks/`)
      )
        return load(resolved);
      return original(name);
    };
    module._compile(readFileSync(filename, "utf8"), filename);
    return module.exports;
  }
  const layout = load(path.join(utilRoot, "lib/hooks/useLayoutEffect.js"));
  facade = {
    ...actualUtil,
    useAllowClear: load(path.join(utilRoot, "lib/hooks/useAllowClear.js")).default,
    raf,
    useControlledState: load(path.join(utilRoot, "lib/hooks/useControlledState.js")).default,
    useEvent: load(path.join(utilRoot, "lib/hooks/useEvent.js")).default,
    useSyncState: load(path.join(utilRoot, "lib/hooks/useSyncState.js")).default,
    useLayoutEffect: layout.default,
    useLayoutUpdateEffect: layout.useLayoutUpdateEffect,
  };
  const Single = load(
      path.join(
        pickerRoot,
        configuration.range ? "lib/PickerInput/RangePicker.js" : "lib/PickerInput/SinglePicker.js",
      ),
    ).default,
    Selector = load(
      path.join(
        pickerRoot,
        configuration.range
          ? "lib/PickerInput/Selector/RangeSelector.js"
          : "lib/PickerInput/Selector/SingleSelector/index.js",
      ),
    ).default,
    Input = load(path.join(pickerRoot, "lib/PickerInput/Selector/Input.js")).default,
    MultipleDates = load(
      path.join(pickerRoot, "lib/PickerInput/Selector/SingleSelector/MultipleDates.js"),
    ).default,
    Popup = load(path.join(pickerRoot, "lib/PickerInput/Popup/index.js")).default,
    Footer = load(path.join(pickerRoot, "lib/PickerInput/Popup/Footer.js")).default,
    PopupPanel = load(path.join(pickerRoot, "lib/PickerInput/Popup/PopupPanel.js")).default,
    PickerPanel = load(path.join(pickerRoot, "lib/PickerPanel/index.js")).default,
    TimePanel = load(path.join(pickerRoot, "lib/PickerPanel/TimePanel/index.js")).default,
    TimeBody = load(
      path.join(pickerRoot, "lib/PickerPanel/TimePanel/TimePanelBody/index.js"),
    ).default,
    TimeColumn = load(
      path.join(pickerRoot, "lib/PickerPanel/TimePanel/TimePanelBody/TimeColumn.js"),
    ).default;
  let props = {
    ...timeOptions(configuration.time),
    picker: configuration.picker,
    multiple: configuration.multiple,
    order: configuration.order,
    disabled: configuration.disabled,
    allowEmpty: configuration.allowEmpty,
    maxTagCount: configuration.maxTagCount,
    showTime: timeOptions(configuration.showTime),
    generateConfig: {
      ...adapter,
      getNow: () => native(configuration.now),
      ...(configuration.parseNative
        ? { locale: { ...adapter.locale, parse: configuration.parseNative } }
        : {}),
    },
    locale,
    prefixCls: "ant-picker",
    defaultValue: native(
      configuration.multiple || configuration.range
        ? configuration.defaultValues
        : configuration.defaultValue,
    ),
    value: configuration.controlled
      ? native(
          configuration.multiple || configuration.range
            ? configuration.values
            : configuration.value,
        )
      : undefined,
    defaultPickerValue: native(configuration.defaultPickerValue),
    pickerValue: configuration.pickerValueControlled
      ? native(configuration.pickerValue)
      : undefined,
    mode: configuration.modeControlled ? configuration.mode : undefined,
    needConfirm: configuration.needConfirm,
    showNow: configuration.showNow,
    preserveInvalidOnBlur: configuration.preserveInvalidOnBlur,
    format: configuration.format,
    minDate: native(configuration.minDate),
    maxDate: native(configuration.maxDate),
    disabledDate: configuration.disabledDate
      ? (value, info) =>
          configuration.disabledDate(
            toWire(value),
            configuration.range
              ? { ...info, from: info.from ? toWire(info.from) : undefined }
              : info,
          )
      : undefined,
    onChange: (value, dateString) => {
      callbacks.push({
        type: "change",
        ...(value === undefined ? {} : { value: toWire(value) }),
        ...(dateString === undefined ? {} : { dateString }),
      });
      if (normalizedValue) props = { ...props, value: native(normalizedValue) };
    },
    onCalendarChange: (value, dateString, info) =>
      callbacks.push({
        type: "calendarChange",
        ...(value === undefined ? {} : { value: toWire(value) }),
        ...(dateString === undefined ? {} : { dateString }),
        ...(configuration.range ? info : {}),
      }),
    onPanelChange: configuration.capturePanels
      ? (value, mode) => callbacks.push({ type: "panelChange", value: toWire(value), mode })
      : undefined,
    onOpenChange: (open) => callbacks.push({ type: "openChange", open }),
    onOk: (value) =>
      callbacks.push({ type: "ok", ...(value === undefined ? {} : { value: toWire(value) }) }),
    onClear: () => callbacks.push({ type: "clear" }),
    onPickerValueChange: (value, info) =>
      callbacks.push({
        type: "pickerValueChange",
        value: toWire(value, value?.$x?.antgoDateKind ?? configuration.valueKind),
        source: info.source,
        mode: info.mode,
        ...(configuration.range ? { range: info.range } : {}),
      }),
  };
  function call(scope, fn) {
    currentScope = scope;
    current = scopes.get(scope) || [];
    scopes.set(scope, current);
    cursor = 0;
    return fn();
  }
  function find(node, type) {
    if (!node || typeof node !== "object") return;
    if (node.type === type) return node;
    for (const value of [node.props?.children, node.props?.popupElement].flat()) {
      const out = find(value, type);
      if (out) return out;
    }
  }
  function findAll(node, type, out = []) {
    if (!node || typeof node !== "object") return out;
    if (node.type === type) out.push(node);
    for (const child of [node.props?.children].flat()) findAll(child, type, out);
    return out;
  }
  function paint() {
    for (let count = 0; count < 20; count++) {
      dirty = false;
      effects = [];
      tree = call("single", () => Single(props));
      selector = find(tree, Selector);
      const selectorTree = call("selector", () => Selector(selector.props, selector.props.ref));
      selectorView = selectorTree;
      const inputNode = find(selectorTree, Input);
      if (configuration.range) {
        rangeInputNodes = findAll(selectorTree, Input);
        rangeInputs = rangeInputNodes.map((node, index) => {
          const { ref, ...props } = node.props;
          return call(`input-${index}`, () => Input(props, ref));
        });
        input = rangeInputs[0];
      } else if (configuration.multiple) {
        input = selectorTree;
        multipleNode = find(selectorTree, MultipleDates);
        multipleTree = call("multiple-dates", () => MultipleDates(multipleNode.props));
      } else input = call("input", () => Input(inputNode.props, inputNode.props.ref));
      popup = find(tree, Popup);
      const popupTree = call("popup", () => Popup(popup.props));
      popupView = popupTree;
      footer = find(popupTree, Footer);
      if (configuration.range) {
        const panel = find(popupTree, PopupPanel);
        rangePopupPanel = call("popup-panel", () => PopupPanel(panel.props));
      }

      if (configuration.picker === "time") {
        const popupPanel = find(popupTree, PopupPanel);
        const popupPanelTree = call("popup-panel", () => PopupPanel(popupPanel.props));
        const pickerPanel = find(popupPanelTree, PickerPanel);
        const pickerTree = call("picker-panel", () => PickerPanel(pickerPanel.props));
        const panel = find(pickerTree, TimePanel);
        const timeTree = call("time-panel", () => TimePanel(panel.props));
        const body = find(timeTree, TimeBody);
        const bodyTree = call("time-body", () => TimeBody(body.props));
        timeColumns = bodyTree.props.children.filter(Boolean);
      }
      for (const effect of effects.sort(
        (a, b) =>
          Number(b.imperative || false) - Number(a.imperative || false) ||
          (a.imperative && b.imperative ? b.order - a.order : 0) ||
          Number(b.layout) - Number(a.layout),
      )) {
        effect.state.cleanup?.();
        effect.state.deps = effect.deps;
        const prior = globalThis.document;
        if (configuration.range) globalThis.document = { activeElement: { scope: focusScope } };
        try {
          effect.state.cleanup = effect.callback();
        } finally {
          if (configuration.range) {
            if (prior === undefined) delete globalThis.document;
            else globalThis.document = prior;
          }
        }
      }
      if (!dirty) return;
    }
    throw Error("oracle React effects did not settle");
  }
  function inputElement(node) {
    if (!node || typeof node !== "object") return;
    if (node?.type === "input") return node;
    for (const child of [node?.props?.children].flat()) {
      const found = inputElement(child);
      if (found) return found;
    }
  }
  paint();
  callbacks.length = 0;
  return {
    step(action) {
      callbacks.length = 0;
      focusRequests = 0;
      const event = {
        key: action.key,
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
        stopPropagation() {},
        relatedTarget: null,
        target: { hasAttribute: () => false },
        currentTarget: fakeNode(),
      };
      const dom = inputElement(configuration.range ? rangeInputs[action.index ?? 0] : input);
      event.target.getRootNode = () => ({ activeElement: { scope: focusScope } });
      if (action.type === "open") selector.props.onOpenChange(action.open, { force: action.force });
      else if (action.type === "click") {
        focusedWithin = action.focusedWithin;
        const previousDocument = globalThis.document;
        globalThis.document = { activeElement: {} };
        try {
          selector.props.onClick(event);
        } finally {
          if (previousDocument === undefined) delete globalThis.document;
          else globalThis.document = previousDocument;
        }
      } else if (action.type === "focus") {
        if (configuration.range) {
          focusScope = action.source === "panel" ? "popup" : `input-${action.index}`;
          dom.props.onFocus(event);
        } else selector.props.onFocus(event);
      } else if (action.type === "input") dom.props.onChange({ target: { value: action.text } });
      else if (action.type === "key") dom.props.onKeyDown(event);
      else if (action.type === "select") {
        popup.props.onSelect(native(action.value));
        if (action.panelCursor) popup.props.onPickerValueChange(native(action.value), "panel");
      } else if (action.type === "periodPanelSelect" || action.type === "panelMode") {
        const actual = configuration.range
          ? findAll(rangePopupPanel, PickerPanel)[action.side === "right" ? 1 : 0]
          : find(
              call("popup-panel", () => PopupPanel(find(popupView, PopupPanel).props)),
              PickerPanel,
            );
        const panelTree = call(`actual-picker-panel-${action.side ?? "left"}`, () =>
          PickerPanel(actual.props),
        );
        const body = panelTree.props.children.props.children.props.children;
        if (action.type === "panelMode") body.props.onModeChange(action.mode, native(action.value));
        else body.props.onSelect(native(action.value));
      } else if (action.type === "panelSelect") {
        popup.props.onSelect(native(action.value));
        popup.props.onPickerValueChange(native(action.value), "panel");
      } else if (action.type === "rightCursor") {
        findAll(rangePopupPanel, PickerPanel)[1].props.onPickerValueChange(native(action.value));
      } else if (action.type === "tagRemove") {
        const index = multipleNode.props.value.findIndex(
          (value) =>
            adapter.getYear(value) === action.value.civil.year &&
            adapter.getMonth(value) + 1 === action.value.civil.month &&
            adapter.getDate(value) === action.value.civil.day,
        );
        const tag = multipleTree.props.children[0].props.renderItem(
          multipleNode.props.value[index],
        );
        tag.props.children[1]?.props?.onClick(event);
      } else if (action.type === "confirm") footer.props.onSubmit();
      else if (action.type === "hover") popup.props.onHover(native(action.value));
      else if (action.type === "timeSelect") {
        const column = timeColumns.find((item) => item.props.type === action.column);
        const columnTree = call("time-column", () => TimeColumn(column.props));
        columnTree.props.children
          .find((li) => li.props["data-value"] === action.value)
          .props.onClick();
      } else if (action.type === "now") {
        const footerTree = call("footer", () => Footer(footer.props));
        find(footerTree, "button").props.onClick();
      } else if (action.type === "clear") selector.props.onClear();
      else if (action.type === "blur") {
        if (configuration.range) {
          focusScope = action.relatedInternal ? "popup" : "outside";
          dom.props.onBlur(event);
        } else selector.props.onBlur(event);
      } else if (action.type === "frames") {
        for (const [id, fn] of [...frames]) {
          frames.delete(id);
          fn();
          paint();
        }
      }
      paint();
      return {
        events: [...callbacks],
        focusRequests,
        text: configuration.range
          ? rangeInputs.map((node) => inputElement(node).props.value)
          : inputElement(input).props.value,
        open: selector.props.open,
        value: toWire(
          configuration.multiple || configuration.range
            ? selector.props.value
            : selector.props.value[0],
        ),
      };
    },
    snapshot: () => ({
      showNow: popup.props.showNow,
      text: configuration.range
        ? rangeInputs.map((node) => inputElement(node).props.value)
        : inputElement(input).props.value,
      open: selector.props.open,
      inputSize: inputElement(input).props.size,
      ...(configuration.range
        ? {
            value: toWire(selector.props.value),
            activeIndex: selector.props.activeIndex,
            panels: findAll(rangePopupPanel, PickerPanel).map((node) => ({
              value: toWire(node.props.pickerValue),
              hidePrev: node.props.hidePrev,
              hideNext: node.props.hideNext,
            })),
          }
        : {}),
    }),
    tags: () =>
      multipleNode.props.value.map((value) => {
        const tree = multipleTree.props.children[0].props.renderItem(value);
        return {
          key: multipleTree.props.children[0].props.itemKey(value),
          label: tree.props.children[0].props.children,
          value: toWire(value),
          disabled: !!configuration.disabled,
          closable: !!tree.props.children[1],
        };
      }),
    disabled: (value) => popup.props.disabledDate(native(value), { type: "date" }),
    panels: () =>
      findAll(rangePopupPanel, PickerPanel).map((node) => toWire(node.props.pickerValue)),
    layout: () => {
      const byClass = (node, name) => {
        if (!node || typeof node !== "object") return;
        if (String(node.props?.className).split(" ").includes(name)) return node;
        for (const child of [node.props?.children].flat()) {
          const result = byClass(child, name);
          if (result) return result;
        }
      };
      return {
        activeBar: byClass(selectorView, "ant-picker-active-bar").props.style,
        arrow: byClass(popupView, "ant-picker-range-arrow").props.style.left,
        margin: byClass(popupView, "ant-picker-panel-container").props.style.marginLeft,
      };
    },
  };
}
const publicEffects = (effects, capturePanels = false) =>
  effects.filter(
    (effect) =>
      ["calendarChange", "change", "openChange", "pickerValueChange", "ok", "clear"].includes(
        effect.type,
      ) ||
      (capturePanels && effect.type === "panelChange"),
  );
function flow(configuration, actions) {
  const source = oracle(configuration);
  let state = math.initial(configuration);
  state = math.transition(state, { type: "sync" }, configuration).state;
  for (const action of actions) {
    const expected = source.step(action),
      collected = [];
    if (action.type === "frames") {
      for (const effect of math.pendingFrames(state)) {
        const result = math.transition(
          state,
          { type: effect.type === "scheduleOpen" ? "openFrame" : "inputFrame", id: effect.id },
          configuration,
        );
        state = result.state;
        collected.push(...result.effects);
        if (result.effects.some((e) => e.type === "popupClosed")) {
          const close = math.transition(state, { type: "popupClosed" }, configuration);
          state = close.state;
          collected.push(...close.effects);
        }
      }
    } else {
      const actions =
        action.type === "panelSelect" ||
        action.type === "periodPanelSelect" ||
        action.type === "panelMode"
          ? eventPlan(
              math.panelInput(state, configuration),
              action.type === "panelMode"
                ? { type: "mode", mode: action.mode, value: action.value }
                : {
                    type: "select",
                    value: action.value,
                  },
            )
              .events.filter((event) =>
                ["select", "pickerValueChange", "panelChange"].includes(event.type),
              )
              .map((event) =>
                event.type === "select"
                  ? { type: "select", value: event.value }
                  : event.type === "pickerValueChange"
                    ? { type: "pickerValue", value: event.value }
                    : { type: "mode", mode: event.mode, value: event.value },
              )
          : action;
      const result = math.transition(state, actions, configuration);
      state = result.state;
      collected.push(...result.effects);
      if (result.effects.some((e) => e.type === "popupClosed")) {
        const close = math.transition(state, { type: "popupClosed" }, configuration);
        state = close.state;
        collected.push(...close.effects);
      }
    }
    assert.deepEqual(
      publicEffects(collected, configuration.capturePanels),
      expected.events,
      JSON.stringify(action),
    );
    if (action.type === "click")
      assert.equal(
        collected.filter((effect) => effect.type === "focus").length,
        expected.focusRequests,
      );
    assert.equal(state.text, expected.text, JSON.stringify(action));
    assert.equal(state.open, expected.open, JSON.stringify(action));
    if (configuration.multiple) {
      assert.deepEqual(math.renderValues(state, configuration), expected.value);
      assert.deepEqual(math.presentation(state, configuration).tags, source.tags());
    }
  }
  return state;
}
test("original SinglePicker click queries actual containment after prior logical focus", () => {
  flow(spec(), [
    { type: "open", open: true },
    { type: "focus" },
    { type: "click", focusedWithin: false },
    { type: "click", focusedWithin: true },
  ]);
});
test("original useFilledProps merged min/max and disabledDate reach every panel cell", () => {
  const configuration = spec({
    minDate: date(5),
    maxDate: date(25),
    disabledDate: (value) => value.civil.day === 15,
  });
  const source = oracle(configuration);
  const panel = buildPanel(math.panelInput(math.initial(configuration), configuration));
  for (const cell of panel.rows.flatMap((row) => row.cells))
    assert.equal(cell.disabled, source.disabled(cell.value), JSON.stringify(cell.value));
});
test("original PickerPanel selection keeps select and cursor callbacks in one handler batch", () => {
  const configuration = spec({ needConfirm: true });
  const source = oracle(configuration);
  let state = math.transition(math.initial(configuration), { type: "sync" }, configuration).state;
  for (const action of [{ type: "open", open: true }, { type: "focus" }]) {
    source.step(action);
    state = math.transition(state, action, configuration).state;
  }
  const expected = source.step({ type: "select", value: date(14), panelCursor: true });
  const cursor = math.transition(
    state,
    [
      { type: "select", value: date(14) },
      { type: "pickerValue", value: date(14), source: "panel" },
    ],
    configuration,
  );
  assert.deepEqual(publicEffects(cursor.effects), expected.events);
  assert.equal(cursor.state.text, expected.text);
  assert.equal(cursor.state.open, expected.open);
});
test("original normalization callback runs close layout before controlled-value passive sync", () => {
  const configuration = spec({ controlled: true, value: null, defaultValue: null });
  const source = oracle(configuration, date(16));
  let state = math.transition(math.initial(configuration), { type: "sync" }, configuration).state;
  for (const action of [{ type: "open", open: true }, { type: "focus" }]) {
    source.step(action);
    state = math.transition(state, action, configuration).state;
  }
  const expected = source.step({ type: "select", value: date(14), panelCursor: true });
  const cursor = math.transition(
    state,
    [
      { type: "select", value: date(14) },
      { type: "pickerValue", value: date(14), source: "panel" },
    ],
    configuration,
  );
  const normalized = { ...configuration, value: date(16) };
  const sync = math.transition(cursor.state, { type: "sync" }, normalized);
  const closed = math.transition(sync.state, { type: "popupClosed" }, normalized);
  assert.deepEqual(
    publicEffects([...cursor.effects, ...sync.effects, ...closed.effects]),
    expected.events,
  );
  assert.equal(closed.state.text, expected.text);
  assert.deepEqual(closed.state.value, date(16));
  assert.deepEqual(closed.state.calendar, date(16));
});
test("original SinglePicker/Input oracle: valid and invalid text, Enter, clear and blur frames", () => {
  flow(spec(), [
    { type: "open", open: true },
    { type: "focus" },
    { type: "input", text: "not a date" },
    { type: "input", text: "2026-11-17" },
    { type: "key", key: "Enter" },
    { type: "clear" },
  ]);
  flow(spec(), [
    { type: "open", open: true },
    { type: "focus" },
    { type: "input", text: "invalid" },
    { type: "blur", relatedInternal: false },
    { type: "frames" },
  ]);
});
test("original field frontier oracle: confirmation, Escape, Tab and controlled null", () => {
  flow(spec({ needConfirm: true }), [
    { type: "open", open: true },
    { type: "focus" },
    { type: "select", value: date(20) },
    { type: "confirm" },
  ]);
  flow(spec({ needConfirm: true }), [
    { type: "open", open: true },
    { type: "focus" },
    { type: "input", text: "2026-11-20" },
    { type: "key", key: "Escape" },
    { type: "frames" },
  ]);
  flow(spec({ controlled: true, value: null, defaultValue: null }), [
    { type: "open", open: true },
    { type: "focus" },
    { type: "input", text: "2026-11-20" },
    { type: "key", key: "Tab" },
  ]);
});
test("original time and datetime SinglePicker share confirmation, Now and default-open state", () => {
  const clock = (hour, minute = 0) => ({
    kind: "local-datetime",
    civil: { year: 2026, month: 11, day: 12, hour, minute, second: 0, millisecond: 0 },
  });
  for (const options of [
    { picker: "time", time: { minuteStep: 15 } },
    { picker: "time", time: { use12Hours: true }, needConfirm: false },
    { picker: "date", showTime: { showSecond: false } },
  ]) {
    flow(spec({ ...options, valueKind: "local-datetime", defaultValue: clock(9) }), [
      { type: "open", open: true },
      { type: "focus" },
      { type: "select", value: clock(14, 30) },
      { type: "confirm" },
      { type: "clear" },
    ]);
  }
  flow(
    spec({
      picker: "time",
      valueKind: "local-datetime",
      defaultValue: null,
      time: { defaultOpenValue: clock(8, 15) },
    }),
    [{ type: "open", open: true }, { type: "focus" }, { type: "confirm" }],
  );
  flow(spec({ picker: "time", valueKind: "local-datetime", defaultValue: clock(9) }), [
    { type: "open", open: true },
    { type: "focus" },
    { type: "now" },
  ]);
  assert.throws(() => math.initial(spec({ picker: "time" })), /clock-bearing/);
  const adopted = spec({
    picker: "time",
    valueKind: "local-datetime",
    controlled: true,
    value: clock(9),
    defaultValue: null,
  });
  const state = math.initial(adopted);
  assert.throws(
    () => math.transition(state, { type: "sync" }, { ...adopted, value: date(12) }),
    /clock-bearing/,
  );
  const civilNow = spec({
    ...adopted,
    now: date(12),
    value: null,
    pickerValue: date(12),
    pickerValueControlled: true,
  });
  const initial = math.initial(civilNow);
  assert.equal(initial.pickerValue.kind, "local-datetime");
  assert.equal(math.timeInput(initial, civilNow).now.kind, "local-datetime");
  const proposal = math
    .transition(initial, { type: "now" }, civilNow)
    .effects.find((effect) => effect.type === "change");
  assert.equal(proposal.value.kind, "local-datetime");
  flow(spec({ picker: "time", now: date(12), valueKind: "local-datetime", defaultValue: null }), [
    { type: "open", open: true },
    { type: "focus" },
    { type: "now" },
  ]);
});
test("original useInputProps owns date, time and datetime input size", () => {
  for (const configuration of [
    spec(),
    spec({ picker: "time", valueKind: "local-datetime", defaultValue: now }),
    spec({ picker: "time", valueKind: "local-datetime", defaultValue: now, format: "hh:mm A" }),
    spec({ showTime: true, valueKind: "local-datetime", defaultValue: now }),
  ]) {
    const source = oracle(configuration);
    assert.equal(
      math.presentation(math.initial(configuration), configuration).inputSize,
      source.snapshot().inputSize,
    );
  }
});
test("original multiple field keeps calendar/commit ordering, confirmation and tag removal", () => {
  const multiple = (extra) =>
    spec({
      multiple: true,
      defaultValue: undefined,
      defaultValues: [date(20), date(10)],
      ...extra,
    });
  for (const order of [undefined, false])
    flow(multiple({ order }), [
      { type: "click", focusedWithin: false },
      { type: "panelSelect", value: date(15) },
      { type: "panelSelect", value: date(20) },
      { type: "open", open: false, force: true },
      { type: "tagRemove", value: date(10) },
      { type: "clear" },
    ]);
  flow(multiple({ needConfirm: true }), [
    { type: "click", focusedWithin: false },
    { type: "panelSelect", value: date(15) },
    { type: "tagRemove", value: date(10) },
    { type: "confirm" },
    { type: "tagRemove", value: date(20) },
  ]);
  flow(multiple({ defaultValues: [date(10), date(10), date(20)] }), [
    { type: "tagRemove", value: date(10) },
    { type: "click", focusedWithin: false },
    { type: "panelSelect", value: date(20) },
    { type: "open", open: false, force: true },
  ]);
  flow(multiple({ controlled: true, values: null }), [
    { type: "click", focusedWithin: false },
    { type: "panelSelect", value: date(15) },
    { type: "confirm" },
  ]);
  flow(multiple({ disabled: true }), [{ type: "tagRemove", value: date(20) }]);
  const empty = math.initial(multiple({ defaultValues: [] }));
  assert.deepEqual(math.presentation(empty, multiple({ defaultValues: [] })).tags, []);
  assert.equal(math.multipleRestLabel(3), "+ 3 ...");
  assert.throws(() => math.initial(multiple({ showTime: {} })), /does not support/);
  assert.throws(
    () =>
      math.transition(
        empty,
        { type: "input", text: "2026-11-10" },
        multiple({ defaultValues: [] }),
      ),
    /readonly/,
  );
  assert.throws(() => math.transition(empty, { type: "sync" }, spec()), /snapshot mode mismatch/);
});
test("original multiple ordering preserves each offset carrier instead of matching by old index", () => {
  const offset = (text, minutes) => {
    const value = dayjs(text).utcOffset(minutes);
    return {
      kind: "offset-datetime",
      civil: {
        year: value.year(),
        month: value.month() + 1,
        day: value.date(),
        hour: value.hour(),
        minute: value.minute(),
        second: value.second(),
        millisecond: value.millisecond(),
      },
      epochMs: value.valueOf(),
      offsetSeconds: minutes * 60,
    };
  };
  const late = offset("2026-11-20T09:30:40.200+05:30", 330),
    early = offset("2026-11-10T18:15:30.700+08:00", 480),
    middle = offset("2026-11-15T10:45:20.300+05:30", 330);
  const configuration = spec({
    multiple: true,
    valueKind: "offset-datetime",
    defaultValue: undefined,
    defaultValues: [late, early],
  });
  const state = flow(configuration, [
    { type: "click", focusedWithin: false },
    { type: "panelSelect", value: middle },
    { type: "open", open: false, force: true },
  ]);
  assert.deepEqual(state.value, [early, middle, late]);
  assert.equal(state.value[0].offsetSeconds, 28800);
  assert.equal(state.value[2].civil.hour, 9);
  assert.throws(
    () => math.initial({ ...configuration, valueOffsetExplicit: true, valueOffsetSeconds: 19800 }),
    /offset mismatch/,
  );
  assert.throws(
    () => math.initial({ ...configuration, defaultValues: [date(10), early] }),
    /same kind/,
  );
});
test("multiple array state, tags and native null slots execute identically in Goja", async () => {
  const bundle = await build({
    entryPoints: [new URL("../../components/datepicker/native_gen.mjs", import.meta.url).pathname],
    bundle: true,
    format: "iife",
    globalName: "MultipleMath",
    write: false,
  });
  const temporary = await mkdtemp(path.join(os.tmpdir(), "antgo-picker-multiple-"));
  const configuration = spec({
    multiple: true,
    order: false,
    defaultValue: undefined,
    defaultValues: [date(20), date(10)],
  });
  const expression = `var state=MultipleMath.initial(spec);state=MultipleMath.transition(state,{type:'clear'},spec).state;JSON.stringify({state,presentation:MultipleMath.presentation(state,spec),values:MultipleMath.renderValues(state,spec),rest:MultipleMath.multipleRestLabel(2)})`;
  try {
    const filename = path.join(temporary, "main.go");
    await writeFile(
      filename,
      `package main\nimport("encoding/json";"fmt";"io";"os";"github.com/dop251/goja")\nfunc main(){raw,_:=io.ReadAll(os.Stdin);var in struct{Program string;Spec json.RawMessage;Expression string};if err:=json.Unmarshal(raw,&in);err!=nil{panic(err)};v:=goja.New();if _,err:=v.RunString(in.Program);err!=nil{panic(err)};if _,err:=v.RunString("var spec="+string(in.Spec));err!=nil{panic(err)};out,err:=v.RunString(in.Expression);if err!=nil{panic(err)};fmt.Print(out.String())}`,
    );
    const run = spawnSync("go", ["run", filename], {
      cwd: new URL("../..", import.meta.url).pathname,
      input: JSON.stringify({
        Program: bundle.outputFiles[0].text,
        Spec: configuration,
        Expression: expression,
      }),
      encoding: "utf8",
    });
    assert.equal(run.status, 0, run.stderr);
    const state = math.transition(
      math.initial(configuration),
      { type: "clear" },
      configuration,
    ).state;
    assert.deepEqual(JSON.parse(run.stdout), {
      state,
      presentation: math.presentation(state, configuration),
      values: math.renderValues(state, configuration),
      rest: math.multipleRestLabel(2),
    });
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});
test("original time column reaches PickerPanel and SinglePicker in one selection batch before confirm", () => {
  const configuration = spec({
    picker: "time",
    valueKind: "local-datetime",
    defaultValue: {
      kind: "local-datetime",
      civil: { year: 2026, month: 11, day: 12, hour: 9, minute: 0, second: 0, millisecond: 0 },
    },
  });
  const source = oracle(configuration);
  let state = math.transition(math.initial(configuration), { type: "sync" }, configuration).state;
  for (const action of [{ type: "open", open: true }, { type: "focus" }]) {
    source.step(action);
    state = math.transition(state, action, configuration).state;
  }
  const expected = source.step({ type: "timeSelect", column: "minute", value: 30 });
  const input = math.timeInput(state, configuration);
  const selected = timeEvent(input, { type: "select", column: "minute", value: 30 })[0].value;
  const panelInput = {
    now,
    locale,
    picker: "time",
    mode: "time",
    values: state.calendar ? [state.calendar] : [],
    pickerValue: state.pickerValue,
  };
  const plan = eventPlan(panelInput, { type: "select", value: selected });
  const actions = plan.events
    .filter((event) => event.type === "select" || event.type === "pickerValueChange")
    .map((event) => ({
      type: event.type === "select" ? "select" : "pickerValue",
      value: event.value,
    }));
  const result = math.transition(state, actions, configuration);
  assert.deepEqual(publicEffects(result.effects), expected.events);
  assert.equal(result.state.text, expected.text);
  assert.throws(() => buildPanel(panelInput), /unsupported mode/);
  const expectedConfirm = source.step({ type: "confirm" });
  const confirmed = math.transition(result.state, { type: "confirm" }, configuration);
  const closed = math.transition(confirmed.state, { type: "popupClosed" }, configuration);
  assert.deepEqual(
    publicEffects([...confirmed.effects, ...closed.effects]),
    expectedConfirm.events,
  );
  assert.equal(closed.state.text, expectedConfirm.text);
  assert.equal(closed.state.open, expectedConfirm.open);
});
test("representation survives clear; readonly presentation and pending frames stay independent", () => {
  const value = {
    kind: "offset-datetime",
    civil: { year: 2026, month: 11, day: 12, hour: 9, minute: 30, second: 0, millisecond: 0 },
    epochMs: 1794456000000,
    offsetSeconds: 19800,
  };
  const configuration = spec({ defaultValue: value });
  let state = math.initial(configuration);
  state = math.transition(state, { type: "clear" }, configuration).state;
  assert.deepEqual(state.representation, { kind: "offset-datetime", offsetSeconds: 19800 });
  assert.equal(math.projectSelection(date(20), state, configuration).kind, "offset-datetime");
  const before = JSON.stringify(state);
  math.presentation(state, configuration);
  assert.equal(JSON.stringify(state), before);
  const s = spec();
  state = math.initial(s);
  for (const action of [
    { type: "open", open: true },
    { type: "focus" },
    { type: "input", text: "bad" },
    { type: "blur", relatedInternal: false },
  ])
    state = math.transition(state, action, s).state;
  assert.deepEqual(
    math.pendingFrames(state).map((e) => e.type),
    ["scheduleOpen", "scheduleInput"],
  );
});
test("single program executes in Goja with the same three-layer result", async () => {
  const bundle = await build({
      entryPoints: [
        new URL("../../components/datepicker/native_gen.mjs", import.meta.url).pathname,
      ],
      bundle: true,
      format: "iife",
      globalName: "DatePickerMath",
      write: false,
    }),
    temporary = await mkdtemp(path.join(os.tmpdir(), "antgo-datepicker-source-"));
  try {
    const filename = path.join(temporary, "main.go");
    await writeFile(
      filename,
      `package main
import("encoding/json";"fmt";"io";"os";"github.com/dop251/goja")
func main(){raw,_:=io.ReadAll(os.Stdin);var in struct{Program string;Spec json.RawMessage};if err:=json.Unmarshal(raw,&in);err!=nil{panic(err)};v:=goja.New();if _,err:=v.RunString(in.Program);err!=nil{panic(err)};out,err:=v.RunString("var spec="+string(in.Spec)+";var state=DatePickerMath.initial(spec);JSON.stringify(DatePickerMath.transition(state,{type:'select',value:{kind:'date-only',civil:{year:2026,month:11,day:20}}},spec))");if err!=nil{panic(err)};fmt.Print(out.String())}`,
    );
    const configuration = spec(),
      run = spawnSync("go", ["run", filename], {
        cwd: new URL("../..", import.meta.url).pathname,
        input: JSON.stringify({ Program: bundle.outputFiles[0].text, Spec: configuration }),
        encoding: "utf8",
      });
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(
      JSON.parse(run.stdout),
      math.transition(
        math.initial(configuration),
        { type: "select", value: date(20) },
        configuration,
      ),
    );
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("original RangePicker two fields keep nullable slots, partial drafts and close ordering", () => {
  const range = (extra) => spec({ range: true, defaultValue: undefined, ...extra });
  rangeFlow(range(), [
    { type: "focus", index: 0 },
    { type: "input", index: 0, text: "2026-11-15" },
    { type: "key", index: 0, key: "Enter" },
    { type: "focus", index: 1 },
    { type: "input", index: 1, text: "2026-11-20" },
    { type: "key", index: 1, key: "Enter" },
    { type: "frames" },
  ]);
  rangeFlow(range({ defaultValues: [date(12), date(18)] }), [
    { type: "focus", index: 0 },
    { type: "panelSelect", value: date(15) },
    { type: "focus", index: 1 },
    { type: "panelSelect", value: date(20) },
    { type: "open", open: false },
    { type: "frames" },
    { type: "clear" },
  ]);
  for (const values of [null, [null, null], [{ kind: "undefined" }, date(18)]]) {
    const conf = range({ controlled: true, values }),
      state = math.initialRange(conf);
    assert.deepEqual(math.rangeRenderValues(state, conf), oracle(conf).snapshot().value);
  }
  assert.throws(
    () => math.initialRange(range({ values: [date(12)], controlled: true })),
    /exactly two/,
  );
});
function rangeFlow(configuration, actions) {
  const source = oracle(configuration);
  let state = math.initialRange(configuration);
  state = math.transitionRange(state, { type: "sync" }, configuration).state;
  for (const action of actions) {
    const expected = source.step(action);
    let actual;
    if (action.type === "rightCursor")
      actual = math.transitionRange(
        state,
        math.rangePanelPlan(
          state,
          { type: "pickerValue", value: action.value },
          configuration,
          "right",
        ),
        configuration,
      );
    else if (action.type === "timeSelect") {
      const event = timeEvent(math.rangeTimeInput(state, configuration), {
        type: "select",
        column: action.column,
        value: action.value,
      }).find((e) => e.type === "select");
      actual = math.transitionRange(
        state,
        math.rangePanelPlan(state, { type: "select", value: event.value }, configuration),
        configuration,
      );
    } else if (action.type === "panelMode")
      actual = math.transitionRange(
        state,
        math.rangePanelPlan(
          state,
          { type: "mode", mode: action.mode, value: action.value },
          configuration,
        ),
        configuration,
      );
    else if (action.type === "panelSelect" || action.type === "periodPanelSelect")
      actual = math.transitionRange(
        state,
        math.rangePanelPlan(
          state,
          { type: "select", value: action.value },
          configuration,
          action.side ?? "left",
        ),
        configuration,
      );
    else if (action.type === "frames") {
      const effects = [];
      for (const pending of math.pendingFrames(state)) {
        const out = math.transitionRange(
          state,
          { type: pending.type === "scheduleOpen" ? "openFrame" : "inputFrame", id: pending.id },
          configuration,
        );
        state = out.state;
        effects.push(...out.effects);
      }
      actual = { state, effects };
    } else actual = math.transitionRange(state, action, configuration);
    state = actual.state;
    if (actual.effects.some((effect) => effect.type === "popupClosed")) {
      const out = math.transitionRange(state, { type: "popupClosed" }, configuration);
      state = out.state;
      actual.effects.push(...out.effects);
    }
    assert.deepEqual(
      publicEffects(actual.effects, configuration.capturePanels),
      expected.events,
      JSON.stringify(action),
    );
    assert.deepEqual(state.text, expected.text, `${JSON.stringify(action)} text`);
    assert.equal(state.open, expected.open, `${JSON.stringify(action)} open`);
    assert.deepEqual(
      math.rangeRenderValues(state, configuration),
      expected.value,
      `${JSON.stringify(action)} selector`,
    );
  }
  return state;
}

test("original RangePicker uses from, per-side disabled, allowEmpty, order and adjacent panel cursors", () => {
  const range = (extra) => spec({ range: true, defaultValue: undefined, ...extra });
  const constrained = range({
    defaultValues: [date(12), null],
    disabled: [true, false],
    allowEmpty: [false, true],
    disabledDate: (date, info) => !!info.from && date.civil.day > info.from.civil.day + 6,
  });
  const source = oracle(constrained);
  let state = math.initialRange(constrained);
  state = math.transitionRange(state, { type: "focus", index: 1 }, constrained).state;
  source.step({ type: "focus", index: 1 });
  const panel = math.rangePanelInputs(state, constrained)[0];
  for (const value of [date(5), date(12), date(17), date(21)])
    assert.equal(panel.input.disabledDate(value, { type: "date" }), !!source.disabled(value));
  rangeFlow(constrained, [
    { type: "focus", index: 1 },
    { type: "input", index: 1, text: "2026-11-17" },
    { type: "key", index: 1, key: "Enter" },
    { type: "frames" },
    { type: "clear" },
  ]);
  rangeFlow(range({ defaultValues: [date(20), date(25)], order: false }), [
    { type: "focus", index: 1 },
    { type: "input", index: 1, text: "2026-11-10" },
    { type: "key", index: 1, key: "Enter" },
    { type: "open", open: false },
    { type: "frames" },
  ]);
  rangeFlow(range({ needConfirm: true, allowEmpty: [true, false] }), [
    { type: "focus", index: 0 },
    { type: "input", index: 0, text: "2026-11-15" },
    { type: "focus", index: 1 },
    { type: "input", index: 1, text: "2026-11-20" },
    { type: "confirm" },
    { type: "frames" },
  ]);
  const dual = range({ defaultValues: [date(12), date(18)] }),
    dualSource = oracle(dual),
    dualState = math.initialRange(dual);
  assert.deepEqual(
    math.rangePanelInputs(dualState, dual).map((p) => p.input.pickerValue),
    dualSource.panels(),
  );
  const plans = math.rangePanelInputs(dualState, dual);
  assert.equal(plans[0].input.hideNext, true);
  assert.equal(plans[1].input.hidePrev, true);
  rangeFlow(dual, [
    { type: "focus", index: 0 },
    {
      type: "rightCursor",
      value: { kind: "date-only", civil: { year: 2026, month: 12, day: 15 } },
    },
  ]);
  const seed = math.initialRange({ ...dual, activeIndex: 1 });
  assert.equal(seed.activeIndex, 1);
});
test("original RangePicker time and datetime keep active-slot columns and confirmation source order", () => {
  const local = (day, hour, minute) => ({
    kind: "local-datetime",
    civil: { year: 2026, month: 11, day, hour, minute, second: 0, millisecond: 0 },
  });
  const range = (extra) =>
    spec({
      range: true,
      valueKind: "local-datetime",
      defaultValue: undefined,
      defaultValues: [local(12, 9, 0), local(18, 10, 0)],
      ...extra,
    });
  const configuration = range({ picker: "time", format: "HH:mm", time: { minuteStep: 15 } });
  rangeFlow(configuration, [
    { type: "focus", index: 0 },
    { type: "timeSelect", column: "minute", value: 30 },
    { type: "confirm" },
    { type: "focus", index: 1 },
    { type: "timeSelect", column: "hour", value: 15 },
    { type: "confirm" },
    { type: "frames" },
  ]);
  for (const conf of [
    configuration,
    range({
      showTime: { defaultOpenValue: [local(12, 8, 15), local(18, 16, 45)] },
      activeIndex: 1,
    }),
  ]) {
    const state = math.initialRange(conf),
      time = math.rangeTimeInput(state, conf),
      source = oracle(conf);
    assert.equal(math.rangePanelInputs(state, conf).length, conf.picker === "time" ? 0 : 1);
    assert.equal(time.pickerValue.kind, "local-datetime");
    assert.deepEqual(math.rangeRenderValues(state, conf), source.snapshot().value);
  }
});

test("original RangeSelector and Popup keep active-bar and arrow geometry projections", () => {
  const conf = spec({ range: true, defaultValue: undefined, defaultValues: [date(12), date(18)] }),
    source = oracle(conf);
  source.step({ type: "focus", index: 0 });
  const original = source.layout(),
    bar = math.rangeActiveBar({ left: 0, right: 100, width: 100 }, { left: 0, width: 100 });
  assert.deepEqual(bar.style, original.activeBar);
  const popup = math.rangePopupLayout({
    activeInfo: bar.activeInfo,
    containerWidth: 0,
    arrowWidth: 1,
    wrapperRect: { left: 0, right: 100, height: 100 },
    rtl: false,
    retryTimes: math.rangePopupRetries,
  });
  assert.equal(popup.arrowOffset, original.arrow);
  assert.equal(popup.containerOffset, original.margin);
});

test("Range two-field source program and lossless snapshot execute identically in Goja", async () => {
  const bundle = await build({
    entryPoints: [new URL("../../components/datepicker/native_gen.mjs", import.meta.url).pathname],
    bundle: true,
    format: "iife",
    globalName: "RangeMath",
    write: false,
  });
  const temporary = await mkdtemp(path.join(os.tmpdir(), "antgo-picker-range-"));
  const configuration = spec({
    range: true,
    controlled: true,
    values: [{ kind: "undefined" }, date(18)],
    defaultValue: undefined,
    activeIndex: 1,
  });
  const expression = `var state=RangeMath.initialRange(spec);for(var action of [{type:'sync'},{type:'focus',index:0},{type:'input',index:0,text:'2026-11-15'},{type:'key',index:0,key:'Enter'}])state=RangeMath.transitionRange(state,action,spec).state;JSON.stringify({state,presentation:RangeMath.rangePresentation(state,spec),values:RangeMath.rangeRenderValues(state,spec),frames:RangeMath.pendingFrames(state),panels:RangeMath.rangePanelInputs(state,spec)})`;
  try {
    const filename = path.join(temporary, "main.go");
    await writeFile(
      filename,
      `package main\nimport("encoding/json";"fmt";"io";"os";"github.com/dop251/goja")\nfunc main(){raw,_:=io.ReadAll(os.Stdin);var in struct{Program string;Spec json.RawMessage;Expression string};if err:=json.Unmarshal(raw,&in);err!=nil{panic(err)};v:=goja.New();if _,err:=v.RunString(in.Program);err!=nil{panic(err)};if _,err:=v.RunString("var spec="+string(in.Spec));err!=nil{panic(err)};out,err:=v.RunString(in.Expression);if err!=nil{panic(err)};fmt.Print(out.String())}`,
    );
    const run = spawnSync("go", ["run", filename], {
      cwd: new URL("../..", import.meta.url).pathname,
      input: JSON.stringify({
        Program: bundle.outputFiles[0].text,
        Spec: configuration,
        Expression: expression,
      }),
      encoding: "utf8",
    });
    assert.equal(run.status, 0, run.stderr);
    let state = math.initialRange(configuration);
    for (const action of [
      { type: "sync" },
      { type: "focus", index: 0 },
      { type: "input", index: 0, text: "2026-11-15" },
      { type: "key", index: 0, key: "Enter" },
    ])
      state = math.transitionRange(state, action, configuration).state;
    assert.deepEqual(
      JSON.parse(run.stdout),
      JSON.parse(
        JSON.stringify({
          state,
          presentation: math.rangePresentation(state, configuration),
          values: math.rangeRenderValues(state, configuration),
          frames: math.pendingFrames(state),
          panels: math.rangePanelInputs(state, configuration),
        }),
      ),
    );
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("original RangePicker render context preserves same-value history and seeds its original ref once", () => {
  const configuration = spec({
    range: true,
    controlled: true,
    values: [date(12), null],
    defaultValue: undefined,
    disabledDate: (_date, info) => info.from !== undefined,
  });
  const observed = [];
  for (const actions of [
    [{ type: "focus", index: 1 }],
    [
      { type: "focus", index: 0 },
      { type: "panelSelect", value: date(12) },
      { type: "focus", index: 1 },
    ],
  ]) {
    const source = oracle(configuration);
    let state = math.initialRange(configuration);
    for (const action of actions) {
      source.step(action);
      state = math.transitionRange(
        state,
        action.type === "panelSelect" ||
          action.type === "periodPanelSelect" ||
          action.type === "panelMode"
          ? math.rangePanelPlan(state, { type: "select", value: action.value }, configuration)
          : action,
        configuration,
      ).state;
    }
    const renderContext = math.rangeRenderContext(state),
      request = { ...configuration, activeIndex: state.activeIndex, renderContext },
      seeded = math.initialRange(request),
      nativeDisabled = source.disabled(date(20));
    assert.equal(
      math.rangePanelInputs(state, configuration)[0].input.disabledDate(date(20), { type: "date" }),
      nativeDisabled,
    );
    assert.equal(
      math.rangePanelInputs(seeded, request)[0].input.disabledDate(date(20), { type: "date" }),
      nativeDisabled,
    );
    assert.deepEqual(math.rangeRenderContext(seeded), renderContext);
    const unchanged = math.transitionRange(
      seeded,
      { type: "sync" },
      { ...request, renderContext: { triggeredFields: [] } },
    ).state;
    assert.deepEqual(math.rangeRenderContext(unchanged), renderContext);
    observed.push({ renderContext, nativeDisabled });
  }
  assert.notEqual(observed[0].nativeDisabled, observed[1].nativeDisabled);
  for (const renderContext of [
    null,
    {},
    { triggeredFields: [], extra: true },
    {
      triggeredFields: [
        { index: 0, modified: false },
        { index: 0, modified: true },
      ],
    },
    { triggeredFields: [{ index: 2, modified: false }] },
    { triggeredFields: [{ index: 0, modified: 1 }] },
    { triggeredFields: [{ index: 0, modified: false, extra: true }] },
    {
      triggeredFields: [
        { index: 0, modified: false },
        { index: 1, modified: false },
        { index: 0, modified: true },
      ],
    },
  ])
    assert.throws(
      () => math.initialRange({ ...configuration, renderContext }),
      /invalid (render context|triggered field)/,
    );
  const context = math.rangeRenderContext(
    math.initialRange({ ...configuration, renderContext: observed[1].renderContext }),
  );
  context.triggeredFields[0].modified = !context.triggeredFields[0].modified;
  assert.notDeepEqual(context, observed[1].renderContext);
});

test("original Range input routing preserves each endpoint fixed-offset carrier when parsing", () => {
  const fromISO = (text, minutes) => {
    const value = dayjs(text).utcOffset(minutes);
    return {
      kind: "offset-datetime",
      civil: {
        year: value.year(),
        month: value.month() + 1,
        day: value.date(),
        hour: value.hour(),
        minute: value.minute(),
        second: value.second(),
        millisecond: value.millisecond(),
      },
      epochMs: value.valueOf(),
      offsetSeconds: minutes * 60,
    };
  };
  const original = [
    fromISO("2026-11-12T14:30:00+05:30", 330),
    fromISO("2026-11-13T16:45:00+08:00", 480),
  ];
  for (const fixture of [
    { index: 0, text: "2026-11-12 13:15", iso: "2026-11-12T13:15:00+05:30", minutes: 330 },
    { index: 1, text: "2026-11-14 19:15", iso: "2026-11-14T19:15:00+08:00", minutes: 480 },
  ]) {
    // Original rc hooks receive a known Dayjs parse primitive for this explicit
    // offset domain. The fixture does not derive an offset from the active index.
    const parseNative = (language, text, formats) =>
      text === fixture.text
        ? dayjs(fixture.iso).utcOffset(fixture.minutes)
        : adapter.locale.parse(language, text, formats);
    const configuration = spec({
      range: true,
      valueKind: "offset-datetime",
      defaultValue: undefined,
      defaultValues: original,
      format: "YYYY-MM-DD HH:mm",
      parseNative,
    });
    const state = rangeFlow(configuration, [
      { type: "focus", index: fixture.index },
      { type: "input", index: fixture.index, text: fixture.text },
    ]);
    assert.deepEqual(state.calendar[fixture.index], fromISO(fixture.iso, fixture.minutes));
    assert.deepEqual(state.calendar[1 - fixture.index], original[1 - fixture.index]);
  }
});

test("original SinglePicker month quarter year week parse, Enter and panel selection share their final picker", () => {
  const file = path.join(pickerRoot, "lib/hooks/useLocale.js"),
    mod = new Module(file);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(path.dirname(file));
  mod._compile(`${readFileSync(file, "utf8")}\nexports.__fillLocale=fillLocale;`, file);
  const filled = mod.exports.__fillLocale(locale);
  for (const [picker, format] of [
    ["month", filled.fieldMonthFormat],
    ["quarter", filled.fieldQuarterFormat],
    ["year", filled.fieldYearFormat],
    ["week", filled.fieldWeekFormat],
  ]) {
    const value = { kind: "date-only", civil: { year: 2028, month: 5, day: 3 } },
      text = adapter.locale.format(locale.locale, native(value), format);
    const result = flow(spec({ picker, defaultValue: null }), [
      { type: "focus" },
      { type: "input", text },
      { type: "key", key: "Enter" },
      { type: "frames" },
      { type: "blur" },
      { type: "frames" },
      { type: "focus" },
      { type: "open", open: true },
      { type: "panelSelect", value },
      { type: "frames" },
    ]);
    assert.equal(result.mode, picker);
    assert.equal(result.text, text);
  }
});

test("original picker format ignores non-date ShowTime and mode placeholders preserve empty text", () => {
  const getPlaceholder = require(
    path.join(path.dirname(require.resolve("antd/package.json")), "lib/date-picker/util.js"),
  ).getPlaceholder;
  const originalLocale = require("antd/lib/locale/en_US").default.DatePicker;
  for (const picker of ["month", "quarter", "year", "week"]) {
    const input = spec({ picker, showTime: true }),
      expected = oracle(input);
    const state = math.initial(input);
    assert.equal(state.text, expected.snapshot().text);
    assert.throws(() => math.timeInput(state, input), /no time panel/);
    for (const custom of [undefined, null, ""])
      assert.equal(
        math.getPlaceholder(originalLocale, picker, custom),
        getPlaceholder(originalLocale, picker, custom),
      );
  }
});

test("original SinglePicker showNow gate follows actual picker and current mode", () => {
  for (const picker of ["date", "month", "quarter", "year", "week"])
    for (const showNow of [undefined, false, true]) {
      const input = spec({ picker, ...(showNow === undefined ? {} : { showNow }) }),
        source = oracle(input),
        state = math.initial(input);
      assert.equal(math.presentation(state, input).showNow, source.snapshot().showNow);
    }
  for (const extra of [
    { multiple: true, defaultValues: [date(12)] },
    { mode: "year", modeControlled: true },
  ]) {
    const input = spec(extra),
      source = oracle(input);
    const ui = math.presentation(math.initial(input), input);
    assert.equal(ui.showNow, source.snapshot().showNow);
    assert.equal(ui.popupShowNow, input.multiple ? false : source.snapshot().showNow);
  }
});

test("period RangePicker submits month quarter year week with original Order and temporary mode", () => {
  const point = (year, month, day) => ({ kind: "date-only", civil: { year, month, day } }),
    early = point(2027, 2, 8),
    late = point(2028, 10, 18);
  for (const picker of ["month", "quarter", "year", "week"])
    for (const order of [undefined, false]) {
      const input = spec({
        range: true,
        picker,
        defaultValue: undefined,
        capturePanels: true,
        ...(order === undefined ? {} : { order }),
      });
      const state = rangeFlow(input, [
        { type: "focus", index: 0 },
        { type: "periodPanelSelect", value: late },
        { type: "focus", index: 1 },
        { type: "periodPanelSelect", value: early },
        { type: "open", open: false },
        { type: "frames" },
      ]);
      assert.deepEqual(state.mode, [picker, picker]);
      const panelSource = oracle(input),
        initial = math.initialRange({ ...input, prefixCls: "tenant-picker" });
      assert.deepEqual(
        math.rangePanelInputs(initial, input).map((panel) => panel.input.pickerValue),
        panelSource.panels(),
      );
      assert.ok(
        math
          .rangePanelInputs(initial, { ...input, prefixCls: "tenant-picker" })
          .every((panel) => panel.input.prefixCls === "tenant-picker"),
      );
      const intermediate = picker === "year" ? "decade" : picker === "week" ? "month" : "year";
      rangeFlow(input, [
        { type: "focus", index: 0 },
        { type: "panelMode", mode: intermediate, value: early },
        { type: "periodPanelSelect", value: early },
        { type: "periodPanelSelect", value: early },
        { type: "focus", index: 1 },
        { type: "periodPanelSelect", value: late },
        { type: "frames" },
      ]);
    }
});

test("period range placeholders execute original locale selection and preserve explicit pair values", () => {
  const original = require(
      path.join(path.dirname(require.resolve("antd/package.json")), "lib/date-picker/util.js"),
    ).getRangePlaceholder,
    full = require("antd/lib/locale/en_US").default.DatePicker;
  for (const picker of ["month", "quarter", "year", "week"])
    for (const pair of [undefined, null, ["", "End"]])
      assert.deepEqual(math.getRangePlaceholder(full, picker, pair), original(full, picker, pair));
});

test("period Multiple toggles the first same-period value, formats tags and honors NeedConfirm", () => {
  const point = (year, month, day) => ({ kind: "date-only", civil: { year, month, day } });
  for (const [picker, first, second, target] of [
    ["month", point(2026, 11, 1), point(2026, 11, 18), point(2026, 11, 20)],
    ["quarter", point(2026, 10, 1), point(2026, 11, 18), point(2026, 12, 20)],
    ["year", point(2026, 2, 1), point(2026, 11, 18), point(2026, 12, 20)],
    ["week", point(2026, 11, 15), point(2026, 11, 18), point(2026, 11, 20)],
  ])
    for (const needConfirm of [undefined, true]) {
      const input = spec({
        picker,
        multiple: true,
        defaultValue: undefined,
        defaultValues: [first, second],
        ...(needConfirm === undefined ? {} : { needConfirm }),
        capturePanels: true,
      });
      const firstToggle = flow(input, [
        { type: "click", focusedWithin: false },
        { type: "periodPanelSelect", value: target },
      ]);
      assert.deepEqual(math.renderValues(firstToggle, input), [second]);
      const completed = flow(input, [
        { type: "click", focusedWithin: false },
        { type: "periodPanelSelect", value: target },
        { type: "periodPanelSelect", value: target },
        { type: "periodPanelSelect", value: target },
        { type: "confirm" },
        { type: "frames" },
      ]);
      assert.deepEqual(completed.value, [target]);
      const tag = math.presentation(completed, input).tags[0];
      assert.deepEqual(tag.value, target);
      assert.ok(tag.label.length > 0);
    }
});

test("period Multiple temporary modes do not toggle values before returning to its picker", () => {
  for (const picker of ["month", "quarter", "year", "week"]) {
    const intermediate = picker === "year" ? "decade" : picker === "week" ? "month" : "year";
    const input = spec({
      picker,
      multiple: true,
      defaultValue: undefined,
      defaultValues: [date(10)],
      order: false,
      capturePanels: true,
    });
    const state = flow(input, [
      { type: "click", focusedWithin: false },
      { type: "panelMode", mode: intermediate, value: date(15) },
      { type: "periodPanelSelect", value: date(15) },
    ]);
    assert.equal(state.mode, picker);
    assert.deepEqual(math.renderValues(state, input), [date(10)]);
  }
});

test("named-zone picker parsing uses the selected zone for blank, range and multiple", () => {
  const zone = "America/New_York";
  const instant = new Date("2024-03-10T13:30:00Z");
  const expected = {
    kind: "zoned-instant",
    zone,
    offsetSeconds: -14400,
    epochMs: instant.getTime(),
    civil: { year: 2024, month: 3, day: 10, hour: 9, minute: 30, second: 0, millisecond: 0 },
  };
  const options = spec({
    defaultValue: undefined,
    valueKind: "zoned-instant",
    valueZone: zone,
    valueKindExplicit: true,
    format: "YYYY-MM-DD HH:mm",
  });
  const draft = math.transition(
    math.initial(options),
    [{ type: "focus" }, { type: "input", text: "2024-03-10 09:30" }],
    options,
  ).state;
  assert.deepEqual(draft.calendar, expected);
  const pair = { ...options, range: true, defaultValues: [expected, null] };
  const later = math.transitionRange(
    math.initialRange(pair),
    [
      { type: "focus", index: 1 },
      { type: "input", index: 1, text: "2024-11-04 09:30" },
    ],
    pair,
  ).state;
  assert.equal(later.calendar[1].zone, zone);
  assert.equal(later.calendar[1].offsetSeconds, -18000);
  assert.equal(later.calendar[1].epochMs, Date.UTC(2024, 10, 4, 14, 30));
  const multi = { ...options, multiple: true, defaultValues: [expected] };
  assert.deepEqual(math.initial(multi).value, [expected]);
  assert.throws(() => math.initial({ ...multi, valueZone: "Europe/Berlin" }), /zone mismatch/);
  assert.throws(() => math.initial({ ...options, valueZone: undefined }), /requires a zone/);
});
