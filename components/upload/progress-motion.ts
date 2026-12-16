import type { JSONValue } from "../../internal/browser/generated/protocol";
import {
  createPopupMotion,
  type PopupMotionOptions,
} from "../../internal/browser/shared/css-motion";
import { isRecord } from "../../internal/browser/shared/schema";

const duration = 2000;
type Saved = {
  version: 1;
  core: JSONValue;
  deadline: { remaining: number; capturedAt: number } | null;
};
function active(value: unknown): boolean {
  return (
    isRecord(value) &&
    value.phase !== "none" &&
    (value.step === "active" || value.step === "activated")
  );
}
function read(raw: unknown): Saved {
  if (
    !isRecord(raw) ||
    Reflect.ownKeys(raw).length !== 3 ||
    Object.keys(raw).sort().join() !== "core,deadline,version" ||
    raw.version !== 1 ||
    !isRecord(raw.core)
  )
    throw Error("upload: invalid progress motion snapshot");
  if (raw.deadline !== null) {
    const deadline = raw.deadline;
    if (
      !isRecord(deadline) ||
      Reflect.ownKeys(deadline).length !== 2 ||
      Object.keys(deadline).sort().join() !== "capturedAt,remaining" ||
      typeof deadline.remaining !== "number" ||
      !Number.isFinite(deadline.remaining) ||
      deadline.remaining < 0 ||
      deadline.remaining > duration ||
      typeof deadline.capturedAt !== "number" ||
      !Number.isFinite(deadline.capturedAt) ||
      !active(raw.core)
    )
      throw Error("upload: invalid progress motion deadline");
  }
  return raw as Saved;
}

// Upload's CSSMotion sets motionDeadline=2000. Its phase queue and native end
// events still belong to the shared motion; only this deadline is adapted here.
export function createProgressMotion(options: PopupMotionOptions) {
  let node: Element | undefined,
    timer: ReturnType<typeof setTimeout> | undefined,
    deadlineAt: number | undefined,
    generation = 0,
    disposed = false;
  const cancelDeadline = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    deadlineAt = undefined;
    generation++;
  };
  const connected = () => {
    if (node) return node.isConnected;
    if (!options.present) return false;
    const present = options.present();
    if (typeof present !== "boolean") throw Error("upload: invalid progress owner presence");
    return present;
  };
  const scheduleDeadline = () => {
    if (
      disposed ||
      options.signal.aborted ||
      timer !== undefined ||
      deadlineAt === undefined ||
      !connected() ||
      !active(core.snapshot())
    )
      return;
    const current = generation;
    timer = setTimeout(
      () => {
        timer = undefined;
        deadlineAt = undefined;
        options.commit(() => {
          if (!disposed && !options.signal.aborted && current === generation) core.finish();
        });
      },
      Math.max(deadlineAt - Date.now(), 0),
    );
  };
  const core = createPopupMotion({
    ...options,
    start(phase) {
      cancelDeadline();
      options.start?.(phase);
    },
    active(phase) {
      options.active?.(phase);
      cancelDeadline();
      deadlineAt = Date.now() + duration;
      scheduleDeadline();
    },
    end(event) {
      if (options.end?.(event) === false) return false;
      cancelDeadline();
      return true;
    },
  });
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    cancelDeadline();
    core.dispose();
    node = undefined;
    options.signal.removeEventListener("abort", dispose);
  };
  options.signal.addEventListener("abort", dispose, { once: true });
  if (options.signal.aborted) dispose();
  return {
    seed(visible: boolean) {
      core.seed(visible);
      cancelDeadline();
    },
    sync(visible: boolean) {
      core.sync(visible);
      if (!active(core.snapshot())) cancelDeadline();
    },
    bind(next: Element | undefined) {
      node = next;
      core.bind(next);
      scheduleDeadline();
    },
    classes: core.classes,
    displayed: core.displayed,
    leaving: core.leaving,
    afterPaint() {
      core.afterPaint();
      scheduleDeadline();
    },
    snapshot: (): JSONValue => ({
      version: 1,
      core: core.snapshot(),
      deadline:
        deadlineAt === undefined
          ? null
          : {
              remaining: Math.min(duration, Math.max(deadlineAt - Date.now(), 0)),
              capturedAt: Date.now(),
            },
    }),
    restore(raw: unknown) {
      const saved = read(raw);
      core.restore(saved.core);
      if (disposed) return;
      cancelDeadline();
      if (saved.deadline) {
        const now = Date.now(),
          elapsed = Math.max(now - saved.deadline.capturedAt, 0);
        deadlineAt = now + Math.max(saved.deadline.remaining - elapsed, 0);
      }
      scheduleDeadline();
    },
    dispose,
  };
}
