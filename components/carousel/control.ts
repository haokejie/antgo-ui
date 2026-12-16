import {
  type CarouselControl,
  parseCarouselControl,
} from "../../internal/browser/generated/protocol";
import type { PreparedChange } from "../../internal/browser/runtime/lifecycle";
export type Controller = {
  prepare: (action: CarouselControl) => PreparedChange;
  follow: (index: number, dontAnimate: boolean) => void;
};
const controllers = new WeakMap<HTMLElement, Controller>();
export function validateControl(data: CarouselControl) {
  if (data.action === "goTo") {
    if (data.slide === undefined || !Number.isFinite(data.slide))
      throw Error("carousel: goTo requires a finite slide");
  } else if (data.slide !== undefined || data.dontAnimate !== undefined)
    throw Error("carousel: unexpected goTo fields");
  if (data.playType !== undefined && data.action !== "autoPlay")
    throw Error("carousel: unexpected autoplay type");
}
export function registerCarousel(root: HTMLElement, controller: Controller) {
  if (!root.id || root.dataset.antgoComponent !== "carousel" || controllers.has(root))
    throw Error("carousel: invalid/duplicate controller");
  controllers.set(root, controller);
  return () => {
    if (controllers.get(root) === controller) controllers.delete(root);
  };
}
export function followCarousel(id: string, index: number, dontAnimate: boolean) {
  const linked = document.getElementById(id);
  if (linked) controllers.get(linked)?.follow(index, dontAnimate);
}
export function prepareCommand(root: HTMLElement, raw: unknown): PreparedChange {
  if (root.dataset.antgoComponent !== "carousel" || !root.id)
    throw Error("carousel: invalid control owner");
  const action = parseCarouselControl(raw);
  validateControl(action);
  let active: Controller | undefined,
    node: HTMLElement | undefined,
    change: PreparedChange | undefined;
  return {
    commit() {
      const actual = root.isConnected ? root : document.getElementById(root.id);
      if (!(actual instanceof HTMLElement) || actual.dataset.antgoComponent !== "carousel")
        throw Error("carousel: missing committed owner");
      node = actual;
      active = controllers.get(actual);
      if (!active) throw Error("carousel: owner is not mounted");
      change = active.prepare(action);
      change.commit();
    },
    rollback() {
      if (node && active && controllers.get(node) === active) change?.rollback();
      change = undefined;
    },
  };
}
