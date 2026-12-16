import type { ComponentContext } from "../../internal/browser/runtime/lifecycle";

// Preserve the physical Go controls when a breakpoint hides or shortens the
// list. Keeping dormant rows in a template also supports public remounts.
export function pagingControls(root: HTMLElement, inner: HTMLElement, context: ComponentContext) {
  const source = root.querySelector<HTMLTemplateElement>(
    ":scope > template[data-antgo-carousel-dots-source]",
  );
  if (!source) return;
  const bank = root.querySelector<HTMLTemplateElement>(
    ":scope > template[data-antgo-carousel-page-source]",
  );
  const wrapper =
    inner.querySelector<HTMLElement>(":scope > [data-antgo-carousel-dots]") ??
    source.content.firstElementChild;
  if (
    !bank ||
    !(wrapper instanceof HTMLElement) ||
    !wrapper.hasAttribute("data-antgo-carousel-dots")
  )
    throw Error("carousel: missing custom paging root");
  const parent = wrapper.querySelector<HTMLElement>("[data-antgo-carousel-page]")?.parentElement;
  if (!parent) throw Error("carousel: missing custom paging list");
  const pages = [...parent.children, ...bank.content.children]
    .filter(
      (n): n is HTMLElement =>
        n instanceof HTMLElement && n.hasAttribute("data-antgo-carousel-page"),
    )
    .sort((a, b) => Number(a.dataset.antgoCarouselPage) - Number(b.dataset.antgoCarouselPage));
  for (const [index, node] of pages.entries()) {
    if (
      node.dataset.antgoCarouselPage !== String(index) ||
      node.firstElementChild?.getAttribute("data-antgo-carousel-dot") !== String(index)
    )
      throw Error("carousel: invalid custom paging index");
  }
  return {
    reconcile(count: number) {
      if (count > pages.length) throw Error("carousel: missing custom paging source");
      const attached = wrapper.parentElement === inner;
      if (!count) {
        if (attached) {
          context.destroyOwned(wrapper);
          source.content.append(wrapper);
        }
        return;
      }
      for (const [i, node] of pages.entries()) {
        if (i < count && node.parentElement !== parent) {
          // A custom wrapper may have its own content after the supplied items.
          // New pages belong immediately after the previous page in that slot.
          const previous = pages[i - 1];
          if (!previous || previous.parentElement !== parent)
            throw Error("carousel: missing previous custom page");
          previous.after(node);
          if (attached) context.mountOwned(node);
        } else if (i >= count && node.parentElement === parent) {
          if (attached) context.destroyOwned(node);
          bank.content.append(node);
        }
      }
      if (!attached) {
        inner.append(wrapper);
        context.mountOwned(wrapper);
      }
    },
    visible() {
      if (wrapper.parentElement !== inner) return [];
      return pages.filter((n) => n.parentElement === parent);
    },
  };
}
