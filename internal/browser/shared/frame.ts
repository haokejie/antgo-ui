// Run position updates before their visual subscribers in the same frame.
// Relative inputs (wheel deltas, pinch increments) must accumulate first.
type Job = () => void;
const inputs = new Set<Job>();
const effects = new Set<Job>();
let handle: number | undefined;
let running = false;

function tick() {
  handle = undefined;
  running = true;
  try {
    for (const queue of [inputs, effects]) {
      for (const job of [...queue]) {
        if (!queue.delete(job)) continue;
        try {
          job();
        } catch (error) {
          reportError(error);
        }
      }
    }
  } finally {
    running = false;
    if (inputs.size || effects.size) handle = requestAnimationFrame(tick);
  }
}

// Each owner holds one pending absolute value. Flush before completing a
// gesture and cancel on disposal, even if another job is currently draining.
export function latestFrame<T>(
  apply: (value: T) => void,
  signal?: AbortSignal,
  phase: "input" | "effect" = "input",
) {
  const queue = phase === "input" ? inputs : effects;
  let pending: { value: T } | undefined;
  function cancel() {
    queue.delete(flush);
    pending = undefined;
    if (!inputs.size && !effects.size && handle !== undefined) {
      cancelAnimationFrame(handle);
      handle = undefined;
    }
  }
  function flush() {
    const current = pending;
    cancel();
    if (current && !signal?.aborted) apply(current.value);
  }
  signal?.addEventListener("abort", cancel, { once: true });
  return {
    schedule(value: T) {
      if (signal?.aborted) return;
      pending = { value };
      queue.add(flush);
      if (!running) handle ??= requestAnimationFrame(tick);
    },
    cancel,
    flush,
  };
}
