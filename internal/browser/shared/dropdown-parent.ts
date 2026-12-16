export type DropdownParent = {
  open: () => boolean;
  change: (open: boolean, source: "trigger" | "menu") => void;
  prepare?: (popup: HTMLElement) => void;
};
type Registration = { parent: DropdownParent };
type Entry = { id: string; parent?: Registration; observer?: { update: () => void } };
const entries = new WeakMap<HTMLElement, Entry>();

function entry(source: HTMLElement): Entry {
  if (
    !(source instanceof HTMLTemplateElement) ||
    !source.id ||
    source.dataset.antgoComponent !== "dropdown" ||
    source.dataset.antgoDropdownSource !== source.id
  )
    throw Error("dropdown: parent requires its actual source template");
  const current = entries.get(source);
  if (current) {
    if (current.id !== source.id) throw Error("dropdown: parent source identity changed");
    return current;
  }
  const next = { id: source.id };
  entries.set(source, next);
  return next;
}

function release(source: HTMLElement, value: Entry) {
  if (entries.get(source) === value && !value.parent && !value.observer) entries.delete(source);
}

export function readDropdownParent(source: HTMLElement): DropdownParent | undefined {
  const value = entries.get(source);
  if (value && value.id !== source.id) throw Error("dropdown: parent source identity changed");
  return value?.parent?.parent;
}

export function registerDropdownParent(source: HTMLElement, parent: DropdownParent) {
  if (typeof parent.open !== "function" || typeof parent.change !== "function")
    throw Error("dropdown: invalid parent capability");
  if (parent.prepare !== undefined && typeof parent.prepare !== "function")
    throw Error("dropdown: invalid parent preparation");
  const value = entry(source);
  if (value.parent) throw Error("dropdown: duplicate parent");
  const registration = { parent };
  value.parent = registration;
  try {
    value.observer?.update();
  } catch (error) {
    if (value.parent === registration) delete value.parent;
    release(source, value);
    throw error;
  }
  return {
    sync() {
      if (entry(source) !== value || value.parent !== registration)
        throw Error("dropdown: disposed parent");
      value.observer?.update();
    },
    dispose() {
      if (entries.get(source) !== value || value.parent !== registration) return;
      delete value.parent;
      release(source, value);
    },
  };
}

export function observeDropdownParent(source: HTMLElement, update: () => void): () => void {
  if (typeof update !== "function") throw Error("dropdown: invalid parent observer");
  const value = entry(source);
  if (value.observer) throw Error("dropdown: duplicate parent observer");
  const observer = { update };
  value.observer = observer;
  try {
    if (value.parent) update();
  } catch (error) {
    if (value.observer === observer) delete value.observer;
    release(source, value);
    throw error;
  }
  return () => {
    if (entries.get(source) !== value || value.observer !== observer) return;
    delete value.observer;
    release(source, value);
  };
}
