import type { SemanticStyle } from "../generated/protocol";

export type SliderParentValue = number | number[] | null | undefined;
export type SliderDragStart = {
  rawValues: number[];
  draggingIndex: number;
  draggingValue: number | undefined;
};
export type SliderDragChange = SliderDragStart & { deleteIndex: number };
export type SliderParent = {
  value: () => SliderParentValue;
  change?: (value: SliderParentValue) => void;
  complete?: (value: SliderParentValue) => void;
  dragStart?: (info: SliderDragStart) => void;
  dragChange?: (info: SliderDragChange) => void;
  active?: (index: number) => void;
  keyDelete?: (index: number) => void;
  rail?: () => SemanticStyle | undefined;
  handle?: (
    index: number,
    value: number,
  ) => { className?: string; style?: SemanticStyle } | undefined;
};
type Entry = { parent?: { value: SliderParent }; observer?: { update: () => void } };
const entries = new WeakMap<HTMLElement, Entry>();
function control(root: HTMLElement) {
  if (!(root instanceof HTMLElement) || !root.id || root.dataset.antgoComponent !== "slider")
    throw Error("slider: parent requires the actual Slider root");
}
function entry(root: HTMLElement) {
  control(root);
  const current = entries.get(root);
  if (current) return current;
  const fresh: Entry = {};
  entries.set(root, fresh);
  return fresh;
}
function release(root: HTMLElement, current: Entry) {
  if (entries.get(root) === current && !current.parent && !current.observer) entries.delete(root);
}
export function registerSliderParent(root: HTMLElement, parent: SliderParent) {
  if (
    typeof parent.value !== "function" ||
    Object.entries(parent).some(([, fn]) => fn !== undefined && typeof fn !== "function")
  )
    throw Error("slider: invalid parent capability");
  const current = entry(root);
  if (current.parent) throw Error("slider: duplicate parent");
  const registration = { value: parent };
  current.parent = registration;
  try {
    current.observer?.update();
  } catch (error) {
    if (current.parent === registration) delete current.parent;
    release(root, current);
    throw error;
  }
  return {
    sync() {
      if (entries.get(root) !== current || current.parent !== registration)
        throw Error("slider: disposed parent");
      control(root);
      current.observer?.update();
    },
    dispose() {
      if (entries.get(root) !== current || current.parent !== registration) return;
      delete current.parent;
      release(root, current);
    },
  };
}
export function observeSliderParent(root: HTMLElement, update: () => void) {
  if (typeof update !== "function") throw Error("slider: invalid parent observer");
  const current = entry(root);
  if (current.observer) throw Error("slider: duplicate parent observer");
  const registration = { update };
  current.observer = registration;
  try {
    if (current.parent) update();
  } catch (error) {
    if (current.observer === registration) delete current.observer;
    release(root, current);
    throw error;
  }
  return () => {
    if (entries.get(root) !== current || current.observer !== registration) return;
    delete current.observer;
    release(root, current);
  };
}
export function readSliderParent(root: HTMLElement): SliderParent | undefined {
  return entries.get(root)?.parent?.value;
}
export function readSliderParentValue(root: HTMLElement): { value: SliderParentValue } | undefined {
  const parent = readSliderParent(root);
  if (!parent) return;
  const value = parent.value();
  if (
    value !== null &&
    value !== undefined &&
    !(typeof value === "number" && Number.isFinite(value)) &&
    !(Array.isArray(value) && value.every((x) => typeof x === "number" && Number.isFinite(x)))
  )
    throw Error("slider: invalid parent value");
  return { value };
}
