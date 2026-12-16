import type {
  ContentNode,
  SemanticState,
  SemanticStyle,
} from "../../internal/browser/generated/protocol";
import {
  nativeDurationMs,
  nativePause,
  nativeReset,
  nativeResume,
  nativeStep,
  type TimerState,
} from "./native_gen.mjs";

export {
  mergeConfig,
  nativeIndex,
  nativeOpen,
  nativePositions,
  nativeStack,
} from "./native_gen.mjs";
export const parts = [
  "list",
  "listContent",
  "wrapper",
  "root",
  "title",
  "description",
  "actions",
  "icon",
  "section",
  "close",
  "progress",
];
export const noticeParts = parts.slice(2);
export const placements = ["top", "topLeft", "topRight", "bottom", "bottomLeft", "bottomRight"];
export function renderable(node: ContentNode | undefined): boolean {
  return (
    !!node &&
    node.kind !== "undefined" &&
    node.kind !== "null" &&
    !(node.kind === "bool" && node.boolean === false) &&
    !(node.kind === "text" && node.text === "")
  );
}
export function nonNullish(node: ContentNode | undefined): boolean {
  return !!node && node.kind !== "undefined" && node.kind !== "null";
}
export function mergeSemantic(holder: SemanticState, local: SemanticState): SemanticState {
  const classNames = Object.fromEntries(
    noticeParts.map((part) => [
      part,
      [holder.classNames[part], local.classNames[part]].filter(Boolean).join(" "),
    ]),
  );
  return {
    key: "notice",
    classNames,
    styles: noticeParts.map((part) =>
      mergeStyle(
        part,
        holder.styles.find((s) => s.part === part),
        local.styles.find((s) => s.part === part),
      ),
    ),
  };
}
export function mergeStyle(part: string, ...layers: (SemanticStyle | undefined)[]): SemanticStyle {
  const properties: Record<string, string> = {},
    order: string[] = [];
  for (const layer of layers)
    if (layer)
      for (const name of layer.order ?? Object.keys(layer.properties).sort()) {
        if (!Object.hasOwn(properties, name)) order.push(name);
        properties[name] = layer.properties[name] ?? "";
      }
  return { part, properties, order };
}
export const blankSemantic = (): SemanticState => ({ key: "notice", classNames: {}, styles: [] });

// 调度层只安排 RAF；累计、暂停、恢复、时长变更与到期判定来自同一锁定 AST。
export function createTimer(options: {
  signal: AbortSignal;
  update: (percent: number) => void;
  close: () => void;
  commit: (action: () => void) => void;
}) {
  let state: TimerState = { passed: 0, last: null, walking: false },
    durationMs = 0,
    frame = 0,
    generation = 0,
    percent = 0;
  const cancel = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    generation++;
  };
  const update = (value: number) => {
    percent = value;
    options.update(value);
  };
  const step = () => {
    frame = 0;
    if (options.signal.aborted || !state.walking) return;
    const token = generation;
    options.commit(() => {
      const next = nativeStep(state, Date.now(), durationMs, update, options.close);
      if (next && token === generation && state.walking && !options.signal.aborted)
        frame = requestAnimationFrame(step);
    });
  };
  const resume = () => {
    if (options.signal.aborted) return;
    nativeResume(state, Date.now(), durationMs, update);
    if (state.walking && !frame) step();
  };
  const pause = () => {
    nativePause(state, Date.now());
    cancel();
  };
  options.signal.addEventListener("abort", cancel, { once: true });
  return {
    set(duration: unknown, paused: boolean) {
      const next = nativeDurationMs(duration);
      if (next !== durationMs) {
        cancel();
        durationMs = next;
        nativeReset(state, durationMs);
        if (paused) pause();
        else resume();
      } else if (paused && state.walking) pause();
      else if (!paused && !state.walking && durationMs > 0) resume();
    },
    pause,
    resume,
    dispose: cancel,
    snapshot() {
      return {
        passed: state.passed,
        last: state.last,
        walking: state.walking,
        durationMs,
        percent,
      };
    },
    restore(raw: {
      passed: number;
      last: number | null;
      walking: boolean;
      durationMs: number;
      percent: number;
    }) {
      if (
        !Number.isFinite(raw.passed) ||
        raw.passed < 0 ||
        (raw.last !== null && !Number.isFinite(raw.last)) ||
        !Number.isFinite(raw.durationMs) ||
        raw.durationMs < 0 ||
        typeof raw.walking !== "boolean" ||
        !Number.isFinite(raw.percent)
      )
        throw Error("notification: invalid timer snapshot");
      cancel();
      state = { passed: raw.passed, last: raw.last, walking: raw.walking };
      durationMs = raw.durationMs;
      update(raw.percent);
      if (state.walking) frame = requestAnimationFrame(step);
    },
  };
}
