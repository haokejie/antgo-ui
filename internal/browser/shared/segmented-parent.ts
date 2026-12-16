export type SegmentedParent = {
  value: () => string | number | undefined;
  change: (raw: string | number) => void;
};
type ParentRegistration = { parent: SegmentedParent };
type ObserverRegistration = { update: () => void };
type Entry = { parent?: ParentRegistration; observer?: ObserverRegistration };
const entries = new WeakMap<HTMLElement, Entry>();
function control(root: HTMLElement): void {
  if (!(root instanceof HTMLElement) || !root.id || root.dataset.antgoComponent !== "segmented")
    throw Error("segmented: parent requires the actual Group root");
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

// 父级只提供当前值与回调，真实 Segmented 保留原来的输入和选中绘制。
export function registerSegmentedParent(root: HTMLElement, parent: SegmentedParent) {
  if (typeof parent.value !== "function" || typeof parent.change !== "function")
    throw Error("segmented: invalid parent capability");
  const current = entry(root);
  if (current.parent) throw Error("segmented: duplicate parent");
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
        throw Error("segmented: disposed parent");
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
export function observeSegmentedParent(root: HTMLElement, update: () => void): () => void {
  if (typeof update !== "function") throw Error("segmented: invalid parent observer");
  const current = entry(root);
  if (current.observer) throw Error("segmented: duplicate parent observer");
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
export function hasSegmentedParent(root: HTMLElement): boolean {
  return entries.get(root)?.parent !== undefined;
}
export function readSegmentedParentValue(
  root: HTMLElement,
): { value: string | number | undefined } | undefined {
  control(root);
  const registration = entries.get(root)?.parent;
  if (!registration) return undefined;
  const value = registration.parent.value();
  if (
    value !== undefined &&
    !(typeof value === "string" || (typeof value === "number" && Number.isFinite(value)))
  )
    throw Error("segmented: invalid parent value");
  return { value };
}
// 原生变更先沿现有子控件回调，再通知父级；不持有额外值。
export function notifySegmentedParentChange(root: HTMLElement, raw: string | number): void {
  control(root);
  if (!(typeof raw === "string" || (typeof raw === "number" && Number.isFinite(raw))))
    throw Error("segmented: invalid parent change");
  entries.get(root)?.parent?.parent.change(raw);
}
