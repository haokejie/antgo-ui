import type { JSONValue } from "../../internal/browser/generated/protocol";
import { createPopupMotion } from "../../internal/browser/shared/css-motion";
import { isRecord } from "../../internal/browser/shared/schema";

type Deadline = { phase: "appear" | "enter" | "leave"; remaining: number; capturedAt: number };
type Options = {
  signal: AbortSignal;
  name: () => string;
  enabled: () => boolean;
  commit: (action: () => void) => void;
};
// Drawer给同一个CSSMotion队列提供固定源码的500ms deadline。
export function createDrawerMotion(options: Options) {
  let timer: ReturnType<typeof setTimeout> | undefined,
    deadline: { phase: Deadline["phase"]; at: number } | undefined;
  const clear = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    deadline = undefined;
  };
  const schedule = () => {
    if (timer !== undefined || !deadline || options.signal.aborted) return;
    timer = setTimeout(
      () => {
        timer = undefined;
        deadline = undefined;
        options.commit(() => core.finish());
      },
      Math.max(0, deadline.at - Date.now()),
    );
  };
  const core = createPopupMotion({
    ...options,
    start: clear,
    active(phase) {
      clear();
      deadline = { phase, at: Date.now() + 500 };
      schedule();
    },
    end() {
      clear();
      return true;
    },
  });
  options.signal.addEventListener("abort", clear, { once: true });
  const snapshot = (): JSONValue => ({
    version: 1,
    core: core.snapshot(),
    deadline: deadline
      ? {
          phase: deadline.phase,
          remaining: Math.max(0, deadline.at - Date.now()),
          capturedAt: Date.now(),
        }
      : null,
  });
  const restore = (raw: unknown) => {
    if (
      !isRecord(raw) ||
      Object.keys(raw).sort().join() !== "core,deadline,version" ||
      raw.version !== 1
    )
      throw Error("drawer: invalid motion snapshot");
    let next: Deadline | undefined;
    if (raw.deadline !== null) {
      const value = raw.deadline;
      if (
        !isRecord(value) ||
        Object.keys(value).sort().join() !== "capturedAt,phase,remaining" ||
        !["appear", "enter", "leave"].includes(String(value.phase)) ||
        typeof value.remaining !== "number" ||
        !Number.isFinite(value.remaining) ||
        value.remaining < 0 ||
        value.remaining > 500 ||
        typeof value.capturedAt !== "number" ||
        !Number.isFinite(value.capturedAt)
      )
        throw Error("drawer: invalid motion deadline");
      next = {
        phase: value.phase as Deadline["phase"],
        remaining: value.remaining,
        capturedAt: value.capturedAt,
      };
    }
    if (
      next &&
      (!isRecord(raw.core) ||
        raw.core.phase !== next.phase ||
        (raw.core.step !== "active" && raw.core.step !== "activated"))
    )
      throw Error("drawer: inconsistent motion deadline");
    clear();
    core.restore(raw.core);
    if (next)
      deadline = {
        phase: next.phase,
        at: Date.now() + Math.max(0, next.remaining - (Date.now() - next.capturedAt)),
      };
  };
  return {
    sync(visible: boolean) {
      core.sync(visible);
      if (!core.classes().length) clear();
    },
    bind: core.bind,
    classes: core.classes,
    displayed: core.displayed,
    leaving: core.leaving,
    afterPaint() {
      core.afterPaint();
      schedule();
    },
    snapshot,
    restore,
    checkpoint() {
      const saved = snapshot();
      return () => restore(saved);
    },
    dispose() {
      clear();
      core.dispose();
    },
  };
}
