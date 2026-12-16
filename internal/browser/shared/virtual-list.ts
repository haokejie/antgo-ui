// Translated from @rc-component/virtual-list 1.6.0: List's visible-range memo,
// range clamps and first-height layout correction; hooks/useGetSize,
// hooks/useScrollTo's layout effect; utils/scrollbarUtil and CacheMap key rules.
// DOM measurement, scheduling and rendering remain owned by each consuming component.
export type HeightSource =
  | ReadonlyMap<unknown, number | undefined>
  | Readonly<Record<PropertyKey, number | undefined>>;
type HeightMap = Readonly<Record<PropertyKey, number | undefined>>;
export type RangeInput = {
  // null/undefined represents absent native data; zero represents an empty array.
  itemCount: number | null | undefined;
  height?: number;
  itemHeight?: number;
  scrollTop: number;
  virtual?: boolean;
  heights?: HeightSource;
  itemKeys?: readonly unknown[];
  fillerHeight?: number;
  scrollWidth?: number;
  holderWidth?: number;
};
export type VirtualRange = {
  start: number;
  end: number;
  offset: number | undefined;
  scrollHeight: number | undefined;
  useVirtual: boolean;
  inVirtual: boolean | null | undefined;
  containerHeight: number;
  maxScrollHeight: number;
  verticalScrollbar: boolean;
  horizontalScrollbar: boolean;
};

function heightMap(source?: HeightSource): HeightMap {
  if (source === undefined) return Object.create(null) as HeightMap;
  const map = source as ReadonlyMap<unknown, number | undefined>;
  if (typeof map.get !== "function" || typeof map[Symbol.iterator] !== "function")
    return source as HeightMap;
  const values = Object.create(null) as Record<PropertyKey, number | undefined>;
  // Native CacheMap stores object properties, so numeric/string keys collide.
  // Its Object.values sum also retains property ordering and stale cache entries.
  for (const [key, value] of map) values[key as PropertyKey] = value;
  return values;
}
function itemKey(index: number, keys?: readonly unknown[]): unknown {
  return keys === undefined ? index : keys[index];
}
function measuredHeight(heights: HeightMap, key: unknown): number | undefined {
  return heights[key as PropertyKey];
}

export function getMeasuredHeight(heights: HeightSource, key: unknown): number | undefined {
  return measuredHeight(heightMap(heights), key);
}

export function calculateRange(input: RangeInput): VirtualRange {
  const { itemCount, height, itemHeight, scrollTop, virtual, scrollWidth } = input;
  const count = itemCount ?? 0;
  const heights = heightMap(input.heights);
  const useVirtual = !!(virtual !== false && height && itemHeight);
  const containerHeight = Object.values(heights).reduce<number>(
    (total, current) => total + (current as number),
    0,
  );
  const present = itemCount === null || itemCount === undefined ? itemCount : true;
  const inVirtual =
    useVirtual &&
    present &&
    (Math.max((itemHeight as number) * count, containerHeight) > (height as number) ||
      !!scrollWidth);
  let scrollHeight: number | undefined;
  let start = 0;
  let end = count - 1;
  let offset: number | undefined;
  if (useVirtual) {
    if (!inVirtual) scrollHeight = input.fillerHeight || 0;
    else {
      let itemTop = 0;
      let startIndex: number | undefined;
      let startOffset: number | undefined;
      let endIndex: number | undefined;
      for (let index = 0; index < count; index++) {
        const cached = measuredHeight(heights, itemKey(index, input.itemKeys));
        const bottom = itemTop + ((cached === undefined ? itemHeight : cached) as number);
        if (bottom >= scrollTop && startIndex === undefined) {
          startIndex = index;
          startOffset = itemTop;
        }
        if (bottom > scrollTop + (height as number) && endIndex === undefined) endIndex = index;
        itemTop = bottom;
      }
      if (startIndex === undefined) {
        startIndex = 0;
        startOffset = 0;
        endIndex = Math.ceil((height as number) / (itemHeight as number));
      }
      if (endIndex === undefined) endIndex = count - 1;
      start = startIndex;
      end = Math.min(endIndex + 1, count - 1);
      offset = startOffset;
      scrollHeight = itemTop;
    }
  }
  // Native optional-height arithmetic intentionally yields NaN when absent.
  const maxScrollHeight = (scrollHeight as number) - (height as number);
  return {
    start,
    end,
    offset,
    scrollHeight,
    useVirtual,
    inVirtual,
    containerHeight,
    maxScrollHeight,
    verticalScrollbar: !!(inVirtual && (scrollHeight as number) > (height as number)),
    horizontalScrollbar: !!(inVirtual && (scrollWidth as number) > (input.holderWidth ?? 0)),
  };
}

export function keepInRange(scrollTop: number, maxScrollHeight: number): number {
  let next = scrollTop;
  if (!Number.isNaN(maxScrollHeight)) next = Math.min(next, maxScrollHeight);
  return Math.max(next, 0);
}

export function keepInHorizontalRange(
  scrollLeft: number,
  scrollWidth: number | undefined,
  holderWidth: number,
): number {
  const max = scrollWidth ? scrollWidth - holderWidth : 0;
  return Math.min(Math.max(scrollLeft, 0), max);
}

export function getHeightCorrection(input: {
  start: number;
  itemCount: number;
  itemKeys?: readonly unknown[];
  itemHeight: number;
  heights: HeightSource;
  changes: ReadonlyMap<unknown, number | undefined>;
}): number | undefined {
  if (input.changes.size !== 1) return undefined;
  const key = input.changes.keys().next().value;
  if (
    input.changes.get(key) !== undefined ||
    !Number.isInteger(input.start) ||
    input.start < 0 ||
    input.start >= input.itemCount ||
    itemKey(input.start, input.itemKeys) !== key
  )
    return undefined;
  return (getMeasuredHeight(input.heights, key) as number) - input.itemHeight;
}

export function getSpinSize(containerSize = 0, scrollRange = 0): number {
  let size = (containerSize / scrollRange) * containerSize;
  if (Number.isNaN(size)) size = 0;
  return Math.floor(Math.max(size, 20));
}

export type ItemSize = { top: number; bottom: number | undefined };
export type SizeGetter = (startKey: unknown, endKey?: unknown) => ItemSize;
// Recreate on data, height-cache revision or itemHeight changes, as useGetSize does.
export function createSizeGetter(
  itemKeys: readonly unknown[],
  source: HeightSource,
  itemHeight?: number,
): SizeGetter {
  const heights = heightMap(source);
  const key2Index = new Map<unknown, number>();
  const bottoms: number[] = [];
  return (startKey, endKey = startKey) => {
    let start = key2Index.get(startKey);
    let end = key2Index.get(endKey);
    if (start === undefined || end === undefined) {
      for (let index = bottoms.length; index < itemKeys.length; index++) {
        const key = itemKeys[index];
        key2Index.set(key, index);
        // useGetSize uses ??, unlike List's range calculation's undefined check.
        const current = measuredHeight(heights, key) ?? itemHeight;
        bottoms[index] = (bottoms[index - 1] || 0) + (current as number);
        if (key === startKey) start = index;
        if (key === endKey) end = index;
        if (start !== undefined && end !== undefined) break;
      }
    }
    return { top: bottoms[(start as number) - 1] || 0, bottom: bottoms[end as number] };
  };
}

export type ScrollAlign = "top" | "bottom" | "auto";
export type ScrollOffset =
  | number
  | ((info: { getSize: SizeGetter; align: ScrollAlign | undefined }) => number);
export type ScrollToState = {
  times: number;
  index: number;
  key?: unknown;
  offset: ScrollOffset;
  originAlign?: ScrollAlign | undefined;
  targetAlign?: ScrollAlign | undefined;
  lastTop?: number | null;
};
export type ScrollTargetInput = {
  state: ScrollToState | null;
  itemKeys: readonly unknown[];
  heights: HeightSource;
  itemHeight?: number;
  height: number;
  scrollTop: number;
  getSize: SizeGetter;
  containerAvailable?: boolean;
};
export type ScrollTargetResult = {
  collectHeight: boolean;
  targetTop: number | null;
  nextState: ScrollToState | undefined;
  reachedLimit: boolean;
};

// Native collects DOM heights before this calculation. The caller supplies that
// current cache; collectHeight reports the effect's collection request.
export function calculateScrollTarget(input: ScrollTargetInput): ScrollTargetResult {
  const { state } = input;
  const result: ScrollTargetResult = {
    collectHeight: false,
    targetTop: null,
    nextState: undefined,
    reachedLimit: state?.times === 10,
  };
  if (!state || !(state.times < 10)) return result;
  if (input.containerAvailable === false) {
    result.nextState = { ...state };
    return result;
  }
  result.collectHeight = true;
  const heights = heightMap(input.heights);
  let index = state.index;
  if (!(index >= 0)) {
    // biome-ignore lint/complexity/useIndexOf: Native findIndex visits sparse keys too.
    index = input.itemKeys.findIndex((key) => key === state.key);
  }
  const align = state.targetAlign || state.originAlign;
  const resolved =
    typeof state.offset === "function"
      ? state.offset({ getSize: input.getSize, align })
      : state.offset;
  const offset = Number.isFinite(resolved) ? resolved : 0;
  let needCollectHeight = index < 0;
  let targetAlign = state.targetAlign;
  if (input.height && index >= 0) {
    let stackTop = 0;
    let itemTop = 0;
    let itemBottom = 0;
    const max = Math.min(input.itemKeys.length - 1, index);
    for (let i = 0; i <= max; i++) {
      itemTop = stackTop;
      const cached = measuredHeight(heights, input.itemKeys[i]);
      itemBottom = itemTop + ((cached === undefined ? input.itemHeight : cached) as number);
      stackTop = itemBottom;
    }
    let leftHeight = align === "top" ? offset : input.height - offset;
    for (let i = max; i >= 0; i--) {
      const cached = measuredHeight(heights, input.itemKeys[i]);
      if (cached === undefined) {
        needCollectHeight = true;
        break;
      }
      leftHeight -= cached;
      if (leftHeight <= 0) break;
    }
    if (align === "top") result.targetTop = itemTop - offset;
    else if (align === "bottom") result.targetTop = itemBottom - input.height + offset;
    else if (itemTop < input.scrollTop) targetAlign = "top";
    else if (itemBottom > input.scrollTop + input.height) targetAlign = "bottom";
    if (result.targetTop !== state.lastTop) needCollectHeight = true;
  }
  if (needCollectHeight)
    result.nextState = {
      ...state,
      times: state.times + 1,
      index,
      targetAlign,
      lastTop: result.targetTop,
    };
  return result;
}
