export type MenuCandidateParent = {
  keys: () => readonly string[];
  activeKey: () => string | undefined;
  hover: (key: string) => void;
  select: (key: string, event: Event) => void;
};
type Controller = { sync: () => void; scrollActive: () => void };
type ParentRegistration = { parent: Readonly<MenuCandidateParent> };
type ControllerRegistration = { controller: Controller };
type Entry = {
  id: string;
  parent?: ParentRegistration;
  controller?: ControllerRegistration;
};
const entries = new WeakMap<HTMLElement, Entry>();

function validateRoot(root: HTMLElement): void {
  if (
    !(root instanceof HTMLUListElement) ||
    !root.id ||
    root.dataset.antgoComponent !== "menu" ||
    root.dataset.antgoMenuOwner !== root.id ||
    root.getAttribute("role") !== "menu" ||
    JSON.parse(root.dataset.antgoProps ?? "").primitive !== true
  )
    throw Error("menu: candidates require their actual primitive Menu root");
  const current = entries.get(root);
  if (current && current.id !== root.id) throw Error("menu: candidate owner identity changed");
}
function entry(root: HTMLElement): Entry {
  validateRoot(root);
  let current = entries.get(root);
  if (!current) {
    current = { id: root.id };
    entries.set(root, current);
  }
  return current;
}
function release(root: HTMLElement, current: Entry): void {
  if (entries.get(root) === current && !current.parent && !current.controller) entries.delete(root);
}

// The parent supplies keys/active state; the existing Menu owns live rows and
// their actual Go child controllers. Nothing is cached under a reusable DOM ID.
export function registerMenuCandidateParent(root: HTMLElement, parent: MenuCandidateParent) {
  if (
    [parent.keys, parent.activeKey, parent.hover, parent.select].some(
      (fn) => typeof fn !== "function",
    )
  )
    throw Error("menu: invalid candidate parent capability");
  const current = entry(root);
  if (current.parent) throw Error("menu: duplicate candidate parent");
  const registration = {
    parent: {
      keys: parent.keys,
      activeKey: parent.activeKey,
      hover: parent.hover,
      select: parent.select,
    },
  };
  current.parent = registration;
  try {
    readMenuCandidateParent(root);
    current.controller?.controller.sync();
  } catch (error) {
    if (current.parent === registration) delete current.parent;
    release(root, current);
    try {
      current.controller?.controller.sync();
    } catch (rollback) {
      throw new AggregateError([error, rollback], "menu: candidate registration rollback failed");
    }
    throw error;
  }
  const check = () => {
    validateRoot(root);
    if (entries.get(root) !== current || current.parent !== registration)
      throw Error("menu: disposed candidate parent");
  };
  return {
    sync() {
      check();
      current.controller?.controller.sync();
    },
    scrollActive() {
      check();
      current.controller?.controller.scrollActive();
    },
    dispose() {
      if (entries.get(root) !== current || current.parent !== registration) return;
      delete current.parent;
      release(root, current);
      current.controller?.controller.sync();
    },
  };
}

export function observeMenuCandidateParent(root: HTMLElement, controller: Controller): () => void {
  if (typeof controller.sync !== "function" || typeof controller.scrollActive !== "function")
    throw Error("menu: invalid candidate controller");
  const current = entry(root);
  if (current.controller) throw Error("menu: duplicate candidate controller");
  const registration = { controller };
  current.controller = registration;
  try {
    controller.sync();
  } catch (error) {
    if (current.controller === registration) delete current.controller;
    release(root, current);
    throw error;
  }
  return () => {
    if (entries.get(root) !== current || current.controller !== registration) return;
    delete current.controller;
    release(root, current);
  };
}

export function readMenuCandidateParent(
  root: HTMLElement,
): { keys: readonly string[]; activeKey: string | undefined } | undefined {
  validateRoot(root);
  const registration = entries.get(root)?.parent;
  if (!registration) return undefined;
  const keys = registration.parent.keys(),
    activeKey = registration.parent.activeKey();
  if (
    !Array.isArray(keys) ||
    keys.some((key) => typeof key !== "string") ||
    new Set(keys).size !== keys.length
  )
    throw Error("menu: candidate keys must be unique strings");
  if (activeKey !== undefined && typeof activeKey !== "string")
    throw Error("menu: candidate active key must be string or undefined");
  return { keys: [...keys], activeKey };
}
export function notifyMenuCandidateHover(root: HTMLElement, key: string): void {
  validateRoot(root);
  if (typeof key !== "string") throw Error("menu: candidate hover requires a key");
  entries.get(root)?.parent?.parent.hover(key);
}
export function notifyMenuCandidateSelect(root: HTMLElement, key: string, event: Event): void {
  validateRoot(root);
  if (typeof key !== "string" || !(event instanceof Event))
    throw Error("menu: candidate selection requires its real event");
  entries.get(root)?.parent?.parent.select(key, event);
}
