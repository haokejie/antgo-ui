import type { ComputedValue } from "../../internal/browser/generated/protocol";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { isRecord } from "../../internal/browser/shared/schema";
import { type Context, nativePrepare } from "./native_gen.mjs";

export function prepare(input: {
  props: ComputedValue;
  context?: ComputedValue;
  fileList?: ComputedValue;
  dragState?: string;
}): ComputedValue {
  const props = readComputed(input.props),
    rawContext = input.context === undefined ? {} : readComputed(input.context);
  if (!isRecord(props) || !isRecord(rawContext)) throw Error("upload: invalid SSR preparation");
  const context: Context = { ...rawContext };
  if (input.fileList !== undefined) {
    const files = readComputed(input.fileList);
    if (!Array.isArray(files)) throw Error("upload: fileList requires an array");
    context.fileList = files;
  }
  if (input.dragState !== undefined) context.dragState = input.dragState;
  const plan = nativePrepare(props, context);
  return computedValue(plan);
}
