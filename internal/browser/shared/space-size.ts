import type { SpaceGap, SpaceSize } from "../generated/protocol";

function gap(value: SpaceGap): string | number {
  if ((value.preset === undefined) === (value.number === undefined))
    throw Error("space: gap requires exactly one scalar");
  if (value.preset !== undefined) return value.preset;
  if (
    value.number === undefined ||
    !Number.isFinite(value.number) ||
    Math.abs(value.number) > Number.MAX_SAFE_INTEGER
  )
    throw Error("space: unsafe gap");
  return value.number;
}
export function validateSpaceSize(size: SpaceSize): void {
  const h = gap(size.horizontal),
    v = gap(size.vertical);
  if (!size.pair && h !== v) throw Error("space: unequal scalar size");
}
