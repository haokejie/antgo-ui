import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import * as math from "../../components/carousel/native_gen.mjs";

const require = createRequire(import.meta.url),
  React = require("react"),
  directory = path.dirname(require.resolve("@ant-design/react-slick/package.json")),
  original = require("@ant-design/react-slick/lib/utils/innerSliderUtils"),
  defaults = require("@ant-design/react-slick/lib/default-props").default,
  initial = require("@ant-design/react-slick/lib/initial-state").default,
  Slider = require("@ant-design/react-slick/lib/slider").default,
  InnerSlider = require("@ant-design/react-slick/lib/inner-slider").InnerSlider;
assert.equal(require("@ant-design/react-slick/package.json").version, "2.0.0");
// The independent oracle is the locked CJS module. Instrumentation only exposes
// private functions and their existing loop locals; no expected algorithm lives here.
function instrument(file, change, append) {
  const filename = path.join(directory, file),
    source = readFileSync(filename, "utf8"),
    module = new Module(filename);
  module.filename = filename;
  module.paths = Module._nodeModulePaths(path.dirname(filename));
  module._compile(change(source) + append, filename);
  return module.exports;
}
const track = instrument(
    "lib/track.js",
    (source) => {
      assert.equal(source.split('"data-index":').length - 1, 3);
      return source.replaceAll('"data-index":', '"__oracleSource":index,"data-index":');
    },
    "\nexports.__classes=getSlideClasses;exports.__style=getSlideStyle;",
  ),
  dot = instrument(
    "lib/dots.js",
    (source) => {
      assert.equal(source.split("var className =").length - 1, 1);
      return `var __bounds=[];\n${source.replace("var className =", "__bounds.push({leftBound:leftBound,rightBound:rightBound});var className =")}`;
    },
    "\nexports.__bounds=__bounds;exports.__count=getDotCount;",
  );
globalThis.window = { addEventListener: true };
// The generated consumer runs Slick's production normalization branch.
process.env.NODE_ENV = "production";
const clean = (value) => JSON.parse(JSON.stringify(value)),
  helpers = {
    canGoNext: math.canGoNext,
    getPreClones: math.getPreClones,
    getPostClones: math.getPostClones,
    getTotalSlides: math.getTotalSlides,
    getOnDemandLazySlides: math.getOnDemandLazySlides,
    getRequiredLazySlides: math.getRequiredLazySlides,
    getNavigableIndexes: math.getNavigableIndexes,
  },
  inputs = (widths) =>
    widths.map((width, index) => ({
      key: `s${index}`,
      props: {
        "data-source": index,
        className: `child-${index}`,
        style: width === undefined ? {} : { width },
      },
    })),
  reactInputs = (children) =>
    children.map((child) => React.createElement("div", { key: child.key, ...child.props })),
  metadata = (child) => ({
    key: child.key,
    style: child.props.style,
    source: child.props["data-source"],
    children: Array.isArray(child.props.children) ? child.props.children.map(metadata) : undefined,
  }),
  spec = (extra) => ({
    ...math.defaultSettings,
    ...math.initialState(),
    slideCount: 5,
    slideWidth: 600,
    slideHeight: 80,
    listWidth: 600,
    listHeight: 80,
    trackWidth: 4200,
    slideIndex: 0,
    left: 0,
    ...extra,
  });
const metrics = {
  listWidth: 600,
  trackWidth: 4200,
  firstSlideHeight: 80,
  slides: [
    { index: -1, offsetLeft: 0, offsetTop: 0, offsetWidth: 600, offsetHeight: 80 },
    { index: 0, offsetLeft: 600, offsetTop: 80, offsetWidth: 600, offsetHeight: 80 },
    { index: 1, offsetLeft: 1200, offsetTop: 160, offsetWidth: 600, offsetHeight: 80 },
    { index: 2, offsetLeft: 1800, offsetTop: 240, offsetWidth: 600, offsetHeight: 80 },
    { index: 3, offsetLeft: 2400, offsetTop: 320, offsetWidth: 600, offsetHeight: 80 },
    { index: 4, offsetLeft: 3000, offsetTop: 400, offsetWidth: 600, offsetHeight: 80 },
    { index: 5, offsetLeft: 3600, offsetTop: 480, offsetWidth: 600, offsetHeight: 80 },
  ],
};
function oracleSpec(value, measured = metrics) {
  const slides = measured.slides.map((slide) => ({
    ...slide,
    dataset: { index: String(slide.index) },
  }));
  return {
    ...value,
    children: reactInputs(inputs(Array.from({ length: value.slideCount }))),
    listRef: {
      offsetWidth: measured.listWidth,
      querySelector: () => ({ offsetHeight: measured.firstSlideHeight }),
      querySelectorAll: () => slides,
    },
    trackRef: { node: { offsetWidth: measured.trackWidth, children: slides, childNodes: slides } },
  };
}

test("locked defaults, grouping, normalization and SSR use the actual Slider/InnerSlider", () => {
  assert.deepEqual(math.initialState(), initial);
  assert.deepEqual(
    math.defaultSettings,
    Object.fromEntries(Object.entries(defaults).filter(([, value]) => typeof value !== "function")),
  );
  for (const [raw, children] of [
    [{}, inputs([undefined, undefined, undefined])],
    [{ fade: true, slidesToShow: 3, slidesToScroll: 2 }, inputs([undefined, undefined, undefined])],
    [
      { centerMode: true, slidesToScroll: 3, initialSlide: 2 },
      inputs([undefined, undefined, undefined, undefined]),
    ],
    [
      { rows: 2, slidesPerRow: 2, slidesToShow: 1 },
      inputs([undefined, undefined, undefined, undefined, undefined]),
    ],
    [{ variableWidth: true, centerMode: true, initialSlide: 1 }, inputs([100, 160, 200])],
    [{ slidesToShow: 3 }, inputs([undefined, undefined])],
  ]) {
    const actual = math.sliderSettings(raw, children),
      slider = new Slider({ ...raw, children: reactInputs(children) }),
      output = slider.render();
    const expectedSettings = { ...output.props };
    delete expectedSettings.children;
    delete expectedSettings.style;
    delete expectedSettings.ref;
    assert.deepEqual(clean(actual.settings), clean(expectedSettings));
    assert.deepEqual(
      clean(actual.groups.map(metadata)),
      clean(output.props.children.map(metadata)),
    );
    const nativeInner = new InnerSlider({ ...defaults, ...output.props });
    const state = {
      ...math.initialState(),
      currentSlide: actual.settings.initialSlide,
      targetSlide: actual.settings.initialSlide || 0,
      slideCount: actual.groups.length,
    };
    assert.deepEqual(
      math.ssrInit({ ...actual.settings, children: actual.groups }, state),
      nativeInner.ssrInit(),
    );
  }
  const raw = {
    responsive: [
      { breakpoint: 480, settings: { slidesToShow: 2 } },
      { breakpoint: 240, settings: "unslick" },
    ],
  };
  for (const breakpoint of [null, 480, 240]) {
    const actual = math.sliderSettings(raw, 3, breakpoint),
      native = new Slider({
        ...raw,
        children: reactInputs(inputs([undefined, undefined, undefined])),
      });
    native.state.breakpoint = breakpoint;
    const expected = native.render();
    assert.equal(
      actual.settings === "unslick",
      expected.props.className?.startsWith("regular slider") ?? false,
    );
    if (actual.settings !== "unslick")
      assert.equal(actual.settings.slidesToShow, expected.props.slidesToShow);
  }
});

test("initialized metrics, transition, finite bounds, lazy and navigation match raw CJS", () => {
  for (const extra of [
    {},
    { rtl: true, currentSlide: undefined, initialSlide: 1 },
    { vertical: true },
    { centerMode: true, centerPadding: "10%", slidesToShow: 2 },
  ]) {
    const value = spec(extra);
    assert.deepEqual(
      math.initializedState(value, metrics),
      original.initializedState(oracleSpec(value)),
    );
  }
  for (const extra of [
    { index: -1 },
    { index: 5 },
    { index: 7, slidesToShow: 2, slidesToScroll: 3 },
    { index: 5, infinite: false },
    { index: -1, fade: true },
    { index: 5, infinite: false, fade: true },
    { index: 2, useCSS: false },
    { index: 3, lazyLoad: "ondemand" },
    { index: 2, animating: true, waitForAnimate: true },
  ]) {
    const value = spec(extra);
    assert.deepEqual(
      math.slideHandler(clean(value), metrics),
      original.slideHandler(oracleSpec(clean(value))),
    );
  }
  for (const extra of [
    {},
    { infinite: false, currentSlide: 4, targetSlide: 4 },
    { centerMode: true, slidesToShow: 2, slidesToScroll: 2, currentSlide: 2 },
    { lazyLoad: "ondemand", infinite: false, targetSlide: 0 },
  ]) {
    const value = spec(extra);
    for (const name of [
      "canGoNext",
      "getPreClones",
      "getPostClones",
      "getTotalSlides",
      "getOnDemandLazySlides",
      "getRequiredLazySlides",
      "getNavigableIndexes",
    ])
      assert.deepEqual(helpers[name](value), original[name](value), name);
    for (const message of ["previous", "next", "dots", "children", "index"]) {
      const options = { message, index: 3, slidesToScroll: 2, currentSlide: 2 };
      assert.equal(math.changeSlide(value, options), original.changeSlide(value, options));
    }
    assert.equal(math.checkNavigable(value, 8), original.checkNavigable(value, 8));
  }
  for (const extra of [
    { left: -600 },
    { left: -160, vertical: true },
    { left: -500, useTransform: false },
    { left: 0, fade: true },
    { slideIndex: 2, variableWidth: true, centerMode: true, centerPadding: "20px" },
  ]) {
    const value = spec(extra);
    assert.deepEqual(math.getTrackLeft(value, metrics), original.getTrackLeft(oracleSpec(value)));
    assert.deepEqual(math.getTrackCSS(value), original.getTrackCSS(value));
    assert.deepEqual(math.getTrackAnimateCSS(value), original.getTrackAnimateCSS(value));
  }
  for (const tagName of ["DIV", "INPUT", "TEXTAREA", "SELECT"])
    for (const rtl of [false, true])
      for (const keyCode of [37, 39, 13]) {
        const event = { target: { tagName }, keyCode };
        assert.equal(math.keyHandler(event, true, rtl), original.keyHandler(event, true, rtl));
      }
});

test("physical slide roles, RTL, lazy placeholders, fade styles and dots use actual render functions", () => {
  const children = inputs([undefined, undefined, undefined, undefined, undefined]);
  for (const extra of [
    {},
    { rtl: true },
    { centerMode: true, slidesToShow: 2, currentSlide: 1, targetSlide: -1 },
    { lazyLoad: "ondemand", lazyLoadedList: [0] },
    { fade: true, currentSlide: 2 },
    { infinite: false },
    { unslick: true },
  ]) {
    const value = spec({ ...extra, children }),
      native = new track.Track({ ...value, children: reactInputs(children) }).render().props
        .children;
    const expected = native.map((child) => ({
      role: child.key.startsWith("precloned")
        ? "pre"
        : child.key.startsWith("postcloned")
          ? "post"
          : "original",
      sourceIndex: child.props.__oracleSource,
      index: child.props["data-index"],
      key: child.key,
      classes: child.props.className.split(/\s+/).filter(Boolean),
      ariaHidden: child.props["aria-hidden"],
      style: child.props.style,
      present: child.props["data-source"] !== undefined,
    }));
    assert.deepEqual(math.slideDescriptors(value), expected);
    for (const index of [-1, 0, 2, 5]) {
      assert.deepEqual(
        math.getSlideClasses({ ...value, index }),
        track.__classes({ ...value, index }),
      );
      assert.deepEqual(math.getSlideStyle({ ...value, index }), track.__style({ ...value, index }));
    }
  }
  for (const extra of [
    {},
    { infinite: false, slidesToShow: 2, slidesToScroll: 2, currentSlide: 3 },
    { slidesToScroll: 2, currentSlide: 4 },
    { infinite: false, currentSlide: 0 },
  ]) {
    const value = spec(extra),
      options = [];
    dot.__bounds.length = 0;
    const native = new dot.Dots({
      ...defaults,
      ...value,
      clickHandler: (next) => options.push(next),
    }).render().props.children;
    const expected = native.map((li, index) => {
      li.props.children.props.onClick({ preventDefault() {} });
      return {
        ...dot.__bounds[index],
        active: li.props.className === "slick-active",
        options: options[index],
      };
    });
    assert.equal(math.getDotCount(value), dot.__count(value));
    assert.deepEqual(math.dots(value), expected);
  }
});

test("gesture threshold, native prevention, edge friction and measured swipeToSlide match source", () => {
  const event = (change = {}, calls = []) => ({
    type: "touchmove",
    target: { tagName: "DIV" },
    touches: [{ pageX: 80, pageY: 30 }],
    _reactName: "onTouchMove",
    preventDefault() {
      calls.push("preventDefault");
    },
    ...change,
  });
  for (const change of [
    {},
    { type: "mousedown", clientX: 50, clientY: 20, touches: undefined },
    { target: { tagName: "IMG" }, type: "mousedown", touches: undefined },
  ]) {
    const a = [],
      b = [];
    assert.deepEqual(
      math.swipeStart(event(change, a), true, false),
      original.swipeStart(event(change, b), true, false),
    );
    assert.deepEqual(a, b);
  }
  for (const extra of [
    {},
    { infinite: false, currentSlide: 0 },
    { animating: true },
    { vertical: true, verticalSwiping: true, swipeToSlide: true },
    { rtl: true },
    { scrolling: true },
  ]) {
    const a = [],
      b = [],
      value = spec({ ...extra, touchObject: { startX: 100, startY: 20, curX: 100, curY: 20 } });
    const callbacks = (calls) => ({
      onEdge: (direction) => calls.push(["edge", direction]),
      swipeEvent: (direction) => calls.push(["swipeEvent", direction]),
    });
    assert.deepEqual(
      math.swipeMove(event({}, a), { ...clean(value), ...callbacks(a) }, metrics),
      original.swipeMove(event({}, b), oracleSpec({ ...clean(value), ...callbacks(b) })),
    );
    assert.deepEqual(a, b);
  }
  for (const length of [120, 121])
    for (const extra of [
      {},
      { swipeToSlide: true },
      { rtl: true },
      { vertical: true, verticalSwiping: true },
    ]) {
      const a = [],
        b = [],
        value = spec({
          ...extra,
          dragging: true,
          touchObject: {
            startX: 200,
            startY: 200,
            curX: 200 - length,
            curY: 200 - length,
            swipeLength: length,
          },
          swipeLeft: -900,
        });
      assert.deepEqual(
        math.swipeEnd(
          event({ _reactName: "onTouchEnd" }, a),
          { ...clean(value), onSwipe: (direction) => a.push(["swipe", direction]) },
          metrics,
        ),
        original.swipeEnd(
          event({ _reactName: "onTouchEnd" }, b),
          oracleSpec({ ...clean(value), onSwipe: (direction) => b.push(["swipe", direction]) }),
        ),
      );
      assert.deepEqual(a, b);
      assert.equal(math.getSlideCount(value, metrics), original.getSlideCount(oracleSpec(value)));
    }
});

test("autoplay priorities and interval +50 come from the original class methods", () => {
  const timerOriginal = {
    setInterval: globalThis.setInterval,
    clearInterval: globalThis.clearInterval,
  };
  try {
    for (const autoplaying of [null, "playing", "hovered", "focused", "paused"])
      for (const [method, types] of [
        ["autoPlay", ["update", "leave", "blur", "play"]],
        ["pause", ["paused", "focused", "hovered"]],
      ])
        for (const timerActive of [false, true]) {
          const value = spec({ autoplaying, autoplaySpeed: 1234 }),
            native = new InnerSlider({
              ...defaults,
              children: reactInputs(inputs([undefined, undefined, undefined])),
            });
          native.state = { ...native.state, autoplaying };
          native.autoplayTimer = timerActive ? 1 : null;
          native.setState = (update) => {
            Object.assign(native.state, update);
          };
          for (const type of types) {
            native.state.autoplaying = autoplaying;
            native.autoplayTimer = timerActive ? 1 : null;
            const expected = { autoplaying, clearInterval: false };
            globalThis.clearInterval = () => {
              expected.clearInterval = true;
            };
            globalThis.setInterval = (_callback, interval) => {
              expected.interval = interval;
              return 1;
            };
            native.props = { ...native.props, autoplaySpeed: value.autoplaySpeed };
            native[method](type);
            expected.autoplaying = native.state.autoplaying;
            const helper = method === "autoPlay" ? math.autoplay : math.pause;
            assert.deepEqual(helper(value, type, timerActive), expected);
          }
        }
  } finally {
    Object.assign(globalThis, timerOriginal);
  }
  for (const extra of [{}, { rtl: true }, { infinite: false, currentSlide: 4 }]) {
    const value = spec(extra),
      native = new InnerSlider({
        ...defaults,
        ...value,
        children: reactInputs(inputs([undefined, undefined, undefined, undefined, undefined])),
      });
    native.state = { ...native.state, ...value };
    let index;
    native.slideHandler = (next) => {
      index = next;
    };
    const result = native.play();
    assert.equal(math.play(value), result === false ? false : index);
  }
});

test("generated mathematics executes without React, DOM or external runtime imports", () => {
  const ts = require("typescript-ast"),
    source = readFileSync(
      new URL("../../components/carousel/native_gen.mjs", import.meta.url),
      "utf8",
    );
  assert.equal(
    ts
      .createSourceFile("native.mjs", source, ts.ScriptTarget.Latest, true)
      .statements.some(ts.isImportDeclaration),
    false,
  );
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const context = { exports: {}, console };
  vm.runInNewContext(compiled, context);
  const settings = clean(context.exports.sliderSettings({}, 3).settings),
    state = clean(context.exports.initialState());
  assert.deepEqual(
    clean(context.exports.ssrInit({ ...settings, children: 3 }, state)),
    math.ssrInit({ ...settings, children: 3 }, state),
  );
  assert.equal(
    context.exports.slideDescriptors(spec()).length,
    math.slideDescriptors(spec()).length,
  );
});
