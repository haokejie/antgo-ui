import type { TooltipAlign } from "../generated/protocol";
import { type Area, computeAlign, type Rect } from "./geometry";
export function rect(node: Element): Rect {
  const r = node.getBoundingClientRect();
  return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
}
// Reading overflow on every ancestor while mounting closed popups forces
// layout between table rows. Capture real scrolls instead, including those
// from containers that become scrollable after the trigger is mounted.
export function watchPopupScroll(
  trigger: HTMLElement,
  schedule: () => void,
  signal: AbortSignal,
  currentPopup?: () => HTMLElement | undefined,
  owner: HTMLElement = trigger,
) {
  // Nested menu titles start in template.content, whose document has no
  // window. Subscribe on the live owner and test ancestry after insertion.
  const doc = owner.ownerDocument;
  const view = doc.defaultView;
  if (!view) throw Error("floating: missing window");
  const onScroll = ({ target }: Event) => {
    if (target === doc || target === view) {
      schedule();
      return;
    }
    if (!(target instanceof Element)) return;
    // Scrolling a time column must not restart alignment of its own panel.
    const popup = currentPopup?.();
    if (
      (target !== trigger && target.contains(trigger)) ||
      (popup && target !== popup && target.contains(popup))
    )
      schedule();
  };
  const options = { capture: true, passive: true, signal };
  view.addEventListener("scroll", onScroll, options);
  const tree = owner.getRootNode();
  if (tree instanceof ShadowRoot) tree.addEventListener("scroll", onScroll, options);
}

function scrollers(node: Element): HTMLElement[] {
  const result: HTMLElement[] = [];
  let n = node.parentElement;
  while (n) {
    const s = getComputedStyle(n);
    if (
      [s.overflow, s.overflowX, s.overflowY].some((v) =>
        ["hidden", "scroll", "clip", "auto"].includes(v),
      )
    )
      result.push(n);
    n = n.parentElement;
  }
  return result;
}
const toNum = (n: number, defaultValue = 1) => (Number.isNaN(n) ? defaultValue : n);
const num = (v: string) => toNum(parseFloat(v), 0);
function visible(initial: Area, list: HTMLElement[]): Area {
  const out = { ...initial };
  for (const e of list) {
    if (e === document.body || e === document.documentElement) continue;
    const s = getComputedStyle(e),
      r = e.getBoundingClientRect(),
      sx = toNum(Math.round((r.width / e.offsetWidth) * 1000) / 1000),
      sy = toNum(Math.round((r.height / e.offsetHeight) * 1000) / 1000);
    const clip = s.overflow === "clip" ? num(s.overflowClipMargin) : 0;
    out.left = Math.max(out.left, r.left + num(s.borderLeftWidth) * sx - clip * sx);
    out.top = Math.max(out.top, r.top + num(s.borderTopWidth) * sy - clip * sy);
    out.right = Math.min(
      out.right,
      r.left + (e.clientWidth + num(s.borderLeftWidth)) * sx + clip * sx,
    );
    out.bottom = Math.min(
      out.bottom,
      r.top + (e.clientHeight + num(s.borderTopWidth)) * sy + clip * sy,
    );
  }
  return out;
}
// Clipped popups keep their owner selector and specificity during both reads.
export function clippedMeasurementCSS(selector: string) {
  return `${selector}[data-antgo-floating-measure="start"]{left:0!important;top:0!important;right:auto!important;bottom:auto!important;overflow:hidden!important}${selector}[data-antgo-floating-measure="mirror"]{left:auto!important;top:auto!important;right:0!important;bottom:0!important;overflow:hidden!important}`;
}

export function measureAlign(
  popup: HTMLElement,
  target: HTMLElement | [number, number],
  align: TooltipAlign,
  flips: Record<string, boolean>,
  writeMeasurement: (extra: string) => void,
) {
  // @rc-component/trigger useAlign returns without publishing new offsets when
  // its DOM target is invisible. Fixed-position HTML targets can have no offset
  // parent, so retain the same nonzero-rect branch as util/Dom/isVisible.
  if (!Array.isArray(target) && !target.offsetParent) {
    const bounds = target.getBoundingClientRect();
    if (!bounds.width && !bounds.height) return undefined;
  }
  const original = popup.dataset.antgoFloatingMeasure;
  const placeholder = document.createElement("div"),
    css = getComputedStyle(popup);
  // A new attribute-only rule can invalidate the whole document in Gecko.
  // Address just this measurement box without changing selector specificity.
  placeholder.className = `antgo-floating-placeholder-${crypto.randomUUID()}`;
  writeMeasurement(
    `.${placeholder.className}{left:${popup.offsetLeft}px;top:${popup.offsetTop}px;position:${css.position};width:${popup.offsetWidth}px;height:${popup.offsetHeight}px}`,
  );
  const errors: unknown[] = [];
  let result: ReturnType<typeof computeAlign> | undefined;
  try {
    popup.parentElement?.append(placeholder);
    popup.dataset.antgoFloatingMeasure = "start";
    const p = rect(popup),
      css = getComputedStyle(popup);
    const sx = Math.round((p.width / parseFloat(css.width)) * 1000) / 1000,
      sy = Math.round((p.height / parseFloat(css.height)) * 1000) / 1000;
    if (!Number.isFinite(sx) || !Number.isFinite(sy) || sx === 0 || sy === 0)
      throw Error("floating: popup is not measurable");
    popup.dataset.antgoFloatingMeasure = "mirror";
    const mirror = rect(popup);
    const t = Array.isArray(target)
      ? { x: target[0], y: target[1], width: 0, height: 0, right: target[0], bottom: target[1] }
      : rect(target);
    const doc = popup.ownerDocument.documentElement;
    const list = scrollers(popup),
      v = visible({ left: 0, top: 0, right: doc.clientWidth, bottom: doc.clientHeight }, list),
      s = visible(
        {
          left: -doc.scrollLeft,
          top: -doc.scrollTop,
          right: doc.scrollWidth - doc.scrollLeft,
          bottom: doc.scrollHeight - doc.scrollTop,
        },
        list,
      );
    const first = align.htmlRegion === "visibleFirst";
    let area = v;
    if (align.htmlRegion === "scroll" || first) area = s;
    result = computeAlign(p, t, mirror, align, area, v, first ? v : area, first, sx, sy, flips);
  } catch (error) {
    errors.push(error);
  }
  const attempt = (f: () => void) => {
    try {
      f();
    } catch (e) {
      errors.push(e);
    }
  };
  attempt(() => placeholder.remove());
  attempt(() => writeMeasurement(""));
  attempt(() => {
    if (original === undefined) delete popup.dataset.antgoFloatingMeasure;
    else popup.dataset.antgoFloatingMeasure = original;
  });
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1)
    throw new AggregateError(errors, "floating: measurement and cleanup failed");
  if (!result) throw Error("floating: missing result");
  return result;
}
