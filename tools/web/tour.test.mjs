import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import * as math from "../../components/tour/native_gen.mjs";

const require = createRequire(import.meta.url),
  React = require("react"),
  tourDir = path.dirname(require.resolve("@rc-component/tour/package.json")),
  utilDir = path.dirname(require.resolve("@rc-component/util/package.json")),
  antdDir = path.dirname(require.resolve("antd/package.json"));
assert.equal(require("@rc-component/tour/package.json").version, "2.4.1");
const clean = (value) => JSON.parse(JSON.stringify(value));
function load(filename, overrides = {}, change = (source) => source) {
  const nativeRequire = createRequire(filename),
    module = new Module(filename);
  module.filename = filename;
  module.paths = Module._nodeModulePaths(path.dirname(filename));
  module.require = (name) =>
    Object.hasOwn(overrides, name) ? overrides[name] : nativeRequire(name);
  module._compile(change(readFileSync(filename, "utf8")), filename);
  return module.exports;
}
function hooks() {
  const states = [],
    refs = [],
    effects = [],
    sets = [];
  let stateIndex = 0,
    refIndex = 0;
  const fake = {
    ...React,
    useMemo: (fn) => fn(),
    useRef(value) {
      const index = refIndex++;
      if (index === refs.length) refs.push({ current: value });
      return refs[index];
    },
    useState(value) {
      const index = stateIndex++;
      if (index === states.length) states.push(typeof value === "function" ? value() : value);
      return [
        states[index],
        (value) => {
          states[index] = typeof value === "function" ? value(states[index]) : value;
          sets.push({ index, value: states[index] });
        },
      ];
    },
  };
  return {
    react: fake,
    effects,
    sets,
    states,
    render(fn, ...args) {
      stateIndex = 0;
      refIndex = 0;
      effects.length = 0;
      return fn(...args);
    },
    effect: (fn) => effects.push(fn),
    flush(mount = true) {
      for (const fn of effects) fn(mount);
    },
  };
}
class Element {
  constructor(tagName = "DIV", isContentEditable = false) {
    this.tagName = tagName;
    this.isContentEditable = isContentEditable;
  }
}
globalThis.HTMLElement = Element;
const viewport = { innerWidth: 800, innerHeight: 600, clientWidth: 790, clientHeight: 590 };
globalThis.window = {
  innerWidth: viewport.innerWidth,
  innerHeight: viewport.innerHeight,
  addEventListener() {},
  removeEventListener() {},
};
globalThis.document = {
  documentElement: { clientWidth: viewport.clientWidth, clientHeight: viewport.clientHeight },
};
const Trigger = () => {},
  Mask = () => {},
  Placeholder = () => {},
  TourStep = () => {};
function tourOracle(target) {
  const h = hooks(),
    captured = [],
    env = { target };
  const controlled = load(path.join(utilDir, "lib/hooks/useControlledState.js"), {
    react: h.react,
    "./useLayoutEffect": h.effect,
  }).default;
  const closable = load(path.join(tourDir, "lib/hooks/useClosable.js"), { react: h.react });
  const native = load(
    path.join(tourDir, "lib/Tour.js"),
    {
      react: h.react,
      "@rc-component/trigger": Trigger,
      "@rc-component/util": {
        ...require("@rc-component/util"),
        useLayoutEffect: h.effect,
        useEvent: (fn) => fn,
        useControlledState: controlled,
      },
      "./hooks/useClosable": closable,
      "./hooks/useTarget": () => [null, env.target],
      "./Mask": Mask,
      "./Placeholder": Placeholder,
      "./TourStep": TourStep,
      __tour_capture: (value) => captured.push(value),
    },
    (source) => {
      const marker = "  // ========================= Render =========================";
      assert.equal(source.split(marker).length - 1, 1);
      const early =
        "mergedCurrent,mergedOpen,mergedClosable,mergedMask,mergedScrollIntoViewOptions,mergedPlacement,mergedArrow,arrowPointAtCenter,inlineMode,hasOpened,keyboardHandler";
      const late =
        "const mergedMaskStyle = typeof mergedMask === 'boolean' ? undefined : mergedMask;";
      assert.equal(source.split(late).length - 1, 1);
      return source
        .replace(marker, `require('__tour_capture')({${early}});\n${marker}`)
        .replace(
          late,
          `${late}\nrequire('__tour_capture')({${early},mergedShowMask,mergedMaskStyle});`,
        );
    },
  ).default;
  return {
    ...h,
    env,
    captured,
    Trigger,
    Mask,
    run(props) {
      return h.render(native, props);
    },
  };
}
const tree = (node, match) => {
  if (Array.isArray(node)) return node.flatMap((child) => tree(child, match));
  if (!node || typeof node !== "object" || !node.props) return [];
  return [...(match(node) ? [node] : []), ...tree(node.props.children, match)];
};
const Button = () => {},
  CloseIcon = () => {};
const nativePanel = load(path.join(antdDir, "lib/tour/panelRender.js"), {
  "../button/Button": Button,
  "@ant-design/icons/CloseOutlined": CloseIcon,
  "../locale": { useLocale: () => [{}] },
  "@rc-component/util": {
    pickAttrs: require("@rc-component/util/lib/pickAttrs").default,
    isReactRenderable: require("@rc-component/util/lib/is").isReactRenderable,
  },
}).default;

test("Tour derived open/current/target/step defaults are observed from the complete CJS component", () => {
  for (const [props, current, open, target] of [
    [{ steps: [{}] }, 0, undefined, "unresolved"],
    [{ steps: [{}] }, 0, undefined, "none"],
    [{ steps: [{}] }, 0, false, "element"],
    [{ steps: [{}, {}], scrollIntoViewOptions: false }, 1, true, "element"],
    [
      { steps: [{ scrollIntoViewOptions: null }], scrollIntoViewOptions: false },
      0,
      true,
      "element",
    ],
    [
      {
        steps: [{ placement: "left", arrow: { pointAtCenter: true }, mask: false }],
        placement: "top",
      },
      0,
      true,
      "element",
    ],
    [
      {
        steps: [{ closeIcon: false }],
        closable: true,
        mask: { color: "red" },
        getPopupContainer: false,
      },
      0,
      true,
      "none",
    ],
    [{ steps: [{}] }, -1, true, "element"],
    [{ steps: [{}] }, 1, true, "element"],
  ]) {
    const targetElement = target === "unresolved" ? undefined : target === "none" ? null : {},
      oracle = tourOracle(targetElement);
    oracle.run({ ...props, current, open });
    const { mergedCurrent, hasOpened, ...expected } = oracle.captured.at(-1);
    delete expected.keyboardHandler;
    assert.equal(mergedCurrent, current);
    const actual = math.resolve(props, current, open, target);
    assert.deepEqual(
      Object.fromEntries(Object.keys(expected).map((key) => [key, actual[key]])),
      expected,
    );
    assert.equal(math.shouldRender(target, hasOpened), target !== "unresolved" && hasOpened);
  }
  for (const defaultCurrent of [undefined, 0, -2, 2, Number.NaN]) {
    const oracle = tourOracle();
    oracle.run({ steps: [{}, {}, {}], defaultCurrent });
    assert.equal(math.initialCurrent(defaultCurrent), oracle.captured[0].mergedCurrent);
  }
});

test("reopening requests zero, keeps controlled current distinct and preserves hasOpened", () => {
  const oracle = tourOracle(),
    props = { steps: [{}, {}, {}], current: 2, open: false };
  oracle.run(props);
  oracle.flush();
  oracle.sets.length = 0;
  const result = math.reopen({ wasOpen: false, hasOpened: false }, true);
  oracle.run({ ...props, open: true });
  oracle.flush(false);
  assert.ok(oracle.sets.some((entry) => entry.index === 0 && entry.value === result.resetCurrent));
  oracle.run({ ...props, open: true });
  assert.equal(
    oracle.captured.at(-1).mergedCurrent,
    2,
    "a reset request cannot override controlled current",
  );
  assert.equal(result.state.hasOpened, oracle.captured.at(-1).hasOpened);
  assert.equal(result.state.wasOpen, true);
  assert.deepEqual(math.reopen(result.state, false), {
    state: { wasOpen: false, hasOpened: true },
  });
  assert.deepEqual(math.reopen({ wasOpen: true, hasOpened: true }, true), {
    state: { wasOpen: true, hasOpened: true },
  });
});

test("target rect, inline parent, gap, viewport and placement use the actual useTarget hook", () => {
  const sourceUtil = require("@rc-component/tour/lib/util"),
    rect = { left: 20, top: 30, width: 100, height: 40, right: 120, bottom: 70 };
  for (const [gap, inline, parent] of [
    [undefined, false, null],
    [{ offset: 0, radius: 0 }, false, null],
    [{ offset: [3, 9], radius: 4 }, true, { left: 5, top: 8, width: 900, height: 800 }],
    [{ offset: [null, 0], radius: Number.NaN }, false, null],
  ]) {
    const h = hooks(),
      target = {
        getBoundingClientRect: () => rect,
        scrollIntoView() {
          throw Error("implicit raw open must not scroll");
        },
      },
      native = load(path.join(tourDir, "lib/hooks/useTarget.js"), {
        react: h.react,
        "@rc-component/util": {
          ...require("@rc-component/util"),
          useEvent: (fn) => fn,
          useLayoutEffect: h.effect,
        },
      }).default;
    let actual;
    for (let i = 0; i < 3; i++) {
      actual = h.render(native, target, undefined, gap, false, inline, {
        current: { parentElement: parent ? { getBoundingClientRect: () => parent } : null },
      });
      h.flush();
    }
    assert.deepEqual(math.gap(math.position(rect, parent, inline), gap), actual[0]);
  }
  for (const open of [undefined, false, true])
    for (const inline of [false, true]) {
      const h = hooks(),
        calls = [],
        outside = { ...rect, left: -10 },
        target = {
          getBoundingClientRect: () => outside,
          scrollIntoView: (options) => calls.push(options),
        },
        native = load(path.join(tourDir, "lib/hooks/useTarget.js"), {
          react: h.react,
          "@rc-component/util": {
            ...require("@rc-component/util"),
            useEvent: (fn) => fn,
            useLayoutEffect: h.effect,
          },
        }).default;
      for (let i = 0; i < 3; i++) {
        h.render(native, target, open, undefined, false, inline, { current: null });
        h.flush();
      }
      assert.equal(
        Boolean(math.shouldScroll(inline, math.inViewport(outside, viewport), open)),
        calls.length > 0,
      );
    }
  assert.equal(math.position(null), null);
  assert.equal(math.gap(null), null);
  for (const box of [
    rect,
    { ...rect, left: -1 },
    { ...rect, right: 801 },
    { ...rect, bottom: 600 },
  ])
    assert.equal(
      math.inViewport(box, viewport),
      sourceUtil.isInViewPort({ getBoundingClientRect: () => box }),
    );
  const saved = window.innerWidth;
  window.innerWidth = 0;
  assert.equal(
    math.inViewport(rect, { ...viewport, innerWidth: 0 }),
    sourceUtil.isInViewPort({ getBoundingClientRect: () => rect }),
  );
  window.innerWidth = saved;
  for (const target of ["none", "element", "unresolved"])
    for (const placement of [undefined, "right"])
      assert.equal(
        math.getPlacement(target, placement),
        sourceUtil.getPlacement(
          target === "none" ? null : target === "unresolved" ? undefined : {},
          placement,
        ),
      );
});

test("closable precedence and panel falsey icon follow the original hook and Antd panel", () => {
  const h = hooks(),
    source = load(path.join(tourDir, "lib/hooks/useClosable.js"), { react: h.react }).useClosable;
  for (const args of [
    [],
    [false],
    [undefined, false],
    [{}, false],
    [{ closeIcon: "override" }, false],
    [undefined, undefined, false],
    [undefined, 0, true, "root"],
    [undefined, "", { closeIcon: "root" }],
    [{ closeIcon: null }, "step", { closeIcon: "root" }],
    [true, undefined, { closeIcon: "root" }],
  ])
    assert.deepEqual(math.closable(...args), h.render(source, ...args));
  for (const icon of [undefined, null, false, 0, ""]) {
    const config = { closeIcon: icon },
      native = nativePanel({ stepProps: { prefixCls: "ant-tour", closable: config }, current: 0 }),
      button = tree(native, (node) => node.type === "button")[0];
    assert.equal(button.props.children.type, CloseIcon);
    assert.equal(math.panelIcon(config, "fallback"), "fallback");
  }
  assert.equal(math.panelIcon({ closeIcon: "custom" }, "fallback"), "custom");
});

test("keyboard and panel event order execute real RcTour closures and Antd click handlers", () => {
  for (const [action, input] of [
    ["next", { current: 0, total: 2, callbacks: { change: true }, nextButtonClick: true }],
    ["prev", { current: 1, total: 2, callbacks: { change: true }, prevButtonClick: true }],
    [
      "next",
      { current: 1, total: 2, callbacks: { close: true, finish: true }, nextButtonClick: true },
    ],
    [
      "next",
      {
        current: 0,
        total: 2,
        callbacks: { change: true },
        overrides: { onNext: true },
        nextButtonClick: true,
      },
    ],
    [
      "next",
      {
        current: 1,
        total: 2,
        callbacks: { close: true, finish: true },
        overrides: { onClose: true },
        nextButtonClick: true,
      },
    ],
    [
      "next",
      {
        current: 1,
        total: 2,
        callbacks: { close: true, finish: true },
        overrides: { onFinish: true },
        nextButtonClick: true,
      },
    ],
    ["close", { current: 0, total: 2, callbacks: { close: true }, overrides: { onClose: true } }],
    ["escape", { current: 0, total: 2, callbacks: { close: true }, overrides: { onClose: true } }],
    ["escape", { current: 0, total: 2, callbacks: { close: true }, closable: null }],
  ]) {
    const oracle = tourOracle(null),
      expected = { events: [], preventDefault: false },
      step = {};
    for (const [name, override] of Object.entries(input.overrides || {}))
      if (override) step[name] = () => expected.events.push({ type: "step", name });
    const steps = Array.from({ length: input.total }, () => ({}));
    steps[input.current] = step;
    const output = oracle.run({
      steps,
      current: input.current,
      open: true,
      keyboard: input.keyboard,
      closable: input.closable === null ? false : input.closable,
      onChange: input.callbacks?.change
        ? (current) => expected.events.push({ type: "change", current })
        : undefined,
      onClose: input.callbacks?.close
        ? (current) => expected.events.push({ type: "close", current })
        : undefined,
      onFinish: input.callbacks?.finish
        ? () => expected.events.push({ type: "finish" })
        : undefined,
    });
    const originalPush = oracle.sets.push.bind(oracle.sets);
    oracle.sets.push = (entry) => {
      if (entry.index === 0) expected.events.push({ type: "setCurrent", value: entry.value });
      if (entry.index === 1) expected.events.push({ type: "setOpen", value: entry.value });
      return originalPush(entry);
    };
    if (action === "escape")
      tree(output, (node) => node.type === oracle.Mask)[0].props.onEsc({
        event: {
          preventDefault() {
            expected.preventDefault = true;
          },
        },
      });
    else {
      const stepProps = {
        ...tree(output, (node) => node.type === oracle.Trigger)[0].props.popup().props,
      };
      stepProps.prevButtonProps = {
        onClick: input.prevButtonClick
          ? () => expected.events.push({ type: "button", name: "prev" })
          : undefined,
      };
      stepProps.nextButtonProps = {
        onClick: input.nextButtonClick
          ? () => expected.events.push({ type: "button", name: "next" })
          : undefined,
      };
      const rendered = nativePanel({ stepProps, current: input.current });
      const element = tree(rendered, (node) =>
        action === "close"
          ? node.type === "button"
          : node.type === Button &&
            node.props.className.includes(action === "prev" ? "-prev-btn" : "-next-btn"),
      )[0];
      assert.ok(element);
      element.props.onClick({});
    }
    assert.deepEqual(math.eventPlan(action, input), expected);
  }
  for (const target of [
    new Element(),
    new Element("INPUT"),
    new Element("TEXTAREA"),
    new Element("SELECT"),
    new Element("DIV", true),
    {},
  ])
    for (const [current, key] of [
      [0, "ArrowLeft"],
      [0, "ArrowRight"],
      [1, "ArrowRight"],
      [1, "ArrowLeft"],
      [0, "Escape"],
    ]) {
      const oracle = tourOracle(null),
        events = [],
        output = oracle.run({
          steps: [{}, {}],
          current,
          open: true,
          onChange: (next) => events.push({ type: "change", current: next }),
        });
      assert.ok(output);
      const push = oracle.sets.push.bind(oracle.sets);
      oracle.sets.push = (entry) => {
        if (entry.index === 0) events.push({ type: "setCurrent", value: entry.value });
        return push(entry);
      };
      let preventDefault = false;
      oracle.captured.at(-1).keyboardHandler({
        key,
        target,
        preventDefault() {
          preventDefault = true;
        },
      });
      assert.deepEqual(
        math.keyboard(
          current,
          2,
          true,
          {
            key,
            target: {
              isHTMLElement: target instanceof Element,
              tagName: target.tagName ?? "",
              isContentEditable: target.isContentEditable,
            },
          },
          true,
        ),
        { events, preventDefault },
      );
    }
});

test("mask cover geometry uses original SVG render; module runs without React or DOM imports", () => {
  const nativeMask = load(path.join(tourDir, "lib/Mask.js"), {
    "@rc-component/portal": () => {},
    "@rc-component/util": { ...require("@rc-component/util"), useId: () => "oracle" },
  }).default;
  for (const pos of [
    { left: 10, top: 20, width: 100, height: 60, radius: 2 },
    { left: -5, top: -8, width: 50, height: 40, radius: 0 },
  ]) {
    const native = nativeMask({ prefixCls: "ant-tour", pos, open: true, showMask: true }),
      expected = tree(
        native,
        (node) => node.type === "rect" && node.props.fill === "transparent",
      ).map((node) => node.props);
    assert.deepEqual(math.maskCovers(pos), expected);
  }
  const source = readFileSync(
      new URL("../../components/tour/native_gen.mjs", import.meta.url),
      "utf8",
    ),
    ts = require("typescript-ast");
  assert.equal(
    ts
      .createSourceFile("native.mjs", source, ts.ScriptTarget.Latest, true)
      .statements.some(ts.isImportDeclaration),
    false,
  );
  const context = { exports: {} };
  vm.runInNewContext(
    ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText,
    context,
  );
  assert.deepEqual(
    clean(context.exports.resolve({ steps: [{}] }, 0, undefined, "none")),
    clean(math.resolve({ steps: [{}] }, 0, undefined, "none")),
  );
});
