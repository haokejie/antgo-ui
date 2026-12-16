import type { ComputedValue } from "../../internal/browser/generated/protocol";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { nativeHolderDuration, nativeStack } from "./native_gen.mjs";

export function prepare(input: { duration: ComputedValue; stack: boolean; threshold?: number }) {
  const [enabled, stack] = nativeStack(
    input.stack ? (input.threshold === undefined ? {} : { threshold: input.threshold }) : false,
  );
  return {
    duration: computedValue(nativeHolderDuration(readComputed(input.duration))),
    stack: enabled,
    threshold: stack.threshold,
  };
}
