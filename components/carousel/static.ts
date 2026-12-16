import type { CarouselConfig } from "../../internal/browser/generated/protocol";
import type { ComponentContext } from "../../internal/browser/runtime/lifecycle";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";

// A grouped slide can own multiple row roots. Move the entire lazy fragment
// together and let the caller mount its children after insertion.
export function reveal(row: HTMLElement) {
  const source = row.querySelector<HTMLTemplateElement>(
    ":scope > template[data-antgo-carousel-lazy]",
  );
  if (!source) return false;
  if (!source.content.firstElementChild) throw Error("carousel: missing lazy body");
  row.replaceChildren(source.content);
  return true;
}

// Slick's explicit "unslick" breakpoint renders the original children directly.
// Keep their DOM identities while the track and its clones are detached.
export function staticLayout(
  root: HTMLElement,
  inner: HTMLElement,
  list: HTMLElement,
  track: HTMLElement,
  physical: Map<number, HTMLDivElement>,
  c: CarouselConfig,
  context: ComponentContext,
) {
  const homes = new Map<HTMLElement, HTMLElement>();
  const styles = c.slides.flatMap((slide, index) =>
    slide.style ? [{ ...slide.style, part: `child-${index}` }] : [],
  );
  const css = prepareSemanticStyle(
    root.id,
    [{ key: "static", classNames: {}, styles }],
    styles.map((item) => item.part),
    { ownerWeight: 8, ownedParts: true },
  ).css;
  return {
    show() {
      if (list.parentElement !== inner) return;
      const originals = [...physical.values()]
        .filter((node) => node.dataset.antgoCarouselRole === "original")
        .sort(
          (a, b) => Number(a.dataset.antgoCarouselSource) - Number(b.dataset.antgoCarouselSource),
        );
      const children: HTMLElement[] = [];
      for (const row of originals) {
        reveal(row);
        for (const item of row.querySelectorAll<HTMLElement>(
          ":scope > div > [data-antgo-carousel-child]",
        )) {
          if (!item.parentElement || Number(item.dataset.antgoCarouselChild) !== children.length)
            throw Error("carousel: invalid original slide order");
          homes.set(item, item.parentElement);
          children.push(item);
        }
      }
      if (children.length !== c.slides.length) throw Error("carousel: missing original slide");
      for (const [index, item] of children.entries()) {
        item.removeAttribute("tabindex");
        item.dataset.antgoSemanticPart = `child-${index}`;
        item.dataset.antgoSemanticPartOwner = root.id;
        inner.append(item);
        context.mountOwned(item);
      }
      for (const row of [...track.children]) {
        if (row instanceof HTMLElement && row.dataset.antgoCarouselRole === "original") continue;
        context.destroyOwned(row);
        row.remove();
      }
      list.remove();
      inner.removeAttribute("dir");
      inner.removeAttribute("data-antgo-semantic-part");
      inner.className = `regular slider ${c.callerClass}`.trim();
      inner.dataset.antgoCarouselStatic = "true";
    },
    hide() {
      if (list.parentElement === inner) return;
      for (const [item, parent] of homes) {
        item.tabIndex = -1;
        delete item.dataset.antgoSemanticPart;
        delete item.dataset.antgoSemanticPartOwner;
        parent.append(item);
      }
      homes.clear();
      delete inner.dataset.antgoCarouselStatic;
      inner.dataset.antgoSemanticPart = "inner";
      inner.append(list);
    },
    css: css || "/* Carousel static layout */",
  };
}
