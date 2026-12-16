import { isRecord } from "./schema";

export type AnimationClock =
  | { kind: "encoded"; progress: number; duration: number; offset: number }
  | { kind: "linear-infinite"; iteration: number; progress: number };
export type AnimationTimeState = {
  time: number | null;
  clock: AnimationClock | null;
  // A verified input on document.timeline, also used to recreate a pending
  // pause before its native pause task settles. Settled pauses hold local time.
  startedAt: number | null;
  rate: number;
  paused: boolean;
  finished: boolean;
  pending: boolean;
};
const duration = 1048576;
const center = duration / 2;
const models = new WeakMap<AnimationClock, KeyframeEffect>();
const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
function modelCopy(effect: KeyframeEffect): KeyframeEffect {
  const model = new KeyframeEffect(effect);
  model.target = null;
  return model;
}
export function clockValue(value: unknown): AnimationClock | null {
  if (value === null) return null;
  if (!isRecord(value) || !finite(value.progress)) throw Error("animation: invalid clock");
  let result: AnimationClock;
  if (value.kind === "encoded") {
    if (
      value.duration !== duration ||
      !Number.isSafeInteger(value.offset) ||
      value.progress <= 0 ||
      value.progress >= 1
    )
      throw Error("animation: invalid encoded clock");
    result = {
      kind: "encoded",
      duration,
      offset: value.offset as number,
      progress: value.progress,
    };
  } else if (value.kind === "linear-infinite") {
    if (
      !Number.isSafeInteger(value.iteration) ||
      (value.iteration as number) < 0 ||
      value.progress < 0 ||
      value.progress >= 1
    )
      throw Error("animation: invalid linear clock");
    result = {
      kind: "linear-infinite",
      iteration: value.iteration as number,
      progress: value.progress,
    };
  } else throw Error("animation: unsupported clock");
  const model = models.get(value as AnimationClock);
  if (model) models.set(result, modelCopy(model));
  return result;
}
export function animationTimeValue(value: unknown): AnimationTimeState {
  if (
    !isRecord(value) ||
    (value.time !== null && !finite(value.time)) ||
    (value.startedAt !== null && !finite(value.startedAt)) ||
    !finite(value.rate) ||
    typeof value.paused !== "boolean" ||
    typeof value.finished !== "boolean" ||
    typeof value.pending !== "boolean" ||
    (value.paused && value.finished) ||
    (value.finished && (value.time === null || value.pending || value.rate === 0)) ||
    (value.startedAt !== null &&
      (value.time === null || value.finished || value.rate === 0 || value.paused !== value.pending))
  )
    throw Error("animation: invalid time snapshot");
  const clock = clockValue(value.clock);
  if (value.time === null && clock !== null) throw Error("animation: unresolved clock");
  return {
    time: value.time as number | null,
    clock,
    startedAt: value.startedAt as number | null,
    rate: value.rate,
    paused: value.paused,
    finished: value.finished,
    pending: value.pending,
  };
}
function encode(effect: KeyframeEffect, clock: Extract<AnimationClock, { kind: "encoded" }>) {
  effect.updateTiming({
    duration: clock.duration,
    delay: -clock.offset,
    easing: "linear",
    fill: "both",
    iterations: 1,
    iterationStart: 0,
    direction: "normal",
    endDelay: 0,
  });
}
function builtin(animation: Animation): animation is CSSAnimation {
  if (!(animation instanceof CSSAnimation) || animation.animationName !== "loadingCircle")
    return false;
  const effect = animation.effect;
  if (!(effect instanceof KeyframeEffect)) return false;
  const timing = effect.getTiming();
  return (
    timing.duration === 1000 &&
    timing.delay === 0 &&
    timing.endDelay === 0 &&
    timing.easing === "linear" &&
    timing.direction === "normal" &&
    timing.iterationStart === 0 &&
    timing.iterations === Number.POSITIVE_INFINITY
  );
}
function captureClock(animation: Animation, time: number): AnimationClock | null {
  const original = animation.effect;
  if (!(original instanceof KeyframeEffect)) throw Error("animation: missing clock effect");
  let clock: AnimationClock;
  if (animation instanceof CSSTransition) {
    const offset = center - Math.trunc(time);
    if (!Number.isSafeInteger(offset)) throw Error("animation: clock offset is not exact");
    const encoded = modelCopy(original);
    encoded.target = original.target;
    const shape = { kind: "encoded", duration, offset, progress: 0 } as const;
    encode(encoded, shape);
    let progress: number | null | undefined;
    animation.effect = encoded;
    try {
      progress = encoded.getComputedTiming().progress;
    } finally {
      animation.effect = original;
    }
    if (!finite(progress) || progress <= 0 || progress >= 1)
      throw Error("animation: native clock is outside its observable range");
    clock = { ...shape, progress };
  } else if (builtin(animation)) {
    // CSSAnimation effect assignment changes synthetic keyframes. Read the
    // native phase only; all solving happens on a targetless private clone.
    const timing = original.getComputedTiming();
    if (
      !finite(timing.progress) ||
      timing.progress < 0 ||
      timing.progress >= 1 ||
      !Number.isSafeInteger(timing.currentIteration) ||
      (timing.currentIteration as number) < 0
    )
      return null;
    clock = {
      kind: "linear-infinite",
      iteration: timing.currentIteration as number,
      progress: timing.progress,
    };
  } else {
    // Other CSS animations retain the public timing path. Do not mutate their
    // source effects or claim the built-in spinner's precise phase contract.
    return null;
  }
  models.set(clock, modelCopy(original));
  return clock;
}
function probe(animation: Animation, clock: AnimationClock): Animation {
  let model = models.get(clock);
  if (!model) {
    if (!(animation.effect instanceof KeyframeEffect))
      throw Error("animation: missing probe model");
    if (clock.kind === "linear-infinite" && !builtin(animation))
      throw Error("animation: linear clock requires its native model");
    model = animation.effect;
  }
  const effect = modelCopy(model);
  if (clock.kind === "encoded") encode(effect, clock);
  return new Animation(effect, animation.timeline);
}
function compare(effect: AnimationEffect, clock: AnimationClock): number {
  const computed = effect.getComputedTiming();
  if (clock.kind === "encoded") {
    if (!finite(computed.progress)) throw Error("animation: unresolved encoded probe");
    return Math.sign(computed.progress - clock.progress);
  }
  if (computed.progress === null && computed.currentIteration === null) return -1;
  if (!finite(computed.progress) || !Number.isSafeInteger(computed.currentIteration))
    throw Error("animation: unresolved linear probe");
  if (computed.currentIteration !== clock.iteration)
    return Math.sign((computed.currentIteration as number) - clock.iteration);
  return Math.sign(computed.progress - clock.progress);
}
// The hint is attempted verbatim first. In particular, subtracting a decoded
// local time from timeline.currentTime can lose one ULP on Chromium.
function solve(
  effect: AnimationEffect,
  clock: AnimationClock,
  set: (input: number) => void,
  hint: number,
  guess: number,
  direction: 1 | -1,
): number {
  const at = (value: number) => {
    set(value);
    return compare(effect, clock) * direction;
  };
  if (at(hint) === 0) return hint;
  if (at(guess) === 0) return guess;
  let radius = Math.max(0.001, Math.abs(guess) * Number.EPSILON * 8);
  let low = guess - radius,
    high = guess + radius;
  let below = at(low),
    above = at(high);
  for (let i = 0; i < 24 && (below > 0 || above < 0); i++) {
    radius *= 2;
    low = guess - radius;
    high = guess + radius;
    below = at(low);
    above = at(high);
  }
  if (below === 0) return low;
  if (above === 0) return high;
  if (below > 0 || above < 0) throw Error("animation: exact clock is outside the search bracket");
  for (let i = 0; i < 128; i++) {
    const middle = low + (high - low) / 2;
    const comparison = at(middle);
    if (comparison === 0) return middle;
    if (middle === low || middle === high) break;
    if (comparison < 0) low = middle;
    else high = middle;
  }
  throw Error("animation: no exact native clock input");
}
function localInput(animation: Animation, clock: AnimationClock, hint: number): number {
  const test = probe(animation, clock);
  try {
    if (!test.effect) throw Error("animation: missing local-time probe");
    const guess =
      clock.kind === "encoded"
        ? clock.progress * clock.duration - clock.offset
        : (clock.iteration + clock.progress) * 1000;
    return solve(
      test.effect,
      clock,
      (input) => {
        test.currentTime = input;
      },
      hint,
      guess,
      1,
    );
  } finally {
    test.cancel();
  }
}
function startInput(
  animation: Animation,
  clock: AnimationClock,
  hint: number,
  rate: number,
): number {
  const test = probe(animation, clock);
  try {
    if (!test.effect) throw Error("animation: missing start-time probe");
    test.playbackRate = rate;
    return solve(
      test.effect,
      clock,
      (input) => {
        test.startTime = input;
      },
      hint,
      hint,
      rate > 0 ? -1 : 1,
    );
  } finally {
    test.cancel();
  }
}
export function captureAnimationTime(animation: Animation): AnimationTimeState {
  const time = animation.currentTime;
  const rate = animation.playbackRate;
  if ((time !== null && !finite(time)) || !finite(rate))
    throw Error("animation: unsupported timeline");
  const paused = animation.playState === "paused";
  const finished = animation.playState === "finished";
  const pending = animation.pending;
  // A terminal transition can be restored with finish(), which uses its native
  // end time. Do not temporarily reactivate the finished source to read a clock.
  // 新建 pending play 的精确本地原点无需求解。替换 effect 会重新安排
  // 原生 ready 任务；逐 RAF 快照因此会把尚未启动的 transition 留在原点。
  const pendingOrigin =
    animation instanceof CSSTransition &&
    animation.effect instanceof KeyframeEffect &&
    pending &&
    animation.playState === "running" &&
    animation.startTime === null &&
    time === 0;
  const clock = time === null || finished || pendingOrigin ? null : captureClock(animation, time);
  let startedAt: number | null = null;
  if (
    time !== null &&
    !finished &&
    paused === pending &&
    rate !== 0 &&
    animation.timeline === document.timeline &&
    animation.startTime !== null
  ) {
    if (!finite(animation.startTime)) throw Error("animation: unsupported start time");
    startedAt = clock
      ? startInput(animation, clock, animation.startTime, rate)
      : animation.startTime;
  }
  return { time: time as number | null, clock, startedAt, rate, paused, finished, pending };
}
export function restoreAnimationTime(animation: Animation, value: AnimationTimeState): void {
  const saved = animationTimeValue(value);
  if (animation.playbackRate !== saved.rate) animation.playbackRate = saved.rate;
  if (
    saved.finished &&
    (animation instanceof CSSTransition || (saved.rate < 0 && builtin(animation)))
  ) {
    // A pending transition finishes on a held clock. Resolve its timeline
    // first so the native finish uses the same precision as a running source.
    if (animation instanceof CSSTransition && animation.pending && animation.startTime === null) {
      const now = animation.timeline?.currentTime;
      if (typeof now === "number") animation.startTime = now;
    }
    animation.finish();
    return;
  }
  if (saved.startedAt !== null) {
    animation.startTime = saved.startedAt;
    // Recreate a pending pause with the native pause task, rather than settling
    // it early by assigning currentTime. A settled pause never uses this branch.
    if (saved.paused) animation.pause();
    return;
  }
  if (saved.time === null && !saved.pending && !saved.paused) {
    animation.cancel();
    return;
  }
  if (saved.paused && saved.pending) {
    // Seeking after pause settles its task. For an initial pending pause,
    // restore the held input while play is pending, then request pause last.
    if (animation.playState !== "running") animation.play();
    if (saved.time !== null)
      animation.currentTime = saved.clock
        ? localInput(animation, saved.clock, saved.time)
        : saved.time;
    animation.pause();
    return;
  }
  if (saved.paused) animation.pause();
  else if (animation.playState !== "running") animation.play();
  if (saved.time !== null)
    animation.currentTime = saved.clock
      ? localInput(animation, saved.clock, saved.time)
      : saved.time;
}
