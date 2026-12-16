import type {
  SemanticStyle,
  TourConfig,
  TourStep,
} from "../../internal/browser/generated/protocol";
import { prepareSemanticStyle, quote } from "../../internal/browser/shared/semantic-styles";
import { cssValue } from "../../internal/browser/theme/css";
import { type Gap, type Props, panelIcon, resolve } from "./native_gen.mjs";
export const parts = [
  "root",
  "cover",
  "close",
  "mask",
  "section",
  "footer",
  "actions",
  "indicator",
  "indicators",
  "header",
  "title",
  "description",
];
export function prepareRules(input: { props: Props; step: NonNullable<Props["steps"]>[number] }) {
  const resolved = resolve({ ...input.props, steps: [input.step] }, 0, true, "element");
  const mask = resolved.mergedMaskStyle;
  return {
    placement: input.step.placement ?? input.props.placement ?? "",
    arrow: !!resolved.mergedArrow,
    pointAtCenter: resolved.arrowPointAtCenter === true,
    mask: resolved.mergedShowMask,
    maskColor: mask?.color ?? "rgba(0,0,0,0.5)",
    maskProperties: mask?.style ?? {},
    scroll: resolved.mergedScrollIntoViewOptions,
    closable: resolved.mergedClosable !== null,
    closeAttrs: resolved.mergedClosable ?? {},
    icon: panelIcon(resolved.mergedClosable, "@default"),
  };
}
export function sourceProps(c: TourConfig, step: TourStep | undefined): Props {
  return {
    steps: c.steps.map(() => ({})),
    keyboard: c.keyboard,
    getPopupContainer: c.inline ? false : undefined,
    ...(step
      ? {
          steps: c.steps.map((s) => ({
            placement: s.placement || undefined,
            arrow: s.pointAtCenter ? { pointAtCenter: true } : s.arrow,
            mask: s.mask,
            closable: s.closable,
          })),
        }
      : {}),
  };
}
export function gapConfig(c: TourConfig): Gap {
  return { offset: [c.gap.offsetX, c.gap.offsetY], radius: c.gap.radius };
}
function declarations(style: SemanticStyle): [string, string, string][] {
  return (style.order ?? Object.keys(style.properties).sort()).map((name) => [
    name,
    cssValue(style.properties[name] ?? ""),
    "",
  ]);
}
export function stylePlan(id: string, c: TourConfig) {
  const owner = quote(id),
    rules: { selector: string; declarations: [string, string, string][] }[] = [];
  const add = (selector: string, style: SemanticStyle) =>
    rules.push({ selector, declarations: declarations(style) });
  for (let i = 0; i < c.steps.length; i++) {
    const step = c.steps[i];
    if (!step) continue;
    const root = `[data-antgo-tour-popup="${owner}"][data-antgo-tour-step="${i}"]`.repeat(8);
    for (const style of step.semantics.styles)
      if (style.part !== "root" && style.part !== "mask")
        add(
          `${root} [data-antgo-tour-part="${quote(style.part)}"][data-antgo-tour-part-owner="${owner}"]`,
          style,
        );
    add(root, step.popupStyle);
    const mask = `[data-antgo-tour-mask="${owner}"][data-antgo-tour-step="${i}"]`.repeat(8);
    add(mask, step.maskStyle);
    for (const style of step.maskSemantics.styles) if (style.part === "mask") add(mask, style);
  }
  return prepareSemanticStyle(id, [], parts, {}, undefined, rules);
}

export function prepareStyle(input: { id: string; config: TourConfig }) {
  return { css: stylePlan(input.id, input.config).css };
}
