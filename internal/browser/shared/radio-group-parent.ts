import type { JSONValue } from "../generated/protocol";

export type RadioGroupParent = {
  value: () => JSONValue | undefined;
  change: (raw: unknown) => void;
};
type ParentRegistration = { parent: RadioGroupParent };
type ObserverRegistration = { update: () => void };
type Entry = { parent?: ParentRegistration; observer?: ObserverRegistration };
const entries = new WeakMap<HTMLElement, Entry>();
function control(root: HTMLElement): void {
  if (
    !(root instanceof HTMLDivElement) ||
    !root.id ||
    root.dataset.antgoComponent !== "radio" ||
    root.dataset.antgoRadioKind !== "group"
  )
    throw Error("radio: parent requires the actual Group root");
}
function entry(root: HTMLElement): Entry {
  control(root);
  const current = entries.get(root);
  if (current) return current;
  const next: Entry = {};
  entries.set(root, next);
  return next;
}
function release(root: HTMLElement, current: Entry): void {
  if (entries.get(root) === current && !current.parent && !current.observer) entries.delete(root);
}

// 父组件提供唯一值；真实 Radio.Group 继续拥有成员与选中绘制。
export function registerRadioGroupParent(root: HTMLElement, parent: RadioGroupParent) {
  if (typeof parent.value !== "function" || typeof parent.change !== "function")
    throw Error("radio: invalid parent capability");
  const current = entry(root);
  if (current.parent) throw Error("radio: duplicate parent");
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
        throw Error("radio: disposed parent");
      control(root);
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
export function observeRadioGroupParent(root: HTMLElement, update: () => void): () => void {
  if (typeof update !== "function") throw Error("radio: invalid parent observer");
  const current = entry(root);
  if (current.observer) throw Error("radio: duplicate parent observer");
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
export function hasRadioGroupParent(root: HTMLElement): boolean {
  return entries.get(root)?.parent !== undefined;
}
export function readRadioGroupParentValue(
  root: HTMLElement,
): { value: JSONValue | undefined } | undefined {
  control(root);
  const registration = entries.get(root)?.parent;
  return registration ? { value: registration.parent.value() } : undefined;
}
// Change retains the Group scalar; encoding remains with its existing callback.
export function notifyRadioGroupParentChange(root: HTMLElement, raw: unknown): void {
  control(root);
  entries.get(root)?.parent?.parent.change(raw);
}
