import {
  createPopupMotion,
  type PopupMotionOptions,
} from "../../internal/browser/shared/css-motion";

// Pane and overflow animations use the same CSSMotion frame queue as Dropdown.
// Only remove classes the animation actually inserted, preserving caller classes.
export function tabMotion(options: PopupMotionOptions, initial: boolean) {
  const motion = createPopupMotion(options);
  motion.seed(initial);
  let added: string[] = [];
  const paint = (node: HTMLElement | undefined) => {
    motion.bind(node);
    if (node) {
      node.classList.remove(...added);
      added = motion.classes().filter((name) => !node.classList.contains(name));
      node.classList.add(...added);
      motion.afterPaint();
    } else {
      added = [];
    }
  };
  return {
    ...motion,
    paint,
    checkpoint() {
      const restore = motion.checkpoint();
      const previous = added;
      return () => {
        added = previous;
        restore();
      };
    },
  };
}
