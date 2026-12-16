import { parseCarouselConfig } from "../../internal/browser/generated/protocol";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { settings, stylePlan } from "./logic";
export function read(root: HTMLElement) {
  const c = parseCarouselConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    prefix = componentPrefix(root);
  if (!root.id || root.dataset.antgoCarouselOwner !== root.id)
    throw Error("carousel: invalid root");
  for (const n of [c.settings.slidesToScroll, c.settings.slidesToShow, c.settings.touchThreshold])
    if (!Number.isFinite(n) || n <= 0) throw Error("carousel: expected positive count/threshold");
  for (const n of [c.settings.speed, c.settings.autoplaySpeed, c.settings.edgeFriction])
    if (!Number.isFinite(n) || n < 0) throw Error("carousel: invalid speed/friction");
  if (
    c.settings.variableWidth &&
    c.slides.some(
      (slide) => slide.width === undefined || !Number.isFinite(slide.width) || slide.width <= 0,
    )
  )
    throw Error("carousel: invalid variable slide width");
  const rows = c.settings.rows ?? 1,
    columns = c.settings.slidesPerRow ?? 1;
  if (
    !Number.isSafeInteger(rows) ||
    !Number.isSafeInteger(columns) ||
    rows < 1 ||
    columns < 1 ||
    !Number.isSafeInteger(rows * columns) ||
    (c.settings.variableWidth && rows * columns > 1)
  )
    throw Error("carousel: invalid rows or slidesPerRow");
  const widths = new Set<number>();
  for (const bp of c.responsive ?? []) {
    if (!Number.isInteger(bp.maxWidth) || bp.maxWidth <= 0 || widths.has(bp.maxWidth))
      throw Error("carousel: invalid responsive breakpoint");
    if (bp.unslick && Object.keys(bp).some((k) => k !== "maxWidth" && k !== "unslick"))
      throw Error("carousel: invalid unslick overrides");
    widths.add(bp.maxWidth);
    for (const count of [bp.slidesToShow, bp.slidesToScroll])
      if (count !== undefined && (!Number.isInteger(count) || count <= 0))
        throw Error("carousel: invalid responsive slide count");
  }
  settings(c);
  stylePlan(root.id, c);
  validateDOMEvents(c.events);
  return { c, prefix };
}
