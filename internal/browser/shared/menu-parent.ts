export type MenuParent = { click: () => void };
const parents = new WeakMap<HTMLElement, { parent: MenuParent }>();

export function registerMenuParent(owner: HTMLElement, parent: MenuParent): () => void {
  if (parents.has(owner)) throw Error("menu: duplicate parent owner");
  if (typeof parent.click !== "function") throw Error("menu: invalid parent callback");
  const registration = { parent };
  parents.set(owner, registration);
  return () => {
    if (parents.get(owner) === registration) parents.delete(owner);
  };
}

// The Menu invokes this within its existing event transaction after its own
// click callback. The parent retains its original state and publication rules.
export function notifyMenuParent(owner: HTMLElement): void {
  const parent = parents.get(owner);
  if (!parent) throw Error("menu: missing parent owner");
  parent.parent.click();
}
