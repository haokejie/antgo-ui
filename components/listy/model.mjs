export {
  calculateRange,
  calculateScrollTarget,
  createSizeGetter,
  getHeightCorrection,
  getMeasuredHeight,
  getSpinSize,
  keepInHorizontalRange,
  keepInRange,
} from "../../internal/browser/shared/virtual-list";

import { classes as joinClasses } from "../../internal/browser/shared/classes.mjs";

const toTaggedKey = (oriKey, type) => `${type}:${oriKey}`;

export { toTaggedKey };

const viewOps = {
  useMemo: (fn) => fn(),
  useCallback: (fn) => fn,
  createElement: (type, props, ...children) => ({
    type,
    props: { ...props, children: children.length === 1 ? children[0] : children },
  }),
};
// ============================== Types ===============================
/**
 * Build a lookup map from group key to all matching data items and their
 * original indexes.
 * This groups by key across the full data set and does not require items with
 * the same key to be contiguous.
 */
function useGroupSegments(data, group) {
  return viewOps.useMemo(() => {
    // ============================== Init ================================
    const map = new Map();
    // ============================ No Group ==============================
    if (!group) {
      return map;
    }
    // ============================= Collect ==============================
    data.forEach((item, index) => {
      const groupKey = group.key(item);
      const groupItems = map.get(groupKey);
      const groupSegmentItem = {
        item,
        index,
      };
      if (groupItems) {
        groupItems.push(groupSegmentItem);
      } else {
        map.set(groupKey, [groupSegmentItem]);
      }
    });
    // ============================== Return ==============================
    return map;
  }, [data, group]);
}
// ============================== Types ===============================
/**
 * Flatten grouped data into header and item rows.
 * When grouping is enabled, items follow the insertion order of the group map
 * while preserving their original indexes.
 */
function useFlattenRows(data, groupData, getItemKey, group) {
  return viewOps.useMemo(() => {
    // ============================== Init ================================
    const flatRows = [];
    const groupKeys = [];
    const groupKeyToItems = new Map();
    const itemRow = (item, index) => ({
      type: "item",
      item,
      index,
      taggedKey: toTaggedKey(getItemKey(item, index), "item"),
    });
    // ============================ No Group ==============================
    if (!group) {
      data.forEach((item, index) => {
        flatRows.push(itemRow(item, index));
      });
      return {
        rows: flatRows,
        groupKeys,
        groupKeyToItems,
      };
    }
    // ============================= Flatten ==============================
    groupData.forEach((groupItems, groupKey) => {
      groupKeyToItems.set(
        groupKey,
        groupItems.map(({ item }) => item),
      );
      groupKeys.push(groupKey);
      flatRows.push({
        type: "group",
        groupKey,
        taggedKey: toTaggedKey(groupKey, "group"),
      });
      groupItems.forEach(({ item, index }) => {
        flatRows.push(itemRow(item, index));
      });
    });
    // ============================== Return ==============================
    return {
      rows: flatRows,
      groupKeys,
      groupKeyToItems,
    };
  }, [data, group, groupData, getItemKey]);
}
export function groupSegments(data, key) {
  return Array.from(
    useGroupSegments(data, key === undefined ? undefined : { key }),
    ([key, items]) => ({ key, items }),
  );
}
export function flattenRows(data, groups, getItemKey, grouped) {
  const result = useFlattenRows(
      data,
      new Map(groups.map((group) => [group.key, group.items])),
      getItemKey,
      grouped ? {} : undefined,
    ),
    rows = result.rows;
  const itemKeyToGroupKey = (() => {
    const itemGroupMap = new Map();
    let currentGroupKey;
    rows.forEach((row) => {
      if (row.type === "group") {
        currentGroupKey = row.groupKey;
      } else if (currentGroupKey !== undefined) {
        itemGroupMap.set(row.taggedKey, currentGroupKey);
      }
    });
    return itemGroupMap;
  })();
  return {
    rows,
    groupKeys: result.groupKeys,
    groupItems: Array.from(result.groupKeyToItems, ([key, items]) => ({ key, items })),
    itemGroups: Array.from(itemKeyToGroupKey, ([taggedKey, groupKey]) => ({ taggedKey, groupKey })),
  };
}
export function itemKey(item, rowKey, index) {
  const useEvent = (fn) => fn;
  function useItemKey(rowKey) {
    return useEvent((item, index) =>
      typeof rowKey === "function" ? rowKey(item, index) : item[rowKey],
    );
  }
  return useItemKey(rowKey)(item, index);
}
export function resolveOptions(input) {
  const { virtual, contextVirtual, token } = input;
  const listyToken = {
    ...token,
    ...token.Listy,
  };
  const itemHeight =
    listyToken.fontHeight + (listyToken.itemPaddingBlock ?? listyToken.paddingSM) * 2;
  const mergedVirtual = virtual ?? contextVirtual ?? false;
  return { virtual: mergedVirtual, itemHeight };
}
export function rawLayout(input) {
  const { prefixCls, height, direction, classNames, styles, className, style } = input;
  return {
    className: joinClasses(
      prefixCls,
      {
        [`${prefixCls}-rtl`]: direction === "rtl",
      },
      className,
      classNames?.root,
    ),
    style: {
      maxHeight: height,
      overflowY: height === undefined ? undefined : "auto",
      overflowAnchor: "none",
      ...style,
      ...styles?.root,
    },
  };
}
const HEADER_TOP_TOLERANCE = 1;
function findActiveHeaderIndex(groupKeys, getHeaderTop, scrollTop) {
  let left = 0;
  let right = groupKeys.length - 1;
  let activeIndex = 0;
  while (left <= right) {
    const mid = Math.floor((left + right) / 2);
    if (getHeaderTop(groupKeys[mid]) <= scrollTop + HEADER_TOP_TOLERANCE) {
      activeIndex = mid;
      left = mid + 1;
    } else {
      right = mid - 1;
    }
  }
  return activeIndex;
}

export { findActiveHeaderIndex };

const Portal = "portal",
  GroupHeader = "group-header";
// ============================== Params ==============================
function useStickyGroupHeader(params) {
  // ============================== Props ==============================
  const {
    enabled,
    group,
    groupKeys,
    groupKeyToItems,
    prefixCls,
    listRef,
    scrollWidth,
    headerClassName,
    headerStyle,
  } = params;
  // ============================ Extra Render ==========================
  const extraRender = viewOps.useCallback(
    (info) => {
      const { getSize, scrollTop, virtual, offsetX, rtl } = info;
      if (!enabled || !group || !groupKeys.length || !virtual) {
        return null;
      }
      const container = listRef.current?.nativeElement;
      if (!container) {
        return null;
      }
      const getGroupSize = (groupKey) => getSize(toTaggedKey(groupKey, "group"));
      // The sticky header is the group whose section the viewport top sits in.
      const activeHeaderIdx = findActiveHeaderIndex(
        groupKeys,
        (groupKey) => getGroupSize(groupKey).top,
        scrollTop,
      );
      const currGroupKey = groupKeys[activeHeaderIdx];
      const groupItems = groupKeyToItems.get(currGroupKey) || [];
      const currentSize = getGroupSize(currGroupKey);
      const headerHeight = currentSize.bottom - currentSize.top;
      const nextGroupKey = groupKeys[activeHeaderIdx + 1];
      // Explicit undefined check: a falsy group key (0, '') is still a group.
      const top =
        nextGroupKey !== undefined
          ? Math.min(0, getGroupSize(nextGroupKey).top - headerHeight - scrollTop)
          : 0;
      const horizontalStyle = scrollWidth
        ? {
            width: scrollWidth,
            transform: `translateX(${rtl ? offsetX : -offsetX}px)`,
          }
        : undefined;
      // Render a cloned header pinned over the virtual list.
      return viewOps.createElement(
        Portal,
        {
          open: true,
          getContainer: () => container,
        },
        viewOps.createElement(
          "div",
          {
            className: `${prefixCls}-group-header-holder`,
          },
          viewOps.createElement(GroupHeader, {
            fixed: true,
            group: group,
            groupKey: currGroupKey,
            groupItems: groupItems,
            prefixCls: prefixCls,
            className: headerClassName,
            // `top` is the computed sticky-push offset and must win over any
            // user-supplied top in headerStyle, or the sticky behavior breaks.
            style: {
              ...headerStyle,
              ...horizontalStyle,
              top,
            },
          }),
        ),
      );
    },
    [
      enabled,
      group,
      groupKeys,
      groupKeyToItems,
      prefixCls,
      listRef,
      scrollWidth,
      headerClassName,
      headerStyle,
    ],
  );
  // ============================== Return ==============================
  return extraRender;
}
export function stickyHeader(input) {
  const group = input.grouped ? {} : undefined,
    listRef = { current: input.containerAvailable === false ? null : { nativeElement: {} } },
    groupKeys = input.groupKeys,
    groupKeyToItems = new Map(input.groupItems.map((group) => [group.key, group.items]));
  const extra = useStickyGroupHeader({
    enabled: input.enabled,
    group,
    groupKeys,
    groupKeyToItems,
    prefixCls: input.prefixCls,
    headerClassName: input.headerClassName,
    headerStyle: input.headerStyle,
    listRef,
    scrollWidth: input.scrollWidth,
  });
  const node = extra({
    getSize: input.getSize,
    scrollTop: input.scrollTop,
    virtual: input.virtual,
    offsetX: input.offsetX,
    rtl: input.rtl,
  });
  if (node == null) return null;
  const holder = node.props.children,
    header = holder?.props.children;
  if (
    node.type !== Portal ||
    holder?.type !== "div" ||
    holder.props.className !== `${input.prefixCls}-group-header-holder` ||
    header?.type !== GroupHeader ||
    header.props.fixed !== true
  )
    throw Error("listy: locked sticky header tree changed");
  const props = header.props;
  return {
    key: props.groupKey,
    items: props.groupItems,
    className: props.className,
    style: props.style,
  };
}
export function virtualScroll(config, input) {
  const sticky = input.sticky,
    group = input.grouped ? {} : undefined,
    itemKeyToGroupKey = new Map(input.itemGroups.map((item) => [item.taggedKey, item.groupKey]));
  let called = false,
    result;
  const listRef = {
      current:
        input.containerAvailable === false
          ? null
          : {
              scrollTo(value) {
                called = true;
                result = value;
              },
            },
    },
    scrollTo = (config) => {
      if (!config || typeof config !== "object") {
        listRef.current?.scrollTo(config);
        return;
      }
      if ("groupKey" in config) {
        const { groupKey, align, offset } = config;
        listRef.current?.scrollTo({
          key: toTaggedKey(groupKey, "group"),
          align,
          offset,
        });
        return;
      }
      if ("key" in config) {
        const taggedItemKey = toTaggedKey(config.key, "item");
        const stickyGroupKey =
          sticky && group && config.align !== "bottom"
            ? itemKeyToGroupKey.get(taggedItemKey)
            : undefined;
        if (stickyGroupKey === undefined) {
          listRef.current?.scrollTo({
            ...config,
            key: taggedItemKey,
          });
          return;
        }
        listRef.current?.scrollTo({
          ...config,
          key: taggedItemKey,
          offset: ({ getSize, align }) => {
            const baseOffset = config.offset ?? 0;
            if (align !== "top") {
              return baseOffset;
            }
            // Use the measured header height so the item stays below it.
            const headerSize = getSize(toTaggedKey(stickyGroupKey, "group"));
            const headerHeight = headerSize.bottom - headerSize.top;
            return baseOffset + (Number.isFinite(headerHeight) ? headerHeight : 0);
          },
        });
        return;
      }
      listRef.current?.scrollTo(config);
    };
  scrollTo(config);
  return { called, config: result };
}
export function rawScroll(config, input) {
  const actions = [],
    margins = {
      scrollMarginTop: input.previousMarginTop ?? "",
      scrollMarginBottom: input.previousMarginBottom ?? "",
    };
  let addressedKey;
  const CSS = {
      escape(value) {
        addressedKey = value;
        return "__resolved__";
      },
    },
    header =
      input.header === undefined
        ? null
        : {
            getBoundingClientRect: () => input.header.rect,
            offsetHeight: input.header.offsetHeight,
          },
    section = { querySelector: () => header },
    target = {
      style: margins,
      closest: () => section,
      scrollIntoView(options) {
        actions.push({
          type: "target",
          key: addressedKey,
          options,
          marginTop: margins.scrollMarginTop,
          marginBottom: margins.scrollMarginBottom,
        });
      },
    },
    holder = {
      set scrollTop(value) {
        actions.push({ type: "top", value });
      },
      set scrollLeft(value) {
        actions.push({ type: "left", value });
      },
      querySelector() {
        const key = addressedKey;
        return input.targetAvailable === false
          ? null
          : {
              ...target,
              scrollIntoView(options) {
                const before = addressedKey;
                addressedKey = key;
                target.scrollIntoView(options);
                addressedKey = before;
              },
            };
      },
    };
  let control;
  const viewOps = {
    useRef: () => ({ current: input.containerAvailable === false ? null : holder }),
    useCallback: (fn) => fn,
    useImperativeHandle(_ref, fn) {
      control = fn();
    },
  };
  function useRawListScroll(ref, prefixCls, stickyGroup) {
    // =============================== Refs ===============================
    const holderRef = viewOps.useRef(null);
    // ============================== Utils ===============================
    const getStickyHeaderHeight = viewOps.useCallback(
      (targetElement) => {
        if (!stickyGroup) {
          return 0;
        }
        const groupSection = targetElement.closest(`.${CSS.escape(`${prefixCls}-group-section`)}`);
        const groupHeader = groupSection?.querySelector(
          `.${CSS.escape(`${prefixCls}-group-header`)}`,
        );
        if (!groupHeader) {
          return 0;
        }
        const rect = groupHeader.getBoundingClientRect();
        const height = rect.height || rect.bottom - rect.top || groupHeader.offsetHeight;
        return Number.isFinite(height) ? height : 0;
      },
      [prefixCls, stickyGroup],
    );
    const scrollTargetIntoView = viewOps.useCallback(
      (targetElement, align, offset, isItem) => {
        const headerOffset =
          isItem && align !== "bottom" ? getStickyHeaderHeight(targetElement) : 0;
        const prevTop = targetElement.style.scrollMarginTop;
        const prevBottom = targetElement.style.scrollMarginBottom;
        targetElement.style.scrollMarginTop = `${headerOffset + offset}px`;
        targetElement.style.scrollMarginBottom = `${offset}px`;
        targetElement.scrollIntoView({
          block: align === "bottom" ? "end" : align === "auto" ? "nearest" : "start",
          inline: "nearest",
        });
        targetElement.style.scrollMarginTop = prevTop;
        targetElement.style.scrollMarginBottom = prevBottom;
      },
      [getStickyHeaderHeight],
    );
    // ============================== Scroll ==============================
    const scrollTo = viewOps.useCallback(
      (config) => {
        const holder = holderRef.current;
        if (!holder || config == null) {
          return;
        }
        if (typeof config === "number") {
          holder.scrollTop = config;
          return;
        }
        if ("key" in config || "groupKey" in config) {
          const { align = "auto", offset = 0 } = config;
          const isItem = "key" in config;
          const targetKey = isItem
            ? toTaggedKey(config.key, "item")
            : toTaggedKey(config.groupKey, "group");
          const targetElement = holder.querySelector(`[data-key="${CSS.escape(targetKey)}"]`);
          if (targetElement) {
            scrollTargetIntoView(targetElement, align, offset, isItem);
          }
          return;
        }
        const { left, top } = config;
        if (left !== undefined) {
          holder.scrollLeft = left;
        }
        if (top !== undefined) {
          holder.scrollTop = top;
        }
      },
      [scrollTargetIntoView],
    );
    // ============================ Imperative ============================
    viewOps.useImperativeHandle(
      ref,
      () => ({
        scrollTo,
      }),
      [scrollTo],
    );
    // ============================== Return ==============================
    return holderRef;
  }
  useRawListScroll(null, input.prefixCls, !!input.stickyGroup);
  control.scrollTo(config);
  return {
    actions,
    restoredMargins: { top: margins.scrollMarginTop, bottom: margins.scrollMarginBottom },
  };
}

import {
  getSpinSize,
  keepInRange as sharedKeepInRange,
} from "../../internal/browser/shared/virtual-list";
import { cancelFrame, scheduleFrame } from "./frame.mjs";

function getScrollOffsetByThumbTop(thumbTop, enabledScrollRange, enabledOffsetRange) {
  if (enabledScrollRange <= 0 || enabledOffsetRange <= 0) {
    return 0;
  }
  const mergedThumbTop = Math.max(Math.min(thumbTop, enabledOffsetRange), 0);
  const ptg = mergedThumbTop / enabledOffsetRange;
  let nextScrollOffset = Math.ceil(ptg * enabledScrollRange);
  nextScrollOffset = Math.max(nextScrollOffset, 0);
  nextScrollOffset = Math.min(nextScrollOffset, enabledScrollRange);
  return nextScrollOffset;
}
function getPageXY(e, horizontal) {
  const obj = "touches" in e ? e.touches[0] : e;
  return obj[horizontal ? "pageX" : "pageY"] - window[horizontal ? "scrollX" : "scrollY"];
}

export { getPageXY };
export function scrollbar(input) {
  const {
      prefixCls,
      rtl,
      scrollOffset,
      scrollRange,
      containerSize,
      horizontal,
      visible,
      style,
      thumbStyle: propsThumbStyle,
    } = input,
    dragging = input.dragging ?? false,
    spinSize = input.spinSize ?? getSpinSize(containerSize, scrollRange),
    isLTR = !rtl,
    scrollbarRef = {},
    thumbRef = {},
    onContainerMouseDown = () => {},
    delayHidden = () => {},
    onThumbMouseDown = () => {};
  const enableScrollRange = scrollRange - containerSize || 0;
  const enableOffsetRange = containerSize - spinSize || 0;
  const top = viewOps.useMemo(() => {
    if (scrollOffset === 0 || enableScrollRange === 0) {
      return 0;
    }
    const ptg = scrollOffset / enableScrollRange;
    return ptg * enableOffsetRange;
  }, [scrollOffset, enableScrollRange, enableOffsetRange]);
  const node = (() => {
    // ======================== Render ========================
    const scrollbarPrefixCls = `${prefixCls}-scrollbar`;
    const containerStyle = {
      position: "absolute",
      visibility: visible ? null : "hidden",
    };
    const thumbStyle = {
      position: "absolute",
      borderRadius: 99,
      background: "var(--rc-virtual-list-scrollbar-bg, rgba(0, 0, 0, 0.5))",
      cursor: "pointer",
      userSelect: "none",
    };
    if (horizontal) {
      Object.assign(containerStyle, {
        height: 8,
        left: 0,
        right: 0,
        bottom: 0,
      });
      Object.assign(thumbStyle, {
        height: "100%",
        width: spinSize,
        [isLTR ? "left" : "right"]: top,
      });
    } else {
      Object.assign(containerStyle, {
        width: 8,
        top: 0,
        bottom: 0,
        [isLTR ? "right" : "left"]: 0,
      });
      Object.assign(thumbStyle, {
        width: "100%",
        height: spinSize,
        top,
      });
    }
    return viewOps.createElement(
      "div",
      {
        ref: scrollbarRef,
        className: joinClasses(scrollbarPrefixCls, {
          [`${scrollbarPrefixCls}-horizontal`]: horizontal,
          [`${scrollbarPrefixCls}-vertical`]: !horizontal,
          [`${scrollbarPrefixCls}-visible`]: visible,
        }),
        style: {
          ...containerStyle,
          ...style,
        },
        onMouseDown: onContainerMouseDown,
        onMouseMove: delayHidden,
      },
      viewOps.createElement("div", {
        ref: thumbRef,
        className: joinClasses(`${scrollbarPrefixCls}-thumb`, {
          [`${scrollbarPrefixCls}-thumb-moving`]: dragging,
        }),
        style: {
          ...thumbStyle,
          ...propsThumbStyle,
        },
        onMouseDown: onThumbMouseDown,
      }),
    );
  })();
  return {
    style: node.props.style,
    thumbStyle: node.props.children.props.style,
    top,
    spinSize,
    enableScrollRange,
    enableOffsetRange,
    className: node.props.className,
    thumbClassName: node.props.children.props.className,
  };
}
export function scrollOffsetByThumb(input) {
  return getScrollOffsetByThumbTop(
    input.thumbTop,
    input.enableScrollRange,
    input.enableOffsetRange,
  );
}
export function scrollToTrack(input) {
  const { horizontal, spinSize, enableScrollRange, enableOffsetRange } = input,
    isLTR = !input.rtl,
    scrollbarRef = { current: { getBoundingClientRect: () => input.rect } },
    getPageXY = () => input.point;
  let result;
  const onScroll = (value) => {
    result = value;
  };
  const scrollToTrackPosition = (e) => {
    const scrollbarEle = scrollbarRef.current;
    if (!scrollbarEle) {
      return;
    }
    const rect = scrollbarEle.getBoundingClientRect();
    const pagePosition = getPageXY(e, horizontal);
    let nextTop;
    if (!Number.isFinite(pagePosition)) {
      return;
    }
    if (horizontal) {
      const horizontalStart = isLTR ? rect.left : rect.right;
      if (!Number.isFinite(horizontalStart)) {
        return;
      }
      nextTop =
        (isLTR ? pagePosition - horizontalStart : horizontalStart - pagePosition) - spinSize / 2;
    } else {
      if (!Number.isFinite(rect.top)) {
        return;
      }
      nextTop = pagePosition - rect.top - spinSize / 2;
    }
    onScroll(getScrollOffsetByThumbTop(nextTop, enableScrollRange, enableOffsetRange), horizontal);
  };
  scrollToTrackPosition({});
  return result;
}
export function scrollByThumb(input) {
  const { horizontal, containerSize } = input,
    isLTR = !input.rtl,
    stateRef = {
      current: { dragging: input.dragging, pageY: input.pageXY, startTop: input.startTop },
    },
    scrollbarRef = { current: { getBoundingClientRect: () => input.rect } },
    enableScrollRangeRef = { current: input.enableScrollRange },
    enableOffsetRangeRef = { current: input.enableOffsetRange },
    getPageXY = () => input.point;
  let result, moveRafId;
  const onScroll = (value) => {
      result = value;
    },
    raf = (fn) => {
      fn();
      return 0;
    };
  raf.cancel = () => {};
  const onMouseMove = (e) => {
    const {
      dragging: stateDragging,
      pageY: statePageY,
      startTop: stateStartTop,
    } = stateRef.current;
    raf.cancel(moveRafId);
    const rect = scrollbarRef.current.getBoundingClientRect();
    const scale = containerSize / (horizontal ? rect.width : rect.height);
    if (stateDragging) {
      const offset = (getPageXY(e, horizontal) - statePageY) * scale;
      let newTop = stateStartTop;
      if (!isLTR && horizontal) {
        newTop -= offset;
      } else {
        newTop += offset;
      }
      const tmpEnableScrollRange = enableScrollRangeRef.current;
      const tmpEnableOffsetRange = enableOffsetRangeRef.current;
      const newScrollTop = getScrollOffsetByThumbTop(
        newTop,
        tmpEnableScrollRange,
        tmpEnableOffsetRange,
      );
      moveRafId = raf(() => {
        onScroll(newScrollTop, horizontal);
      });
    }
  };
  onMouseMove({});
  return result;
}
export function mountVirtualInput(holder, input) {
  let disposed = false,
    cursor = 0,
    pending = [],
    updating = false;
  const slots = [],
    frames = new Set(),
    timeouts = new Set(),
    intervals = new Set(),
    clock = input.scheduler || {
      raf: scheduleFrame,
      cancelRaf: cancelFrame,
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
      setInterval: globalThis.setInterval.bind(globalThis),
      clearInterval: globalThis.clearInterval.bind(globalThis),
    };
  const raf = (fn, times) => {
    let id;
    id = clock.raf(() => {
      frames.delete(id);
      if (!disposed) fn();
    }, times);
    frames.add(id);
    return id;
  };
  raf.cancel = (id) => {
    frames.delete(id);
    clock.cancelRaf(id);
  };
  const setTimeout = (fn, ms) => {
      let id;
      id = clock.setTimeout(() => {
        timeouts.delete(id);
        if (!disposed) fn();
      }, ms);
      timeouts.add(id);
      return id;
    },
    clearTimeout = (id) => {
      timeouts.delete(id);
      clock.clearTimeout(id);
    },
    setInterval = (fn, ms) => {
      const id = clock.setInterval(() => {
        if (!disposed) fn();
      }, ms);
      intervals.add(id);
      return id;
    },
    clearInterval = (id) => {
      intervals.delete(id);
      clock.clearInterval(id);
    };
  const same = (a, b) =>
    a !== undefined &&
    b !== undefined &&
    a.length === b.length &&
    a.every((value, index) => Object.is(value, b[index]));
  const effect = (fn, deps) => {
    const index = cursor++,
      slot = slots[index] ?? {};
    slots[index] = slot;
    if (!same(slot.deps, deps)) {
      slot.deps = deps;
      pending.push(() => {
        slot.cleanup?.();
        slot.cleanup = fn();
      });
    }
  };
  const viewOps = {
      useRef(initial) {
        const index = cursor++;
        if (!slots[index]) slots[index] = { current: initial };
        return slots[index];
      },
      useCallback(fn, deps) {
        const index = cursor++,
          slot = slots[index];
        if (slot && same(slot.deps, deps)) return slot.value;
        slots[index] = { deps, value: fn };
        return fn;
      },
      useEffect: effect,
      useLayoutEffect: effect,
    },
    useRef = viewOps.useRef,
    useLayoutEffect = viewOps.useLayoutEffect,
    componentRef = { current: holder };
  const useEvent = (callback) => {
    const fnRef = viewOps.useRef(callback);
    fnRef.current = callback;
    const memoFn = viewOps.useCallback((...args) => fnRef.current?.(...args), []);
    return memoFn;
  };
  const isFF = typeof navigator === "object" && /Firefox/i.test(navigator.userAgent);
  const useOriginScroll = (isScrollAtTop, isScrollAtBottom, isScrollAtLeft, isScrollAtRight) => {
    // Do lock for a wheel when scrolling
    const lockRef = useRef(false);
    const lockTimeoutRef = useRef(null);
    function lockScroll() {
      clearTimeout(lockTimeoutRef.current);
      lockRef.current = true;
      lockTimeoutRef.current = setTimeout(() => {
        lockRef.current = false;
      }, 50);
    }
    // Pass to ref since global add is in closure
    const scrollPingRef = useRef({
      top: isScrollAtTop,
      bottom: isScrollAtBottom,
      left: isScrollAtLeft,
      right: isScrollAtRight,
    });
    scrollPingRef.current.top = isScrollAtTop;
    scrollPingRef.current.bottom = isScrollAtBottom;
    scrollPingRef.current.left = isScrollAtLeft;
    scrollPingRef.current.right = isScrollAtRight;
    return (isHorizontal, delta, smoothOffset = false) => {
      const originScroll = isHorizontal
        ? // Pass origin wheel when on the left
          (delta < 0 && scrollPingRef.current.left) ||
          // Pass origin wheel when on the right
          (delta > 0 && scrollPingRef.current.right) // Pass origin wheel when on the top
        : (delta < 0 && scrollPingRef.current.top) ||
          // Pass origin wheel when on the bottom
          (delta > 0 && scrollPingRef.current.bottom);
      if (smoothOffset && originScroll) {
        // No need lock anymore when it's smooth offset from touchMove interval
        clearTimeout(lockTimeoutRef.current);
        lockRef.current = false;
      } else if (!originScroll || lockRef.current) {
        lockScroll();
      }
      return !lockRef.current && originScroll;
    };
  };
  function useFrameWheel(
    inVirtual,
    isScrollAtTop,
    isScrollAtBottom,
    isScrollAtLeft,
    isScrollAtRight,
    horizontalScroll,
    /***
     * Return `true` when you need to prevent default event
     */
    onWheelDelta,
  ) {
    const offsetRef = useRef(0);
    const nextFrameRef = useRef(null);
    // Firefox patch
    const wheelValueRef = useRef(null);
    const isMouseScrollRef = useRef(false);
    // Scroll status sync
    const originScroll = useOriginScroll(
      isScrollAtTop,
      isScrollAtBottom,
      isScrollAtLeft,
      isScrollAtRight,
    );
    function onWheelY(e, deltaY) {
      raf.cancel(nextFrameRef.current);
      // Do nothing when scroll at the edge, Skip check when is in scroll
      if (originScroll(false, deltaY)) return;
      // Skip if nest List has handled this event
      const event = e;
      if (!event._virtualHandled) {
        event._virtualHandled = true;
      } else {
        return;
      }
      offsetRef.current += deltaY;
      wheelValueRef.current = deltaY;
      // Proxy of scroll events
      if (!isFF) {
        event.preventDefault();
      }
      nextFrameRef.current = raf(() => {
        // Patch a multiple for Firefox to fix wheel number too small
        // ref: https://github.com/ant-design/ant-design/issues/26372#issuecomment-679460266
        const patchMultiple = isMouseScrollRef.current ? 10 : 1;
        onWheelDelta(offsetRef.current * patchMultiple, false);
        offsetRef.current = 0;
      });
    }
    function onWheelX(event, deltaX) {
      onWheelDelta(deltaX, true);
      if (!isFF) {
        event.preventDefault();
      }
    }
    // Check for which direction does wheel do. `sx` means `shift + wheel`
    const wheelDirectionRef = useRef(null);
    const wheelDirectionCleanRef = useRef(null);
    function onWheel(event) {
      if (!inVirtual) return;
      // Wait for 2 frame to clean direction
      raf.cancel(wheelDirectionCleanRef.current);
      wheelDirectionCleanRef.current = raf(() => {
        wheelDirectionRef.current = null;
      }, 2);
      const { deltaX, deltaY, shiftKey } = event;
      let mergedDeltaX = deltaX;
      let mergedDeltaY = deltaY;
      if (
        wheelDirectionRef.current === "sx" ||
        (!wheelDirectionRef.current && (shiftKey || false) && deltaY && !deltaX)
      ) {
        mergedDeltaX = deltaY;
        mergedDeltaY = 0;
        wheelDirectionRef.current = "sx";
      }
      const absX = Math.abs(mergedDeltaX);
      const absY = Math.abs(mergedDeltaY);
      if (wheelDirectionRef.current === null) {
        wheelDirectionRef.current = horizontalScroll && absX > absY ? "x" : "y";
      }
      if (wheelDirectionRef.current === "y") {
        onWheelY(event, mergedDeltaY);
      } else {
        onWheelX(event, mergedDeltaX);
      }
    }
    // A patch for firefox
    function onFireFoxScroll(event) {
      if (!inVirtual) return;
      isMouseScrollRef.current = event.detail === wheelValueRef.current;
    }
    return [onWheel, onFireFoxScroll];
  }
  const SMOOTH_PTG = 14 / 15;
  function useMobileTouchMove(inVirtual, listRef, callback) {
    const touchedRef = useRef(false);
    const touchXRef = useRef(0);
    const touchYRef = useRef(0);
    const elementRef = useRef(null);
    // Smooth scroll
    const intervalRef = useRef(null);

    let cleanUpEvents;
    const onTouchMove = (e) => {
      if (touchedRef.current) {
        const currentX = Math.ceil(e.touches[0].pageX);
        const currentY = Math.ceil(e.touches[0].pageY);
        let offsetX = touchXRef.current - currentX;
        let offsetY = touchYRef.current - currentY;
        const isHorizontal = Math.abs(offsetX) > Math.abs(offsetY);
        if (isHorizontal) {
          touchXRef.current = currentX;
        } else {
          touchYRef.current = currentY;
        }
        const scrollHandled = callback(isHorizontal, isHorizontal ? offsetX : offsetY, false, e);
        if (scrollHandled) {
          e.preventDefault();
        }
        // Smooth interval
        clearInterval(intervalRef.current);
        if (scrollHandled) {
          intervalRef.current = setInterval(() => {
            if (isHorizontal) {
              offsetX *= SMOOTH_PTG;
            } else {
              offsetY *= SMOOTH_PTG;
            }
            const offset = Math.trunc(isHorizontal ? offsetX : offsetY);
            if (!callback(isHorizontal, offset, true) || Math.abs(offset) <= 0.1) {
              clearInterval(intervalRef.current);
            }
          }, 16);
        }
      }
    };
    const onTouchEnd = () => {
      touchedRef.current = false;
      cleanUpEvents();
    };
    const onTouchStart = (e) => {
      cleanUpEvents();
      if (e.touches.length === 1 && !touchedRef.current) {
        touchedRef.current = true;
        touchXRef.current = Math.ceil(e.touches[0].pageX);
        touchYRef.current = Math.ceil(e.touches[0].pageY);
        elementRef.current = e.target;
        elementRef.current.addEventListener("touchmove", onTouchMove, {
          passive: false,
        });
        elementRef.current.addEventListener("touchend", onTouchEnd, {
          passive: true,
        });
      }
    };
    cleanUpEvents = () => {
      if (elementRef.current) {
        elementRef.current.removeEventListener("touchmove", onTouchMove);
        elementRef.current.removeEventListener("touchend", onTouchEnd);
      }
    };
    useLayoutEffect(() => {
      if (inVirtual) {
        listRef.current.addEventListener("touchstart", onTouchStart, {
          passive: true,
        });
      }
      return () => {
        listRef.current?.removeEventListener("touchstart", onTouchStart);
        cleanUpEvents();
        clearInterval(intervalRef.current);
      };
    }, [inVirtual]);
  }
  function smoothScrollOffset(offset) {
    return Math.floor(offset ** 0.5);
  } /**
   * Check the element itself or any of its ancestors is draggable.
   * Use the IDL attribute instead of `[draggable]` selector so that
   * implicitly draggable elements (`a[href]`, `img`) are also covered.
   */
  function isDraggable(ele) {
    let current = ele;
    while (current) {
      if (current.draggable) {
        return true;
      }
      current = current.parentElement;
    }
    return false;
  }
  function useScrollDrag(inVirtual, componentRef, onScrollOffset) {
    viewOps.useEffect(() => {
      const ele = componentRef.current;
      if (inVirtual && ele) {
        let mouseDownLock = false;
        let rafId;
        let offset;
        const stopScroll = () => {
          raf.cancel(rafId);
        };
        const continueScroll = () => {
          stopScroll();
          rafId = raf(() => {
            onScrollOffset(offset);
            continueScroll();
          });
        };
        const clearDragState = () => {
          mouseDownLock = false;
          stopScroll();
        };
        const onMouseDown = (e) => {
          // Skip if element set draggable
          // Note the mousedown target is the deepest node in the event path (e.g. the
          // title span inside a Tree node), while `draggable` is set on the ancestor.
          if (isDraggable(e.target) || e.button !== 0) {
            return;
          }
          // Skip if nest List has handled this event
          const event = e;
          if (!event._virtualHandled) {
            event._virtualHandled = true;
            mouseDownLock = true;
          }
        };
        const onMouseMove = (e) => {
          if (mouseDownLock) {
            const mouseY = getPageXY(e, false);
            const { top, bottom } = ele.getBoundingClientRect();
            if (mouseY <= top) {
              const diff = top - mouseY;
              offset = -smoothScrollOffset(diff);
              continueScroll();
            } else if (mouseY >= bottom) {
              const diff = mouseY - bottom;
              offset = smoothScrollOffset(diff);
              continueScroll();
            } else {
              stopScroll();
            }
          }
        };
        ele.addEventListener("mousedown", onMouseDown);
        ele.ownerDocument.addEventListener("mouseup", clearDragState);
        ele.ownerDocument.addEventListener("mousemove", onMouseMove);
        ele.ownerDocument.addEventListener("dragend", clearDragState);
        return () => {
          ele.removeEventListener("mousedown", onMouseDown);
          ele.ownerDocument.removeEventListener("mouseup", clearDragState);
          ele.ownerDocument.removeEventListener("mousemove", onMouseMove);
          ele.ownerDocument.removeEventListener("dragend", clearDragState);
          stopScroll();
        };
      }
    }, [inVirtual]);
  }
  /**
   * The mouse-drag path in `useScrollDrag` runs on `mousemove`, which the browser
   * does not fire during a native HTML5 drag — and it deliberately skips
   * draggable targets so it never fights the native drag. So when a consumer
   * (e.g. a draggable Tree) drags a node toward the edge of a virtual list, the
   * container is `overflow: hidden`, the browser's native drag-to-edge autoscroll
   * is disabled, and nothing scrolls.
   *
   * Drive the edge scrolling from the native drag events instead. `dragover` only
   * fires while a drag is in progress, so no extra "is dragging" flag is needed:
   * the listeners can stay mounted and simply do nothing until a drag happens.
   */
  function useDragEdgeScroll(inVirtual, componentRef, height, itemHeight, onScrollOffset) {
    const onScrollOffsetRef = viewOps.useRef(onScrollOffset);
    onScrollOffsetRef.current = onScrollOffset;
    viewOps.useEffect(() => {
      const ele = componentRef.current;
      if (!inVirtual || !ele || !height) {
        return;
      }
      // `height / 4` caps each band so the top and bottom never overlap on short
      // containers (an idle zone always remains in the middle); `itemHeight * 1.2`
      // keeps a roughly one-row band otherwise.
      const edgeThreshold = Math.min(itemHeight * 1.2, height / 4);
      let rafId = null;
      let offset = 0;
      const stopScroll = () => {
        if (rafId !== null) {
          raf.cancel(rafId);
          rafId = null;
        }
        offset = 0;
      };
      const scrollFrame = () => {
        onScrollOffsetRef.current(offset);
        rafId = raf(scrollFrame);
      };
      const continueScroll = () => {
        // `0` happens when the pointer sits exactly on the band boundary; spinning
        // the loop for a no-op would fire a scroll callback on every frame.
        if (offset === 0) {
          stopScroll();
          return;
        }
        if (rafId === null) {
          rafId = raf(scrollFrame);
        }
      };
      const onDragOver = (e) => {
        // Skip if a nested virtual List already handled this event, the same way
        // `useScrollDrag` does on `mousedown`: a nested List's `dragover` bubbles
        // to both holders and only the innermost one should scroll.
        const event = e;
        if (event._virtualHandled) {
          // A nested list took this event over. Stop our own loop first: it may
          // already be running from an earlier `dragover` near our edge, and
          // `dragleave` will not fire while the pointer stays inside our element.
          stopScroll();
          return;
        }
        // `dragover` keeps firing while the drag lasts, so mark each event: the
        // innermost holder sees it first and the outer ones bail out above.
        event._virtualHandled = true;
        const { top, bottom } = ele.getBoundingClientRect();
        const { clientY } = e;
        if (clientY <= top + edgeThreshold) {
          offset = -smoothScrollOffset(top + edgeThreshold - clientY);
          continueScroll();
        } else if (clientY >= bottom - edgeThreshold) {
          offset = smoothScrollOffset(clientY - (bottom - edgeThreshold));
          continueScroll();
        } else {
          stopScroll();
        }
      };
      const onDragLeave = (e) => {
        const related = e.relatedTarget;
        if (!related || !ele.contains(related)) {
          stopScroll();
        }
      };
      const ownerDocument = ele.ownerDocument;
      // `dragover` / `dragleave` need the container rect, so listen on it.
      // `drop` / `dragend` are listened on the document in the CAPTURE phase: a
      // consumer's node may stop their propagation in the bubble phase (rc-tree's
      // `TreeNode` does), so capture is the only reliable place to see the drag
      // ending.
      ele.addEventListener("dragover", onDragOver);
      ele.addEventListener("dragleave", onDragLeave);
      ownerDocument.addEventListener("drop", stopScroll, true);
      ownerDocument.addEventListener("dragend", stopScroll, true);
      return () => {
        stopScroll();
        ele.removeEventListener("dragover", onDragOver);
        ele.removeEventListener("dragleave", onDragLeave);
        ownerDocument.removeEventListener("drop", stopScroll, true);
        ownerDocument.removeEventListener("dragend", stopScroll, true);
      };
    }, [inVirtual, height, itemHeight]);
  }
  function render() {
    cursor = 0;
    pending = [];
    const useVirtual = input.enabled(),
      inVirtual = input.inVirtual(),
      offsetTop = input.top(),
      maxScrollHeight = input.max(),
      offsetLeft = input.x?.left() ?? 0,
      scrollWidth = input.x?.width,
      size = { width: holder.clientWidth },
      isRTL = input.x?.rtl ?? false,
      height = input.height(),
      itemHeight = input.itemHeight();
    const keepInRange = (value) => sharedKeepInRange(value, input.max()),
      setOffsetTop = (next) => input.scroll(typeof next === "function" ? next(input.top()) : next),
      setOffsetLeft = (fn) => input.x?.scroll(fn(input.x.left())),
      triggerScroll = () => {},
      flushSync = (fn) => fn();
    // ================================ Scroll ================================
    function syncScrollTop(newTop) {
      setOffsetTop((origin) => {
        let value;
        if (typeof newTop === "function") {
          value = newTop(origin);
        } else {
          value = newTop;
        }
        const alignedTop = keepInRange(value);
        componentRef.current.scrollTop = alignedTop;
        return alignedTop;
      });
    }
    const keepInHorizontalRange = (nextOffsetLeft) => {
      let tmpOffsetLeft = nextOffsetLeft;
      const max = scrollWidth ? scrollWidth - size.width : 0;
      tmpOffsetLeft = Math.max(tmpOffsetLeft, 0);
      tmpOffsetLeft = Math.min(tmpOffsetLeft, max);
      return tmpOffsetLeft;
    };
    const isScrollAtTop = offsetTop <= 0;
    const isScrollAtBottom = offsetTop >= maxScrollHeight;
    const isScrollAtLeft = offsetLeft <= 0;
    const isScrollAtRight = offsetLeft >= scrollWidth;
    const originScroll = useOriginScroll(
      isScrollAtTop,
      isScrollAtBottom,
      isScrollAtLeft,
      isScrollAtRight,
    );
    const onWheelDelta = useEvent((offsetXY, fromHorizontal) => {
      if (fromHorizontal) {
        flushSync(() => {
          setOffsetLeft((left) => {
            const nextOffsetLeft = left + (isRTL ? -offsetXY : offsetXY);
            return keepInHorizontalRange(nextOffsetLeft);
          });
        });
        triggerScroll();
      } else {
        syncScrollTop((top) => {
          const newTop = top + offsetXY;
          return newTop;
        });
      }
    });
    const [onRawWheel, onFireFoxScroll] = useFrameWheel(
      useVirtual,
      isScrollAtTop,
      isScrollAtBottom,
      isScrollAtLeft,
      isScrollAtRight,
      !!scrollWidth,
      onWheelDelta,
    );
    // Mobile touch move
    useMobileTouchMove(useVirtual, componentRef, (isHorizontal, delta, smoothOffset, e) => {
      const event = e;
      if (originScroll(isHorizontal, delta, smoothOffset)) {
        return false;
      }
      // Fix nest List trigger TouchMove event
      if (!event?._virtualHandled) {
        if (event) {
          event._virtualHandled = true;
        }
        onRawWheel({
          preventDefault() {},
          deltaX: isHorizontal ? delta : 0,
          deltaY: isHorizontal ? 0 : delta,
        });
        return true;
      }
      return false;
    });
    useScrollDrag(inVirtual, componentRef, (offset) => syncScrollTop((top) => top + offset));
    useDragEdgeScroll(inVirtual, componentRef, height, itemHeight, (offset) =>
      syncScrollTop((top) => top + offset),
    );
    useLayoutEffect(() => {
      // Firefox only
      function onMozMousePixelScroll(e) {
        // scrolling at top/bottom limit
        const scrollingUpAtTop = isScrollAtTop && e.detail < 0;
        const scrollingDownAtBottom = isScrollAtBottom && e.detail > 0;
        if (useVirtual && !scrollingUpAtTop && !scrollingDownAtBottom) {
          e.preventDefault();
        }
      }
      const componentEle = componentRef.current;
      componentEle.addEventListener("wheel", onRawWheel, {
        passive: false,
      });
      componentEle.addEventListener("DOMMouseScroll", onFireFoxScroll, {
        passive: true,
      });
      componentEle.addEventListener("MozMousePixelScroll", onMozMousePixelScroll, {
        passive: false,
      });
      return () => {
        componentEle.removeEventListener("wheel", onRawWheel);
        componentEle.removeEventListener("DOMMouseScroll", onFireFoxScroll);
        componentEle.removeEventListener("MozMousePixelScroll", onMozMousePixelScroll);
      };
    }, [useVirtual, isScrollAtTop, isScrollAtBottom]);
    for (const run of pending) run();
  }
  function update() {
    if (disposed) return;
    if (updating) throw Error("listy: reentrant virtual input update");
    updating = true;
    try {
      render();
    } finally {
      updating = false;
    }
  }
  try {
    update();
  } catch (error) {
    dispose();
    throw error;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const slot of slots) slot?.cleanup?.();
    for (const id of frames) clock.cancelRaf(id);
    for (const id of timeouts) clock.clearTimeout(id);
    for (const id of intervals) clock.clearInterval(id);
    frames.clear();
    timeouts.clear();
    intervals.clear();
  }
  return { update, dispose };
}
