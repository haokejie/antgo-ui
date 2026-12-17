import type {
  ProgressConfig,
  ProgressParameters,
  SemanticState,
} from "../../internal/browser/generated/protocol";
import type { ComponentContext } from "../../internal/browser/runtime/lifecycle";
import { readNumberBinding } from "../../internal/browser/shared/binding";

export type ProgressParentFrame = {
  pending: boolean;
  parameters?: ProgressParameters;
  semantics?: SemanticState;
  baseClass?: string;
  format?: { node: Node; title?: string };
  key?: string;
};
type Parent = {
  percent: () => number;
  frame?: (parameters: ProgressParameters) => ProgressParentFrame;
};
type Entry = { parent?: Parent; update?: () => void };
const entries = new WeakMap<HTMLElement, Entry>();
function entry(root: HTMLElement): Entry {
  let value = entries.get(root);
  if (!value) {
    value = {};
    entries.set(root, value);
  }
  return value;
}
function release(root: HTMLElement, current: Entry): void {
  if (entries.get(root) === current && !current.parent && !current.update) entries.delete(root);
}

// A composite component exposes its current value through a getter. Progress
// keeps its existing renderer and models; this registration stores no percent.
export function registerProgressParent(root: HTMLElement, parent: Parent) {
  if (root.dataset.antgoComponent !== "progress" || typeof parent.percent !== "function")
    throw Error("progress: invalid parent capability");
  const current = entry(root);
  if (current.parent) throw Error("progress: duplicate parent");
  current.parent = parent;
  try {
    current.update?.();
  } catch (error) {
    delete current.parent;
    release(root, current);
    throw error;
  }
  return {
    sync() {
      if (entries.get(root) !== current || current.parent !== parent)
        throw Error("progress: disposed parent");
      current.update?.();
    },
    dispose() {
      if (entries.get(root) !== current || current.parent !== parent) return;
      delete current.parent;
      release(root, current);
      current.update?.();
    },
  };
}
export function readProgressParent(root: HTMLElement): number | undefined {
  const parent = entries.get(root)?.parent;
  if (!parent) return undefined;
  const value = parent.percent();
  if (typeof value !== "number" || !Number.isFinite(value))
    throw Error("progress: parent percent must be finite");
  return value;
}
export function readProgressParentFrame(
  root: HTMLElement,
  parameters: ProgressParameters,
): ProgressParentFrame | undefined {
  return entries.get(root)?.parent?.frame?.(parameters);
}
export function observeProgressParent(root: HTMLElement, update: () => void): () => void {
  const current = entry(root);
  if (current.update) throw Error("progress: duplicate parent observer");
  current.update = update;
  try {
    if (current.parent) update();
  } catch (error) {
    delete current.update;
    release(root, current);
    throw error;
  }
  return () => {
    if (entries.get(root) !== current || current.update !== update) return;
    delete current.update;
    release(root, current);
  };
}
export function readProgressParameters(
  root: HTMLElement,
  context: ComponentContext,
  config: ProgressConfig,
) {
  const parameters = { ...config.parameters };
  if (config.binding) parameters.percent = readNumberBinding(context.models, config.binding);
  const percent = readProgressParent(root);
  if (percent !== undefined) parameters.percent = percent;
  if (config.successBinding) {
    parameters.hasSuccess = true;
    parameters.successPercent = readNumberBinding(context.models, config.successBinding);
  }
  if (config.stepCountBinding || config.stepGapBinding) {
    if (parameters.type === "line" || parameters.stepsKind !== "object")
      throw Error("progress: bound steps require a segmented circle or dashboard");
    if (config.stepCountBinding)
      parameters.stepsCount = readNumberBinding(context.models, config.stepCountBinding);
    if (!Number.isSafeInteger(parameters.stepsCount) || parameters.stepsCount < 1)
      throw Error("progress: bound steps require a positive integer");
    if (config.stepGapBinding)
      parameters.stepsGap = readNumberBinding(context.models, config.stepGapBinding);
  }
  if (config.gapDegreeBinding)
    parameters.gapDegree = readNumberBinding(context.models, config.gapDegreeBinding);
  if (config.gapPlacementBinding) {
    const { value, codec } = context.models.source(config.gapPlacementBinding);
    if (
      codec.kind !== "string" ||
      codec.nullable ||
      typeof value !== "string" ||
      !["", "top", "bottom", "left", "right", "start", "end"].includes(value)
    )
      throw Error("progress: invalid gap placement binding");
    parameters.gapPlacement = value as ProgressParameters["gapPlacement"];
  }
  const parent = readProgressParentFrame(root, parameters);
  return { parameters: parent?.parameters ?? parameters, parent };
}
