import { logicalParent } from "../../internal/browser/shared/logical-tree";

type Drawer = {
  distance: () => number | string | null | undefined;
  push: (value: boolean) => void;
  pushed: () => boolean;
};
const drawers = new WeakMap<HTMLElement, Drawer>();
export function registerDrawer(portal: HTMLElement, drawer: Drawer) {
  if (drawers.has(portal)) throw Error("drawer: duplicate popup context");
  drawers.set(portal, drawer);
  return () => {
    if (drawers.get(portal) === drawer) drawers.delete(portal);
  };
}
export function parentDrawer(node: HTMLElement): Drawer | undefined {
  for (let parent = logicalParent(node); parent; parent = logicalParent(parent)) {
    if (parent instanceof HTMLElement) {
      const found = drawers.get(parent);
      if (found) return found;
    }
  }
  return undefined;
}
