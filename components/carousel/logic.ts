import type { CarouselBreakpoint, CarouselConfig } from "../../internal/browser/generated/protocol";
import { prepareSemanticStyle, quote } from "../../internal/browser/shared/semantic-styles";
import { cssValue } from "../../internal/browser/theme/css";
import {
  type CSS,
  canGoNext,
  defaultSettings,
  dots,
  getOnDemandLazySlides,
  initialState,
  type Settings,
  type SlideInput,
  type Spec,
  type State,
  slideDescriptors,
  sliderSettings,
  ssrInit,
} from "./native_gen.mjs";
export function responsiveConfig(c: CarouselConfig, bp: CarouselBreakpoint): CarouselConfig {
  const { maxWidth: _, dots: visible, unslick, ...overrides } = bp;
  if (unslick)
    return { ...c, dots: false, settings: { ...c.settings, arrows: false, autoplay: false } };
  return { ...c, dots: visible ?? c.dots, settings: { ...c.settings, ...overrides } };
}
function originalChildren(c: CarouselConfig): number | SlideInput[] {
  return c.settings.variableWidth
    ? c.slides.map((slide) => ({ props: { style: { width: slide.width } } }))
    : c.slides.length;
}
// Settings and child order are immutable for each resolved breakpoint.
const projections = new WeakMap<CarouselConfig, ReturnType<typeof projectSlides>>();
function groupSlides(c: CarouselConfig) {
  const previous = projections.get(c);
  if (previous) return previous;
  const current = projectSlides(c);
  projections.set(c, current);
  return current;
}
function projectSlides(c: CarouselConfig) {
  const result = sliderSettings(
    {
      ...defaultSettings,
      ...c.settings,
      rtl: c.settings.rtl && !c.settings.vertical,
      variableWidth: !!c.settings.variableWidth && c.slides.length > 0,
      dots: c.dots,
      dotsClass: c.dotsClass,
      className: c.callerClass,
    },
    originalChildren(c),
  );
  if (result.settings === "unslick") throw Error("carousel: responsive unslick is not prepared");
  return { settings: result.settings, groups: result.groups };
}
export function settings(c: CarouselConfig): Settings {
  return groupSlides(c).settings;
}
export function slideCount(c: CarouselConfig): number {
  return groupSlides(c).groups.length;
}
export function slideChildren(c: CarouselConfig): number | SlideInput[] {
  return c.settings.variableWidth ? originalChildren(c) : slideCount(c);
}
export const spec = (c: CarouselConfig, state: State): Spec => ({
  ...settings(c),
  ...state,
  children: slideChildren(c),
});
export function initial(c: CarouselConfig): State {
  const p = settings(c),
    state = {
      ...initialState(),
      currentSlide: p.initialSlide,
      targetSlide: p.initialSlide || 0,
      slideCount: slideCount(c),
    };
  const seed = { ...p, ...state, children: slideChildren(c) };
  if (p.lazyLoad) state.lazyLoadedList = getOnDemandLazySlides(seed);
  return { ...state, ...ssrInit({ ...p, children: seed.children }, state) };
}
export function layout(c: CarouselConfig, state: State) {
  const p = spec(c, state),
    s = settings(c);
  return {
    slides: slideDescriptors(p),
    dots: !s.unslick && c.dots && (state.slideCount ?? 0) >= s.slidesToShow ? dots(p) : [],
    arrows: !s.unslick && s.arrows,
    previousDisabled:
      !s.infinite && (state.currentSlide === 0 || (state.slideCount ?? 0) <= s.slidesToShow),
    nextDisabled: !canGoNext(p),
    vertical: s.vertical,
    rtl: s.rtl,
    unslick: s.unslick,
  };
}
export const stylePlan = (id: string, c: CarouselConfig) =>
  prepareSemanticStyle(
    id,
    [
      {
        key: "static",
        classNames: {},
        styles: [
          c.innerStyle,
          {
            part: "root",
            properties: c.dotDuration ? { "--dot-duration": `${c.settings.autoplaySpeed}ms` } : {},
          },
        ],
      },
    ],
    ["root", "inner"],
    { ownerWeight: 8, ownedParts: true },
  );
function nativeStyle(selector: string, style: CSS) {
  let text = "";
  for (const [name, raw] of Object.entries(style)) {
    if (raw === null || raw === undefined) continue;
    const property = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`).replace(/^ms-/, "-ms-");
    let value = String(raw);
    if (typeof raw === "number") {
      if (!Number.isFinite(raw)) throw Error("carousel: nonfinite native style");
      if (raw !== 0 && name !== "opacity" && name !== "zIndex") value += "px";
    }
    text += `${property}:${cssValue(value)};`;
  }
  return text ? `${selector}{${text}}` : "";
}
export function presentation(
  id: string,
  c: CarouselConfig,
  state: State,
  adaptiveHeight?: number,
): string {
  const root = `[data-antgo-carousel-owner="${quote(id)}"]`.repeat(8),
    view = layout(c, state);
  let css = nativeStyle(`${root} [data-antgo-carousel-track]`, state.trackStyle);
  const list: CSS = {};
  if (view.vertical) list.height = state.listHeight;
  const p = settings(c);
  if (p.variableWidth || c.responsive?.length) {
    list.contain = "inline-size";
    css += `[data-antgo-carousel-owner="${quote(id)}"]{width:100%;min-width:0}`;
  }
  if (p.centerMode)
    list.padding = view.vertical ? `${p.centerPadding} 0px` : `0px ${p.centerPadding}`;
  if (adaptiveHeight !== undefined) list.height = adaptiveHeight;
  css += nativeStyle(`${root} [data-antgo-carousel-list]`, list);
  for (const slide of view.slides) {
    // Slick's fade offset uses measured slideWidth. Variable width SSR has no
    // such measurement yet, so its initial relative offset is unset.
    const style =
      p.fade && p.variableWidth && state.slideWidth === null
        ? { ...slide.style, left: undefined }
        : slide.style;
    css += nativeStyle(`${root} [data-antgo-carousel-slide="${slide.index}"]`, style);
  }
  if (view.arrows) css += `${root} [data-antgo-carousel-arrow]{display:block}`;
  if (view.dots.length) css += `${root} [data-antgo-carousel-dots]{display:block}`;
  css += `${root} [data-antgo-carousel-child]{width:${100 / p.slidesPerRow}%;display:inline-block}`;
  if (view.arrows) css += `${root} [data-antgo-carousel-custom-arrow]::after{display:none}`;
  return css || "/* Carousel presentation */";
}
export function prepare(input: { id: string; config: CarouselConfig }) {
  const c = input.config,
    state = initial(c),
    view = layout(c, state),
    indexes = new Set(view.slides.map((slide) => slide.index)),
    dormant = [];
  let maxDots = view.dots.length;
  for (const bp of c.responsive ?? []) {
    if (bp.unslick) continue;
    const effective = responsiveConfig(c, bp);
    const responsiveView = layout(effective, initial(effective));
    maxDots = Math.max(maxDots, responsiveView.dots.length);
    for (const slide of responsiveView.slides) {
      if (indexes.has(slide.index)) continue;
      indexes.add(slide.index);
      dormant.push({ ...slide, present: !settings(effective).lazyLoad });
    }
  }
  return {
    state,
    view,
    dormant,
    maxDots,
    groups: groupSlides(c).groups.map((group) =>
      group.props.children?.map((row) =>
        row.props.children?.map((item) => {
          if (!Number.isInteger(item.__sourceIndex))
            throw Error("carousel: invalid grouped source index");
          return item.__sourceIndex;
        }),
      ),
    ),
    semanticCSS: stylePlan(input.id, c).css,
    presentationCSS: presentation(input.id, c, state),
  };
}
