import type { SemanticState } from "../../internal/browser/generated/protocol";
import { mergeStyle } from "../notification/logic";
import { mergeClassNames, nativePrepare } from "./native_gen.mjs";

export {
  blankSemantic,
  createTimer,
  mergeStyle,
  nonNullish,
  renderable,
} from "../notification/logic";
export {
  mergeConfig,
  nativeGetMessageIcon,
  nativeIndex,
  nativeOpen,
  nativePositions,
  nativePrepare,
  nativePrepareOpen,
  nativePurePanel,
  nativeStack,
  nativeTypeOpen,
} from "./native_gen.mjs";

export const parts = ["list", "listContent", "root", "wrapper", "icon", "title"];
export const noticeParts = parts.slice(2);

export function mergeSemantic(holder: SemanticState, local: SemanticState): SemanticState {
  return {
    key: "notice",
    classNames: mergeClassNames(undefined, holder.classNames, local.classNames),
    styles: noticeParts.map((part) =>
      mergeStyle(
        part,
        holder.styles.find((style) => style.part === part),
        local.styles.find((style) => style.part === part),
      ),
    ),
  };
}

export function nativeHolderDuration(duration: unknown): unknown {
  return nativePrepare({ props: { duration } }).duration;
}
