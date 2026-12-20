import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";

const require = createRequire(new URL("../../tools/web/package.json", import.meta.url)),
  ts = require("typescript-ast"),
  { build } = require("esbuild"),
  React = require("react"),
  { InnerSlider } = require("@ant-design/react-slick/lib/inner-slider"),
  defaults = require("@ant-design/react-slick/lib/default-props").default;
const names = [
    "setTimeout",
    "clearTimeout",
    "setInterval",
    "clearInterval",
    "window",
    "Element",
    "requestAnimationFrame",
    "cancelAnimationFrame",
  ],
  saved = new Map(names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
let scheduler;
function clock() {
  let now = 0,
    id = 0;
  const jobs = new Map();
  const install = (fn, delay, period) => {
    const key = ++id;
    jobs.set(key, { fn, time: now + delay, period });
    return key;
  };
  return {
    performance: { now: () => now },
    setTimeout: (fn, delay) => install(fn, delay),
    setInterval: (fn, delay) => install(fn, delay, delay),
    clearTimeout: (key) => jobs.delete(key),
    clearInterval: (key) => jobs.delete(key),
    time: () => now,
    tick(delta) {
      const end = now + delta;
      for (let budget = 0; budget < 1000; budget++) {
        let chosen;
        for (const [key, job] of jobs)
          if (job.time <= end && (!chosen || job.time < chosen[1].time)) chosen = [key, job];
        if (!chosen) {
          now = end;
          return;
        }
        const [key, job] = chosen;
        now = job.time;
        if (job.period === undefined) jobs.delete(key);
        else job.time += job.period;
        job.fn();
      }
      throw Error("timer budget");
    },
  };
}
function extract(file, name) {
  let found;
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) found = node.getText(file);
    if (
      ts.isVariableStatement(node) &&
      node.declarationList.declarations.some((d) => d.name.getText(file) === name)
    )
      found = node.getText(file);
    ts.forEachChild(node, visit);
  }
  visit(file);
  assert.ok(found, name);
  return found;
}
before(async () => {
  globalThis.Element = class {};
  const text = await readFile(new URL("./client.ts", import.meta.url), "utf8"),
    file = ts.createSourceFile("client.ts", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS),
    functions = [
      "cancel",
      "cancelKind",
      "timer",
      "setAutoplay",
      "setPause",
      "transition",
      "change",
      "navigate",
      "performTask",
      "measure",
      "gesture",
      "start",
      "swipe",
      "measured",
      "notifications",
      "motion",
      "move",
      "end",
      "unlock",
    ]
      .map((name) => extract(file, name))
      .join("\n");
  const result = await build({
    stdin: {
      contents: `
        import {initial, layout, responsiveConfig, settings, slideChildren, slideCount, spec} from "./logic";
        import {followCarousel} from "./control";
        import {latestFrame} from "../../internal/browser/shared/frame";
        import {slideHandler, changeSlide, autoplay, pause, play, initializedState, getOnDemandLazySlides,
          getTrackCSS, getTrackLeft, swipeStart, swipeMove, swipeEnd} from "./native_gen.mjs";
        import {isRecord} from "../../internal/browser/shared/schema";
        export function create(clock, overrides = {}, count = 3, responsive = []) {
          const {setTimeout, setInterval, clearTimeout, clearInterval, performance} = clock;
          const json = value => JSON.parse(JSON.stringify(value));
          const base = {
            settings: {...overrides}, slides: Array.from({length: count}, (_, i) => ({key: String(i)})),
            dots: true, dotsClass: "slick-dots", onBeforeChange: true, onAfterChange: true, responsive,
          };
          const breakpoints = [...base.responsive].sort((a, b) => a.maxWidth - b.maxWidth);
          let c = base, plain = false, currentBreakpoint;
          let p = settings(c), state = initial(c), nextTask = 0, notifyReInit = false, clickable = true, bodyScrollStop;
          const metrics = () => ({listWidth: 300, trackWidth: (count + 2) * 300, firstSlideHeight: 100, slides: []});
          Object.assign(state, initializedState({...spec(c, state)}, metrics()));
          const tasks = new Map(), events = [], owner = new AbortController();
          const context = {report(error) { throw error; }};
          const paint = () => {}, run = fn => fn(), current = () => spec(c, state);
          const emit = (name, binding, data) => {
            if (binding) events.push({name, data, time: clock.time()});
          };
          function scheduleResize() {}
          ${functions}
          return {navigate, transition, setAutoplay, setPause, measure, start, move, end, state, events, tasks};
        }`,
      resolveDir: new URL(".", import.meta.url).pathname,
      loader: "ts",
    },
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
  });
  scheduler = await import(
    `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
  );
});
after(() => {
  for (const [name, value] of saved) {
    if (value) Object.defineProperty(globalThis, name, value);
    else delete globalThis[name];
  }
});
function native(timer, overrides) {
  Object.assign(globalThis, {
    setTimeout: timer.setTimeout,
    clearTimeout: timer.clearTimeout,
    setInterval: timer.setInterval,
    clearInterval: timer.clearInterval,
    window: { addEventListener() {} },
  });
  const events = [];
  const props = {
      ...defaults,
      ...overrides,
      children: [0, 1, 2].map((i) => React.createElement("div", { key: i })),
      beforeChange: (current, next) =>
        events.push({ name: "before-change", data: { current, next }, time: timer.time() }),
      afterChange: (current) =>
        events.push({ name: "after-change", data: { current }, time: timer.time() }),
    },
    node = new InnerSlider(props);
  Object.assign(node.state, {
    slideWidth: 300,
    slideHeight: 100,
    listHeight: 100,
    listWidth: 300,
    trackWidth: 1500,
  });
  node.setState = (patch, done) => {
    Object.assign(node.state, typeof patch === "function" ? patch(node.state) : patch);
    done?.();
  };
  return { node, events };
}
function compare(steps, overrides = {}) {
  const a = clock(),
    b = clock(),
    settings = { speed: 100, waitForAnimate: false, ...overrides },
    core = scheduler.create(a, settings),
    original = native(b, settings);
  for (const [command, arg] of steps) {
    if (command === "tick") {
      a.tick(arg);
      b.tick(arg);
    } else if (command === "goTo") {
      core.navigate({ action: "goTo", slide: arg, dontAnimate: false });
      original.node.slickGoTo(arg, false);
    } else if (command === "next") {
      core.navigate({ action: "next" });
      original.node.slickNext();
    } else if (command === "autoplay") {
      core.setAutoplay(arg);
      original.node.autoPlay(arg);
    } else if (command === "pause") {
      core.setPause(arg);
      original.node.pause(arg);
    }
    assert.deepEqual(core.events, original.events, JSON.stringify([command, arg]));
    assert.equal(core.state.currentSlide, original.node.state.currentSlide);
    assert.equal(core.state.animating, original.node.state.animating);
  }
  return core;
}
test("Initial same-index GoTo retains the actual zero-delay and speed/+10ms boundaries", () => {
  const core = compare([
    ["goTo", 0],
    ["tick", 0],
    ["tick", 99],
    ["tick", 1],
    ["tick", 10],
  ]);
  assert.deepEqual(core.events, [
    { name: "before-change", data: { current: 0, next: 0 }, time: 0 },
    { name: "after-change", data: { current: 0 }, time: 100 },
  ]);
});
test("Interrupted and waiting animations preserve original callback order", () => {
  compare([
    ["next"],
    ["tick", 0],
    ["tick", 50],
    ["next"],
    ["tick", 0],
    ["tick", 100],
    ["tick", 10],
  ]);
  compare([["next"], ["tick", 0], ["tick", 50], ["next"], ["tick", 0], ["tick", 60]], {
    waitForAnimate: true,
  });
});
test("Autoplay ticks at autoplaySpeed+50 and keeps hover/update/leave priority", () => {
  const core = compare(
    [
      ["autoplay", "play"],
      ["tick", 149],
      ["tick", 1],
      ["pause", "hovered"],
      ["tick", 200],
      ["autoplay", "update"],
      ["tick", 200],
      ["autoplay", "leave"],
      ["tick", 150],
      ["tick", 110],
    ],
    { autoplay: true, autoplaySpeed: 100 },
  );
  assert.equal(core.events.filter((e) => e.name === "before-change").length, 2);
});

test("First RTL mount measurement uses props without the SSR currentSlide", () => {
  const tick = clock(),
    core = scheduler.create(tick, { rtl: true, initialSlide: 1 }, 4),
    source = native(clock(), { rtl: true, initialSlide: 1 });
  assert.equal(core.state.currentSlide, 1);
  core.measure(true, true);
  assert.equal(core.state.currentSlide, 2);
  // Execute the original mount updateState with its actual props-only input.
  source.node.props = {
    ...source.node.props,
    children: [0, 1, 2, 3].map((i) => React.createElement("div", { key: i })),
  };
  const list = { offsetWidth: 300, querySelector: () => ({ offsetHeight: 100 }) },
    track = { node: { offsetWidth: 1800 } };
  source.node.updateState({ ...source.node.props, listRef: list, trackRef: track }, true, () => {});
  assert.equal(core.state.currentSlide, source.node.state.currentSlide);
  core.navigate({ action: "goTo", slide: 2, dontAnimate: false });
  tick.tick(0);
  assert.deepEqual(core.events[0].data, { current: 2, next: 2 });
});
test("Actual mouse swipe adapters provide the current slideIndex for finite displacement", () => {
  const tick = clock(),
    core = scheduler.create(tick, { draggable: true }),
    errors = [],
    previous = console.error;
  console.error = (...args) => errors.push(args);
  globalThis.requestAnimationFrame = (callback) => tick.setTimeout(callback, 16);
  globalThis.cancelAnimationFrame = tick.clearTimeout;
  try {
    const event = (type, x) => ({
      type,
      target: new Element(),
      clientX: x,
      clientY: 10,
      preventDefault() {},
    });
    core.start(event("mousedown", 250));
    const initial = core.state.trackStyle;
    core.move(event("mousemove", 180));
    core.move(event("mousemove", 50));
    assert.equal(core.state.trackStyle, initial);
    tick.tick(16);
    assert.notDeepEqual(core.state.trackStyle, initial);
    assert.ok(Number.isFinite(core.state.swipeLeft));
    assert.doesNotMatch(JSON.stringify(core.state.trackStyle), /NaN/);
    core.end(event("mouseup", 50));
    assert.equal(core.state.currentSlide, 1);
    assert.deepEqual(errors, []);
  } finally {
    console.error = previous;
  }
});

test("The unslick breakpoint cancels navigation and resumes the base scheduler on exit", () => {
  const tick = clock();
  globalThis.window = { innerWidth: 900 };
  const core = scheduler.create(tick, { speed: 100 }, 3, [{ maxWidth: 480, unslick: true }]);
  core.navigate({ action: "next" });
  assert.equal(core.tasks.size, 1);
  window.innerWidth = 480;
  core.measure();
  assert.equal(core.tasks.size, 0);
  core.navigate({ action: "next" });
  tick.tick(120);
  assert.equal(core.state.currentSlide, 0);
  assert.deepEqual(core.events, []);
  window.innerWidth = 481;
  core.measure();
  core.navigate({ action: "next" });
  tick.tick(110);
  assert.equal(core.state.currentSlide, 1);
  assert.deepEqual(
    core.events.map((e) => e.name),
    ["before-change", "after-change"],
  );
});
