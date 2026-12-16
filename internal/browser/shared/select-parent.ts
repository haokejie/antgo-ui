import type { JSONValue } from "../generated/protocol";

export type SelectParentOption = { value: string | number; label: string };
export type SelectParent = {
  value: () => JSONValue | undefined;
  change: (raw: unknown) => void;
  options?: () => readonly SelectParentOption[];
};
type ParentRegistration = { parent: SelectParent };
type ObserverRegistration = { update: () => void };
type Entry = { parent?: ParentRegistration; observer?: ObserverRegistration };
const entries = new WeakMap<HTMLElement, Entry>();
function entry(root: HTMLElement): Entry {
  const current = entries.get(root);
  if (current) return current;
  const next: Entry = {};
  entries.set(root, next);
  return next;
}
function release(root: HTMLElement, current: Entry): void {
  if (entries.get(root) === current && !current.parent && !current.observer) entries.delete(root);
}

// 父组件读取自己的值；Select仅借用这项能力，不创建另一份模型。
export function registerSelectParent(root: HTMLElement, parent: SelectParent) {
  if (
    typeof parent.value !== "function" ||
    typeof parent.change !== "function" ||
    (parent.options !== undefined && typeof parent.options !== "function")
  )
    throw Error("select: invalid parent capability");
  const current = entry(root);
  if (current.parent) throw Error("select: duplicate parent");
  const registration = { parent };
  current.parent = registration;
  try {
    current.observer?.update();
  } catch (error) {
    if (current.parent === registration) delete current.parent;
    release(root, current);
    throw error;
  }
  return {
    sync(): void {
      if (entries.get(root) !== current || current.parent !== registration)
        throw Error("select: disposed parent");
      current.observer?.update();
    },
    dispose(): void {
      if (entries.get(root) !== current || current.parent !== registration) return;
      delete current.parent;
      release(root, current);
    },
  };
}

// 两种挂载顺序都通知唯一真实controller，失败的挂载不会留下observer。
export function observeSelectParent(root: HTMLElement, update: () => void): () => void {
  if (typeof update !== "function") throw Error("select: invalid parent observer");
  const current = entry(root);
  if (current.observer) throw Error("select: duplicate parent observer");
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
export function hasSelectParent(root: HTMLElement): boolean {
  return entries.get(root)?.parent !== undefined;
}
export function readSelectParentValue(
  root: HTMLElement,
): { value: JSONValue | undefined } | undefined {
  const registration = entries.get(root)?.parent;
  return registration ? { value: registration.parent.value() } : undefined;
}
// raw为Select原生结果；Go codec的null/undefined映射只属于原有回调和模型编码。
export function notifySelectParentChange(root: HTMLElement, raw: unknown): void {
  entries.get(root)?.parent?.parent.change(raw);
}

// Dynamic scalar options still use Select's own collection, cache and virtual list.
// This private bridge does not accept Go content or a second selection model.
export function readSelectParentOptions(root: HTMLElement): SelectParentOption[] | undefined {
  const parent = entries.get(root)?.parent?.parent;
  if (parent?.options === undefined) return undefined;
  const options = parent.options();
  if (!Array.isArray(options)) throw Error("select: parent options must be an array");
  const seen = new Set<string | number>();
  return options.map((option) => {
    if (
      !option ||
      typeof option !== "object" ||
      !["string", "number"].includes(typeof option.value) ||
      (typeof option.value === "number" && !Number.isFinite(option.value)) ||
      typeof option.label !== "string" ||
      Object.keys(option).some((key) => key !== "value" && key !== "label") ||
      seen.has(option.value)
    )
      throw Error("select: invalid/duplicate parent option");
    seen.add(option.value);
    return { value: option.value, label: option.label };
  });
}
