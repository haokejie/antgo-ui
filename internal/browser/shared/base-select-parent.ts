import type { InstanceSnapshot } from "../runtime/lifecycle";

export type BaseSelectValue = string | number | null | undefined;
export type BaseSelectDisplayValue = {
  value: BaseSelectValue;
  key?: unknown;
  label?: unknown;
  title?: unknown;
  disabled?: unknown;
  valueCells?: readonly unknown[];
  [name: string]: unknown;
};
export type BaseSelectFrame = {
  displayValues: readonly BaseSelectDisplayValue[];
  searchValue: string;
  showSearch?: boolean | undefined;
  emptyOptions: boolean;
  notFoundContent?: unknown;
  autoClearSearchValue: boolean;
  // Undefined leaves the uncontrolled open state with the real BaseSelect.
  open?: boolean | undefined;
  popupStyle?: Record<string, string> | undefined;
};
export type BaseSelectCurrent = { open: boolean; lockOptions: boolean };
export type BaseSelectParent = {
  prefix: string;
  omitted?: (values: readonly BaseSelectDisplayValue[]) => void;
  frame: () => BaseSelectFrame;
  checkpoint: () => () => void;
  displayChange: (info: { type: "remove" | "clear"; values: BaseSelectDisplayValue[] }) => void;
  search: (value: string, source: "typing" | "effect" | "blur" | "submit") => void;
  openChange: (open: boolean) => void;
  optionKeyDown: (event: KeyboardEvent) => void;
  optionKeyUp?: (event: KeyboardEvent) => void;
  scrollTo?: (value: unknown) => void;
  restoreOwned?: (snapshots: Map<string, InstanceSnapshot>) => void;
  preparePopup: (content: HTMLElement, popup: HTMLElement) => void;
  paintPopup: (content: HTMLElement, popup: HTMLElement) => void;
  destroyPopup: () => void;
  displaySources: () => ReadonlyMap<string, HTMLTemplateElement>;
};
type Observer = {
  update: () => void;
  current: () => BaseSelectCurrent;
  toggleOpen: (open: boolean) => void;
};
type Entry = { parent?: { value: BaseSelectParent }; observer?: { value: Observer } };
const entries = new WeakMap<HTMLElement, Entry>();
function control(root: HTMLElement) {
  if (!(root instanceof HTMLElement) || !root.id || root.dataset.antgoComponent !== "selectbox")
    throw Error("selectbox: BaseSelect parent requires the actual Select root");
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
export function registerBaseSelectParent(root: HTMLElement, parent: BaseSelectParent) {
  for (const name of [
    "frame",
    "checkpoint",
    "displayChange",
    "search",
    "openChange",
    "optionKeyDown",
    "preparePopup",
    "paintPopup",
    "destroyPopup",
    "displaySources",
  ] as const)
    if (typeof parent[name] !== "function")
      throw Error(`selectbox: missing BaseSelect parent ${name}`);
  const current = entry(root);
  if (current.parent) throw Error("selectbox: duplicate BaseSelect parent");
  const registration = { value: parent };
  current.parent = registration;
  try {
    current.observer?.value.update();
  } catch (error) {
    if (current.parent === registration) delete current.parent;
    release(root, current);
    throw error;
  }
  return {
    sync() {
      if (entries.get(root) !== current || current.parent !== registration)
        throw Error("selectbox: disposed BaseSelect parent");
      control(root);
      current.observer?.value.update();
    },
    current(): BaseSelectCurrent | undefined {
      if (entries.get(root) !== current || current.parent !== registration)
        throw Error("selectbox: disposed BaseSelect parent");
      return current.observer?.value.current();
    },
    toggleOpen(open: boolean) {
      if (entries.get(root) !== current || current.parent !== registration || !current.observer)
        throw Error("selectbox: BaseSelect toggle requires its mounted owner");
      current.observer.value.toggleOpen(open);
    },
    dispose() {
      if (entries.get(root) !== current || current.parent !== registration) return;
      delete current.parent;
      release(root, current);
    },
  };
}
export function observeBaseSelectParent(root: HTMLElement, observer: Observer) {
  if (
    typeof observer.update !== "function" ||
    typeof observer.current !== "function" ||
    typeof observer.toggleOpen !== "function"
  )
    throw Error("selectbox: invalid BaseSelect observer");
  const current = entry(root);
  if (current.observer) throw Error("selectbox: duplicate BaseSelect observer");
  const registration = { value: observer };
  current.observer = registration;
  try {
    if (current.parent) observer.update();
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
export function readBaseSelectParent(root: HTMLElement): BaseSelectParent | undefined {
  return entries.get(root)?.parent?.value;
}
export function readBaseSelectFrame(root: HTMLElement): BaseSelectFrame | undefined {
  const parent = readBaseSelectParent(root);
  if (!parent) return;
  const frame = parent.frame();
  validateBaseSelectFrame(frame);
  return frame;
}
export function validateBaseSelectFrame(value: unknown): asserts value is BaseSelectFrame {
  const frame = value as BaseSelectFrame;
  if (
    !frame ||
    typeof frame !== "object" ||
    !Array.isArray(frame.displayValues) ||
    typeof frame.searchValue !== "string" ||
    (frame.showSearch !== undefined && typeof frame.showSearch !== "boolean") ||
    typeof frame.emptyOptions !== "boolean" ||
    typeof frame.autoClearSearchValue !== "boolean" ||
    (frame.open !== undefined && typeof frame.open !== "boolean")
  )
    throw Error("selectbox: invalid BaseSelect presentation");
  for (const item of frame.displayValues) {
    if (
      !item ||
      typeof item !== "object" ||
      !Object.hasOwn(item, "value") ||
      (item.value !== null &&
        item.value !== undefined &&
        typeof item.value !== "string" &&
        !(typeof item.value === "number" && Number.isFinite(item.value)))
    )
      throw Error("selectbox: invalid BaseSelect display value");
  }
}
