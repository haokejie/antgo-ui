// Direct translations of @rc-component/overflow 1.0.1 es/Overflow.js and
// es/Item.js, locked with @rc-component/select 1.12.1. React owns these states
// upstream; callers supply the same measured widths and own the actual DOM.
export type MaxCount = number | "responsive" | "invalidate" | undefined;
export type OverflowState = {
  displayCount: number | null;
  suffixFixedStart: number | null;
  restReady: boolean;
};

export function getOverflowData<T>(
  data: T[],
  maxCount: MaxCount,
  containerWidth: number | null,
  state: OverflowState,
  fullySSR = false,
  itemWidth = 10,
) {
  const isResponsive = maxCount === "responsive";
  const shouldResponsive = data.length && isResponsive;
  const mergedContainerWidth = containerWidth || 0;
  const mergedDisplayCount =
    state.displayCount === null && fullySSR ? Number.MAX_SAFE_INTEGER : state.displayCount || 0;
  let mergedData = data;
  if (shouldResponsive) {
    if (!(containerWidth === null && fullySSR))
      mergedData = data.slice(0, Math.min(data.length, mergedContainerWidth / itemWidth));
  } else if (typeof maxCount === "number") mergedData = data.slice(0, maxCount);
  const omittedItems = shouldResponsive
    ? data.slice(mergedDisplayCount + 1)
    : data.slice(mergedData.length);
  return {
    mergedData,
    omittedItems,
    mergedDisplayCount,
    isResponsive,
    shouldResponsive,
    showRest: !!shouldResponsive || (typeof maxCount === "number" && data.length > maxCount),
    invalidate: maxCount === "invalidate",
    displayRest: state.restReady && !!omittedItems.length,
  };
}

export type OverflowMeasurement<T> = {
  mergedData: T[];
  dataCount: number;
  containerWidth: number | null;
  itemWidths: ReadonlyMap<unknown, number>;
  getKey: (item: T, index: number) => unknown;
  previousRestWidth: number | null;
  restWidth: number | null;
  prefixWidth: number | null;
  suffixWidth: number | null;
  suffix: boolean;
  fullySSR?: boolean;
};

export function calculateOverflow<T>(
  measurement: OverflowMeasurement<T>,
  previous: OverflowState,
): OverflowState {
  const {
    mergedData,
    dataCount,
    itemWidths,
    getKey,
    restWidth,
    prefixWidth,
    suffixWidth,
    suffix,
    fullySSR,
  } = measurement;
  const mergedContainerWidth = measurement.containerWidth || 0;
  const mergedRestWidth = Math.max(measurement.previousRestWidth as number, restWidth as number);
  let next = previous;
  const updateDisplayCount = (
    count: number,
    suffixFixedStart: number | null | undefined,
    notReady = false,
  ) => {
    // The source compares the render's previous state, not the values queued by
    // this layout effect. In particular a same-count update keeps restReady.
    if (
      previous.displayCount === count &&
      (suffixFixedStart === undefined || suffixFixedStart === previous.suffixFixedStart)
    )
      return;
    next = {
      displayCount: count,
      suffixFixedStart: suffixFixedStart === undefined ? next.suffixFixedStart : suffixFixedStart,
      restReady: notReady ? next.restReady : count < dataCount - 1,
    };
  };
  const getItemWidth = (index: number) => itemWidths.get(getKey(mergedData[index] as T, index));
  if (mergedContainerWidth && typeof mergedRestWidth === "number" && mergedData) {
    let totalWidth = (prefixWidth as number) + (suffixWidth as number);
    const len = mergedData.length;
    const lastIndex = len - 1;
    if (!len) {
      updateDisplayCount(0, null);
      return next;
    }
    for (let i = 0; i < len; i++) {
      let currentItemWidth = getItemWidth(i);
      if (fullySSR) currentItemWidth = currentItemWidth || 0;
      if (currentItemWidth === undefined) {
        updateDisplayCount(i - 1, undefined, true);
        break;
      }
      totalWidth += currentItemWidth;
      if (
        (lastIndex === 0 && totalWidth <= mergedContainerWidth) ||
        (i === lastIndex - 1 &&
          totalWidth + (getItemWidth(lastIndex) as number) <= mergedContainerWidth)
      ) {
        updateDisplayCount(lastIndex, null);
        break;
      } else if (totalWidth + mergedRestWidth > mergedContainerWidth) {
        updateDisplayCount(
          i - 1,
          totalWidth - currentItemWidth - (suffixWidth as number) + (restWidth as number),
        );
        break;
      }
    }
    if (suffix && (getItemWidth(0) as number) + (suffixWidth as number) > mergedContainerWidth)
      next = { ...next, suffixFixedStart: null };
  }
  return next;
}

export function getOverflowItemStyle(
  responsive: boolean | number,
  display: boolean,
  order: number,
  invalidate = false,
) {
  if (invalidate) return undefined;
  const hidden = responsive && !display;
  return {
    opacity: hidden ? 0 : 1,
    height: hidden ? 0 : undefined,
    overflowY: hidden ? "hidden" : undefined,
    order: responsive ? order : undefined,
    pointerEvents: hidden ? "none" : undefined,
    position: hidden ? "absolute" : undefined,
  };
}
