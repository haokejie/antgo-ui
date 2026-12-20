export type FocusControl = {
  focus: () => void;
  blur: () => void;
  part?: (key: string) => HTMLElement | null;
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

// A logical control can own focusable children without public DOM IDs.
// Keep identity on the child, and let the live owner resolve its current part.
type Part = { owner: HTMLElement; key: string };
const parts = new WeakMap<HTMLElement, Part>();

export function identifyFocusPart(owner: HTMLElement, element: HTMLElement, key: string): void {
  parts.set(element, { owner, key });
}

export function focusPart(element: HTMLElement): Part | undefined {
  return parts.get(element);
}

export function resolveFocusPart(owner: HTMLElement, key: string): HTMLElement | null {
  const element = controls.get(owner)?.control.part?.(key);
  if (!element?.isConnected || element.matches(':disabled,[aria-disabled="true"]')) return null;
  const part = parts.get(element);
  return part?.owner === owner && part.key === key ? element : null;
}
