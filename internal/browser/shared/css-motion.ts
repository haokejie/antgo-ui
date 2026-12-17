import type { JSONValue } from "../generated/protocol";
import {
  type AnimationTimeState,
  animationTimeValue,
  captureAnimationTime,
  restoreAnimationTime,
} from "./animation-clock";
import { isRecord } from "./schema";

type Phase = "none" | "appear" | "enter" | "leave";
type Step = "none" | "prepare" | "start" | "active" | "activated";
type Effect = { kind: "animation" | "transition"; name: string; index: number };
type SavedEffect = Effect & AnimationTimeState;
type State = {
  version: 1;
  name: string;
  lastVisible: boolean;
  rendered: boolean;
  phase: Phase;
  step: Step;
  frames: number;
  prepared: boolean;
};
type Saved = State & { effects: SavedEffect[] };

export type PopupMotionOptions = {
  signal: AbortSignal;
  name: () => string;
  enabled: () => boolean;
  // 无 DOM ref 的内容仍由挂载中的调用方推进队列，不能伪造动画目标。
  present?: (() => boolean) | undefined;
  prepare?: (() => void) | undefined;
  appear?: (() => boolean) | undefined;
  start?: ((phase: Exclude<Phase, "none">) => void) | undefined;
  active?: ((phase: Exclude<Phase, "none">) => void) | undefined;
  end?: ((event: Event) => boolean) | undefined;
  commit: (action: () => void) => void;
};

const phases: Phase[] = ["none", "appear", "enter", "leave"];
const steps: Step[] = ["none", "prepare", "start", "active", "activated"];
const stateKeys = [
  "version",
  "name",
  "lastVisible",
  "rendered",
  "phase",
  "step",
  "frames",
  "prepared",
  "effects",
];
const effectKeys = [
  "kind",
  "name",
  "index",
  "time",
  "clock",
  "startedAt",
  "rate",
  "paused",
  "finished",
  "pending",
];
function shape(value: Record<string, unknown>, keys: string[]): boolean {
  const own = Reflect.ownKeys(value);
  return (
    own.length === keys.length && own.every((key) => typeof key === "string" && keys.includes(key))
  );
}
function active(step: Step): boolean {
  return step === "active" || step === "activated";
}
function readSnapshot(value: unknown): Saved {
  if (
    !isRecord(value) ||
    !shape(value, stateKeys) ||
    value.version !== 1 ||
    typeof value.name !== "string" ||
    typeof value.lastVisible !== "boolean" ||
    typeof value.rendered !== "boolean" ||
    !phases.includes(value.phase as Phase) ||
    !steps.includes(value.step as Step) ||
    !Number.isInteger(value.frames) ||
    (value.frames as number) < 0 ||
    (value.frames as number) > 2 ||
    typeof value.prepared !== "boolean" ||
    !Array.isArray(value.effects)
  )
    throw Error("motion: invalid popup motion snapshot");
  const phase = value.phase as Phase;
  const step = value.step as Step;
  if (
    (value.lastVisible && !value.rendered) ||
    ((phase === "none" || phase === "leave") && value.prepared) ||
    (phase === "none" && (step !== "none" || value.frames !== 0)) ||
    (phase !== "none" &&
      (!value.rendered ||
        step === "none" ||
        (phase === "leave" ? value.lastVisible || step === "prepare" : !value.lastVisible) ||
        (step === "activated" ? value.frames !== 0 : value.frames === 0) ||
        (phase !== "leave" && step !== "prepare" && !value.prepared)))
  )
    throw Error("motion: inconsistent popup motion snapshot");
  const identities = new Set<string>();
  const effects = Array.from(value.effects, (effect): SavedEffect => {
    if (
      !isRecord(effect) ||
      !shape(effect, effectKeys) ||
      (effect.kind !== "animation" && effect.kind !== "transition") ||
      typeof effect.name !== "string" ||
      !effect.name ||
      !Number.isSafeInteger(effect.index) ||
      (effect.index as number) < 0
    )
      throw Error("motion: invalid popup animation snapshot");
    const identity = JSON.stringify([effect.kind, effect.name, effect.index]);
    if (identities.has(identity)) throw Error("motion: duplicate popup animation snapshot");
    identities.add(identity);
    return {
      kind: effect.kind,
      name: effect.name,
      index: effect.index as number,
      ...animationTimeValue(effect),
    };
  });
  return {
    version: 1,
    name: value.name,
    lastVisible: value.lastVisible,
    rendered: value.rendered,
    phase,
    step,
    frames: value.frames as number,
    prepared: value.prepared,
    effects,
  };
}

// CSSMotion/useStatus/useStepQueue/useNextFrame from @rc-component/motion
// 1.4.0: prepare, start and active each advance after two native RAFs. Leave
// has no prepare callback; its prepare is skipped synchronously. Only a real
// end event on the popup itself can finish an active status, without a deadline.
function stableState(name: string, visible: boolean): State {
  return {
    version: 1,
    name,
    lastVisible: visible,
    rendered: visible,
    phase: "none",
    step: "none",
    frames: 0,
    prepared: false,
  };
}
export function createPopupMotion(options: PopupMotionOptions) {
  let state: State = stableState("", false);
  let node: Element | undefined;
  let frame = 0;
  let generation = 0;
  let disposed = false;
  let restored: SavedEffect[] | undefined;
  let pausedOwner: AbortController | undefined;
  const cancelFrame = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    generation++;
  };
  const liveEffects = (): (Effect & { animation: Animation })[] => {
    if (!node?.isConnected) return [];
    if (
      typeof node.getAnimations !== "function" ||
      typeof CSSAnimation === "undefined" ||
      typeof CSSTransition === "undefined"
    )
      throw Error("motion: popup animation snapshot API unavailable");
    const counts = new Map<string, number>();
    const effects: (Effect & { animation: Animation })[] = [];
    for (const animation of node.getAnimations()) {
      if (!(animation.effect instanceof KeyframeEffect) || animation.effect.target !== node)
        continue;
      let kind: Effect["kind"], name: string;
      if (animation instanceof CSSAnimation) {
        kind = "animation";
        name = animation.animationName;
      } else if (animation instanceof CSSTransition) {
        kind = "transition";
        name = animation.transitionProperty;
      } else continue;
      const key = JSON.stringify([kind, name]);
      const index = counts.get(key) ?? 0;
      counts.set(key, index + 1);
      effects.push({ kind, name, index, animation });
    }
    return effects;
  };
  const snapshot = (): JSONValue => {
    const effects =
      restored ??
      liveEffects().map(({ animation, ...identity }) => ({
        ...identity,
        ...captureAnimationTime(animation),
      }));
    return { ...state, effects } as unknown as JSONValue;
  };
  const finish = () => {
    cancelFrame();
    state.phase = "none";
    state.step = "none";
    state.frames = 0;
    state.prepared = false;
    restored = undefined;
  };
  const connected = () => {
    if (node) return node.isConnected;
    if (!options.present) return false;
    const current = options.present();
    if (typeof current !== "boolean") throw Error("motion: invalid owner presence");
    return current;
  };
  const schedule = () => {
    if (disposed || frame || !state.frames || !connected()) return;
    const current = generation;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (disposed || current !== generation) return;
      options.commit(() => {
        if (disposed || current !== generation) return;
        state.frames--;
        if (state.frames !== 0) return;
        if (state.step === "prepare") {
          state.step = "start";
          state.frames = 2;
          if (state.phase !== "none") options.start?.(state.phase);
        } else if (state.step === "start") {
          state.step = "active";
          state.frames = 2;
          if (state.phase !== "none") options.active?.(state.phase);
        } else if (state.step === "active") state.step = "activated";
      });
      schedule();
    });
  };
  const onEnd = (event: Event) => {
    if (disposed || event.target !== node || state.phase === "none" || !active(state.step)) return;
    const current = generation;
    options.commit(() => {
      if (
        !disposed &&
        current === generation &&
        event.target === node &&
        active(state.step) &&
        options.end?.(event) !== false
      )
        finish();
    });
  };
  const unbind = () => {
    cancelFrame();
    pausedOwner?.abort();
    pausedOwner = undefined;
    node?.removeEventListener("animationend", onEnd);
    node?.removeEventListener("transitionend", onEnd);
    node = undefined;
  };
  const bind = (next: Element | undefined) => {
    if (disposed || node === next) return;
    unbind();
    node = next;
    node?.addEventListener("animationend", onEnd);
    node?.addEventListener("transitionend", onEnd);
  };
  const afterPaint = () => {
    if (disposed || !connected()) return;
    if (state.step === "prepare" && !state.prepared) {
      state.prepared = true;
      options.prepare?.();
    }
    if (restored) {
      const effects = liveEffects();
      for (const saved of restored) {
        const live = effects.find(
          (effect) =>
            effect.kind === saved.kind &&
            effect.name === saved.name &&
            effect.index === saved.index,
        );
        // New placement/props own the actual CSS effect. An old animationName
        // never transfers its clock to a different animation on the new popup.
        if (live) {
          if (saved.paused) pausedOwner ??= new AbortController();
          restoreAnimationTime(live.animation, saved, pausedOwner?.signal);
        }
      }
      restored = undefined;
    }
    schedule();
  };
  const restore = (value: unknown, keepClosed = true) => {
    const saved = readSnapshot(value);
    if (disposed) return;
    cancelFrame();
    if (!keepClosed && !saved.lastVisible) {
      state = stableState(options.name(), false);
      restored = undefined;
      return;
    }
    const { effects, ...next } = saved;
    state = { ...next, name: options.name() };
    restored = effects;
  };
  const dispose = () => {
    if (disposed) return;
    unbind();
    restored = undefined;
    disposed = true;
    options.signal.removeEventListener("abort", dispose);
  };
  options.signal.addEventListener("abort", dispose, { once: true });
  if (options.signal.aborted) dispose();
  return {
    seed(visible: boolean): void {
      if (disposed) return;
      if (state.phase !== "none") throw Error("motion: cannot seed an active phase");
      cancelFrame();
      restored = undefined;
      state = stableState(options.name(), visible);
    },
    sync(visible: boolean): void {
      if (disposed) return;
      state.name = options.name();
      if (visible === state.lastVisible) return;
      cancelFrame();
      restored = undefined;
      state.prepared = false;
      const rendered = state.rendered;
      state.lastVisible = visible;
      if (visible) state.rendered = true;
      // useStatus chooses a status on visible changes. A context motion change
      // alone does not cancel a running phase or invent an end event.
      if (!state.name || !options.enabled()) {
        state.phase = "none";
        state.step = "none";
        state.frames = 0;
        return;
      }
      if (!visible) state.phase = "leave";
      else state.phase = (options.appear?.() ?? !rendered) ? "appear" : "enter";
      state.step = visible && options.prepare ? "prepare" : "start";
      if (visible && !options.prepare) state.prepared = true;
      state.frames = 2;
      if (state.step === "start") options.start?.(state.phase);
    },
    // 调用方在其现有事务中结束活动阶段，组件自行管理原生 deadline。
    finish(): void {
      if (!disposed && state.phase !== "none" && active(state.step)) finish();
    },
    bind(next: Element | undefined): void {
      bind(next);
    },
    displayed: (): boolean => !disposed && (state.lastVisible || state.phase !== "none"),
    leaving: (): boolean => !disposed && state.phase === "leave",
    classes(): string[] {
      if (disposed || state.phase === "none" || !state.name) return [];
      const phase = `${state.name}-${state.phase}`;
      const suffix = active(state.step) ? "active" : state.step;
      return [phase, `${phase}-${suffix}`, state.name];
    },
    afterPaint,
    snapshot,
    restore,
    checkpoint(): () => void {
      const saved = snapshot();
      const original = node;
      // The caller restores its original DOM and classes before this callback.
      // Local rollback can then recover the same native effects and RAF step.
      return () => {
        if (disposed) return;
        bind(original);
        restore(saved);
        afterPaint();
      };
    },
    dispose,
  };
}
