import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire, Module } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { build } from "esbuild";
import * as engine from "../../internal/colorengine/native_gen.mjs";

const require = createRequire(import.meta.url);
const { AggregationColor } = require("antd/lib/color-picker/color.js");
const { getGradientPercentColor, getColorAlpha } = require("antd/lib/color-picker/util.js");
const Clear = require("antd/lib/color-picker/components/ColorClear.js").default;

function originalDescription(color) {
  return {
    cleared: color.cleared,
    isGradient: color.isGradient(),
    hsb: color.toHsb(),
    rgb: color.toRgb(),
    hsl: color.metaColor.toHsl(),
    hex: color.toHex(),
    hexString: color.toHexString(),
    rgbString: color.toRgbString(),
    hsbString: color.toHsbString(),
    css: color.toCssString(),
    alphaPercent: getColorAlpha(color),
  };
}
const withoutStops = ({ colors: _colors, ...value }) => value;

test("original CJS Color preserves HSB precision, fractional RGB and cleared aggregation through the carrier", () => {
  for (const input of [
    { h: 123.456789, s: 0.333333333333, b: 0.123456789, a: 0.3141592653589793 },
    { r: 1.25, g: 2.5, b: 3.75, a: 0.125 },
    "#1677ff88",
    "transparent",
    null,
    [],
  ]) {
    const original = new AggregationColor(input),
      snapshot = engine.construct(input);
    assert.deepEqual(withoutStops(engine.describe(snapshot)), originalDescription(original));
    assert.deepEqual(
      withoutStops(engine.describe(engine.snapshotColor(original))),
      originalDescription(original),
    );
    assert.deepEqual(
      withoutStops(engine.describe(engine.snapshotColor(engine.restoreColor(snapshot)))),
      originalDescription(original),
    );
  }
  const input = { h: 123.456789, s: 0.333333333333, b: 0.123456789, a: 1 };
  const native = new AggregationColor(input),
    snapshot = engine.construct(input);
  assert.equal(snapshot.meta.h, native.metaColor._h);
  assert.equal(snapshot.meta.hsvS, native.metaColor._hsv_s);
  assert.equal(snapshot.meta.v, native.metaColor._v);
  assert.notDeepEqual(engine.describe(engine.construct(native.toHexString())).hsb, native.toHsb());
  let cleared;
  Clear({
    prefixCls: "ant-color-picker",
    value: native,
    onChange: (value) => {
      cleared = value;
    },
  }).props.onClick();
  const clearedSnapshot = { ...snapshot, cleared: true, meta: { ...snapshot.meta, a: 0 } };
  assert.deepEqual(withoutStops(engine.describe(clearedSnapshot)), originalDescription(cleared));
  assert.equal(engine.restoreColor(clearedSnapshot) instanceof engine.AggregationColor, true);
  assert.equal(engine.restoreColor(clearedSnapshot).metaColor instanceof engine.RcColor, true);
});

test("original CJS gradient order, duplicate fractional percents and interpolation remain authoritative", () => {
  const input = [
    { percent: 80.125, color: { r: 1.25, g: 2.5, b: 3.75, a: 0.125 } },
    { percent: 0.125, color: "#1677ff" },
    { percent: 80.125, color: "red" },
  ];
  const original = new AggregationColor(input),
    snapshot = engine.construct(input),
    restored = engine.restoreColor(snapshot);
  assert.deepEqual(
    snapshot.colors.map((stop) => stop.percent),
    input.map((stop) => stop.percent),
  );
  assert.equal(restored.toCssString(), original.toCssString());
  assert.equal(restored.isGradient(), original.isGradient());
  for (const [index, stop] of snapshot.colors.entries())
    assert.deepEqual(
      withoutStops(engine.describe(stop.color)),
      originalDescription(original.getColors()[index].color),
    );
  const colors = [
    { percent: 0, color: "rgba(10,20,30,.125)" },
    { percent: 0, color: "red" },
    { percent: 100, color: "blue" },
  ];
  for (const percent of [0, 37.125, 100])
    assert.equal(engine.gradientAt({ colors, percent }), getGradientPercentColor(colors, percent));
  const clearedGradient = { ...snapshot, cleared: true };
  assert.equal(engine.restoreColor(clearedGradient).isGradient(), false);
  assert.equal(engine.restoreColor(clearedGradient).toCssString(), original.toCssString());
});

test("computed Color leaf preserves signed zero and rejects malformed snapshot presence", () => {
  const encoded = engine.constructEncoded({ r: -0, g: 1.25, b: 2.5, a: 0.5 });
  const value = engine.decodeColor(JSON.parse(JSON.stringify(encoded)));
  assert.equal(Object.is(value.meta.r, -0), true);
  const gradient = engine.gradientEncoded([
    { color: encoded, percent: 0.125 },
    { color: engine.constructEncoded("blue"), percent: 99.875 },
  ]);
  const stops = engine.describeEncoded(JSON.parse(JSON.stringify(gradient))).colors;
  assert.equal(Object.is(engine.decodeColor(stops[0].color).meta.r, -0), true);
  for (const empty of [null, undefined])
    assert.equal(engine.decodeColor(engine.encodeColor(empty)), empty);
  const snapshot = engine.construct("red");
  const hole = [];
  hole.length = 1;
  for (const invalid of [
    { ...snapshot, extra: true },
    { ...snapshot, meta: { ...snapshot.meta, r: NaN } },
    { ...snapshot, meta: { g: 1, b: 2, a: 1 } },
    { ...snapshot, colors: [] },
    { ...snapshot, colors: hole },
    { ...snapshot, colors: [{ color: snapshot, percent: Infinity }] },
  ])
    assert.throws(() => engine.readColor(invalid), /color:/);
  const clone = engine.readColor(snapshot);
  clone.meta.r = 0;
  assert.notEqual(clone.meta.r, snapshot.meta.r);
});

const bundled = await build({
  entryPoints: [new URL("../../components/colorpicker/native_gen.mjs", import.meta.url).pathname],
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
  nodePaths: [new URL("./node_modules", import.meta.url).pathname],
});
const native = await import(
  `data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString("base64")}`
);

/** Runs unmodified CJS components with React's state/dependency equality and independent render scopes. */
function cjsOracle(initialProps) {
  const cache = new Map(),
    scopes = new Map(),
    effects = [],
    events = [];
  let scope,
    cursor = 0,
    props = initialProps,
    view,
    contextValue;
  const dependenciesEqual = (a, b) =>
    a !== undefined &&
    b !== undefined &&
    a.length === b.length &&
    a.every((value, index) => Object.is(value, b[index]));
  function slot(init) {
    const index = cursor++;
    if (!scope.slots.has(index)) scope.slots.set(index, init());
    return scope.slots.get(index);
  }
  const react = {
    Fragment: "fragment",
    createElement: (type, attributes, ...children) => ({
      type,
      props: { ...attributes, children: children.length === 1 ? children[0] : children },
    }),
    cloneElement: (node, attributes) => ({ ...node, props: { ...node.props, ...attributes } }),
    memo: (fn) => fn,
    forwardRef: (fn) => fn,
    createContext: (value) => ({ value, Provider: "provider" }),
    useContext: (context) => context.value,
    useState(init) {
      const owner = scope,
        state = slot(() => ({ value: typeof init === "function" ? init() : init }));
      return [
        state.value,
        (next) => {
          const value = typeof next === "function" ? next(state.value) : next;
          if (!Object.is(state.value, value)) {
            state.value = value;
            owner.dirty = true;
          }
        },
      ];
    },
    useReducer(reducer, init) {
      const [value, set] = react.useState(init);
      return [value, (action) => set((before) => reducer(before, action))];
    },
    useRef: (initial) => slot(() => ({ current: initial })),
    useMemo(fn, deps) {
      const state = slot(() => ({ value: fn(), deps }));
      if (!dependenciesEqual(state.deps, deps)) {
        state.value = fn();
        state.deps = deps;
      }
      return state.value;
    },
    useCallback: (fn, deps) => react.useMemo(() => fn, deps),
    useEffect: (fn, deps) => queue(fn, deps, false),
    useLayoutEffect: (fn, deps) => queue(fn, deps, true),
  };
  function queue(fn, deps, layout) {
    const state = slot(() => ({}));
    if (!dependenciesEqual(state.deps, deps)) {
      state.deps = deps;
      effects.push({ state, fn, layout });
    }
  }
  const prefix = path.dirname(require.resolve("antd/package.json"));
  const rcPrefix = path.dirname(require.resolve("@rc-component/util/package.json"));
  const realRc = require("@rc-component/color-picker");
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const m = new Module(file);
    cache.set(file, m);
    m.filename = file;
    const local = createRequire(file);
    m.require = (name) => {
      if (name === "react") return react;
      if (name === "@rc-component/util")
        return {
          useControlledState: load(path.join(rcPrefix, "lib/hooks/useControlledState.js")).default,
          useEvent: load(path.join(rcPrefix, "lib/hooks/useEvent.js")).default,
          useLayoutEffect: load(path.join(rcPrefix, "lib/hooks/useLayoutEffect.js")).default,
          pickAttrs: () => ({}),
        };
      if (name === "@rc-component/color-picker")
        return { __esModule: true, default: "rc", Color: realRc.Color, ColorBlock: "block" };
      const resolved = local.resolve(name),
        relative = path.relative(prefix, resolved).replaceAll(path.sep, "/");
      const stubs = {
        "lib/_util/ContextIsolator.js": "isolator",
        "lib/_util/PurePanel.js": () => "pure",
        "lib/_util/statusUtils.js": { getStatusClassNames: () => "" },
        "lib/_util/warning.js": {
          devUseWarning: () => Object.assign(() => {}, { deprecated: () => {} }),
        },
        "lib/_util/hooks/useMergeSemantic/index.js": {
          useMergeSemantic: () => [{}, {}],
          useSemanticRootStyle: () => ({}),
        },
        "lib/config-provider/context.js": {
          useComponentConfig: () => ({
            getPrefixCls: (name, custom) => custom || `ant-${name}`,
            direction: "ltr",
          }),
        },
        "lib/config-provider/DisabledContext.js": { value: false },
        "lib/config-provider/hooks/useCSSVarCls.js": () => "",
        "lib/config-provider/hooks/useSize.js": (fn) => fn(undefined),
        "lib/form/context.js": { FormItemInputContext: { value: {} } },
        "lib/popover/index.js": "popover",
        "lib/space/Compact.js": { useCompactItemContext: () => ({}) },
        "lib/tooltip/hook/useMergedArrow.js": () => undefined,
        "lib/color-picker/style/index.js": () => ["", ""],
        "lib/locale/index.js": {
          useLocale: () => [require("antd/lib/locale/en_US").default.ColorPicker],
        },
        "lib/color-picker/components/ColorSlider.js": {
          __esModule: true,
          default: "color-slider",
          GradientColorSlider: "gradient-slider",
        },
        "lib/_util/hooks/index.js": {
          useForceUpdate: () => react.useReducer((value) => value + 1, 0),
        },
        "lib/segmented/index.js": "segmented",
        "lib/select/index.js": "select",
        "lib/input/Input.js": "input",
        "lib/input-number/index.js": "number",
        "lib/divider/index.js": "divider",
        "lib/collapse/index.js": "collapse",
        "lib/theme/internal.js": { useToken: () => [null, { colorBgElevated: "#fff" }] },
      };
      if (Object.hasOwn(stubs, relative)) return stubs[relative];
      if (
        [
          "lib/color-picker/color.js",
          "lib/color-picker/util.js",
          "lib/color-picker/interface.js",
        ].includes(relative)
      )
        return local(name);
      if (
        resolved.startsWith(path.join(prefix, "lib/color-picker")) ||
        resolved.startsWith(path.join(rcPrefix, "lib/hooks"))
      )
        return load(resolved);
      return local(name);
    };
    m._compile(readFileSync(file, "utf8"), file);
    return m.exports;
  }
  const original = (name) => load(path.join(prefix, `lib/color-picker/${name}.js`)).default;
  const Root = original("ColorPicker"),
    Panel = original("components/PanelPicker/index"),
    PanelContext = load(path.join(prefix, "lib/color-picker/context.js")).PanelPickerContext;
  const Hex = original("components/ColorHexInput"),
    Input = original("components/ColorInput"),
    Gradient = original("components/PanelPicker/GradientColorBar"),
    ClearSource = original("components/ColorClear");
  const find = (node, type) => {
    if (Array.isArray(node)) {
      for (const child of node) {
        const found = find(child, type);
        if (found) return found;
      }
    } else if (node && typeof node === "object") {
      if (node.type === type) return node;
      return find(node.props?.children, type);
    }
  };
  function render(name, fn, p, context) {
    const state = scopes.get(name) || { slots: new Map(), dirty: true };
    scopes.set(name, state);
    const same =
      state.props &&
      Object.keys(p).length === Object.keys(state.props).length &&
      Object.keys(p).every((key) => Object.is(p[key], state.props[key]));
    if (!same || state.dirty || state.context !== context) {
      scope = state;
      cursor = 0;
      state.dirty = false;
      state.props = p;
      state.context = context;
      state.node = fn(p);
      scope = undefined;
    }
    return state.node;
  }
  function flush() {
    for (let pass = 0; pass < 40; pass++) {
      const root = render("root", Root, props);
      const panelProps = root.props.content.props.children.props;
      contextValue = panelProps;
      PanelContext.value = contextValue;
      const panel = render("panel", Panel, {}, contextValue);
      const inputNode = find(panel, Input),
        input = render("input", Input, inputNode.props);
      const hex = find(input, Hex),
        hexInput = hex ? render("hex", Hex, hex.props) : undefined;
      const gradientNode = find(panel, Gradient),
        gradient = render("gradient", Gradient, gradientNode.props);
      const clear = find(panel, ClearSource),
        clearInput = clear ? render("clear", ClearSource, clear.props) : undefined;
      view = {
        root,
        panelProps,
        panel,
        input,
        hex: hexInput,
        gradient,
        clear: clearInput,
        rc: find(panel, "rc"),
        find,
      };
      const pending = effects.splice(0).sort((a, b) => Number(b.layout) - Number(a.layout));
      for (const item of pending) {
        item.state.cleanup?.();
        item.state.cleanup = item.fn();
      }
      if (![...scopes.values()].some((state) => state.dirty)) return;
    }
    throw Error("original CJS effects did not settle");
  }
  const callbackProps = {
    onChange: (color, css) =>
      events.push({ type: "change", color: engine.snapshotColor(color), css }),
    onChangeComplete: (color) =>
      events.push({ type: "changeComplete", color: engine.snapshotColor(color) }),
    onClear: () => events.push({ type: "clear" }),
    onFormatChange: (format) => events.push({ type: "format", format }),
    onOpenChange: (open) => events.push({ type: "open", open }),
  };
  props = { ...props, ...callbackProps };
  flush();
  return {
    get view() {
      return view;
    },
    run(fn) {
      events.length = 0;
      fn(view);
      flush();
      return [...events];
    },
    update(next) {
      props = { ...props, ...next };
      flush();
    },
  };
}

const callbacks = { change: true, changeComplete: true, clear: true, format: true, open: true };
function sameColor(actual, original) {
  assert.deepEqual(withoutStops(engine.describe(actual)), originalDescription(original));
}

test("original CJS root/Hex retain partial drafts, clear order and mounted format frontiers", () => {
  const spec = {
    defaultValue: engine.construct("#1677ff"),
    open: true,
    allowClear: true,
    mode: ["single", "gradient"],
    callbacks,
  };
  const oracle = cjsOracle({
    defaultValue: "#1677ff",
    open: true,
    allowClear: true,
    mode: ["single", "gradient"],
  });
  let state = native.initial(spec);
  for (const text of ["1", "#123456", "123"]) {
    const expected = oracle.run((view) => view.hex.props.onChange({ target: { value: text } }));
    const result = native.transition(state, { type: "hex", text }, spec);
    state = result.state;
    assert.deepEqual(result.effects, expected);
    assert.equal(result.presentation.panel.input.hex, oracle.view.hex.props.value);
    sameColor(result.presentation.color, oracle.view.panelProps.value);
  }
  const expected = oracle.run((view) => view.clear.props.onClick());
  const result = native.transition(state, { type: "clear" }, spec);
  assert.deepEqual(result.effects, expected);
  assert.deepEqual(
    result.effects.map((event) => event.type),
    ["change", "changeComplete", "clear"],
  );
  sameColor(result.presentation.color, oracle.view.panelProps.value);
  assert.deepEqual(native.readState(JSON.parse(JSON.stringify(result.state)), spec), result.state);
});

test("controlled HEX keeps partial drafts and restores the accepted color after a proposal", () => {
  const spec = { value: engine.construct("#1677ff"), open: true, callbacks };
  const oracle = cjsOracle({ value: "#1677ff", open: true });
  let state = native.initial(spec);
  for (const text of ["ff4", "ff4d4f", "12", "ff4d4f"]) {
    const expected = oracle.run((view) => view.hex.props.onChange({ target: { value: text } }));
    const result = native.transition(state, { type: "hex", text }, spec);
    state = result.state;
    assert.deepEqual(result.effects, expected);
    assert.equal(result.presentation.panel.input.hex, oracle.view.hex.props.value);
    assert.equal(result.presentation.panel.input.hex, text.length === 6 ? "1677ff" : text);
  }
});

test("original CJS controlled picker proposal returns to active color on complete and prepares exact context", () => {
  const value = engine.construct({ h: 123.456, s: 0.333333, b: 0.456789, a: 0.42 });
  const spec = { value, open: true, disabledAlpha: true, callbacks };
  const oracle = cjsOracle({
    value: new AggregationColor({ h: 123.456, s: 0.333333, b: 0.456789, a: 0.42 }),
    open: true,
    disabledAlpha: true,
  });
  let state = native.initial(spec);
  const change = native.transition(state, { type: "hue", value: 45.125 }, spec);
  state = change.state;
  const rc = require("@rc-component/color-picker");
  const current = oracle.view.rc.props.value;
  const expected = oracle.run((view) =>
    view.rc.props.onChange(new rc.Color({ ...current, h: 45.125 }), { type: "hue", value: 45.125 }),
  );
  assert.deepEqual(change.effects, expected);
  sameColor(change.presentation.color, oracle.view.panelProps.value);
  const completed = native.transition(state, { type: "hue", value: 45.125, complete: true }, spec);
  const expectedComplete = oracle.run((view) =>
    view.rc.props.onChangeComplete(new rc.Color(view.rc.props.value), {
      type: "hue",
      value: 45.125,
    }),
  );
  assert.deepEqual(completed.effects, expectedComplete);
  sameColor(
    completed.presentation.panel.pickerColor,
    new AggregationColor(oracle.view.rc.props.value),
  );
  const context = native.renderContext(change.presentation),
    projected = native.resolvedSpec(
      { ...spec, value: engine.construct("red"), open: false },
      context,
    );
  assert.deepEqual(projected.value, context.color);
  assert.equal(projected.open, context.open);
});

test("original CJS gradient handlers retain cached modes, drag reference and duplicate completion order", () => {
  const colors = [
    { color: "red", percent: 0 },
    { color: "#1677ff88", percent: 75.125 },
    { color: "green", percent: 100 },
  ];
  const spec = {
    defaultValue: engine.construct(colors),
    open: true,
    mode: ["single", "gradient"],
    callbacks,
  };
  const oracle = cjsOracle({ defaultValue: colors, open: true, mode: ["single", "gradient"] });
  let state = native.initial(spec);
  const actions = [
    [{ type: "mode", mode: "single" }, (view) => view.panelProps.onModeChange("single")],
    [{ type: "mode", mode: "gradient" }, (view) => view.panelProps.onModeChange("gradient")],
    [
      {
        type: "gradientStart",
        rawValues: [0, 25.5, 75.125, 100],
        draggingIndex: 1,
        draggingValue: 25.5,
      },
      (view) =>
        view.gradient.props.onDragStart({
          rawValues: [0, 25.5, 75.125, 100],
          draggingIndex: 1,
          draggingValue: 25.5,
        }),
    ],
    [
      { type: "gradientChange", deleteIndex: -1, draggingIndex: 1, draggingValue: 80.25 },
      (view) =>
        view.gradient.props.onDragChange({
          deleteIndex: -1,
          draggingIndex: 1,
          draggingValue: 80.25,
        }),
    ],
    [
      { type: "gradientComplete", values: [0, 75.125, 80.25, 100] },
      (view) => view.gradient.props.onChangeComplete([0, 75.125, 80.25, 100]),
    ],
    [{ type: "gradientDelete", index: 1 }, (view) => view.gradient.props.onKeyDelete(1)],
  ];
  for (const [action, run] of actions) {
    const expected = oracle.run(run),
      result = native.transition(state, action, spec);
    state = result.state;
    assert.deepEqual(result.effects, expected, action.type);
    sameColor(result.presentation.color, oracle.view.panelProps.value);
    assert.equal(result.presentation.mode, oracle.view.panelProps.mode);
    assert.equal(result.presentation.gradientDragging, oracle.view.panelProps.gradientDragging);
  }
});

test("original CJS source frontiers reject missing slots, forged scopes and malformed hook values", () => {
  const spec = { open: true, defaultValue: engine.construct("blue") };
  const state = native.initial(spec);
  const mutate = (change) => {
    const next = structuredClone(state);
    change(next.memory);
    return next;
  };
  const keys = Object.keys(state.memory),
    rootValue = keys.find(
      (key) => key.startsWith("root/") && key.endsWith("useControlledState:458"),
    );
  for (const invalid of [
    mutate((memory) => {
      delete memory[rootValue];
    }),
    mutate((memory) => {
      memory[`forged/${rootValue}`] = memory[rootValue];
    }),
    mutate((memory) => {
      memory[rootValue] = "hex";
    }),
    mutate((memory) => {
      memory.__panelMounted = false;
    }),
    mutate((memory) => {
      memory.__effects.v[0][1].v[0][1] = "not-json";
    }),
  ])
    assert.throws(() => native.readState(invalid, spec), /color-picker:/);
  for (const format of ["rgb", "hsb", "hex"]) {
    const result = native.transition(state, { type: "format", format }, spec);
    assert.equal(result.presentation.panel.input.field, format);
    assert.deepEqual(native.readState(result.state, spec), result.state);
  }
});

test("generated hook layouts accept every panel, format and alpha setting", () => {
  for (const open of [false, true])
    for (const format of ["hex", "rgb", "hsb"])
      for (const disabledAlpha of [false, true]) {
        const config = { open, format, disabledAlpha };
        const state = native.initial(config);
        assert.deepEqual(native.readState(JSON.parse(JSON.stringify(state)), config), state);
      }
});

test("original CJS useColorDrag owns mouse/touch listeners and exact measured offsets", () => {
  class Surface extends EventTarget {
    listeners = new Map();
    addEventListener(type, fn, options) {
      super.addEventListener(type, fn, options);
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(fn);
    }
    removeEventListener(type, fn, options) {
      super.removeEventListener(type, fn, options);
      this.listeners.get(type)?.delete(fn);
    }
    get count() {
      return [...this.listeners.values()].reduce((sum, set) => sum + set.size, 0);
    }
  }
  const beforeDocument = globalThis.document,
    beforeWindow = globalThis.window;
  function environment() {
    const document = new Surface();
    document.body = { scrollLeft: 0, scrollTop: 0 };
    document.documentElement = document.body;
    const container = new Surface();
    container.ownerDocument = document;
    const bounds = { x: 10, y: 20, width: 100, height: 80 },
      targetBounds = { width: 12, height: 12 };
    container.getBoundingClientRect = () => bounds;
    const target = { getBoundingClientRect: () => targetBounds };
    globalThis.document = document;
    globalThis.window = { pageXOffset: 0, pageYOffset: 0 };
    return { document, container, target, bounds, targetBounds };
  }
  const event = (type, x, y) => {
    const e = new Event(type, { cancelable: true });
    Object.assign(
      e,
      type.startsWith("touch") ? { touches: [{ pageX: x, pageY: y }] } : { pageX: x, pageY: y },
    );
    return e;
  };
  try {
    for (const touch of [false, true]) {
      const originalEnvironment = environment(),
        expected = [],
        cleanups = [],
        slots = [];
      let index = 0;
      const react = {
        useState(init) {
          const key = index++;
          if (!Object.hasOwn(slots, key)) slots[key] = init;
          return [
            slots[key],
            (next) => {
              slots[key] = next;
            },
          ];
        },
        useRef(initial) {
          const key = index++;
          if (!Object.hasOwn(slots, key)) slots[key] = { current: initial };
          return slots[key];
        },
        useEffect(fn) {
          const cleanup = fn();
          if (cleanup) cleanups.push(cleanup);
        },
      };
      const filename = require.resolve("@rc-component/color-picker/lib/hooks/useColorDrag.js"),
        module = new Module(filename);
      module.require = (name) => (name === "react" ? react : require(name));
      module._compile(readFileSync(filename, "utf8"), filename);
      const [, start] = module.exports.default({
        containerRef: { current: originalEnvironment.container },
        targetRef: { current: originalEnvironment.target },
        calculate: () => ({ x: 0, y: 0 }),
        onDragChange: (offset) => expected.push(offset),
        onDragChangeComplete: () => expected.push("complete"),
      });
      const startType = touch ? "touchstart" : "mousedown",
        moveType = touch ? "touchmove" : "mousemove",
        endType = touch ? "touchend" : "mouseup";
      start(event(startType, 35, 45));
      originalEnvironment.document.dispatchEvent(event(moveType, 150, 5));
      originalEnvironment.document.dispatchEvent(event(endType, 150, 5));
      for (const cleanup of cleanups) cleanup();
      assert.equal(originalEnvironment.document.count, 0);
      assert.deepEqual(
        native.dragOffset({
          point: { pageX: 35, pageY: 45 },
          container: originalEnvironment.bounds,
          target: originalEnvironment.targetBounds,
          previous: { x: 0, y: 0 },
        }),
        expected[0],
      );
      const live = environment(),
        actual = [];
      const owner = native.mountPaletteDrag({
        container: live.container,
        target: live.target,
        disabled: () => false,
        change: (offset) => actual.push(offset),
        complete: () => actual.push("complete"),
      });
      live.container.dispatchEvent(event(startType, 35, 45));
      live.document.dispatchEvent(event(moveType, 150, 5));
      live.document.dispatchEvent(event(endType, 150, 5));
      assert.deepEqual(actual, expected);
      // Unmount in the middle of another gesture must remove every document listener.
      live.container.dispatchEvent(event(startType, 35, 45));
      owner.dispose();
      owner.dispose();
      assert.equal(live.document.count, 0);
      assert.equal(live.container.count, 0);
      const length = actual.length;
      live.document.dispatchEvent(event(moveType, 80, 60));
      assert.equal(actual.length, length);
    }
  } finally {
    if (beforeDocument === undefined) delete globalThis.document;
    else globalThis.document = beforeDocument;
    if (beforeWindow === undefined) delete globalThis.window;
    else globalThis.window = beforeWindow;
  }
});

test("gradient keyboard deletion preserves two stops in controlled and uncontrolled mode", () => {
  const colors = [
    { color: "#ff0000", percent: 0 },
    { color: "#0000ff", percent: 100 },
  ];
  for (const source of ["value", "defaultValue"]) {
    const spec = { [source]: engine.construct(colors), open: true, mode: "gradient", callbacks };
    const oracle = cjsOracle({ [source]: colors, open: true, mode: "gradient" });
    let state = native.initial(spec);
    for (const index of [0, 1]) {
      const result = native.transition(state, { type: "gradientDelete", index }, spec);
      const expected = oracle.run((view) => view.gradient.props.onKeyDelete(index));
      assert.deepEqual(expected, []);
      assert.deepEqual(result.effects, expected);
      assert.deepEqual(result.presentation.panel.gradient.values, [0, 100]);
      sameColor(result.presentation.color, oracle.view.panelProps.value);
      state = result.state;
    }
  }
});
test("deleting the active last gradient stop keeps the new last stop editable", () => {
  const colors = [
    { color: "#ff0000", percent: 0 },
    { color: "#00ff00", percent: 50 },
    { color: "#0000ff", percent: 100 },
  ];
  const spec = { defaultValue: engine.construct(colors), open: true, mode: "gradient", callbacks };
  const oracle = cjsOracle({ defaultValue: colors, open: true, mode: "gradient" });
  let state = native.initial(spec);
  for (const [action, run] of [
    [{ type: "active", index: 2 }, (view) => view.gradient.props.onActive(2)],
    [{ type: "gradientDelete", index: 2 }, (view) => view.gradient.props.onKeyDelete(2)],
    [
      { type: "hex", text: "ffffff" },
      (view) => view.hex.props.onChange({ target: { value: "ffffff" } }),
    ],
  ]) {
    const result = native.transition(state, action, spec);
    state = result.state;
    assert.deepEqual(result.effects, oracle.run(run));
    sameColor(result.presentation.color, oracle.view.panelProps.value);
    assert.equal(result.presentation.activeIndex, oracle.view.gradient.props.activeIndex);
    if (action.type !== "active") {
      assert.equal(result.presentation.activeIndex, 1);
      assert.deepEqual(result.presentation.panel.gradient.values, [0, 50]);
    }
    if (action.type === "hex")
      assert.equal(
        result.effects.find((event) => event.type === "change")?.css,
        "linear-gradient(90deg, rgb(255,0,0) 0%, rgb(255,255,255) 50%)",
      );
  }
});
