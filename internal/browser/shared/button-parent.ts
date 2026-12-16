export type ButtonParentSlot = {
  hasIcon: boolean;
  hasContent: boolean;
  icon: Node | null;
  content: Node | null;
};
export type ButtonParent = {
  owner: HTMLElement;
  click: (event: MouseEvent) => void;
  disabled?: () => boolean | undefined;
  afterClick?: boolean;
  slot?: () => ButtonParentSlot;
};
type ParentRegistration = { parent: Readonly<ButtonParent> };
type ObserverRegistration = { update: () => void };
type Entry = { parent?: ParentRegistration; observer?: ObserverRegistration };
export type ButtonParentRegistration = (() => void) & { sync(): void };
const parents = new WeakMap<HTMLElement, Entry>();

function entry(root: HTMLElement): Entry {
  const current = parents.get(root);
  if (current) return current;
  const next: Entry = {};
  parents.set(root, next);
  return next;
}
function release(root: HTMLElement, current: Entry): void {
  if (parents.get(root) === current && !current.parent && !current.observer) parents.delete(root);
}

// 能力属于真实Button节点，不能按可复用的DOM ID查找。
export function registerButtonParent(
  root: HTMLElement,
  parent: ButtonParent,
): ButtonParentRegistration {
  const current = entry(root);
  if (current.parent) throw Error("button: duplicate parent");
  if (
    !parent.owner ||
    typeof parent.owner !== "object" ||
    typeof parent.click !== "function" ||
    (parent.disabled !== undefined && typeof parent.disabled !== "function") ||
    (parent.afterClick !== undefined && typeof parent.afterClick !== "boolean") ||
    (parent.slot !== undefined && typeof parent.slot !== "function")
  ) {
    release(root, current);
    throw Error("button: invalid parent callback");
  }
  const registration = {
    parent: {
      owner: parent.owner,
      click: parent.click,
      ...(parent.disabled ? { disabled: parent.disabled } : {}),
      ...(parent.afterClick !== undefined ? { afterClick: parent.afterClick } : {}),
      ...(parent.slot ? { slot: parent.slot } : {}),
    },
  };
  current.parent = registration;
  try {
    current.observer?.update();
  } catch (error) {
    if (current.parent === registration) delete current.parent;
    release(root, current);
    throw error;
  }
  const dispose = () => {
    if (parents.get(root) !== current || current.parent !== registration) return;
    delete current.parent;
    release(root, current);
    current.observer?.update();
  };
  dispose.sync = () => {
    if (parents.get(root) !== current || current.parent !== registration)
      throw Error("button: disposed parent");
    current.observer?.update();
  };
  return dispose;
}

export function readButtonParent(root: HTMLElement): Readonly<ButtonParent> | undefined {
  return parents.get(root)?.parent?.parent;
}

export function readButtonParentDisabled(root: HTMLElement): boolean | undefined {
  const value = readButtonParent(root)?.disabled?.();
  if (value !== undefined && typeof value !== "boolean")
    throw Error("button: parent disabled must be boolean or undefined");
  return value;
}

export function observeButtonParent(root: HTMLElement, update: () => void): () => void {
  if (typeof update !== "function") throw Error("button: invalid parent observer");
  const current = entry(root);
  if (current.observer) throw Error("button: duplicate parent observer");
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
    if (parents.get(root) !== current || current.observer !== registration) return;
    delete current.observer;
    release(root, current);
  };
}

// Button通过原点击守卫后同步调用；异常交给调用方原有事务处理。
export function notifyButtonParent(root: HTMLElement, event: Event): void {
  const registration = parents.get(root)?.parent;
  if (!registration) return;
  if (!(event instanceof MouseEvent)) throw Error("button: parent click must be a MouseEvent");
  registration.parent.click(event);
}
