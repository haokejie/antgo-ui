export type CheckboxParent = {
  checked: () => boolean;
  indeterminate: () => boolean;
  disabled: () => boolean;
  change?: (checked: boolean) => void;
};
type Registration = { parent: CheckboxParent };
type Observer = { update: () => void };
type Entry = {
  id: string;
  input: HTMLInputElement;
  parent?: Registration;
  observer?: Observer;
};
const entries = new WeakMap<HTMLElement, Entry>();

function control(root: HTMLElement): HTMLInputElement {
  if (
    !(root instanceof HTMLElement) ||
    !root.id ||
    root.dataset.antgoComponent !== "checkbox" ||
    root.hasAttribute("data-antgo-checkbox-group")
  )
    throw Error("checkbox: parent requires the actual standalone controller root");
  const input = root.querySelector(':scope > [data-antgo-part="checkbox-box"] > input');
  if (!(input instanceof HTMLInputElement) || input.type !== "checkbox")
    throw Error("checkbox: parent requires its actual native checkbox");
  const current = entries.get(root);
  if (current && (current.id !== root.id || current.input !== input))
    throw Error("checkbox: parent controller identity changed");
  return input;
}
function entry(root: HTMLElement): Entry {
  const input = control(root),
    current = entries.get(root);
  if (current) return current;
  const next = { id: root.id, input };
  entries.set(root, next);
  return next;
}
function release(root: HTMLElement, current: Entry): void {
  if (entries.get(root) === current && !current.parent && !current.observer) entries.delete(root);
}

// State remains with the real parent. The registration holds only its methods
// and the native checkbox identity, regardless of parent/child mount order.
export function registerCheckboxParent(root: HTMLElement, parent: CheckboxParent) {
  for (const method of [parent.checked, parent.indeterminate, parent.disabled])
    if (typeof method !== "function") throw Error("checkbox: invalid parent getter");
  if (parent.change !== undefined && typeof parent.change !== "function")
    throw Error("checkbox: invalid parent change callback");
  const current = entry(root);
  if (current.parent) throw Error("checkbox: duplicate parent");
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
        throw Error("checkbox: disposed parent");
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
export function observeCheckboxParent(root: HTMLElement, update: () => void): () => void {
  if (typeof update !== "function") throw Error("checkbox: invalid parent observer");
  const current = entry(root);
  if (current.observer) throw Error("checkbox: duplicate parent observer");
  const observer = { update };
  current.observer = observer;
  try {
    if (current.parent) update();
  } catch (error) {
    if (current.observer === observer) delete current.observer;
    release(root, current);
    throw error;
  }
  return () => {
    if (current.observer === observer) delete current.observer;
    release(root, current);
  };
}
export function readCheckboxParent(
  root: HTMLElement,
): { checked: boolean; indeterminate: boolean; disabled: boolean } | undefined {
  control(root);
  const registration = entries.get(root)?.parent;
  if (!registration) return undefined;
  const parent = registration.parent;
  const value = {
    checked: parent.checked(),
    indeterminate: parent.indeterminate(),
    disabled: parent.disabled(),
  };
  if (Object.values(value).some((value) => typeof value !== "boolean"))
    throw Error("checkbox: parent state must be boolean");
  return value;
}
export function notifyCheckboxParentChange(root: HTMLElement, checked: boolean): void {
  control(root);
  if (typeof checked !== "boolean") throw Error("checkbox: parent change must be boolean");
  entries.get(root)?.parent?.parent.change?.(checked);
}
