import type { JSONValue } from "../generated/protocol";
import { createPopupMotion } from "./css-motion";
import { type CSSTransitionState, createCSSTransitions } from "./css-transitions";
import { isRecord } from "./schema";

type Phase = "appear" | "enter" | "leave";
type Deadline = { phase: Phase; remaining: number; capturedAt: number };
type Saved = {
  version: 1;
  core: JSONValue;
  height: number | null;
  opacity: number | null;
  deadline: Deadline | null;
  transitions: CSSTransitionState[];
};
type Options = {
  signal: AbortSignal;
  name: () => string;
  enabled: () => boolean;
  appear?: boolean;
  deadline?: number;
  commit: (action: () => void) => void;
  write: (declarations: Record<string, string> | null) => void;
};
const transitions = createCSSTransitions(["height", "opacity"]);
function read(raw: unknown, maximum = 500): Saved {
  if (
    !isRecord(raw) ||
    Object.keys(raw).sort().join() !== "core,deadline,height,opacity,transitions,version" ||
    raw.version !== 1 ||
    !isRecord(raw.core) ||
    !(
      raw.height === null ||
      (typeof raw.height === "number" && Number.isFinite(raw.height) && raw.height >= 0)
    ) ||
    !(raw.opacity === null || raw.opacity === 0 || raw.opacity === 1)
  )
    throw Error("motion: invalid height snapshot");
  let deadline: Deadline | null = null;
  if (raw.deadline !== null) {
    const value = raw.deadline;
    if (
      !isRecord(value) ||
      Object.keys(value).sort().join() !== "capturedAt,phase,remaining" ||
      !["appear", "enter", "leave"].includes(String(value.phase)) ||
      typeof value.remaining !== "number" ||
      !Number.isFinite(value.remaining) ||
      value.remaining < 0 ||
      value.remaining > maximum ||
      typeof value.capturedAt !== "number" ||
      !Number.isFinite(value.capturedAt)
    )
      throw Error("motion: invalid height deadline snapshot");
    deadline = value as Deadline;
  }
  return {
    version: 1,
    core: raw.core as JSONValue,
    height: raw.height,
    opacity: raw.opacity,
    deadline,
    transitions: transitions.validate(raw.transitions),
  };
}
// Height callbacks use the shared CSSMotion queue. The default deadline is 500ms;
// composite components can pass their fixed upstream deadline.
export function createHeightMotion(options: Options) {
  const maximum = options.deadline ?? 500;
  if (!Number.isFinite(maximum) || maximum < 0) throw Error("motion: invalid height deadline");
  let node: HTMLElement | undefined,
    initialized = false,
    height: number | null = null,
    opacity: number | null = null;
  let pendingTransitions: CSSTransitionState[] | undefined,
    changing = 0,
    restoring = false;
  let timer: ReturnType<typeof setTimeout> | undefined,
    deadline: { phase: Phase; at: number } | null = null;
  const cancelDeadline = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    deadline = null;
  };
  const scheduleDeadline = () => {
    if (!deadline || timer !== undefined || options.signal.aborted || !node?.isConnected) return;
    timer = setTimeout(
      () => {
        // The native timeout has been consumed even if the ensuing presentation transaction fails.
        timer = undefined;
        deadline = null;
        options.commit(() => {
          core.finish();
          if (!core.classes().length) {
            height = null;
            opacity = null;
          }
        });
      },
      Math.max(deadline.at - Date.now(), 0),
    );
  };
  const core = createPopupMotion({
    ...options,
    appear: () => options.appear ?? false,
    start(phase: Phase) {
      cancelDeadline();
      height = phase === "leave" ? (node?.offsetHeight ?? 0) : 0;
      opacity = phase === "leave" ? null : 0;
    },
    active(phase: Phase) {
      height = phase === "leave" ? 0 : (node?.scrollHeight ?? 0);
      opacity = phase === "leave" ? 0 : node ? 1 : 0;
      deadline = { phase, at: Date.now() + maximum };
      scheduleDeadline();
    },
    end(event: Event) {
      if (!(event instanceof TransitionEvent) || event.propertyName !== "height") return false;
      cancelDeadline();
      height = null;
      opacity = null;
      return true;
    },
  });
  options.signal.addEventListener("abort", cancelDeadline, { once: true });
  const restore = (raw: unknown, exact = true) => {
    const saved = read(raw, maximum);
    cancelDeadline();
    initialized = true;
    height = saved.height;
    opacity = saved.opacity;
    core.restore(saved.core);
    pendingTransitions = exact ? saved.transitions : undefined;
    if (saved.deadline)
      deadline = {
        phase: saved.deadline.phase,
        at:
          Date.now() +
          Math.max(saved.deadline.remaining - (Date.now() - saved.deadline.capturedAt), 0),
      };
  };
  const snapshot = (): JSONValue => ({
    version: 1,
    core: core.snapshot(),
    height,
    opacity,
    deadline: deadline
      ? {
          phase: deadline.phase,
          remaining: Math.min(maximum, Math.max(deadline.at - Date.now(), 0)),
          capturedAt: Date.now(),
        }
      : null,
    transitions: (node
      ? transitions.capture(node, core.classes().length > 0)
      : []) as unknown as JSONValue[],
  });
  return {
    sync(visible: boolean) {
      if (!initialized) {
        initialized = true;
        if (options.appear === true) core.sync(visible);
        else core.seed(visible);
      } else core.sync(visible);
      if (!core.classes().length) {
        cancelDeadline();
        height = null;
        opacity = null;
      }
    },
    bind(next: HTMLElement) {
      node = next;
      core.bind(next);
    },
    displayed: core.displayed,
    leaving: core.leaving,
    classes: core.classes,
    style: () => ({ height, opacity }),
    afterPaint() {
      if (pendingTransitions && node) {
        const states = pendingTransitions;
        pendingTransitions = undefined;
        if (states.length) {
          restoring = true;
          try {
            transitions.restore(node, states, options.write, {
              ...(height === null ? {} : { height: `${height}px` }),
              ...(opacity === null ? {} : { opacity: String(opacity) }),
            });
          } finally {
            options.write(null);
            restoring = false;
          }
        }
      }
      core.afterPaint();
      scheduleDeadline();
    },
    change(run: () => void) {
      if (!node?.isConnected || restoring || changing) {
        run();
        return;
      }
      changing++;
      try {
        transitions.change(node, run);
      } finally {
        changing--;
      }
    },
    snapshot,
    restore,
    checkpoint() {
      const saved = read(snapshot(), maximum),
        original = node,
        undo = core.checkpoint();
      return () => {
        cancelDeadline();
        initialized = true;
        node = original;
        height = saved.height;
        opacity = saved.opacity;
        undo();
        if (node && saved.transitions.length) {
          restoring = true;
          try {
            transitions.restore(node, saved.transitions, options.write, {
              ...(height === null ? {} : { height: `${height}px` }),
              ...(opacity === null ? {} : { opacity: String(opacity) }),
            });
          } finally {
            options.write(null);
            restoring = false;
          }
        }
        if (saved.deadline)
          deadline = {
            phase: saved.deadline.phase,
            at:
              Date.now() +
              Math.max(saved.deadline.remaining - (Date.now() - saved.deadline.capturedAt), 0),
          };
        scheduleDeadline();
      };
    },
    dispose() {
      cancelDeadline();
      if (node) transitions.clear(node);
      core.dispose();
      node = undefined;
      options.signal.removeEventListener("abort", cancelDeadline);
    },
  };
}
