import type { ImageConfig, SemanticState } from "../../internal/browser/generated/protocol";
import { readComputed } from "../../internal/browser/shared/computed";
import { quote, semanticCSS } from "../../internal/browser/shared/semantic-styles";
export const parts = [
  "root",
  "image",
  "cover",
  "placeholder.progress.root",
  "placeholder.progress.content",
  "placeholder.progress.rail",
  "placeholder.progress.indicator",
];
export const previewParts = ["root", "mask", "body", "footer", "actions", "close"];
export function dimension(raw: ImageConfig["width"]): string | undefined {
  const value = readComputed(raw);
  if (value === undefined || value === null) return undefined;
  if (typeof value === "number" && Number.isFinite(value)) return `${value}px`;
  if (typeof value === "string") return value;
  throw Error("image: invalid dimension");
}
export function percent(value: number | undefined): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(100, Math.max(0, Math.round(value)))
    : undefined;
}
export function normalStates(config: ImageConfig): SemanticState[] {
  const value = percent(config.progressPercent);
  return config.semantics.map((state) => ({
    ...state,
    styles: state.styles.map((style) => {
      if (
        config.kind !== "progress" ||
        style.part !== "placeholder.progress.rail" ||
        value === undefined
      )
        return style;
      return {
        ...style,
        properties: { ...style.properties, "--progress-percent": `${value}%` },
        order: [...(style.order ?? Object.keys(style.properties)), "--progress-percent"],
      };
    }),
  }));
}
export function prepareSSR({ id, config }: { id: string; config: ImageConfig }) {
  dimension(config.width);
  dimension(config.height);
  let css = semanticCSS(id, normalStates(config), parts, { ownerWeight: 8 });
  if (config.kind === "progress")
    css += `[data-antgo-image-status="${quote(id)}"]{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}`;
  return {
    percent: percent(config.progressPercent),
    css,
    previewCSS: semanticCSS(`${id}-preview`, config.previewSemantics, previewParts, {
      ownerWeight: 8,
    }),
  };
}
export function selected(states: SemanticState[], open: boolean, current?: number): SemanticState {
  const key = states[0]?.key.includes(":") ? `${open}:${current}` : String(open);
  const state = states.find((s) => s.key === key);
  if (!state) throw Error("image: missing semantic state");
  return state;
}
