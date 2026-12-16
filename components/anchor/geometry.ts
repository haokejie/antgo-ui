import type { ScrollTarget } from "../../internal/browser/shared/scroll";

export const targetID = (href: string): string | null =>
  /#([^\t\r\n\f\v]+)$/.exec(href)?.[1] ?? null;

export function offsetTop(element: HTMLElement, container: ScrollTarget): number {
  if (!element.getClientRects().length) return 0;
  const rect = element.getBoundingClientRect();
  if (rect.width || rect.height) {
    if (container === window) return rect.top - element.ownerDocument.documentElement.clientTop;
    if (!(container instanceof HTMLElement)) throw Error("anchor: container is not available");
    return rect.top - container.getBoundingClientRect().top;
  }
  return rect.top;
}

export function currentAnchor(
  sections: readonly { href: string; top: number; offset?: number }[],
  offset: number,
  bounds = 5,
): string {
  let selected: { href: string; top: number } | undefined;
  for (const section of sections)
    if (
      section.top <= (section.offset ?? offset) + bounds &&
      (!selected || section.top > selected.top)
    )
      selected = section;
  return selected?.href ?? "";
}
