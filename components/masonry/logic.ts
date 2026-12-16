import type {
  ComputedValue,
  SemanticState,
  SemanticStyle,
} from "../../internal/browser/generated/protocol";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { isRecord } from "../../internal/browser/shared/schema";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import {
  type ItemHeight,
  type Key,
  nativeColumns,
  nativeGutter,
  nativeItemStyle,
  nativePositions,
} from "./native_gen.mjs";

export { diffKeys, parseKeys } from "./native_gen.mjs";
export type Item = { key: ComputedValue; data: ComputedValue; render: boolean };
export type Options = {
  items: Item[];
  columns: ComputedValue;
  gutter: ComputedValue;
  rootPrefix: string;
  semantics: SemanticState[];
};
export function keyOf(item: Item): Key {
  const value = readComputed(item.key);
  if (typeof value !== "string" && typeof value !== "number")
    throw Error("masonry: invalid item key");
  return value;
}
export function recordOf(item: Item): Record<string, unknown> {
  const raw = readComputed(item.data);
  if (!isRecord(raw)) throw Error("masonry: item data must be an object");
  return raw;
}
export function configLayout(
  columns: ComputedValue,
  gutter: ComputedValue,
  screens: Record<string, boolean>,
) {
  const count = nativeColumns(readComputed(columns), screens);
  const [rawHorizontal, rawVertical] = nativeGutter(readComputed(gutter), screens);
  const horizontal = rawHorizontal === undefined ? 0 : rawHorizontal,
    vertical = rawVertical === undefined ? horizontal : rawVertical;
  return { count, horizontal, vertical };
}
export function positions(heights: ItemHeight[], count: number, vertical: unknown) {
  return nativePositions(heights, count, vertical);
}
const cssName = (name: string) =>
  name.startsWith("--") ? name : name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
export function inlineStyle(part: string, raw: Record<string, unknown>): SemanticStyle {
  const properties: Record<string, string> = {},
    order: string[] = [];
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined || value === null || typeof value === "boolean" || value === "")
      continue;
    const name = cssName(key);
    properties[name] = typeof value === "number" ? `${value}px` : String(value);
    order.push(name);
  }
  return { part, properties, order };
}
function merge(part: string, ...layers: SemanticStyle[]): SemanticStyle {
  const properties: Record<string, string> = {},
    order: string[] = [];
  for (const layer of layers)
    for (const name of layer.order ?? Object.keys(layer.properties).sort()) {
      if (!Object.hasOwn(properties, name)) order.push(name);
      properties[name] = layer.properties[name] ?? "";
    }
  return { part, properties, order };
}
const blank = (part: string): SemanticStyle => ({ part, properties: {}, order: [] });
export function presentation(
  owner: string,
  config: Options,
  point: string,
  heights: ItemHeight[],
  visible: boolean,
  motion: ReadonlyMap<string, string[]> = new Map(),
) {
  const screens = screensFor(point),
    layout = configLayout(config.columns, config.gutter, screens);
  const [itemPositions, height] = positions(heights, layout.count, layout.vertical);
  const semantic = config.semantics.find((state) => state.key === point);
  if (!semantic) throw Error("masonry: missing semantic profile");
  const root = semantic.styles.find((s) => s.part === "root") ?? blank("root"),
    item = semantic.styles.find((s) => s.part === "item") ?? blank("item");
  const styles: SemanticStyle[] = [merge("root", inlineStyle("", { height }), root)],
    parts = ["root"],
    rows = [];
  if (visible)
    for (const [index, source] of config.items.entries()) {
      const key = keyOf(source),
        position = itemPositions.get(key),
        column = position?.column ?? 0;
      const geometry = nativeItemStyle(
        config.rootPrefix,
        layout.horizontal,
        layout.count,
        column,
        position ?? {},
      );
      const part = `item-${index}`;
      parts.push(part);
      styles.push(merge(part, item, inlineStyle("", geometry)));
      rows.push({
        index,
        key,
        column,
        position,
        className: [semantic.classNames.item ?? "", ...(motion.get(String(key)) ?? [])]
          .filter(Boolean)
          .join(" "),
      });
    }
  const states: SemanticState[] = [{ key: point, classNames: {}, styles }];
  const prepared = prepareSemanticStyle(owner, states, parts, { ownedParts: true, ownerWeight: 8 });
  return {
    layout,
    positions: itemPositions,
    height,
    rows,
    semantic,
    styles: states,
    parts,
    css: prepared.css,
    prepared,
  };
}
export const pointKeys = [
  "ssr",
  "none",
  "xs",
  ...["sm", "md", "lg", "xl", "xxl", "xxxl"].flatMap((p) => [p, `${p}-xs`]),
];
export function screensFor(point: string): Record<string, boolean> {
  if (!pointKeys.includes(point)) throw Error("masonry: invalid breakpoint");
  const names = ["xs", "sm", "md", "lg", "xl", "xxl", "xxxl"],
    index = names.indexOf(point.split("-")[0] ?? "");
  return Object.fromEntries(
    names.map((name, i) => [
      name,
      name === "xs" ? point === "xs" || point.endsWith("-xs") : i > 0 && i <= index,
    ]),
  );
}
export function prepareSSR(input: { id: string; config: Options }) {
  const result = presentation(input.id, input.config, "ssr", [], false);
  return {
    columns: result.layout.count,
    css: result.css,
    parts: result.parts,
    styles: result.styles,
    height: result.height,
  };
}
export function resolveColumns(input: { columns: ComputedValue; point: string }) {
  return nativeColumns(readComputed(input.columns), screensFor(input.point));
}
export function encodeData(items: unknown[]) {
  return items.map((item) => computedValue(item));
}
