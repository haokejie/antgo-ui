import { expect, type Page } from "../../../tools/web/testing";

// Compare the final color after focus and hover transitions on each page.
export async function waitForTransitions(page: Page, selectors: string[]) {
  await expect
    .poll(() =>
      page.evaluate((selectors) => {
        const roots = selectors.flatMap((selector) => [...document.querySelectorAll(selector)]);
        return roots
          .flatMap((node) => node.getAnimations({ subtree: true }))
          .filter(
            (animation) =>
              animation instanceof CSSTransition &&
              (animation.pending || animation.playState === "running"),
          ).length;
      }, selectors),
    )
    .toBe(0);
}
