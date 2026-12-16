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
type PausedFrame = {
  property: "opacity" | "transform";
  value: string;
  input: PausedInput;
  phase: number;
  fixedStart?: number;
};
const models = new WeakMap<AnimationClock, KeyframeEffect>();
const pausedFrames = new WeakMap<AnimationClock, PausedFrame>();
const heldFrames = new WeakMap<
  Animation,
  { sample: PausedFrame; current(): boolean; release(): void }
>();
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
  const frame = pausedFrames.get(value as AnimationClock);
  if (frame) pausedFrames.set(result, frame);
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
// An external pause can freeze a compositor sample ahead of document.timeline.
// Replacing the source effect resamples that frame. Resolve the real input on
// a detached copy and retain the native property value with its clock.
type PausedInput =
  | { kind: "start" | "local" | "unit-rate"; value: number }
  | { kind: "scaled"; value: number; start: number };
function applyPausedInput(target: Animation, input: PausedInput, rate: number) {
  switch (input.kind) {
    case "start":
      target.startTime = input.value;
      break;
    case "local":
      target.pause();
      target.currentTime = input.value;
      break;
    case "unit-rate":
      target.playbackRate = 1;
      target.startTime = input.value;
      target.playbackRate = rate;
      break;
    case "scaled":
      target.playbackRate = input.value;
      target.startTime = input.start;
      // Clearing startTime holds the engine's unrounded local time. The
      // playbackRate setter would send it through milliseconds once more.
      target.startTime = null;
      target.updatePlaybackRate(rate);
      break;
  }
}
function pausedInput(
  test: Animation,
  time: number,
  phase: number,
  start: number | null,
  rate: number,
): PausedInput {
  const effect = test.effect;
  if (!effect) throw Error("animation: missing pause probe");
  test.playbackRate = rate;
  const comparePhase = () => {
    const current = test.currentTime;
    if (!finite(current)) throw Error("animation: unresolved paused time");
    if (current !== time) return Math.sign(current - time);
    const progress = effect.getComputedTiming().progress;
    if (progress === null) return 1;
    if (!finite(progress)) throw Error("animation: unresolved paused phase");
    return Math.sign(progress - phase);
  };
  const hint = start ?? time;
  const direction = start !== null && rate > 0 ? -1 : 1;
  const direct = search(hint, hint, (v) => {
    if (start !== null) test.startTime = v;
    else test.currentTime = v;
    return direction * comparePhase();
  });
  if (direct !== null) return { kind: start === null ? "local" : "start", value: direct };
  const now = test.timeline?.currentTime;
  if (!finite(now)) throw Error("animation: unavailable pause timeline");
  // Setting a non-unit rate can create a start time between adjacent
  // representable millisecond inputs. Replay the rate change on a unit clock.
  if (start !== null) {
    const guess = now - time;
    const value = search(guess, guess, (v) => {
      applyPausedInput(test, { kind: "unit-rate", value: v }, rate);
      return -comparePhase();
    });
    if (value !== null) return { kind: "unit-rate", value };
  } else {
    // Natural pauses can also have a held time between two millisecond
    // inputs. Solve in seconds over a power-of-two interval, verifying the
    // resulting native phase before affecting the real animation.
    for (let span = 1; span <= 16; span *= 2) {
      const start = now - span * 1000;
      const guess = time / (span * 1000);
      const value = search(guess, guess, (v) => {
        applyPausedInput(test, { kind: "scaled", start, value: v }, rate);
        return comparePhase();
      });
      if (value !== null) return { kind: "scaled", value, start };
    }
  }
  throw Error("animation: no exact native pause input");
}

function capturePausedFrame(animation: Animation, original: KeyframeEffect, time: number) {
  if (!original.target || original.pseudoElement) return;
  const property = animation instanceof CSSTransition ? animation.transitionProperty : "transform";
  if (property !== "opacity" && !builtin(animation)) return;
  const phase = original.getComputedTiming().progress;
  const start = animation.startTime;
  if (!finite(phase) || (start !== null && !finite(start)) || (animation.pending && start === null))
    return;
  const value =
    heldFrames.get(animation)?.sample.value ??
    getComputedStyle(original.target).getPropertyValue(property);
  const effect = modelCopy(original);
  const test = new Animation(effect, animation.timeline);
  try {
    const rate = animation.playbackRate;
    const input = pausedInput(test, time, phase, rate === 0 ? null : start, rate);
    // A bracket endpoint may be exact even though the last probe was at
    // the other endpoint. Encode only the verified input.
    applyPausedInput(test, input, animation.playbackRate);
    const sample: PausedFrame = {
      property: property === "opacity" ? "opacity" : "transform",
      value,
      input,
      phase,
    };
    // A zero-rate pause can still have a native start before ready. The
    // held time is independent of this timestamp, so verify them separately.
    if (rate === 0 && start !== null && animation.pending) {
      const verified = search(start, start, (value) => {
        test.startTime = value;
        const actual = test.startTime;
        if (!finite(actual)) throw Error("animation: unresolved zero-rate start");
        return Math.sign(actual - start);
      });
      if (verified === null) throw Error("animation: no exact zero-rate start");
      sample.fixedStart = verified;
    }
    if (animation instanceof CSSTransition) {
      const offset = center - Math.trunc(time);
      encode(effect, { kind: "encoded", duration, offset, progress: 0 });
    }
    return { sample, progress: effect.getComputedTiming().progress };
  } finally {
    test.cancel();
  }
}

function captureClock(
  animation: Animation,
  time: number,
  preserveFrame: boolean,
): AnimationClock | null {
  const original = animation.effect;
  if (!(original instanceof KeyframeEffect)) throw Error("animation: missing clock effect");
  const captured = preserveFrame ? capturePausedFrame(animation, original, time) : undefined;
  let clock: AnimationClock;
  if (animation instanceof CSSTransition) {
    const offset = center - Math.trunc(time);
    if (!Number.isSafeInteger(offset)) throw Error("animation: clock offset is not exact");
    const shape = { kind: "encoded", duration, offset, progress: 0 } as const;
    let progress: number | null | undefined;
    if (captured) {
      progress = captured.progress;
    } else {
      const encoded = modelCopy(original);
      encoded.target = original.target;
      encode(encoded, shape);
      animation.effect = encoded;
      try {
        progress = encoded.getComputedTiming().progress;
      } finally {
        animation.effect = original;
      }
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
  if (captured) pausedFrames.set(clock, captured.sample);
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
  const result = search(hint, guess, at);
  if (result === null) throw Error("animation: no exact native clock input");
  return result;
}
function search(hint: number, guess: number, at: (value: number) => number) {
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
  return null;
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
  const held = heldFrames.get(animation);
  if (held && !held.current()) held.release();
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
  const preserveFrame = paused && animation.timeline === document.timeline;
  const clock =
    time === null || finished || pendingOrigin
      ? null
      : captureClock(animation, time, preserveFrame);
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
    const input = clock && pausedFrames.get(clock)?.input;
    startedAt = animation.startTime;
    if (input?.kind === "start") startedAt = input.value;
    if (!input && clock) startedAt = startInput(animation, clock, animation.startTime, rate);
  }
  return { time: time as number | null, clock, startedAt, rate, paused, finished, pending };
}

// In Firefox a running animation paused by script can have the same native
// time but a different frozen pixel value on its replacement. Preserve just
// that property until the native animation resumes, seeks or loses its target.
export function restorePausedFrame(
  animation: Animation,
  clock: AnimationClock,
  owner?: AbortSignal,
) {
  const sample = pausedFrames.get(clock),
    effect = animation.effect;
  if (!sample || owner?.aborted || !(effect instanceof KeyframeEffect) || !effect.target) return;
  releasePausedFrame(animation);
  const { property, value } = sample,
    node = effect.target;
  if (getComputedStyle(node).getPropertyValue(property) === value) return;
  const frame = { [property]: value };
  const overlay = new KeyframeEffect(node, [frame, frame], { duration: 1, fill: "both" });
  const hold = new Animation(overlay, null);
  hold.currentTime = 0;
  const time = animation.currentTime;
  const current = () =>
    node.isConnected &&
    animation.playState === "paused" &&
    animation.currentTime === time &&
    animation.effect === effect &&
    effect.target === node &&
    effect.getComputedTiming().progress === sample.phase &&
    hold.effect === overlay &&
    overlay.target === node &&
    hold.currentTime === 0;
  const release = () => {
    cancelAnimationFrame(request);
    owner?.removeEventListener("abort", release);
    hold.cancel();
    heldFrames.delete(animation);
  };
  // A seek or play on a paused Animation need not dispatch any DOM event.
  const check = () => {
    if (!current()) release();
    else request = requestAnimationFrame(check);
  };
  let request = requestAnimationFrame(check);
  heldFrames.set(animation, { sample, current, release });
  owner?.addEventListener("abort", release, { once: true });
}

export function releasePausedFrame(animation: Animation) {
  heldFrames.get(animation)?.release();
}

export function restoreAnimationTime(
  animation: Animation,
  value: AnimationTimeState,
  owner?: AbortSignal,
): void {
  const saved = animationTimeValue(value);
  releasePausedFrame(animation);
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
  if (saved.paused && saved.clock && saved.time !== null) {
    const frame = pausedFrames.get(saved.clock);
    if (frame) {
      let input = frame.input;
      if (input.kind === "scaled") {
        const model = models.get(saved.clock);
        if (!model) throw Error("animation: missing pause model");
        const test = new Animation(modelCopy(model), animation.timeline);
        try {
          input = pausedInput(test, saved.time, frame.phase, null, saved.rate);
        } finally {
          test.cancel();
        }
      }
      applyPausedInput(animation, input, saved.rate);
      if (frame.fixedStart !== undefined) animation.startTime = frame.fixedStart;
      if (saved.pending) animation.pause();
      restorePausedFrame(animation, saved.clock, owner);
      return;
    }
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
