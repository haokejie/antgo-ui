import type { ComputedValue } from "../../internal/browser/generated/protocol";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { isRecord } from "../../internal/browser/shared/schema";
import { nativePrepare } from "./method-native_gen.mjs";

export function prepare(input: { config: ComputedValue; context?: ComputedValue }) {
  const config = readComputed(input.config),
    context = input.context === undefined ? {} : readComputed(input.context);
  if (!isRecord(config) || !isRecord(context)) throw Error("modal method: invalid preparation");
  const plan = nativePrepare(config, context);
  const { element: _element, ...content } = plan.content;
  return {
    modal: computedValue(plan.modal),
    content: computedValue(content),
    buttons: computedValue(plan.buttons),
  };
}
