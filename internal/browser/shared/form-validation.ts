import type { FormTriggers } from "../generated/protocol";

export type ValidationTrigger = "change" | "blur";
export function triggers(value: FormTriggers): ValidationTrigger[] {
  const seen = new Set<string>();
  for (const event of value.events) {
    if ((event !== "change" && event !== "blur") || seen.has(event))
      throw new Error("form: invalid or duplicate validate trigger");
    seen.add(event);
  }
  return value.events as ValidationTrigger[];
}
export function debounce(milliseconds: number, signal: AbortSignal): Promise<void> {
  if (!milliseconds)
    return signal.aborted
      ? Promise.reject(new DOMException("Obsolete validation", "AbortError"))
      : Promise.resolve();
  return new Promise((resolve, reject) => {
    const cancel = () => {
      clearTimeout(timer);
      reject(new DOMException("Obsolete validation", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve();
    }, milliseconds);
    signal.addEventListener("abort", cancel, { once: true });
    if (signal.aborted) cancel();
  });
}
export function firstFailure<T extends { messages: string[] }>(
  promises: Promise<T>[],
): Promise<T[]> {
  if (!promises.length) return Promise.resolve([]);
  return new Promise((resolve, reject) => {
    let completed = 0;
    for (const promise of promises)
      promise.then((result) => {
        if (result.messages.length) resolve([result]);
        if (++completed === promises.length) resolve([]);
      }, reject);
  });
}
