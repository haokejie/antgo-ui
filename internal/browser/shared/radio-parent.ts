export type RadioParent = {
  checked: () => boolean;
  disabled: () => boolean;
  change?: (checked: boolean, event?: MouseEvent) => void;
};
type Registration = { parent: RadioParent };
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
    root.dataset.antgoComponent !== "radio" ||
    root.dataset.antgoRadioKind !== "item"
  )
    throw Error("radio: parent requires the actual standalone controller root");
  const input = root.querySelector(':scope > [data-antgo-part="radio-holder"] > input');
  if (!(input instanceof HTMLInputElement) || input.type !== "radio")
    throw Error("radio: parent requires its actual native radio");
  const current = entries.get(root);
  if (current && (current.id !== root.id || current.input !== input))
    throw Error("radio: parent controller identity changed");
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
// and the native radio identity, regardless of parent/child mount order.
export function registerRadioParent(root: HTMLElement, parent: RadioParent) {
  for (const method of [parent.checked, parent.disabled])
    if (typeof method !== "function") throw Error("radio: invalid parent getter");
  if (parent.change !== undefined && typeof parent.change !== "function")
    throw Error("radio: invalid parent change callback");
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
export function observeRadioParent(root: HTMLElement, update: () => void): () => void {
  if (typeof update !== "function") throw Error("radio: invalid parent observer");
  const current = entry(root);
  if (current.observer) throw Error("radio: duplicate parent observer");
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
export function readRadioParent(
  root: HTMLElement,
): { checked: boolean; disabled: boolean } | undefined {
  control(root);
  const registration = entries.get(root)?.parent;
  if (!registration) return undefined;
  const parent = registration.parent;
  const value = {
    checked: parent.checked(),
    disabled: parent.disabled(),
  };
  if (Object.values(value).some((value) => typeof value !== "boolean"))
    throw Error("radio: parent state must be boolean");
  return value;
}
export function notifyRadioParentChange(
  root: HTMLElement,
  checked: boolean,
  event?: MouseEvent,
): void {
  control(root);
  if (typeof checked !== "boolean") throw Error("radio: parent change must be boolean");
  entries.get(root)?.parent?.parent.change?.(checked, event);
}
