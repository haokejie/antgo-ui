import {
  type AnimationTimeState,
  animationTimeValue,
  captureAnimationTime,
  clockValue,
  releasePausedFrame,
  restoreAnimationTime,
  restorePausedFrame,
} from "./animation-clock";
import { isRecord } from "./schema";

export type CSSTransitionProperty =
  | "opacity"
  | "width"
  | "height"
  | "top"
  | "left"
  | "margin-top"
  | "margin-right"
  | "margin-bottom"
  | "margin-left";
// Without Typed OM, a length can be a native-verified CSS-equivalent
// representative. It is not a portable, uniquely decoded model number.
export type CSSTransitionScalar = { value: number; unit: "number" | "px" | "percent" };
type Scalar = CSSTransitionScalar;
type Timing = {
  delay: number;
  direction: PlaybackDirection;
  duration: number;
  easing: string;
  endDelay: number;
  fill: FillMode;
  iterationStart: number;
  iterations: number;
};
type TransitionState<E> = AnimationTimeState & {
  property: CSSTransitionProperty;
  // Verified witnesses for canonical seeding. The private native model is the
  // authority for actual from/to values and effect timing during restoration.
  from: E;
  to: E;
  // CSS Transitions' reversing-adjusted start value and shortening factor.
  start: E;
  factor: number;
  timing: Timing;
};
export type CSSTransitionState = TransitionState<Scalar>;
type Tracked<E> = {
  animation: CSSTransition;
  state: TransitionState<E>;
  progress: number | null;
};
type Declarations = Record<string, string>;
const allowed: readonly CSSTransitionProperty[] = [
  "opacity",
  "width",
  "height",
  "top",
  "left",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
];
const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const equal = (a: Scalar, b: Scalar) => a.value === b.value && a.unit === b.unit;
const text = (value: Scalar) =>
  `${value.value}${value.unit === "number" ? "" : value.unit === "percent" ? "%" : "px"}`;
const scalar = (value: unknown, property: CSSTransitionProperty): Scalar => {
  if (
    !isRecord(value) ||
    !finite(value.value) ||
    !["number", "px", "percent"].includes(String(value.unit)) ||
    (property === "opacity") !== (value.unit === "number")
  )
    throw Error("transition: unsupported numeric endpoint");
  return { value: value.value, unit: value.unit as Scalar["unit"] };
};
function timing(value: unknown): Timing {
  if (
    !isRecord(value) ||
    !finite(value.delay) ||
    !finite(value.duration) ||
    value.duration < 0 ||
    !finite(value.endDelay) ||
    !finite(value.iterationStart) ||
    value.iterationStart < 0 ||
    !finite(value.iterations) ||
    value.iterations < 0 ||
    !["normal", "reverse", "alternate", "alternate-reverse"].includes(String(value.direction)) ||
    !["none", "forwards", "backwards", "both", "auto"].includes(String(value.fill)) ||
    typeof value.easing !== "string" ||
    !CSS.supports("transition-timing-function", value.easing)
  )
    throw Error("transition: invalid finite effect timing");
  return {
    delay: value.delay,
    direction: value.direction as PlaybackDirection,
    duration: value.duration,
    easing: value.easing,
    endDelay: value.endDelay,
    fill: value.fill as FillMode,
    iterationStart: value.iterationStart,
    iterations: value.iterations,
  };
}

const nativeModels = new WeakMap<object, KeyframeEffect>();
function nativeClone(effect: KeyframeEffect): KeyframeEffect {
  const clone = new KeyframeEffect(effect);
  // A model belongs to its snapshot, without retaining the old DOM tree.
  clone.target = null;
  return clone;
}

type Endpoints = { from: Scalar; to: Scalar };
const endpointCache = new WeakMap<KeyframeEffect, Map<CSSTransitionProperty, Endpoints>>();

// The surface has its own cascade. User !important rules cannot reach the
// sample, and the host's important shadow declarations protect its geometry.
function measure<T>(
  node: HTMLElement,
  run: (sample: HTMLElement, write: (css: string) => void) => T,
  inherit: boolean | "width" = false,
  widthInterpolation?: "numeric-only" | "allow-keywords",
): T {
  const host = node.ownerDocument.createElement("span");
  const shadow = host.attachShadow({ mode: "closed" });
  const sample = node.ownerDocument.createElement("div");
  sample.id = "sample";
  const style = node.ownerDocument.createElement("style");
  style.nonce = node.ownerDocument.getElementById("antgo-config")?.nonce ?? "";
  const base =
    ":host{all:initial!important;display:block!important;position:fixed!important;left:-100000px!important;top:0!important;width:1000px!important;height:1000px!important;contain:strict!important;visibility:hidden!important;pointer-events:none!important}#sample{all:initial;display:block;position:absolute;left:0;top:0;box-sizing:content-box;border:0;padding:0;margin:0;width:100px;height:10px;opacity:1;transition:none}";
  const write = (css: string) => {
    let inherited = "";
    if (inherit === "width")
      inherited = `:host{width:inherit!important;interpolate-size:${widthInterpolation ?? "inherit"}!important}#sample{width:inherit;interpolate-size:${widthInterpolation ?? "inherit"}}`;
    else if (inherit) inherited = ":host{opacity:inherit!important}#sample{opacity:inherit}";
    style.textContent = `${base}${inherited}#sample{${css}}`;
    if (!style.sheet) throw Error("transition: nonce measurement stylesheet is unavailable");
  };
  shadow.append(style, sample);
  try {
    (inherit ? node : node.ownerDocument.documentElement).append(host);
    write("");
    return run(sample, write);
  } finally {
    try {
      for (const animation of sample.getAnimations()) animation.cancel();
    } finally {
      host.remove();
    }
  }
}
function model(source: KeyframeEffect, sample: HTMLElement): KeyframeEffect {
  const effect = new KeyframeEffect(source);
  effect.target = sample;
  // Sample model endpoints at exact integer times. Reusing a source's timing
  // getters can lose a native time tick in engines with reduced precision.
  effect.updateTiming({
    delay: 0,
    duration: 1000,
    endDelay: 0,
    direction: "normal",
    easing: "linear",
    fill: "both",
    iterationStart: 0,
    iterations: 1,
  });
  return effect;
}
function sampledEffect(sample: HTMLElement, source: KeyframeEffect): Animation {
  const animation = new Animation(model(source, sample), sample.ownerDocument.timeline);
  animation.pause();
  return animation;
}
function typedEndpoints(
  node: HTMLElement,
  property: CSSTransitionProperty,
  source: KeyframeEffect,
) {
  return measure(node, (sample) => {
    const animation = sampledEffect(sample, source);
    const read = (): Scalar => {
      const value = sample.computedStyleMap().get(property);
      if (!(value instanceof CSSUnitValue))
        throw Error(`transition: unsupported precise endpoint for ${property}`);
      return scalar({ value: value.value, unit: value.unit }, property);
    };
    try {
      animation.currentTime = 0;
      const from = read();
      animation.currentTime = 1000;
      return { from, to: read() };
    } finally {
      animation.cancel();
    }
  });
}
function oracleEndpoints(
  node: HTMLElement,
  property: CSSTransitionProperty,
  source: KeyframeEffect,
) {
  return measure(node, (sample, write) => {
    const key = property.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
    const frames = source.getKeyframes();
    const bits = new DataView(new ArrayBuffer(4));
    const asBits = (value: number) => {
      bits.setFloat32(0, value);
      return bits.getUint32(0);
    };
    const asFloat = (value: number) => {
      bits.setUint32(0, value);
      return bits.getFloat32(0);
    };
    const native = () =>
      sample
        .getAnimations()
        .find(
          (animation): animation is CSSTransition =>
            animation instanceof CSSTransition && animation.transitionProperty === property,
        );
    const flush = () => getComputedStyle(sample).getPropertyValue(property);
    const cancel = () => {
      for (const animation of sample.getAnimations()) animation.cancel();
    };
    const recover = (end: boolean): Scalar => {
      const frame = end ? frames.at(-1) : frames[0];
      const serialized: unknown = frame && Reflect.get(frame, key);
      if (typeof serialized !== "string" && !finite(serialized))
        throw Error("transition: missing numeric endpoint search hint");
      const match = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(px|%)?$/i.exec(
        String(serialized),
      );
      if (!match) throw Error("transition: unsupported endpoint search hint");
      const unit = match[2] === "px" ? "px" : match[2] === "%" ? "percent" : "number";
      const hint = scalar({ value: Number(match[1]), unit }, property);
      const center = asBits(Math.fround(hint.value));
      const time = end ? 1000 : 0;
      for (let radius = 0; radius <= 128; radius++) {
        for (const offset of radius === 0 ? [0] : [radius, -radius]) {
          const candidateBits = center + offset;
          if (candidateBits < 0 || candidateBits > 0xffffffff) continue;
          const value = asFloat(candidateBits);
          if (
            !finite(value) ||
            (property === "opacity" && (value < 0 || value > 1)) ||
            ((property === "width" || property === "height") && value < 0)
          )
            continue;
          const candidate = { value, unit } as Scalar;
          cancel();
          write(`transition:none;${property}:${text({ value: value !== 0 ? 1 : 0, unit })}`);
          flush();
          write(
            `transition:${property} 1000ms linear;${property}:${text({ value: value !== 0 ? 0 : 1, unit })}`,
          );
          flush();
          const seed = native();
          if (!seed) throw Error(`transition: missing numeric equality seed for ${property}`);
          seed.effect = model(source, sample);
          // A pending pause may retain an older compositor sample in Firefox.
          // Hold only this private probe at rate zero before seeking its point.
          seed.playbackRate = 0;
          seed.currentTime = time;
          flush();
          write(`transition:${property} 1000ms linear;${property}:${text(candidate)}`);
          flush();
          // Native equality cancels the old transition without making another.
          // The serialized value only selected candidates; it is never accepted.
          const exact = !native();
          cancel();
          if (exact) return candidate;
        }
      }
      throw Error(`transition: no exact native numeric endpoint for ${property}`);
    };
    return { from: recover(false), to: recover(true) };
  });
}
// Typed OM reads numeric values without serialization loss. Other engines use
// serialized keyframes only as search hints, never as model authority: finite
// f32 candidates must be validated by native CSS equality. Native models and
// precise clocks are kept separately and are required to restore this path.
function endpoints(
  node: HTMLElement,
  property: CSSTransitionProperty,
  source: KeyframeEffect,
): Endpoints {
  const cached = endpointCache.get(source)?.get(property);
  if (cached) return cached;
  const value =
    typeof CSSUnitValue === "function" && typeof node.computedStyleMap === "function"
      ? typedEndpoints(node, property, source)
      : oracleEndpoints(node, property, source);
  const entries = endpointCache.get(source) ?? new Map<CSSTransitionProperty, Endpoints>();
  entries.set(property, value);
  endpointCache.set(source, entries);
  return value;
}

// A hover change can replace the old opacity curve before we can sample it.
// CSS applies the reversal factor to the new duration. Read the actual matching
// declaration (including repeated duration lists), never the last sampled frame.
function opacityReversalFactor(animation: CSSTransition, duration: number): number {
  const target = animation.effect instanceof KeyframeEffect && animation.effect.target;
  if (animation.transitionProperty === "opacity" && target instanceof HTMLElement) {
    const style = getComputedStyle(target);
    const properties = style.transitionProperty.split(",").map((name) => name.trim());
    const index = Math.max(properties.lastIndexOf("opacity"), properties.lastIndexOf("all"));
    const durations = style.transitionDuration.split(",");
    const value = durations[index % durations.length]?.trim();
    if (index >= 0 && value) {
      const full = Number.parseFloat(value) * (value.endsWith("ms") ? 1 : 1000);
      if (Number.isFinite(full) && duration > 0 && duration <= full) return duration / full;
    }
  }
  throw Error("transition: external reversal progress is no longer observable");
}

// Call change around owned CSS changes to sample the previous live effect.
type EndpointAdapter<E> = {
  validate: (value: unknown, property: CSSTransitionProperty) => E;
  text: (value: E) => string;
  equal: (a: E, b: E) => boolean;
  sameModel?: (a: E, b: E) => boolean;
  clone: (value: E) => E;
  endpoints: (
    node: HTMLElement,
    property: CSSTransitionProperty,
    effect: KeyframeEffect,
  ) => { from: E; to: E } | undefined;
  unresolved?: (node: HTMLElement, animation: CSSTransition) => void;
  retarget?: (previous: Tracked<E>) => void;
  requiresModel?: boolean;
  widthRetargetBoundary?: boolean;
};
function createTransitions<E>(
  requested: readonly CSSTransitionProperty[],
  codec: EndpointAdapter<E>,
) {
  const properties = [...requested];
  const canonical = (a: TransitionState<E>, b: TransitionState<E>) =>
    properties.indexOf(a.property) - properties.indexOf(b.property);
  if (
    !properties.length ||
    new Set(properties).size !== properties.length ||
    properties.some((property) => !allowed.includes(property))
  )
    throw Error("transition: invalid property scope");
  const scope = new Set(properties);
  const cache = new WeakMap<HTMLElement, Map<CSSTransitionProperty, Tracked<E>>>();
  const clear = (node: HTMLElement) => {
    const tracked = cache.get(node);
    if (tracked) for (const { animation } of tracked.values()) releasePausedFrame(animation);
    cache.delete(node);
  };
  const flush = (node: HTMLElement) => {
    const computed = getComputedStyle(node);
    for (const property of properties) computed.getPropertyValue(property);
  };
  const read = (node: HTMLElement, property: CSSTransitionProperty): Scalar => {
    if (!scope.has(property)) throw Error("transition: property is outside the configured scope");
    if (typeof CSSUnitValue === "function" && typeof node.computedStyleMap === "function") {
      const value = node.computedStyleMap().get(property);
      if (!(value instanceof CSSUnitValue))
        throw Error(`transition: unsupported precise computed value for ${property}`);
      return scalar({ value: value.value, unit: value.unit }, property);
    }
    if (property !== "opacity")
      throw Error(`transition: precise static sampling is unavailable for ${property}`);
    // Opacity is not inherited by default. The private host explicitly inherits
    // it, and an opposite transition preserves its unrounded native from-model.
    const result = measure(
      node,
      (sample, write) => {
        const hint = getComputedStyle(sample).opacity;
        const opposite = hint === "0" ? "1" : "0";
        write(`transition:opacity 1000000ms linear;opacity:${opposite}`);
        getComputedStyle(sample).opacity;
        const animation = sample
          .getAnimations()
          .find(
            (candidate): candidate is CSSTransition =>
              candidate instanceof CSSTransition && candidate.transitionProperty === "opacity",
          );
        if (!animation || !(animation.effect instanceof KeyframeEffect))
          throw Error("transition: missing inherited opacity sampling transition");
        // Test the nearest float on the existing native curve. A browser
        // cancels it without a successor only for an exact match. Rounded
        // hints still require the full endpoint search.
        const original = new KeyframeEffect(animation.effect);
        const candidate = scalar({ value: Math.fround(Number(hint)), unit: "number" }, property);
        animation.playbackRate = 0;
        animation.currentTime = 0;
        getComputedStyle(sample).opacity;
        write(`transition:opacity 1000ms linear;opacity:${text(candidate)}`);
        getComputedStyle(sample).opacity;
        const changed = sample
          .getAnimations()
          .some(
            (effect) => effect instanceof CSSTransition && effect.transitionProperty === property,
          );
        return changed ? original : candidate;
      },
      true,
    );
    return result instanceof KeyframeEffect
      ? { ...endpoints(node, property, result).from }
      : result;
  };
  const validate = (value: unknown): TransitionState<E>[] => {
    if (!Array.isArray(value)) throw Error("transition: invalid snapshot");
    const seen = new Set<CSSTransitionProperty>();
    return value
      .map((entry) => {
        if (
          !isRecord(entry) ||
          !scope.has(entry.property as CSSTransitionProperty) ||
          seen.has(entry.property as CSSTransitionProperty) ||
          !finite(entry.factor) ||
          entry.factor < 0 ||
          entry.factor > 1
        )
          throw Error("transition: invalid snapshot fields");
        const property = entry.property as CSSTransitionProperty;
        seen.add(property);
        const result: TransitionState<E> = {
          property,
          from: codec.validate(entry.from, property),
          to: codec.validate(entry.to, property),
          start: codec.validate(entry.start, property),
          factor: entry.factor,
          timing: timing(entry.timing),
          ...animationTimeValue(entry),
        };
        const model = nativeModels.get(entry as object);
        if (model) nativeModels.set(result, nativeClone(model));
        return result;
      })
      .sort(canonical);
  };
  const live = (node: HTMLElement) => {
    if (typeof CSSTransition === "undefined" || typeof node.getAnimations !== "function")
      throw Error("transition: native CSS transition observation is unavailable");
    flush(node);
    const found = new Map<CSSTransitionProperty, CSSTransition>();
    for (const animation of node.getAnimations()) {
      if (
        !(animation instanceof CSSTransition) ||
        !(animation.effect instanceof KeyframeEffect) ||
        animation.effect.target !== node ||
        (codec.widthRetargetBoundary && animation.effect.pseudoElement !== null) ||
        !scope.has(animation.transitionProperty as CSSTransitionProperty) ||
        animation.playState === "idle" ||
        animation.playState === "finished"
      )
        continue;
      const property = animation.transitionProperty as CSSTransitionProperty;
      if (found.has(property)) throw Error("transition: duplicate native transition property");
      found.set(property, animation);
    }
    return found;
  };
  const sample = (
    node: HTMLElement,
    animation: CSSTransition,
    old?: Tracked<E>,
  ): Tracked<E> | undefined => {
    if (!(animation.effect instanceof KeyframeEffect))
      throw Error("transition: missing native keyframe effect");
    const property = animation.transitionProperty as CSSTransitionProperty;
    const values = codec.endpoints(node, property, animation.effect);
    if (!values) {
      codec.unresolved?.(node, animation);
      return undefined;
    }
    const time = captureAnimationTime(animation);
    const progress = animation.effect.getComputedTiming().progress;
    if (progress !== null && !finite(progress))
      throw Error("transition: unsupported native timeline");
    return {
      animation,
      progress,
      state: {
        property,
        ...values,
        start: old?.state.start ?? values.from,
        factor: old?.state.factor ?? 1,
        timing: timing(animation.effect.getTiming()),
        ...time,
      },
    };
  };
  const advance = (current: Tracked<E>, old: Tracked<E>, progress: number | null | undefined) => {
    if (
      old.state.finished ||
      old.animation.playState === "finished" ||
      !codec.equal(current.state.to, old.state.start)
    )
      return;
    current.state.start = old.state.to;
    current.state.factor = finite(progress)
      ? Math.min(1, Math.abs(progress * old.state.factor + (1 - old.state.factor)))
      : opacityReversalFactor(current.animation, current.state.timing.duration);
  };
  const observe = (node: HTMLElement) => {
    const previous = cache.get(node);
    const next = new Map<CSSTransitionProperty, Tracked<E>>();
    for (const [property, animation] of live(node)) {
      const old = previous?.get(property);
      const same = old?.animation === animation;
      if (old && !same) codec.retarget?.(old);
      const current = sample(node, animation, same ? old : undefined);
      if (!current) continue;
      if (old && !same) {
        const progress = old.animation.effect?.getComputedTiming().progress;
        advance(current, old, progress);
      }
      next.set(property, current);
    }
    cache.set(node, next);
    return next;
  };
  const capture = (node: HTMLElement, includeFinished = false): TransitionState<E>[] => {
    try {
      const previous = cache.get(node);
      const observed = observe(node);
      if (includeFinished && previous)
        for (const [property, old] of previous) {
          if (
            !observed.has(property) &&
            old.animation.playState === "finished" &&
            old.animation.effect instanceof KeyframeEffect &&
            old.animation.effect.target === node
          ) {
            const current = sample(node, old.animation, old);
            if (current) observed.set(property, current);
          }
        }
      return [...observed.values()]
        .map(({ state, animation }) => {
          const result: TransitionState<E> = {
            ...state,
            from: codec.clone(state.from),
            to: codec.clone(state.to),
            start: codec.clone(state.start),
            timing: { ...state.timing },
            clock: clockValue(state.clock),
          };
          if (!(animation.effect instanceof KeyframeEffect))
            throw Error("transition: missing captured native effect");
          nativeModels.set(result, nativeClone(animation.effect));
          return result;
        })
        .sort(canonical);
    } catch (error) {
      clear(node);
      throw error;
    }
  };
  const widthBoundary = <T>(animations: Iterable<CSSTransition>, run: () => T): T => {
    const sources = [...new Set(animations)].filter(
      (animation) =>
        animation.transitionProperty === "width" &&
        animation.timeline === document.timeline &&
        animation.startTime === null,
    );
    if (!sources.length) return run();
    // A synchronously paused transition can retain a native ready timestamp.
    // Keep its held model while CSS retargets, without the default timeline's
    // pending-start resampling. CSS creates the replacement on document.timeline.
    const alternate = new DocumentTimeline({ originTime: 0 });
    const moved: { animation: CSSTransition; timeline: AnimationTimeline | null }[] = [];
    const errors: unknown[] = [];
    let result: T | undefined;
    try {
      for (const animation of sources) {
        // Record before the setter so even a partially failed move is restored.
        moved.push({ animation, timeline: animation.timeline });
        animation.timeline = alternate;
      }
      result = run();
    } catch (error) {
      errors.push(error);
    } finally {
      for (const { animation, timeline } of moved.reverse()) {
        try {
          animation.timeline = timeline;
        } catch (error) {
          errors.push(error);
        }
      }
    }
    if (errors.length === 1) throw errors[0];
    if (errors.length)
      throw new AggregateError(errors, "transition: width timeline cleanup failed");
    return result as T;
  };
  const change = (node: HTMLElement, run: () => void): void => {
    try {
      const before = observe(node);
      // A temporary presentation effect must not become the CSS endpoint
      // when the owner changes declarations or releases its staging styles.
      for (const { animation } of before.values()) releasePausedFrame(animation);
      let changed: Map<CSSTransitionProperty, CSSTransition> | undefined;
      if (codec.widthRetargetBoundary) {
        changed = widthBoundary(
          [...before.values()].map(({ animation }) => animation),
          () => {
            run();
            // CSS must create/cancel the curve before the old timeline returns.
            return live(node);
          },
        );
      } else run();
      const next = new Map<CSSTransitionProperty, Tracked<E>>();
      // Endpoint/model/clock reads happen after every old timeline is restored.
      for (const [property, animation] of changed ?? live(node)) {
        const old = before.get(property);
        // A width rollback can reconcile a curve inside run(). Its actual
        // native effect and restored factor take precedence over the abandoned
        // pre-change curve. Legacy scalar adapters keep their original path.
        const reconciled = codec.widthRetargetBoundary ? cache.get(node)?.get(property) : undefined;
        const retained = reconciled?.animation === animation ? reconciled : undefined;
        if (old && old.animation !== animation && !retained) codec.retarget?.(old);
        const current = sample(
          node,
          animation,
          retained ?? (old?.animation === animation ? old : undefined),
        );
        if (!current) continue;
        if (
          old?.animation === animation &&
          old.state.clock &&
          current.state.paused &&
          old.state.time === current.state.time &&
          old.progress === current.progress
        ) {
          restorePausedFrame(animation, old.state.clock);
        }
        if (old && animation !== old.animation && !retained) advance(current, old, old.progress);
        next.set(property, current);
      }
      cache.set(node, next);
    } catch (error) {
      clear(node);
      throw error;
    }
  };
  const restore = (
    node: HTMLElement,
    value: readonly TransitionState<E>[],
    write: (declarations: Declarations) => void,
    finalDeclarations: Declarations,
  ): void => {
    clear(node);
    const states = validate(value);
    if (
      (codec.requiresModel ||
        typeof CSSUnitValue !== "function" ||
        typeof node.computedStyleMap !== "function") &&
      states.some((state) => !nativeModels.has(state))
    )
      throw Error("transition: exact restoration requires the snapshot's native model");
    const created = new Set<CSSTransition>();
    const retained = new Set<CSSTransition>();
    let finished = false;
    const errors: unknown[] = [];
    try {
      if (states.length) {
        const target: Declarations = { ...finalDeclarations, transition: "none" };
        for (const state of states)
          target[state.property] = codec.text(state.factor === 1 ? state.start : state.to);
        write(target);
        flush(node);
        const start: Declarations = {
          ...finalDeclarations,
          "transition-property": states.map((state) => state.property).join(","),
          "transition-duration": "1000ms",
          "transition-delay": "0ms",
          "transition-timing-function": "linear",
        };
        for (const state of states)
          start[state.property] = codec.text(state.factor === 1 ? state.to : state.start);
        write(start);
        const seeds = live(node);
        for (const state of states) {
          const seed = seeds.get(state.property);
          if (!seed) throw Error(`transition: cannot seed canonical ${state.property}`);
          created.add(seed);
          // Width keeps the source's real rate. iterationStart/currentTime
          // below hold the precise seed point, and the timeline boundary covers
          // its native CSS retarget. Scalar adapters retain zero-rate seeding.
          if (!codec.widthRetargetBoundary) seed.playbackRate = 0;
          if (state.factor > 0 && state.factor < 1 && seed.effect instanceof KeyframeEffect) {
            // IDL iterationStart is a double. Time ratios and CSS easing
            // strings can quantize an otherwise exact shortening factor.
            seed.effect.updateTiming({
              iterationStart: state.factor,
              easing: "linear",
              iterations: 1,
              fill: "both",
            });
            seed.currentTime = 0;
            if (seed.effect.getComputedTiming().progress !== state.factor)
              throw Error("transition: cannot establish the exact reversal factor");
          } else if (state.factor !== 1) {
            throw Error("transition: a zero reversal factor has no live transition");
          }
        }
        flush(node);
        const end = { ...start };
        for (const state of states) end[state.property] = codec.text(state.to);
        let restored: Map<CSSTransitionProperty, CSSTransition>;
        if (codec.widthRetargetBoundary) {
          restored = widthBoundary(seeds.values(), () => {
            write(end);
            return live(node);
          });
        } else {
          write(end);
          restored = live(node);
        }
        const tracked = new Map<CSSTransitionProperty, Tracked<E>>();
        for (const state of states) {
          const animation = restored.get(state.property);
          if (!animation || !(animation.effect instanceof KeyframeEffect))
            throw Error(`transition: cannot reconstruct canonical ${state.property}`);
          created.add(animation);
          retained.add(animation);
          const savedModel = nativeModels.get(state);
          if (savedModel) {
            const effect = new KeyframeEffect(savedModel);
            effect.target = node;
            animation.effect = effect;
          } else {
            if (typeof CSSUnitValue !== "function" || typeof node.computedStyleMap !== "function")
              throw Error("transition: exact restoration requires the snapshot's native model");
            // The canonical seed establishes hidden reversal metadata. Restore
            // the precise sampled model too if seed interpolation reassociated
            // its floating-point endpoints across a serialization boundary.
            const key = state.property.replace(/-([a-z])/g, (_, letter: string) =>
              letter.toUpperCase(),
            );
            const seeded = codec.endpoints(node, state.property, animation.effect);
            if (!seeded) throw Error("transition: missing exact seeded endpoints");
            if (!codec.equal(seeded.from, state.from) || !codec.equal(seeded.to, state.to)) {
              endpointCache.delete(animation.effect);
              animation.effect.setKeyframes([
                { offset: 0, easing: "linear", composite: "auto", [key]: codec.text(state.from) },
                { offset: 1, easing: "linear", composite: "auto", [key]: codec.text(state.to) },
              ]);
            }
            animation.effect.updateTiming(state.timing);
          }
          if (codec.widthRetargetBoundary) {
            if (!(animation.effect instanceof KeyframeEffect))
              throw Error("transition: missing bound native width effect");
            // CSS establishes only the transition's hidden reversal metadata.
            // The snapshot's native model owns its exact endpoints and timing.
            const rebound = codec.endpoints(node, state.property, animation.effect);
            const sameModel = codec.sameModel ?? codec.equal;
            if (
              !rebound ||
              !sameModel(rebound.from, state.from) ||
              !sameModel(rebound.to, state.to)
            )
              throw Error("transition: bound native width snapshot did not preserve its endpoints");
            const reboundTiming = timing(animation.effect.getTiming());
            if (
              Object.entries(state.timing).some(
                ([key, value]) => Reflect.get(reboundTiming, key) !== value,
              )
            )
              throw Error("transition: bound native width snapshot did not preserve its timing");
          }
          restoreAnimationTime(animation, state);
          const progress = animation.effect.getComputedTiming().progress;
          if (progress !== null && !finite(progress))
            throw Error("transition: unsupported restored timeline");
          tracked.set(state.property, { animation, state, progress });
        }
        cache.set(node, tracked);
      }
      // Release temporary timing and physical endpoints through the same
      // tracking boundary, allowing current CSS to retarget or reverse natively.
      change(node, () => write(finalDeclarations));
      finished = true;
    } catch (error) {
      errors.push(error);
    } finally {
      const attempt = (run: () => void) => {
        try {
          run();
        } catch (error) {
          errors.push(error);
        }
      };
      if (!finished) {
        clear(node);
        for (const animation of created) attempt(() => animation.cancel());
        attempt(() => {
          write(finalDeclarations);
          flush(node);
        });
      } else {
        for (const animation of created)
          if (!retained.has(animation)) attempt(() => animation.cancel());
      }
      if (errors.length) clear(node);
    }
    if (errors.length === 1) throw errors[0];
    if (errors.length)
      throw new AggregateError(errors, "transition: reconstruction cleanup failed");
  };
  return { read, validate, capture, change, restore, clear };
}

export function createCSSTransitions(requested: readonly CSSTransitionProperty[]) {
  return createTransitions<Scalar>(requested, {
    validate: scalar,
    text,
    equal,
    clone: (value) => ({ ...value }),
    endpoints,
  });
}

export type CSSWidthEndpoint = { css: string; sampleCSS: string };
export type CSSWidthTransitionState = TransitionState<CSSWidthEndpoint>;
export type CSSWidthNativeModel = { kind: "native-model"; active: boolean };
type WidthWitness = {
  model: KeyframeEffect;
  end: boolean;
  interpolation: "numeric-only" | "allow-keywords";
};
const widthWitnesses = new WeakMap<CSSWidthEndpoint, WidthWitness>();
const widthNumeric = /([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(px|%|[a-z]+)?/gi;
function closedWidthCSS(css: string): boolean {
  if (!CSS.supports("width", css) || /\b(?:var|env|attr|anchor|anchor-size)\s*\(/i.test(css))
    return false;
  let closed = true;
  const rest = css.replace(widthNumeric, (_token, _number: string, unit?: string) => {
    if (unit && unit.toLowerCase() !== "px" && unit !== "%") closed = false;
    return " ";
  });
  const names = rest.match(/[a-z][a-z-]*/gi) ?? [];
  return (
    closed &&
    names.every((name) =>
      [
        "calc",
        "min",
        "max",
        "clamp",
        "calc-size",
        "size",
        "auto",
        "min-content",
        "max-content",
        "fit-content",
        "stretch",
      ].includes(name.toLowerCase()),
    )
  );
}
function canonicalWidthCSS(css: string): string {
  return css
    .replace(
      widthNumeric,
      (_token, number: string, unit = "") =>
        `${String(Math.fround(Number(number)))}${unit.toLowerCase()}`,
    )
    .replace(/\s+/g, " ")
    .trim();
}
function widthTemplates(other: string): ((css: string) => string)[] {
  return [
    (css) => css,
    (css) => `calc(${css} + 0px)`,
    (css) => `calc(${css} + 0%)`,
    (css) => `calc(${css} + 0px + 0%)`,
    (css) => `calc((${other} * 0) + ${css})`,
    (css) => `calc((${other} * 0) + ${css} + 0px)`,
    (css) => `calc((${other} * 0) + ${css} + 0%)`,
    (css) => `calc((${other} * 0) + ${css} + 0px + 0%)`,
    (css) => `calc(${css} + (${other} * 0) + 0px + 0%)`,
    (css) => `calc-size(${other}, ${css})`,
    (css) => `calc-size(${css}, size)`,
  ];
}
// Typed OM is an exact operand source, not a CSS serialization authority. The
// reconstructed expression is still accepted only by the native equality test.
function widthMath(
  value: unknown,
): { css: string; numbers: { value: number; unit: string }[] } | undefined {
  if (!value || typeof value !== "object") return undefined;
  const read = (key: string) => Reflect.get(value, key) as unknown;
  const name = value.constructor.name;
  if (name === "CSSUnitValue") {
    const number = read("value"),
      nativeUnit = read("unit");
    if (!finite(number) || typeof nativeUnit !== "string") return undefined;
    const unit = nativeUnit === "percent" ? "%" : nativeUnit === "number" ? "" : nativeUnit;
    if (unit !== "" && unit !== "px" && unit !== "%") return undefined;
    return { css: `${number}${unit}`, numbers: [{ value: number, unit }] };
  }
  if (name === "CSSKeywordValue") {
    const keyword = read("value");
    return typeof keyword === "string" && closedWidthCSS(keyword)
      ? { css: keyword, numbers: [] }
      : undefined;
  }
  if (name === "CSSMathNegate" || name === "CSSMathInvert") {
    const inner = widthMath(read("value"));
    if (!inner) return undefined;
    return {
      css: name === "CSSMathNegate" ? `calc(-1 * ${inner.css})` : `calc(1 / ${inner.css})`,
      numbers: inner.numbers,
    };
  }
  if (name === "CSSMathClamp") {
    const parts = [read("lower"), read("value"), read("upper")].map(widthMath);
    if (parts.some((part) => !part)) return undefined;
    const known = parts as NonNullable<ReturnType<typeof widthMath>>[];
    return {
      css: `clamp(${known.map((part) => part.css).join(",")})`,
      numbers: known.flatMap((part) => part.numbers),
    };
  }
  const values = read("values");
  if (values && typeof values === "object" && Symbol.iterator in values) {
    const parts = [...(values as Iterable<unknown>)].map(widthMath);
    if (parts.some((part) => !part)) return undefined;
    const known = parts as NonNullable<ReturnType<typeof widthMath>>[];
    const texts = known.map((part) => part.css);
    let css: string;
    if (name === "CSSMathSum") css = `calc(${texts.join(" + ")})`;
    else if (name === "CSSMathProduct") css = `calc(${texts.join(" * ")})`;
    else if (name === "CSSMathMin") css = `min(${texts.join(",")})`;
    else if (name === "CSSMathMax") css = `max(${texts.join(",")})`;
    else return undefined;
    return { css, numbers: known.flatMap((part) => part.numbers) };
  }
  // Intrinsic interpolation may expose calc-size through a generic StyleValue.
  // Its serialization is only another candidate for the equality oracle.
  const css = String(value);
  return closedWidthCSS(css) ? { css, numbers: [] } : undefined;
}
function copyWidthEndpoint(value: CSSWidthEndpoint): CSSWidthEndpoint {
  const copy = { ...value };
  const witness = widthWitnesses.get(value);
  if (witness) widthWitnesses.set(copy, { ...witness, model: nativeClone(witness.model) });
  return copy;
}
function nativeWidthModel(active: boolean): CSSWidthNativeModel {
  return { kind: "native-model", active };
}
// No candidate is adopted because it parses or resembles a keyframe. Updating
// the underlying style must make the browser cancel its sampled source model.
function widthOracle<T>(
  node: HTMLElement,
  source: KeyframeEffect,
  run: (
    matches: (end: boolean, css: string) => boolean,
    typed: (end: boolean) => ReturnType<typeof widthMath>,
  ) => T,
  interpolation?: "numeric-only" | "allow-keywords",
): T {
  return measure(
    node,
    (sample, write) => {
      const cancel = () => {
        for (const animation of sample.getAnimations()) animation.cancel();
      };
      const live = () =>
        sample
          .getAnimations()
          .find(
            (animation): animation is CSSTransition =>
              animation instanceof CSSTransition && animation.transitionProperty === "width",
          );
      const flush = () => getComputedStyle(sample).width;
      const matches = (end: boolean, css: string): boolean => {
        if (!closedWidthCSS(css)) return false;
        if (/\b(?:auto|min-content|max-content|fit-content|stretch|calc-size|size)\b/i.test(css)) {
          // No transition can also mean an intrinsic keyword is discrete. Only
          // treat cancellation as equality when this target really interpolates.
          cancel();
          write(`transition:none;width:${css}`);
          const opposite = flush() === "0px" ? "1px" : "0px";
          write(`transition:width 1000ms linear;width:${opposite}`);
          flush();
          const interpolable = !!live();
          cancel();
          if (!interpolable) return false;
        }
        cancel();
        write(`transition:none;width:${css}`);
        // A candidate already equal to the seed's underlying target causes no
        // style change, so no equality cancellation runs. Used width selects two
        // distinct numeric seed endpoints only; it never supplies a model value.
        const zero = flush() === "0px";
        write(`transition:none;width:${zero ? "0px" : "1px"}`);
        flush();
        write(`transition:width 1000ms linear;width:${zero ? "1px" : "0px"}`);
        flush();
        const seed = live();
        if (!seed) throw Error("transition: missing width equality seed");
        seed.effect = model(source, sample);
        seed.playbackRate = 0;
        seed.currentTime = end ? 1000 : 0;
        flush();
        write(`transition:width 1000ms linear;width:${css}`);
        flush();
        const equal = !live();
        cancel();
        return equal;
      };
      const typed = (end: boolean) => {
        if (typeof sample.computedStyleMap !== "function") return undefined;
        cancel();
        write("transition:none;width:0px");
        flush();
        const animation = sampledEffect(sample, source);
        try {
          animation.currentTime = end ? 1000 : 0;
          return widthMath(sample.computedStyleMap().get("width"));
        } finally {
          animation.cancel();
        }
      };
      return run(matches, typed);
    },
    "width",
    interpolation,
  );
}

// This proves a declaration's native To value, independently of the sampled
// interpolation shape. An equal target preserves the actual CSS transition.
function widthDeclarationOracle<T>(
  node: HTMLElement,
  run: (matches: (to: string, candidate: string) => boolean) => T,
  interpolation?: "numeric-only" | "allow-keywords",
): T {
  return measure(
    node,
    (sample, write) => {
      const cancel = () => {
        for (const animation of sample.getAnimations()) animation.cancel();
      };
      const live = () =>
        sample
          .getAnimations()
          .find(
            (animation): animation is CSSTransition =>
              animation instanceof CSSTransition &&
              animation.transitionProperty === "width" &&
              animation.effect instanceof KeyframeEffect &&
              animation.effect.target === sample,
          );
      // Never resolve used width while the real source target is detached:
      // layout can clamp its own or descendant scroll positions irreversibly.
      const flush = () => getComputedStyle(sample).transitionProperty;
      return run((to, candidate) => {
        if ((to !== "inherit" && !closedWidthCSS(to)) || !closedWidthCSS(candidate)) return false;
        cancel();
        try {
          let seed: CSSTransition | undefined;
          // Select only by existence of a real curve. Once one exists its
          // identity decides the candidate; a mismatch never tries a new seed.
          for (const opposite of ["0px", "1px"]) {
            write(`transition:none;width:${opposite}`);
            flush();
            write(`transition:width 1000ms linear;width:${to}`);
            flush();
            seed = live();
            if (seed) break;
          }
          // A discrete target (e.g. numeric-only auto) has no To witness.
          if (!seed) return false;
          write(`transition:width 1000ms linear;width:${candidate}`);
          flush();
          return live() === seed;
        } finally {
          cancel();
        }
      });
    },
    "width",
    interpolation,
  );
}
function widthDeclaration(
  source: KeyframeEffect,
  raw: string,
  hints: readonly string[],
): string | undefined {
  const target = source.target;
  if (!(target instanceof HTMLElement) || source.pseudoElement !== null) return undefined;
  const errors: unknown[] = [];
  let declaration: string | undefined;
  try {
    // Keep the real effect/timing object. Setting animation.effect=null can
    // dispatch spurious CSS lifecycle events even after synchronous restoration.
    source.target = null;
    const math =
      typeof target.computedStyleMap === "function"
        ? widthMath(target.computedStyleMap().get("width"))
        : undefined;
    declaration = widthDeclarationOracle(target, (matches) => {
      const candidates: string[] = [];
      const add = (css: string) => {
        if (!closedWidthCSS(css)) return;
        const canonical = canonicalWidthCSS(css);
        if (closedWidthCSS(canonical) && !candidates.includes(canonical))
          candidates.push(canonical);
        if (!candidates.includes(css)) candidates.push(css);
      };
      if (math)
        add(
          raw.replace(widthNumeric, (token, number: string, unit = "") => {
            const options = math.numbers.filter((entry) => entry.unit === unit);
            options.sort(
              (a, b) => Math.abs(a.value - Number(number)) - Math.abs(b.value - Number(number)),
            );
            return options[0] ? `${options[0].value}${unit}` : token;
          }),
        );
      for (const hint of hints) add(hint);
      add(raw);
      for (const candidate of candidates) if (matches("inherit", candidate)) return candidate;
      const literal = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(px|%)$/i.exec(raw);
      if (literal) {
        const bits = new DataView(new ArrayBuffer(4));
        bits.setFloat32(0, Number(literal[1]));
        const center = bits.getUint32(0);
        for (let radius = 0; radius <= 128; radius++)
          for (const offset of radius === 0 ? [0] : [radius, -radius]) {
            const candidate = center + offset;
            if (candidate < 0 || candidate > 0xffffffff) continue;
            bits.setUint32(0, candidate);
            const number = bits.getFloat32(0);
            if (!finite(number) || number < 0) continue;
            const css = `${number}${literal[2]}`;
            if (matches("inherit", css)) return css;
          }
      }
      // Only the actual underlying computed tree is a declaration candidate.
      // A sampled source tree is never substituted when no To proof exists.
      if (math)
        for (const css of [canonicalWidthCSS(math.css), math.css])
          if (closedWidthCSS(css) && !candidates.includes(css) && matches("inherit", css))
            return css;
      return undefined;
    });
  } catch (error) {
    errors.push(error);
  } finally {
    try {
      source.target = target;
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length === 1) throw errors[0];
  if (errors.length)
    throw new AggregateError(errors, "transition: underlying width target cleanup failed");
  return declaration;
}

export function createWidthTransitions(hints: () => readonly string[] = () => []) {
  const unresolved = new WeakMap<HTMLElement, CSSWidthNativeModel>();
  const cache = new WeakMap<KeyframeEffect, { from: CSSWidthEndpoint; to: CSSWidthEndpoint }>();
  // Only the current projection/snapshot's reachable endpoint witnesses are
  // carried to its next curve. Effect caches are weak; no CSS history grows
  // with the number of changes on a long-lived Select.
  let carried: readonly CSSWidthEndpoint[] = [];
  let retargetHints: readonly string[] = [];
  // An action can replace the author's hints before its first curve is read.
  // Keep only that outer change's original candidates until its proof ends;
  // they still have to match the actual native endpoint model below.
  let changeHints: readonly string[] | undefined;
  const equalCache = new WeakMap<CSSWidthEndpoint, WeakMap<CSSWidthEndpoint, boolean>>();
  const modelEqualCache = new WeakMap<CSSWidthEndpoint, WeakMap<CSSWidthEndpoint, boolean>>();
  const validateOne = (value: unknown): CSSWidthEndpoint => {
    if (
      !isRecord(value) ||
      Reflect.ownKeys(value).length !== 2 ||
      typeof value.css !== "string" ||
      typeof value.sampleCSS !== "string" ||
      !closedWidthCSS(value.css) ||
      !closedWidthCSS(value.sampleCSS)
    )
      throw Error("transition: invalid verified width endpoint");
    if (!widthWitnesses.has(value as CSSWidthEndpoint))
      throw Error("transition: exact width restoration requires its native endpoint witness");
    return copyWidthEndpoint(value as CSSWidthEndpoint);
  };
  const readEndpoints = (
    node: HTMLElement,
    _property: CSSTransitionProperty,
    source: KeyframeEffect,
  ) => {
    const existing = cache.get(source);
    if (existing) return existing;
    const authorHints = [...hints(), ...(changeHints ?? [])];
    const frames = source.getKeyframes();
    const raw = [frames[0]?.width, frames.at(-1)?.width];
    if (raw.some((value) => typeof value !== "string")) return undefined;
    const sourceCSS = raw as [string, string];
    const values = widthOracle(node, source, (matches, typed) => {
      const result: CSSWidthEndpoint[] = [];
      for (const end of [false, true]) {
        const index = end ? 1 : 0,
          rawCSS = sourceCSS[index],
          other = sourceCSS[1 - index] ?? "0px";
        const math = typed(end);
        const reachable = [...carried.map((endpoint) => endpoint.css), ...retargetHints];
        const declaration = end
          ? widthDeclaration(source, rawCSS, [...authorHints, ...reachable])
          : undefined;
        if (end && declaration === undefined) return undefined;
        const others = [
          end ? result[0]?.css : undefined,
          other,
          ...authorHints,
          ...reachable,
        ].filter((value): value is string => value !== undefined && closedWidthCSS(value));
        const templates = [...new Set(others)].flatMap(widthTemplates);
        const candidates: string[] = [];
        const add = (css: string) => {
          if (closedWidthCSS(css)) {
            const canonical = canonicalWidthCSS(css);
            if (closedWidthCSS(canonical) && !candidates.includes(canonical))
              candidates.push(canonical);
            if (!candidates.includes(css)) candidates.push(css);
          }
        };
        if (math) {
          add(
            rawCSS.replace(widthNumeric, (token, number: string, unit = "") => {
              const options = math.numbers.filter((entry) => entry.unit === unit);
              options.sort(
                (a, b) => Math.abs(a.value - Number(number)) - Math.abs(b.value - Number(number)),
              );
              return options[0] ? `${options[0].value}${unit}` : token;
            }),
          );
        }
        for (const hint of [...authorHints, ...reachable]) add(hint);
        add(rawCSS);
        const found = (css: string): CSSWidthEndpoint | undefined => {
          for (const template of templates) {
            const sampleCSS = template(css);
            if (!matches(end, sampleCSS)) continue;
            const endpoint = { css: declaration ?? css, sampleCSS };
            widthWitnesses.set(endpoint, {
              model: nativeClone(source),
              end,
              interpolation:
                getComputedStyle(node).getPropertyValue("interpolate-size") === "allow-keywords"
                  ? "allow-keywords"
                  : "numeric-only",
            });
            return endpoint;
          }
          return undefined;
        };
        let endpoint: CSSWidthEndpoint | undefined;
        for (const css of candidates) {
          endpoint = found(css);
          if (endpoint) break;
        }
        // Authored/serialized candidates keep priority. Verify the complete
        // Typed-OM tree before numeric neighbours: a serialized 0px can
        // retain a native 0% model. Every hint uses the same equality oracle.
        if (!endpoint && math) {
          for (const css of [canonicalWidthCSS(math.css), math.css]) {
            if (!closedWidthCSS(css) || candidates.includes(css)) continue;
            endpoint = found(css);
            if (endpoint) break;
          }
        }
        // Keep the existing bounded f32-neighbour strategy for a single numeric
        // hint. Compound expressions use authored/Typed-OM candidates instead
        // of an eager Cartesian search over unrelated coefficients.
        if (!endpoint) {
          const literal = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(px|%)$/i.exec(rawCSS);
          if (literal) {
            const bits = new DataView(new ArrayBuffer(4));
            bits.setFloat32(0, Number(literal[1]));
            const center = bits.getUint32(0);
            for (let radius = 0; radius <= 128 && !endpoint; radius++)
              for (const offset of radius === 0 ? [0] : [radius, -radius]) {
                const candidate = center + offset;
                if (candidate < 0 || candidate > 0xffffffff) continue;
                bits.setUint32(0, candidate);
                const number = bits.getFloat32(0);
                if (!finite(number) || number < 0) continue;
                endpoint = found(`${number}${literal[2]}`);
                if (endpoint) break;
              }
          }
        }
        if (!endpoint) return undefined;
        result.push(endpoint);
      }
      return result[0] && result[1] ? { from: result[0], to: result[1] } : undefined;
    });
    if (values) cache.set(source, values);
    return values;
  };
  const core = createTransitions<CSSWidthEndpoint>(["width"], {
    validate: (value) => validateOne(value),
    text: (value) => value.css,
    clone: copyWidthEndpoint,
    endpoints: readEndpoints,
    requiresModel: true,
    widthRetargetBoundary: true,
    retarget: (previous) => {
      if (previous.progress === null) return;
      // An interrupted curve's exact current model may contain coefficients
      // which were never authored. Reuse its native progress and verified
      // endpoint declarations as candidates; the new model's equality oracle
      // must still confirm the whole expression before it becomes a witness.
      const from = previous.state.from.css;
      const to = previous.state.to.css;
      const progress = previous.progress;
      retargetHints = [
        previous.state.from.css,
        previous.state.to.css,
        previous.state.start.css,
        `calc((${from} * ${1 - progress}) + (${to} * ${progress}))`,
        `calc(${from} + ((${to} - ${from}) * ${progress}))`,
      ];
    },
    unresolved: (node, animation) => {
      if (!(animation.effect instanceof KeyframeEffect))
        throw Error("transition: missing width model");
      unresolved.set(node, nativeWidthModel(true));
    },
    equal: (a, b) => {
      const cached = equalCache.get(a)?.get(b);
      if (cached !== undefined) return cached;
      const witness = widthWitnesses.get(a);
      if (!witness) throw Error("transition: missing verified width equality model");
      const equal = widthDeclarationOracle(
        document.documentElement,
        (matches) => matches(a.css, b.css),
        witness.interpolation,
      );
      const entries = equalCache.get(a) ?? new WeakMap<CSSWidthEndpoint, boolean>();
      entries.set(b, equal);
      equalCache.set(a, entries);
      return equal;
    },
    sameModel: (a, b) => {
      const cached = modelEqualCache.get(a)?.get(b);
      if (cached !== undefined) return cached;
      const witness = widthWitnesses.get(a);
      if (!witness) throw Error("transition: missing verified width model");
      // Unlike declaration equality, this compares the exact interpolated
      // shapes, including hidden percentage zeros and nonlinear math trees.
      const equal = widthOracle(
        document.documentElement,
        witness.model,
        (matches) => matches(witness.end, b.sampleCSS),
        witness.interpolation,
      );
      const entries = modelEqualCache.get(a) ?? new WeakMap<CSSWidthEndpoint, boolean>();
      entries.set(b, equal);
      modelEqualCache.set(a, entries);
      return equal;
    },
  });
  const clear = (node: HTMLElement) => {
    unresolved.delete(node);
    core.clear(node);
    carried = [];
    retargetHints = [];
  };
  const carry = (states: readonly CSSWidthTransitionState[]) => {
    carried = states.flatMap((state) => [state.from, state.to, state.start]);
  };
  const validate = (value: unknown): CSSWidthTransitionState[] => {
    const states = core.validate(value);
    carry(states);
    return states;
  };
  const validateEndpoint = (value: unknown): CSSWidthEndpoint => {
    const endpoint = validateOne(value);
    carried = [endpoint];
    return endpoint;
  };
  const change = (node: HTMLElement, run: () => void) => {
    const previousHints = changeHints;
    try {
      if (previousHints === undefined) changeHints = [...hints()];
      core.change(node, run);
    } finally {
      changeHints = previousHints;
      retargetHints = [];
    }
  };
  const restore = (
    node: HTMLElement,
    value: readonly CSSWidthTransitionState[],
    write: (declarations: Declarations) => void,
    finalDeclarations: Declarations,
  ) => {
    const states = validate(value);
    try {
      core.restore(node, states, write, finalDeclarations);
    } finally {
      retargetHints = [];
    }
  };
  const captureWidth = (node: HTMLElement): CSSWidthTransitionState[] | CSSWidthNativeModel => {
    unresolved.delete(node);
    const states = core.capture(node);
    if (states.length) carry(states);
    retargetHints = [];
    return unresolved.get(node) ?? states;
  };
  const readWidth = (node: HTMLElement): CSSWidthEndpoint | CSSWidthNativeModel | null => {
    const value = measure(
      node,
      (sample, write) => {
        const opposite = getComputedStyle(sample).width === "0px" ? "1px" : "0px";
        write(`transition:width 1000000ms linear;width:${opposite}`);
        getComputedStyle(sample).width;
        const animation = sample
          .getAnimations()
          .find(
            (a): a is CSSTransition =>
              a instanceof CSSTransition && a.transitionProperty === "width",
          );
        if (!animation) return null;
        if (!(animation.effect instanceof KeyframeEffect))
          throw Error("transition: missing inherited width model");
        // Chromium omits all width fields from getKeyframes() once a copied
        // effect has target=null. Read hints and prove the endpoint while this
        // native source still has its live measurement target; each accepted
        // witness retains only its detached native model afterwards.
        return readEndpoints(node, "width", animation.effect)?.from ?? nativeWidthModel(false);
      },
      "width",
    );
    if (!value) {
      carried = [];
      return null;
    }
    if (!("kind" in value)) {
      carried = [value];
    }
    return value;
  };
  return { ...core, clear, change, restore, validate, captureWidth, readWidth, validateEndpoint };
}
