export type InputNumberParent = {
  value: () => number | undefined;
  change: (raw: number | null) => void;
  formatter?: (value: string | number, info: { userTyping: boolean; input: string }) => string;
};
type ParentRegistration = { parent: InputNumberParent };
type ObserverRegistration = { update: () => void };
type Entry = { parent?: ParentRegistration; observer?: ObserverRegistration };
const entries = new WeakMap<HTMLElement, Entry>();
function control(root: HTMLElement): void {
  if (!(root instanceof HTMLElement) || !root.id || root.dataset.antgoComponent !== "inputnumber")
    throw Error("inputnumber: parent requires the actual Group root");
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

// 父级只提供当前值与回调，真实 InputNumber 保留十进制、草稿与光标状态。
export function registerInputNumberParent(root: HTMLElement, parent: InputNumberParent) {
  if (
    typeof parent.value !== "function" ||
    typeof parent.change !== "function" ||
    (parent.formatter !== undefined && typeof parent.formatter !== "function")
  )
    throw Error("inputnumber: invalid parent capability");
  const current = entry(root);
  if (current.parent) throw Error("inputnumber: duplicate parent");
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
        throw Error("inputnumber: disposed parent");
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
export function observeInputNumberParent(root: HTMLElement, update: () => void): () => void {
  if (typeof update !== "function") throw Error("inputnumber: invalid parent observer");
  const current = entry(root);
  if (current.observer) throw Error("inputnumber: duplicate parent observer");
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
export function hasInputNumberParent(root: HTMLElement): boolean {
  return entries.get(root)?.parent !== undefined;
}
export function readInputNumberParentValue(
  root: HTMLElement,
): { value: number | undefined } | undefined {
  control(root);
  const registration = entries.get(root)?.parent;
  if (!registration) return undefined;
  const value = registration.parent.value();
  if (value !== undefined && !(typeof value === "number" && Number.isFinite(value)))
    throw Error("inputnumber: invalid parent value");
  return { value };
}
// 原生变更先沿现有子控件回调，再通知父级；不持有额外值。
export function notifyInputNumberParentChange(root: HTMLElement, raw: number | null): void {
  control(root);
  if (!(raw === null || (typeof raw === "number" && Number.isFinite(raw))))
    throw Error("inputnumber: invalid parent change");
  entries.get(root)?.parent?.parent.change(raw);
}

export function hasInputNumberParentFormatter(root: HTMLElement): boolean {
  control(root);
  return entries.get(root)?.parent?.parent.formatter !== undefined;
}

export function formatInputNumberParent(
  root: HTMLElement,
  value: string | number,
  info: { userTyping: boolean; input: string },
): string | undefined {
  control(root);
  const parent = entries.get(root)?.parent?.parent;
  if (!parent?.formatter) return undefined;
  const result = parent.formatter(value, info);
  if (typeof result !== "string") throw Error("inputnumber: parent formatter must return a string");
  return result;
}
