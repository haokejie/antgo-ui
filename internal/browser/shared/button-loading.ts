type Registration = { set: (value: boolean) => void };
const controls = new WeakMap<HTMLElement, Registration>();

// A registration belongs to the actual mounted Button, never its reusable ID.
export function registerButtonLoading(
  button: HTMLElement,
  set: (value: boolean) => void,
): () => void {
  if (controls.has(button)) throw Error("button: duplicate loading controller");
  if (typeof set !== "function") throw Error("button: invalid loading controller");
  const registration = { set };
  controls.set(button, registration);
  return () => {
    if (controls.get(button) === registration) controls.delete(button);
  };
}

export function setButtonLoading(button: HTMLElement, value: boolean): void {
  if (typeof value !== "boolean") throw Error("button: invalid transient loading value");
  const registration = controls.get(button);
  if (!registration) throw Error("button: missing mounted loading controller");
  registration.set(value);
}
