import type { JSONValue } from "../generated/protocol";
import { isRecord } from "./schema";

type Size = { width: number; height: number; offsetWidth: number; offsetHeight: number };
type State = { version: 1; size: Size; pending: true[] };
const sizeKeys = ["width", "height", "offsetWidth", "offsetHeight"] as const;
function readState(value: unknown): State {
  if (
    !isRecord(value) ||
    Reflect.ownKeys(value).length !== 3 ||
    value.version !== 1 ||
    !isRecord(value.size) ||
    Reflect.ownKeys(value.size).length !== sizeKeys.length ||
    !Array.isArray(value.pending) ||
    Array.from(value.pending).some((entry) => entry !== true)
  )
    throw Error("resize: invalid target resize snapshot");
  const rawSize = value.size;
  if (sizeKeys.some((key) => !Number.isSafeInteger(rawSize[key]) || (rawSize[key] as number) < -1))
    throw Error("resize: invalid target resize frontier");
  const size = rawSize as Size;
  if (sizeKeys.some((key) => size[key] === -1) && !sizeKeys.every((key) => size[key] === -1))
    throw Error("resize: inconsistent target resize frontier");
  return { version: 1, size: { ...size }, pending: value.pending as true[] };
}

// @rc-component/resize-observer 1.1.2 useResizeObserver: boundary floors and
// offset dimensions decide notification; Trigger then reads the live BCR in
// the deferred callback. Re-observing retains the same last-size frontier.
export function createTargetResize(root: HTMLElement, signal: AbortSignal, changed: () => void) {
  let size: Size = { width: -1, height: -1, offsetWidth: -1, offsetHeight: -1 };
  let observing = false;
  let disposed = false;
  const pending = new Set<object>();
  const defer = () => {
    const task = {};
    pending.add(task);
    void Promise.resolve().then(() => {
      if (!pending.delete(task) || disposed || signal.aborted) return;
      changed();
    });
  };
  const observer = new ResizeObserver(() => {
    if (disposed || !observing || signal.aborted) return;
    const rect = root.getBoundingClientRect();
    const next: Size = {
      width: Math.floor(rect.width),
      height: Math.floor(rect.height),
      offsetWidth: root.offsetWidth,
      offsetHeight: root.offsetHeight,
    };
    if (sizeKeys.every((key) => size[key] === next[key])) return;
    size = next;
    defer();
  });
  const sync = (enabled: boolean) => {
    if (disposed || enabled === observing) return;
    observing = enabled;
    if (enabled) observer.observe(root);
    else observer.unobserve(root);
  };
  const snapshot = (): JSONValue => ({
    version: 1,
    size: { ...size },
    pending: [...pending].map(() => true),
  });
  const restore = (value: unknown) => {
    const state = readState(value);
    if (disposed) return;
    pending.clear();
    size = state.size;
    state.pending.forEach(defer);
  };
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    observer.disconnect();
    observing = false;
    pending.clear();
    signal.removeEventListener("abort", dispose);
  };
  signal.addEventListener("abort", dispose, { once: true });
  if (signal.aborted) dispose();
  return {
    sync,
    snapshot,
    restore,
    checkpoint(): () => void {
      const state = snapshot();
      const enabled = observing;
      return () => {
        restore(state);
        sync(enabled);
      };
    },
    dispose,
  };
}
