import type { ComputedValue } from "../../internal/browser/generated/protocol";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";

export type Dimension = number | string | null | undefined;
export type ShowIcon = "auto" | "true" | "false";
export type Panel = {
  size: ComputedValue;
  defaultSize: ComputedValue;
  min: ComputedValue;
  max: ComputedValue;
  resizable: boolean;
  collapseStart: boolean;
  collapseEnd: boolean;
  showCollapseIcon: ShowIcon;
  destroyOnHidden: boolean;
};
export type Item = Omit<Panel, "size" | "defaultSize" | "min" | "max"> & {
  size: Dimension;
  defaultSize: Dimension;
  min: Dimension;
  max: Dimension;
};
export function dimension(value: unknown): asserts value is Dimension {
  if (
    value !== null &&
    value !== undefined &&
    typeof value !== "string" &&
    (typeof value !== "number" ||
      !Number.isFinite(value) ||
      Math.abs(value) > Number.MAX_SAFE_INTEGER)
  )
    throw Error("splitter: expected a finite size or string");
}
export function decodePanels(panels: Panel[]): Item[] {
  return panels.map((panel) => {
    const values = [panel.size, panel.defaultSize, panel.min, panel.max].map((value) => {
      const decoded = readComputed(value);
      dimension(decoded);
      return decoded;
    });
    return { ...panel, size: values[0], defaultSize: values[1], min: values[2], max: values[3] };
  });
}
const percentage = (value: Dimension): value is string =>
  typeof value === "string" && value.endsWith("%");
export const getPercent = (value: string): number => Number(value.slice(0, -1)) / 100;

function fit(
  sizes: number[],
  mins: (number | undefined)[],
  maxs: (number | undefined)[],
): number[] {
  const low = sizes.map((size, index) => (size === 0 ? 0 : (mins[index] ?? 0))),
    high = sizes.map((size, index) => (size === 0 ? 0 : (maxs[index] ?? 1)));
  if (
    low.some((value, index) => value > (high[index] as number)) ||
    low.reduce((a, b) => a + b, 0) > 1 ||
    high.reduce((a, b) => a + b, 0) < 1
  )
    return sizes;
  const result = sizes.map((size, index) =>
      Math.min(high[index] as number, Math.max(low[index] as number, size)),
    ),
    total = result.reduce((a, b) => a + b, 0);
  if (total === 1) return result;
  const growing = total < 1,
    spaces = result.map((size, index) =>
      growing ? (high[index] as number) - size : size - (low[index] as number),
    ),
    available = spaces.reduce((a, b) => a + b, 0);
  return result.map((size, index) => size + (1 - total) * ((spaces[index] as number) / available));
}

// 固定useSizes/sizeUtil的归一化与不相容边界策略；SSR与客户端共用。
export function autoPercent(
  sizes: (number | undefined)[],
  mins: (number | undefined)[],
  maxs: (number | undefined)[],
): number[] {
  let total = 0;
  const empty: number[] = [];
  sizes.forEach((size, index) => {
    if (size === undefined) empty.push(index);
    else total += size;
  });
  const rest = 1 - total;
  if (sizes.length && !empty.length && total !== 1) {
    if (total === 0) return sizes.map(() => 1 / sizes.length);
    const scale = 1 / total;
    return fit(
      sizes.map((size) => (size as number) * scale),
      mins,
      maxs,
    );
  }
  if (rest < 0) {
    const scale = 1 / total;
    return sizes.map((size) => (size === undefined ? 0 : size * scale));
  }
  let sumMin = 0,
    sumMax = 0,
    limitMin = 0,
    limitMax = 1;
  for (const index of empty) {
    const min = mins[index] || 0,
      max = maxs[index] || 1;
    sumMin += min;
    sumMax += max;
    limitMin = Math.max(limitMin, min);
    limitMax = Math.min(limitMax, max);
  }
  if (sumMin > 1 && sumMax < 1)
    return sizes.map((size) => (size === undefined ? 1 / empty.length : size));
  const average = rest / empty.length;
  if (limitMin <= average && average <= limitMax)
    return sizes.map((size) => (size === undefined ? average : size));
  const result = [...sizes] as number[];
  let remaining = rest - sumMin;
  for (const index of empty) {
    const min = mins[index] || 0,
      max = maxs[index] || 1,
      add = Math.min(max - min, remaining);
    result[index] = min + add;
    remaining -= add;
  }
  return result;
}

export function resolveSizes(items: Item[], inner: Dimension[], container?: number) {
  const width = container || 0,
    props = items.map((item) => item.size),
    controlled = props.some((value) => value !== null && value !== undefined),
    sizes = controlled ? props : inner,
    mins = items.map((item) =>
      percentage(item.min) ? getPercent(item.min) : Number(item.min || 0) / width,
    ),
    maxs = items.map((item) =>
      percentage(item.max) ? getPercent(item.max) : Number(item.max || width) / width,
    ),
    input: (number | undefined)[] = [];
  for (let index = 0; index < items.length; index++) {
    const size = sizes[index];
    if (percentage(size)) input[index] = getPercent(size);
    else if (size || size === 0) {
      const number = Number(size);
      if (!Number.isNaN(number)) input[index] = number / width;
    } else input[index] = undefined;
  }
  const percent = autoPercent(input, mins, maxs),
    px = percent.map((value) => value * width);
  return { sizes: container ? px : sizes, percent, px, mins, maxs, controlled };
}

function show(
  a: { enabled: boolean; mode: ShowIcon },
  b: { enabled: boolean; mode: ShowIcon },
): ShowIcon {
  if (a.enabled && b.enabled) {
    if (a.mode === "true" || b.mode === "true") return "true";
    if (a.mode === "auto" || b.mode === "auto") return "auto";
    return "false";
  }
  if (a.enabled) return a.mode;
  return b.enabled ? b.mode : "false";
}
export function resizable(items: Item[], px: number[], reverse: boolean) {
  return items.slice(0, -1).map((prev, index) => {
    const next = items[index + 1] as Item,
      a = px[index],
      b = px[index + 1],
      ps = prev.collapseEnd && (a as number) > 0,
      ns = next.collapseStart && b === 0 && (a as number) > 0,
      ne = next.collapseStart && (b as number) > 0,
      pe = prev.collapseEnd && a === 0 && (b as number) > 0;
    const start = ps || ns,
      end = ne || pe,
      showStart = show(
        { enabled: ps, mode: prev.showCollapseIcon },
        { enabled: ns, mode: next.showCollapseIcon },
      ),
      showEnd = show(
        { enabled: ne, mode: next.showCollapseIcon },
        { enabled: pe, mode: prev.showCollapseIcon },
      );
    return {
      resizable:
        prev.resizable && next.resizable && (a !== 0 || !prev.min) && (b !== 0 || !next.min),
      startCollapsible: reverse ? end : start,
      endCollapsible: reverse ? start : end,
      showStart: reverse ? showEnd : showStart,
      showEnd: reverse ? showStart : showEnd,
    };
  });
}
export type ResizeInfo = ReturnType<typeof resizable>[number];
export type Moving = { index: number; confirmed: boolean } | null;
function limit(value: Dimension, fallback: number, container: number): number {
  return typeof value === "string" ? getPercent(value) * container : (value ?? fallback);
}
export function resize(
  items: Item[],
  infos: ResizeInfo[],
  cache: number[],
  moving: Moving,
  index: number,
  offset: number,
  container: number,
) {
  let confirmed: number | undefined;
  if (!moving?.confirmed && offset !== 0) {
    if (offset > 0) confirmed = index;
    else
      for (let at = index; at >= 0; at--)
        if ((cache[at] as number) > 0 && infos[at]?.resizable) {
          confirmed = at;
          break;
        }
  }
  const nextMoving = confirmed !== undefined ? { index: confirmed, confirmed: true } : moving,
    at = confirmed ?? moving?.index ?? index,
    after = at + 1,
    first = items[at] as Item,
    second = items[after] as Item,
    sizes = [...cache];
  let delta = offset;
  if ((sizes[at] as number) + delta < limit(first.min, 0, container))
    delta = limit(first.min, 0, container) - (sizes[at] as number);
  if ((sizes[after] as number) - delta < limit(second.min, 0, container))
    delta = (sizes[after] as number) - limit(second.min, 0, container);
  if ((sizes[at] as number) + delta > limit(first.max, container, container))
    delta = limit(first.max, container, container) - (sizes[at] as number);
  if ((sizes[after] as number) - delta > limit(second.max, container, container))
    delta = (sizes[after] as number) - limit(second.max, container, container);
  sizes[at] = (sizes[at] as number) + delta;
  sizes[after] = (sizes[after] as number) - delta;
  return { sizes, moving: nextMoving };
}
export function collapse(
  items: Item[],
  sizes: number[],
  index: number,
  direction: "start" | "end",
  reverse: boolean,
  cache: (number | undefined)[],
  container: number,
) {
  const start = reverse ? direction === "end" : direction === "start",
    at = start ? index : index + 1,
    target = start ? index + 1 : index,
    next = [...sizes],
    saved = [...cache],
    current = next[at] as number,
    other = next[target] as number;
  if (current !== 0 && other !== 0) {
    next[at] = 0;
    next[target] = other + current;
    saved[index] = current;
  } else {
    const total = current + other,
      a = items[at] as Item,
      b = items[target] as Item,
      amin = limit(a.min, 0, container),
      amax = limit(a.max, container, container),
      bmin = limit(b.min, 0, container),
      bmax = limit(b.max, container, container),
      low = Math.max(amin, total - bmax),
      high = Math.min(amax, total - bmin),
      half = bmin || (high - low) / 2,
      prior = saved[index],
      remaining = total - (prior as number);
    if (prior && prior <= bmax && prior >= bmin && remaining <= amax && remaining >= amin) {
      next[target] = prior;
      next[at] = remaining;
    } else {
      next[at] = current - half;
      next[target] = other + half;
    }
  }
  return { sizes: next, cache: saved };
}
export function constrained(
  raw: number,
  container: number,
  now: number,
  min: number,
  max: number,
): number {
  const position = (container * now) / 100;
  return (
    Math.max(
      Math.max(0, (container * min) / 100),
      Math.min(Math.min(container, (container * max) / 100), position + raw),
    ) - position
  );
}
export function bars(items: Item[], sizes: ReturnType<typeof resolveSizes>, reverse: boolean) {
  let total = 0;
  const stack = sizes.percent.map((value) => {
    total += value;
    return total;
  });
  return resizable(items, sizes.px, reverse).map((info, index) => {
    const prev = Number.isFinite(stack[index - 1]) ? (stack[index - 1] as number) : 0,
      next = Number.isFinite(stack[index + 1]) ? (stack[index + 1] as number) : 1;
    return {
      ...info,
      now: (stack[index] as number) * 100,
      min:
        Math.max(prev + (sizes.mins[index] as number), next - (sizes.maxs[index + 1] as number)) *
        100,
      max:
        Math.min(prev + (sizes.maxs[index] as number), next - (sizes.mins[index + 1] as number)) *
        100,
    };
  });
}
export const ariaValue = (value: number): number =>
  Number.isFinite(value) ? Math.round(value) : 0;
export function prepareSSR(input: { panels: Panel[]; reverse: boolean }) {
  const items = decodePanels(input.panels),
    resolved = resolveSizes(
      items,
      items.map((item) => item.defaultSize),
    );
  return {
    sizes: resolved.sizes.map((value) => computedValue(value)),
    bars: bars(items, resolved, input.reverse).map((bar) => ({
      ...bar,
      now: ariaValue(bar.now),
      min: ariaValue(bar.min),
      max: ariaValue(bar.max),
    })),
  };
}
