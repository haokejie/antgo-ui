import { createPopupMotion } from "../../internal/browser/shared/css-motion";
import {
  captureLayoutTransitions,
  type LayoutTransition,
  restoreLayoutTransitions,
} from "../../internal/browser/shared/layout-transitions";
import { ownSemanticStyle, quote } from "../../internal/browser/shared/semantic-styles";
import { diffKeys } from "./logic";
import type { Key } from "./native_gen.mjs";

type Motion = ReturnType<typeof createPopupMotion>;
type Leaving = {
  node: HTMLElement;
  css: string;
  previous?: { motion: ReturnType<Motion["snapshot"]>; transitions: LayoutTransition[] };
};
const exiting = new WeakMap<HTMLElement, { key: string; motion: Motion }>();
type Frame = {
  order: string[];
  leaving: Map<string, Leaving>;
  moving: Map<string, LayoutTransition[]>;
};
const projected = new WeakMap<HTMLElement, Frame>();

// Keep a visual copy only. The outgoing Region still owns its actual controls,
// identities and listeners, including when the parent transaction rolls back.
function departure(source: HTMLElement, owner: string, index: number): Leaving {
  const node = source.cloneNode(true) as HTMLElement;
  const selector = `[id="${quote(owner)}"]>[data-antgo-masonry-leave="${index}"]`;
  const style = getComputedStyle(source);
  const box = ["width", "height", "left", "top", "color", "font-weight"]
    .map((name) => `${name}:${style.getPropertyValue(name)};`)
    .join("");
  let css = `${selector}{position:absolute;pointer-events:none;${box}}`;
  const originals = [...source.querySelectorAll("*")];
  for (const [i, element] of [node, ...node.querySelectorAll("*")].entries()) {
    if (element.matches("script,style,link,meta,base,template,iframe,object,embed")) {
      element.remove();
      continue;
    }
    for (const name of element.getAttributeNames()) {
      if (
        name.startsWith("data-antgo-") ||
        name.startsWith("on") ||
        ["id", "name", "form", "for", "autofocus", "tabindex", "required"].includes(name)
      )
        element.removeAttribute(name);
    }
    const original = originals[i - 1];
    if (
      !original ||
      !(
        original.hasAttribute("data-antgo-semantic-owner") ||
        original.hasAttribute("data-antgo-semantic-part") ||
        original.hasAttribute("data-antgo-masonry-surface")
      )
    )
      continue;
    // The original node's semantic stylesheet is released with its Region.
    const before = getComputedStyle(original);
    const properties = [
      "box-sizing",
      "position",
      "inset",
      "width",
      "height",
      "margin",
      "padding",
      "border",
      "border-radius",
      "background-color",
      "color",
      "font-size",
      "font-weight",
      "line-height",
    ];
    element.setAttribute("data-antgo-masonry-surface", String(i));
    css += `${selector} [data-antgo-masonry-surface="${i}"]{${properties.map((name) => `${name}:${before.getPropertyValue(name)};`).join("")}}`;
  }
  node.inert = true;
  node.setAttribute("aria-hidden", "true");
  node.dataset.antgoMasonryLeave = String(index);
  const saved = exiting.get(source);
  if (!saved) return { node, css };
  return {
    node,
    css,
    previous: {
      motion: saved.motion.snapshot(),
      transitions: captureLayoutTransitions(source, ["opacity"]),
    },
  };
}

export function projectItems(
  root: HTMLElement,
  previous: HTMLElement | undefined,
  oldKeys: Key[],
  keys: Key[],
) {
  projected.delete(root);
  if (!previous || previous === root) return;
  const prior = new Map<string, HTMLElement>();
  for (const node of previous.children) {
    if (!(node instanceof HTMLElement)) continue;
    const outgoing = exiting.get(node);
    if (outgoing) {
      prior.set(outgoing.key, node);
      continue;
    }
    if (node.dataset.antgoMasonryOwner !== previous.id) continue;
    const key = oldKeys[Number(node.dataset.antgoMasonryItem)];
    if (key !== undefined) prior.set(String(key), node);
  }
  const diff = diffKeys(
    [...prior.keys()].map((key) => ({ key })),
    keys.map((key) => ({ key })),
  );
  const frame: Frame = { order: diff.map(({ key }) => key), leaving: new Map(), moving: new Map() };
  for (const [index, { key, status }] of diff.entries()) {
    const source = prior.get(key);
    if (!source) continue;
    if (status === "remove") frame.leaving.set(key, departure(source, root.id, index));
    else if (!exiting.has(source)) {
      const effects = captureLayoutTransitions(source, ["top", "left", "right", "opacity"]);
      if (effects.length) frame.moving.set(key, effects);
    }
  }
  if (frame.leaving.size || frame.moving.size) projected.set(root, frame);
}

export function transferItems(
  root: HTMLElement,
  rows: Map<string, { node: HTMLElement }>,
  signal: AbortSignal,
  prefix: string,
  itemClass: string,
  enabled: boolean,
) {
  const frame = projected.get(root);
  projected.delete(root);
  if (!frame || !enabled) return;
  for (const [key, effects] of frame.moving) {
    const row = rows.get(key);
    if (row) restoreLayoutTransitions(root, row.node, "data-antgo-masonry-item", effects, signal);
  }
  let anchor: HTMLElement | null = null;
  for (const key of frame.order.reverse()) {
    const current = rows.get(key);
    if (current) {
      anchor = current.node;
      continue;
    }
    const outgoing = frame.leaving.get(key);
    if (!outgoing) continue;
    const { node, css } = outgoing;
    const release = ownSemanticStyle(
      root,
      css,
      "motion",
      `masonry-leave-${node.dataset.antgoMasonryLeave}`,
    );
    const motion = createPopupMotion({
      signal,
      name: () => `${prefix}-item-fade`,
      enabled: () => enabled,
      commit: (action) => {
        action();
        paint();
      },
    });
    const clear = () => {
      signal.removeEventListener("abort", clear);
      exiting.delete(node);
      motion.dispose();
      release();
      node.remove();
    };
    const paint = () => {
      if (!motion.displayed()) return clear();
      node.className = [`${prefix}-item`, itemClass, ...motion.classes()].filter(Boolean).join(" ");
      motion.afterPaint();
    };
    signal.addEventListener("abort", clear, { once: true });
    motion.bind(node);
    exiting.set(node, { key, motion });
    if (outgoing.previous) {
      motion.restore(outgoing.previous.motion);
    } else {
      motion.seed(true);
      motion.sync(false);
    }
    root.insertBefore(node, anchor);
    anchor = node;
    paint();
    if (outgoing.previous)
      restoreLayoutTransitions(
        root,
        node,
        "data-antgo-masonry-leave",
        outgoing.previous.transitions,
        signal,
      );
  }
}
