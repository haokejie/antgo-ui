import { inputElement, type TextControl } from "./input-control";

export type InputParent = {
  value: () => string | undefined;
  change: (next: string, compositionEnd?: boolean) => void;
  childValue?: boolean;
  afterChange?: boolean;
  disabled?: () => boolean | undefined;
};
type ParentRegistration = { parent: InputParent };
type ObserverRegistration = { update: () => void };
type Entry = {
  rootID: string;
  control: TextControl;
  parent?: ParentRegistration;
  observer?: ObserverRegistration;
};
const entries = new WeakMap<HTMLElement, Entry>();

function validateRoot(root: HTMLElement): TextControl {
  if (!(root instanceof HTMLElement) || root.dataset.antgoComponent !== "input")
    throw Error("input: parent capability requires the actual Input controller root");
  const control = inputElement(root),
    current = entries.get(root);
  if (current && (current.rootID !== root.id || current.control !== control))
    throw Error("input: parent controller identity changed");
  return control;
}
function entry(root: HTMLElement): Entry {
  const control = validateRoot(root),
    current = entries.get(root);
  if (current) return current;
  const next: Entry = { rootID: root.id, control };
  entries.set(root, next);
  return next;
}
function release(root: HTMLElement, current: Entry): void {
  if (entries.get(root) === current && !current.parent && !current.observer) entries.delete(root);
}

// 只关联真实Input控制器；文本始终从父getter读取，不另建模型或缓存。
export function registerInputParent(root: HTMLElement, parent: InputParent) {
  validateRoot(root);
  if (
    typeof parent.value !== "function" ||
    typeof parent.change !== "function" ||
    (parent.childValue !== undefined && typeof parent.childValue !== "boolean") ||
    (parent.afterChange !== undefined && typeof parent.afterChange !== "boolean") ||
    (parent.disabled !== undefined && typeof parent.disabled !== "function")
  )
    throw Error("input: invalid parent capability");
  const current = entry(root);
  if (current.parent) throw Error("input: duplicate parent");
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
        throw Error("input: disposed parent");
      validateRoot(root);
      current.observer?.update();
    },
    dispose(): void {
      if (entries.get(root) !== current || current.parent !== registration) return;
      delete current.parent;
      release(root, current);
    },
  };
}

// 子控制器的既有事务负责重绘与回滚，父同步错误沿同一调用栈传播。
export function observeInputParent(root: HTMLElement, update: () => void): () => void {
  validateRoot(root);
  if (typeof update !== "function") throw Error("input: invalid parent observer");
  const current = entry(root);
  if (current.observer) throw Error("input: duplicate parent observer");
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

export function readInputParentValue(
  root: HTMLElement,
): { value: string | undefined; childValue?: boolean; afterChange?: boolean } | undefined {
  validateRoot(root);
  const registration = entries.get(root)?.parent;
  if (!registration) return undefined;
  const value = registration.parent.value();
  if (value !== undefined && typeof value !== "string")
    throw Error("input: parent value must be string or undefined");
  const { childValue, afterChange } = registration.parent;
  return {
    value,
    ...(childValue === undefined ? {} : { childValue }),
    ...(afterChange === undefined ? {} : { afterChange }),
  };
}
export function notifyInputParentChange(
  root: HTMLElement,
  next: string,
  compositionEnd?: boolean,
): void {
  validateRoot(root);
  const registration = entries.get(root)?.parent;
  if (!registration) return;
  if (typeof next !== "string") throw Error("input: parent change must be string");
  if (compositionEnd) registration.parent.change(next, true);
  else registration.parent.change(next);
}

export function readInputParentDisabled(root: HTMLElement): boolean | undefined {
  validateRoot(root);
  const disabled = entries.get(root)?.parent?.parent.disabled?.();
  if (disabled !== undefined && typeof disabled !== "boolean")
    throw Error("input: parent disabled must be boolean or undefined");
  return disabled;
}
