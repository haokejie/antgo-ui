import type { ComputedValue } from "../../internal/browser/generated/protocol";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { isRecord } from "../../internal/browser/shared/schema";
import { nativePrepare, nativePrepareOpen } from "./native_gen.mjs";

export function prepare(input: {
  duration: ComputedValue;
  stack: boolean;
  threshold?: number;
  top?: ComputedValue;
  transitionName?: ComputedValue;
  prefixCls?: string;
  rtl?: boolean;
  direction?: string;
  pauseOnHover?: boolean;
}) {
  let stack: boolean | { threshold?: number } = false;
  if (input.stack) stack = input.threshold === undefined ? {} : { threshold: input.threshold };
  const holder = nativePrepare({
    ...(input.prefixCls === undefined ? {} : { prefixCls: input.prefixCls }),
    ...(input.direction === undefined ? {} : { direction: input.direction }),
    props: {
      duration: readComputed(input.duration),
      stack,
      ...(input.top === undefined ? {} : { top: readComputed(input.top) }),
      ...(input.transitionName === undefined
        ? {}
        : { transitionName: readComputed(input.transitionName) }),
      ...(input.rtl === undefined ? {} : { rtl: input.rtl }),
      ...(input.pauseOnHover === undefined ? {} : { pauseOnHover: input.pauseOnHover }),
    },
  });
  return {
    duration: computedValue(holder.duration),
    stack: holder.stackEnabled,
    threshold: holder.threshold,
    topStyle: holder.style,
    motion: holder.motion,
    className: holder.className,
    pauseOnHover: holder.pauseOnHover,
  };
}

export function prepareOpen(input: { config: ComputedValue; context?: ComputedValue }) {
  const config = readComputed(input.config),
    context = input.context === undefined ? {} : readComputed(input.context);
  if (!isRecord(config) || !isRecord(context)) throw Error("message: invalid open preparation");
  const result = nativePrepareOpen(config, context);
  return { config: computedValue(result.config), keyIndex: result.keyIndex };
}
