export type ModalParentFrame = {
  open: boolean;
  okLoading: boolean;
  cancelLoading: boolean;
  autoFocusButton: string | null;
};
export type ModalParent = {
  frame: () => ModalParentFrame;
  action: (
    kind: "ok" | "cancel",
    event: MouseEvent | KeyboardEvent,
    target: EventTarget | null,
  ) => void;
  afterClose: () => void;
  checkpoint: () => () => void;
};
type Entry = { parent?: ModalParent; observer?: () => void };
const entries = new WeakMap<HTMLElement, Entry>();
function entry(root: HTMLElement) {
  if (root.dataset.antgoComponent !== "modal" || !root.id)
    throw Error("modal: service parent requires the actual Modal source");
  let value = entries.get(root);
  if (!value) {
    value = {};
    entries.set(root, value);
  }
  return value;
}
function release(root: HTMLElement, value: Entry) {
  if (!value.parent && !value.observer && entries.get(root) === value) entries.delete(root);
}
export function registerModalParent(root: HTMLElement, parent: ModalParent) {
  const value = entry(root);
  if (value.parent) throw Error("modal: duplicate service parent");
  value.parent = parent;
  try {
    value.observer?.();
  } catch (error) {
    delete value.parent;
    release(root, value);
    throw error;
  }
  return {
    sync() {
      if (value.parent !== parent) throw Error("modal: disposed service parent");
      value.observer?.();
    },
    dispose() {
      if (value.parent === parent) {
        delete value.parent;
        release(root, value);
      }
    },
  };
}
export function readModalParent(root: HTMLElement) {
  return entries.get(root)?.parent;
}
export function observeModalParent(root: HTMLElement, observer: () => void) {
  const value = entry(root);
  if (value.observer) throw Error("modal: duplicate service observer");
  value.observer = observer;
  try {
    if (value.parent) observer();
  } catch (error) {
    delete value.observer;
    release(root, value);
    throw error;
  }
  return () => {
    if (value.observer === observer) {
      delete value.observer;
      release(root, value);
    }
  };
}
