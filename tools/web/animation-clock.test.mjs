import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";

const output = await build({
  entryPoints: [
    new URL("../../internal/browser/shared/animation-clock.ts", import.meta.url).pathname,
  ],
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
});
const { captureAnimationTime, animationTimeValue, restoreAnimationTime } = await import(
  `data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString("base64")}`
);

// 这里只断言原生 setter 的调用边界；实际 CSS transition 由 Image 快关对照验证。
class Effect {
  target = {};
  timing = {
    duration: 300,
    delay: 0,
    endDelay: 0,
    easing: "linear",
    direction: "normal",
    iterationStart: 0,
    iterations: 1,
  };
  constructor(source) {
    if (source) {
      this.target = source.target;
      this.timing = { ...source.timing };
    }
  }
  getTiming() {
    return this.timing;
  }
  updateTiming(value) {
    this.timing = { ...this.timing, ...value };
  }
}
class Transition {
  original = new Effect();
  timeline = {};
  playState = "running";
  pending = true;
  startTime = null;
  calls = [];
  time = 0;
  rate = 1;
  get effect() {
    return this.original;
  }
  set effect(_value) {
    throw Error("effect setter reached");
  }
  get currentTime() {
    return this.time;
  }
  set currentTime(value) {
    this.calls.push(["currentTime", value]);
    this.time = value;
  }
  get playbackRate() {
    return this.rate;
  }
  set playbackRate(value) {
    this.calls.push(["playbackRate", value]);
    this.rate = value;
  }
  play() {
    this.calls.push(["play"]);
    this.playState = "running";
    this.pending = true;
  }
}
function environment(run) {
  const names = ["KeyframeEffect", "CSSTransition", "CSSAnimation", "document"],
    originals = new Map(
      names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]),
    );
  Object.assign(globalThis, {
    KeyframeEffect: Effect,
    CSSTransition: Transition,
    CSSAnimation: class {},
    document: { timeline: {} },
  });
  try {
    run();
  } finally {
    for (const [name, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  }
}

test("pending transition local origin captures without source effect or clock setters", () =>
  environment(() => {
    const source = new Transition(),
      effect = source.effect,
      timeline = source.timeline;
    const expected = {
      time: 0,
      clock: null,
      startedAt: null,
      rate: 1,
      paused: false,
      finished: false,
      pending: true,
    };
    for (let frame = 0; frame < 4; frame++)
      assert.deepEqual(captureAnimationTime(source), expected);
    assert.deepEqual(source.calls, []);
    assert.equal(source.effect, effect);
    assert.equal(source.timeline, timeline);
    assert.equal(source.startTime, null);
    assert.equal(source.pending, true);
    assert.deepEqual(animationTimeValue(JSON.parse(JSON.stringify(expected))), expected);
  }));

test("pending origin restores rate, native play and exact zero seek without an encoded model", () =>
  environment(() => {
    const saved = captureAnimationTime(new Transition()),
      target = new Transition(),
      effect = target.effect;
    target.rate = 0.5;
    target.time = null;
    target.pending = false;
    target.playState = "idle";
    restoreAnimationTime(target, saved);
    assert.deepEqual(target.calls, [["playbackRate", 1], ["play"], ["currentTime", 0]]);
    assert.equal(target.effect, effect);
    assert.equal(target.currentTime, 0);
    assert.equal(target.startTime, null);
    assert.equal(target.playState, "running");
    assert.equal(target.pending, true);
    assert.deepEqual(captureAnimationTime(target), saved);
  }));

test("nonzero, paused and settled transition clocks retain the existing encoded proof", () =>
  environment(() => {
    for (const changes of [
      { time: 0.25 },
      { playState: "paused" },
      { pending: false, startTime: 20 },
      { startTime: 20 },
    ]) {
      const source = Object.assign(new Transition(), changes);
      assert.throws(() => captureAnimationTime(source), /effect setter reached/);
    }
    const missing = new Transition();
    missing.original = null;
    assert.throws(() => captureAnimationTime(missing), /missing clock effect/);
  }));
