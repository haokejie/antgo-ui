import {
  type AnimationTimeState,
  captureAnimationTime,
  restoreAnimationTime,
} from "./animation-clock";
import { ownSemanticStyle, quote } from "./semantic-styles";
export type LayoutTransition = {
  property: string;
  from: string;
  to: string;
  time: AnimationTimeState;
};
export function captureLayoutTransitions(
  node: HTMLElement,
  properties: readonly string[],
): LayoutTransition[] {
  const result: LayoutTransition[] = [];
  for (const animation of node.getAnimations()) {
    if (
      !(animation instanceof CSSTransition) ||
      !(animation.effect instanceof KeyframeEffect) ||
      animation.effect.pseudoElement ||
      !properties.includes(animation.transitionProperty)
    )
      continue;
    const property = animation.transitionProperty;
    const frames = animation.effect.getKeyframes();
    const field = property === "flex-basis" ? "flexBasis" : property;
    const from = frames[0]?.[field],
      to = frames.at(-1)?.[field];
    if (typeof from !== "string" || typeof to !== "string" || /[;{}]/.test(from)) continue;
    result.push({ property, from, to, time: captureAnimationTime(animation) });
  }
  return result;
}

// Seed a real CSS transition on the replacement node. Its new cascade owns
// the endpoint; only an equal target inherits the prior native clock.
export function restoreLayoutTransitions(
  root: HTMLElement,
  node: HTMLElement,
  attribute: "data-antgo-masonry-item" | "data-antgo-masonry-leave" | "data-antgo-splitter-panel",
  effects: LayoutTransition[],
  signal?: AbortSignal,
) {
  if (!effects.length) return;
  const value = node.getAttribute(attribute);
  if (value === null) throw Error("transition: missing layout identity");
  const selector = `[id="${quote(root.id)}"]>[${attribute}="${quote(value)}"]`;
  const start = effects.map((e) => `${e.property}:${e.from}!important;`).join("");
  const release = ownSemanticStyle(
    root,
    `${selector}{transition:none!important;${start}}`,
    "motion",
    "layout-start",
  );
  try {
    node.getBoundingClientRect();
  } finally {
    release();
  }
  for (const animation of node.getAnimations()) {
    if (!(animation instanceof CSSTransition) || !(animation.effect instanceof KeyframeEffect))
      continue;
    const saved = effects.find((item) => item.property === animation.transitionProperty);
    const field = saved?.property === "flex-basis" ? "flexBasis" : saved?.property;
    if (saved && field && animation.effect.getKeyframes().at(-1)?.[field] === saved.to)
      restoreAnimationTime(animation, saved.time, signal);
  }
}
