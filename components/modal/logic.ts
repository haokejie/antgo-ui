import type { ComputedValue } from "../../internal/browser/generated/protocol";
import { readComputed } from "../../internal/browser/shared/computed";

export type Dimension = number | string | null | undefined;
export const breakpoints = ["xs", "sm", "md", "lg", "xl", "xxl", "xxxl"] as const;
export function dimension(value: unknown): Dimension {
  if (value === undefined || value === null || typeof value === "string") return value;
  if (
    typeof value === "number" &&
    Number.isFinite(value) &&
    Math.abs(value) <= Number.MAX_SAFE_INTEGER
  )
    return value;
  throw Error("modal: invalid finite dimension");
}
export function decode(value: ComputedValue): Dimension {
  return dimension(readComputed(value));
}
export function scalar(value: Dimension): string {
  return typeof value === "number" ? `${value}px` : (value ?? "");
}
export function normalAction(
  kind: "ok" | "cancel",
  confirmLoading: boolean,
  callback: () => void,
  closableClose: () => void,
): void {
  if (kind === "cancel" && confirmLoading) return;
  callback();
  closableClose();
}
// rc-dialog Content/onPrepare reads page offset once, preserving fractional BCR.
export function transformOrigin(
  mouse: { x: number; y: number } | null,
  rect: { left: number; top: number },
  scroll: { x: number; y: number },
): string {
  if (!mouse || !(mouse.x || mouse.y)) return "";
  return `${mouse.x - (rect.left + scroll.x)}px ${mouse.y - (rect.top + scroll.y)}px`;
}
