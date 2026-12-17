import type { ComputedValue } from "../../internal/browser/generated/protocol";
import { readComputed } from "../../internal/browser/shared/computed";
export type Dimension = number | string | null | undefined;
export type Placement = "left" | "right" | "top" | "bottom";
export function dimension(value: unknown): asserts value is Dimension {
  if (
    value !== undefined &&
    value !== null &&
    typeof value !== "string" &&
    (typeof value !== "number" ||
      !Number.isFinite(value) ||
      Math.abs(value) > Number.MAX_SAFE_INTEGER)
  )
    throw Error("drawer: invalid dimension");
}
export function decode(value: ComputedValue): Dimension {
  const decoded = readComputed(value);
  dimension(decoded);
  return decoded;
}
// rc-drawer parseWidthHeight保留百分比，完整数值或px字符串转为number。
export function parseSize(value: Dimension): Dimension {
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value.replace(/px$/i, ""));
    if (!Number.isNaN(n)) return n;
  }
  return value;
}
export function size(
  size: Dimension,
  width: Dimension,
  height: Dimension,
  defaultSize: Dimension,
  current: Dimension,
  placement: Placement,
): Dimension {
  let declared: Dimension;
  if (typeof size === "number") declared = size;
  else if (size === "large") declared = 736;
  else if (size === "default") declared = 378;
  else if (typeof size === "string") declared = /^\d+(\.\d+)?$/.test(size) ? Number(size) : size;
  else declared = placement === "left" || placement === "right" ? width : height;
  const legacy = placement === "left" || placement === "right" ? width : height;
  return parseSize(
    declared ??
      legacy ??
      current ??
      defaultSize ??
      (placement === "left" || placement === "right" ? 378 : undefined),
  );
}
export function resized(
  start: number,
  origin: number,
  position: number,
  placement: Placement,
  max: number | undefined,
): number {
  let delta = position - origin;
  if (placement === "right" || placement === "bottom") delta = -delta;
  let result = Math.max(0, start + delta);
  if (max && result > max) result = max;
  return result;
}
export function pushTransform(placement: Placement, distance: Dimension): string {
  if (!distance) return "";
  if (placement === "left") return `translateX(${distance}px)`;
  if (placement === "top") return `translateY(${distance}px)`;
  if (placement === "bottom") return `translateY(${-Number(distance)}px)`;
  return `translateX(${-Number(distance)}px)`;
}
