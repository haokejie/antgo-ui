export type MenuControlledFrame = {
  keys: readonly string[];
  selectedKeys: readonly string[];
  openKeys: readonly string[];
};
export type MenuControlledParent = {
  frame: () => MenuControlledFrame;
  select: (keys: string[]) => void;
  open: (keys: string[]) => void;
  checkpoint: () => () => void;
  bubble?: (event: Event) => void;
  prepare?: (popup: HTMLElement) => void;
};
type Entry = {
  id: string;
  parent?: { value: MenuControlledParent };
  observer?: { update: () => void };
};
const entries = new WeakMap<HTMLElement, Entry>();

function entry(root: HTMLElement): Entry {
  if (
    !(root instanceof HTMLUListElement) ||
    !root.id ||
    root.dataset.antgoComponent !== "menu" ||
    root.dataset.antgoMenuOwner !== root.id ||
    root.getAttribute("role") !== "menu" ||
    JSON.parse(root.dataset.antgoProps ?? "").primitive === true
  )
    throw Error("menu: controlled parent requires the actual Menu root");
  let value = entries.get(root);
  if (value && value.id !== root.id) throw Error("menu: controlled parent identity changed");
  if (!value) {
    value = { id: root.id };
    entries.set(root, value);
  }
  return value;
}
function release(root: HTMLElement, value: Entry): void {
  if (entries.get(root) === value && !value.parent && !value.observer) entries.delete(root);
}

export function readMenuControlledParent(root: HTMLElement): MenuControlledParent | undefined {
  return entries.get(root)?.parent?.value;
}
export function readMenuControlledFrame(root: HTMLElement): MenuControlledFrame | undefined {
  const parent = readMenuControlledParent(root);
  if (!parent) return undefined;
  const frame = parent.frame();
  for (const name of ["keys", "selectedKeys", "openKeys"] as const) {
    const keys = frame[name];
    if (
      !Array.isArray(keys) ||
      keys.some((key) => typeof key !== "string") ||
      new Set(keys).size !== keys.length
    )
      throw Error(`menu: controlled ${name} requires unique string keys`);
  }
  return frame;
}

// Table supplies the original FilterDropdown props. The mounted Menu retains
// its own keyboard, hover and submenu behavior, without another selected value.
export function registerMenuControlledParent(root: HTMLElement, parent: MenuControlledParent) {
  for (const name of ["frame", "select", "open", "checkpoint"] as const)
    if (typeof parent[name] !== "function") throw Error(`menu: missing controlled ${name}`);
  if (parent.bubble !== undefined && typeof parent.bubble !== "function")
    throw Error("menu: invalid controlled event bubble");
  if (parent.prepare !== undefined && typeof parent.prepare !== "function")
    throw Error("menu: invalid controlled popup preparation");
  const value = entry(root);
  if (value.parent) throw Error("menu: duplicate controlled parent");
  const registration = { value: parent };
  value.parent = registration;
  try {
    readMenuControlledFrame(root);
    value.observer?.update();
  } catch (error) {
    delete value.parent;
    release(root, value);
    throw error;
  }
  return {
    sync() {
      if (entries.get(root) !== value || value.parent !== registration)
        throw Error("menu: disposed controlled parent");
      value.observer?.update();
    },
    dispose() {
      if (entries.get(root) !== value || value.parent !== registration) return;
      delete value.parent;
      release(root, value);
    },
  };
}

export function observeMenuControlledParent(root: HTMLElement, update: () => void): () => void {
  const value = entry(root);
  if (value.observer) throw Error("menu: duplicate controlled observer");
  const registration = { update };
  value.observer = registration;
  try {
    if (value.parent) update();
  } catch (error) {
    delete value.observer;
    release(root, value);
    throw error;
  }
  return () => {
    if (entries.get(root) !== value || value.observer !== registration) return;
    delete value.observer;
    release(root, value);
  };
}
