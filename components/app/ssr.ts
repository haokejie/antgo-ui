import type { ComputedValue } from "../../internal/browser/generated/protocol";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { isRecord } from "../../internal/browser/shared/schema";
import { nativePrepare } from "./native_gen.mjs";

export function prepare(input: { props: ComputedValue; context?: ComputedValue }): ComputedValue {
  const props = readComputed(input.props),
    context = input.context === undefined ? {} : readComputed(input.context);
  if (!isRecord(props) || !isRecord(context)) throw Error("app: invalid preparation input");
  return computedValue(nativePrepare(props, context));
}
