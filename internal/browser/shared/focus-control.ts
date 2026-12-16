export type FocusControl = {
  focus: () => void;
  blur: () => void;
};

type Registration = { control: FocusControl };
const controls = new WeakMap<HTMLElement, Registration>();

// Ownership follows the current node and registration, including when a caller
// reuses its controller object after an earlier mount has been cleaned up.
export function registerFocusControl(root: HTMLElement, control: FocusControl): () => void {
  if (controls.has(root)) throw Error("focus: duplicate component controller");
  if (typeof control.focus !== "function" || typeof control.blur !== "function")
    throw Error("focus: invalid component controller");
  const registration = { control };
  controls.set(root, registration);
  return () => {
    if (controls.get(root) === registration) controls.delete(root);
  };
}

export function invokeFocusControl(root: HTMLElement, action: "focus" | "blur"): boolean {
  const registration = controls.get(root);
  if (!registration) return false;
  registration.control[action]();
  return true;
}
