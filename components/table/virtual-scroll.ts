import {
  calculateRange,
  calculateScrollTarget,
  createSizeGetter,
  getHeightCorrection,
  getMeasuredHeight,
  keepInHorizontalRange,
  keepInRange,
  type ScrollToState,
} from "../../internal/browser/shared/virtual-list";
import {
  createVirtualBodyRef,
  createVirtualScrollbar,
  type ElementPlan,
  type Key,
  mountVirtualInput,
  type VirtualBodyRef,
  type VirtualInputScheduler,
  type VirtualListScroll,
  type VirtualMetrics,
  type VirtualPresentation,
  virtualScrollbarPresentation,
} from "./native_gen.mjs";

type Axis = "vertical" | "horizontal";
type Bar = {
  element: HTMLElement;
  thumb: HTMLElement;
  controller: ReturnType<typeof createVirtualScrollbar>;
  release: () => void;
};
type Options = {
  root: HTMLElement;
  holder: HTMLElement;
  keys: () => readonly Key[];
  presentation: () => VirtualPresentation;
  onChange: () => void;
  onScroll: (info: { x: number; y: number; event?: Event }) => void;
  paintScrollbar: (axis: Axis, plan: { root: ElementPlan; thumb: ElementPlan }) => void;
  report: (error: unknown) => void;
};

export function createVirtualScroller(options: Options): {
  metrics: () => VirtualMetrics;
  ref: VirtualBodyRef;
  observeRows: (rows: readonly { key: Key; element: HTMLElement }[]) => void;
  sync: () => void;
  restore: (metrics: VirtualMetrics) => void;
  dispose: () => void;
} {
  const { root, holder } = options,
    platform = root.ownerDocument.defaultView;
  if (!platform || holder.ownerDocument !== root.ownerDocument)
    throw Error("table: invalid virtual scroll platform");
  const abort = new platform.AbortController(),
    heights = new Map<Key, number>(),
    rows = new Map<HTMLElement, Key>(),
    bars = new Map<Axis, Bar>(),
    frames = new Map<number, number>();
  let top = holder.scrollTop,
    left = 0,
    lastX = 0,
    lastY = top,
    moving = false,
    disposed = false,
    syncing = false,
    barPlan: VirtualPresentation | undefined,
    collectQueued = false,
    target: ScrollToState | null = null,
    targetFrame: number | undefined,
    input: ReturnType<typeof mountVirtualInput> | undefined,
    dimensions = "";

  const run = (callback: () => void) => {
    if (disposed) return;
    try {
      callback();
    } catch (error) {
      options.report(error);
    }
  };
  const frame = (callback: () => void, count = 1): number => {
    let token = 0;
    const tick = () => {
      if (disposed || !frames.has(token)) return;
      if (--count > 0) frames.set(token, platform.requestAnimationFrame(tick));
      else {
        frames.delete(token);
        run(callback);
      }
    };
    token = platform.requestAnimationFrame(tick);
    frames.set(token, token);
    return token;
  };
  const cancelFrame = (token: number | null | undefined) => {
    if (token === undefined || token === null) return;
    const id = frames.get(token);
    if (id === undefined) return;
    frames.delete(token);
    platform.cancelAnimationFrame(id);
  };
  const scheduler: VirtualInputScheduler = {
    raf: frame,
    cancelRaf: cancelFrame,
    setTimeout: (callback, ms) => platform.setTimeout(() => run(callback), ms),
    clearTimeout: (id) => {
      if (id !== undefined && id !== null) platform.clearTimeout(id);
    },
    setInterval: (callback, ms) => platform.setInterval(() => run(callback), ms),
    clearInterval: (id) => {
      if (id !== undefined && id !== null) platform.clearInterval(id);
    },
  };
  const fillerHeight = () => {
    const inner = holder.firstElementChild?.firstElementChild;
    if (!(inner instanceof platform.HTMLElement))
      throw Error("table: missing original virtual filler inner");
    return inner.offsetHeight;
  };
  const metrics = (): VirtualMetrics => ({
    scrollTop: top,
    scrollLeft: left,
    heights: [...heights],
    componentWidth: root.clientWidth,
    holderWidth: holder.offsetWidth,
    holderHeight: holder.offsetHeight,
    clientWidth: holder.clientWidth,
    scrollMoving: moving,
    fillerHeight: fillerHeight(),
  });
  const range = () => {
    const presentation = options.presentation();
    return calculateRange({
      itemCount: options.keys().length,
      itemKeys: options.keys(),
      height: presentation.scrollY,
      itemHeight: presentation.itemHeight,
      scrollTop: top,
      scrollWidth: presentation.scrollX,
      holderWidth: holder.offsetWidth,
      fillerHeight: fillerHeight(),
      heights,
    });
  };
  const rtl = () => options.presentation().root?.attrs.dir === "rtl";
  const scrollInfo = () => ({ x: rtl() ? -left : left, y: top });
  const notify = (event?: Event) => {
    const info = scrollInfo();
    if (!event && info.x === lastX && info.y === lastY) return;
    lastX = info.x;
    lastY = info.y;
    options.onScroll({ ...info, ...(event ? { event } : {}) });
  };
  const flash = () => {
    for (const bar of bars.values()) bar.controller.delayHidden();
  };
  const applyTop = (next: number) => {
    const aligned = keepInRange(next, range().maxScrollHeight),
      changed = aligned !== top;
    top = aligned;
    if (holder.scrollTop !== top) holder.scrollTop = top;
    if (changed) options.onChange();
  };
  const applyLeft = (next: number) => {
    const aligned = keepInHorizontalRange(next, options.presentation().scrollX, holder.offsetWidth);
    if (aligned === left) return;
    left = aligned;
    options.onChange();
  };
  const collect = () => {
    if (disposed) return;
    const before = options.presentation(),
      changes = new Map<Key, number | undefined>();
    for (const [element, key] of rows) {
      if (!element.offsetParent) continue;
      const css = platform.getComputedStyle(element),
        height =
          element.offsetHeight +
          (parseFloat(css.marginTop) || 0) +
          (parseFloat(css.marginBottom) || 0),
        previous = getMeasuredHeight(heights, key);
      if (previous === height) continue;
      heights.set(key, height);
      changes.set(key, previous);
    }
    if (!changes.size) return;
    const correction = getHeightCorrection({
      start: before.range.start,
      itemCount: options.keys().length,
      itemKeys: options.keys(),
      itemHeight: before.itemHeight,
      heights,
      changes,
    });
    if (correction !== undefined) applyTop(top + correction);
    else options.onChange();
  };
  const scheduleCollect = () => {
    if (disposed || collectQueued) return;
    collectQueued = true;
    queueMicrotask(() => {
      collectQueued = false;
      run(() => {
        collect();
        if (target) settleTarget();
      });
    });
  };
  const observer = new platform.ResizeObserver(() =>
    run(() => {
      sync();
      scheduleCollect();
    }),
  );
  observer.observe(root);
  observer.observe(holder);

  function syncBars(plan: VirtualPresentation) {
    for (const axis of ["vertical", "horizontal"] as const) {
      const props = plan.scrollbars[axis],
        previous = bars.get(axis);
      if (!props) {
        previous?.controller.dispose();
        previous?.release();
        bars.delete(axis);
        continue;
      }
      const readElement = () =>
        root.querySelector<HTMLElement>(`:scope > [data-antgo-table-virtual-scrollbar="${axis}"]`);
      let element = readElement();
      if (!element) {
        options.paintScrollbar(axis, virtualScrollbarPresentation(props));
        element = readElement();
      }
      const thumb = element?.querySelector<HTMLElement>(
        "[data-antgo-table-virtual-scrollbar-thumb]",
      );
      if (!element || !thumb || thumb.parentElement !== element)
        throw Error("table: missing owned virtual scrollbar");
      if (previous?.element === element && previous.thumb === thumb) {
        previous.controller.sync();
        continue;
      }
      previous?.controller.dispose();
      previous?.release();
      bars.delete(axis);
      const controller = createVirtualScrollbar({
        element: () => element,
        thumb: () => thumb,
        props: () => {
          const current = (barPlan ?? options.presentation()).scrollbars[axis];
          if (!current) throw Error("table: virtual scrollbar lost its source props");
          return current;
        },
        onScroll: (offset, horizontal) =>
          run(() => {
            if (horizontal) {
              applyLeft(offset);
              notify();
            } else applyTop(offset);
          }),
        onChange: (value) => run(() => options.paintScrollbar(axis, value)),
        onStartMove: () => {
          moving = true;
          options.onChange();
        },
        onStopMove: () => {
          moving = false;
          options.onChange();
        },
      });
      const down = (event: MouseEvent) => run(() => controller.mouseDown(event)),
        thumbDown = (event: MouseEvent) => run(() => controller.thumbMouseDown(event));
      element.addEventListener("mousedown", down);
      thumb.addEventListener("mousedown", thumbDown);
      bars.set(axis, {
        element,
        thumb,
        controller,
        release() {
          element.removeEventListener("mousedown", down);
          thumb.removeEventListener("mousedown", thumbDown);
        },
      });
    }
  }
  function settleTarget() {
    if (!target || disposed) return;
    collect();
    const presentation = options.presentation(),
      keys = options.keys(),
      next = calculateScrollTarget({
        state: target,
        itemKeys: keys,
        heights,
        itemHeight: presentation.itemHeight,
        height: presentation.scrollY,
        scrollTop: top,
        getSize: createSizeGetter(keys, heights, presentation.itemHeight),
        containerAvailable: holder.isConnected,
      });
    target = next.nextState ?? null;
    if (next.targetTop !== null) applyTop(next.targetTop);
    cancelFrame(targetFrame);
    targetFrame = undefined;
    if (target)
      targetFrame = frame(() => {
        targetFrame = undefined;
        settleTarget();
      });
  }
  const scrollTo = (config: VirtualListScroll) => {
    if (disposed) throw Error("table: disposed virtual scroller");
    if ("left" in config || "top" in config) {
      if (config.left !== undefined) {
        applyLeft(config.left);
      }
      if (config.top !== undefined) applyTop(config.top);
      else flash();
      return;
    }
    cancelFrame(targetFrame);
    targetFrame = undefined;
    target = {
      times: 0,
      index: config.index ?? -1,
      key: config.key,
      offset: config.offset ?? 0,
      originAlign: config.align,
    };
    settleTarget();
  };
  const ref = createVirtualBodyRef(() => ({
    nativeElement: root,
    getScrollInfo: scrollInfo,
    scrollTo,
  }));
  holder.addEventListener(
    "scroll",
    (event) =>
      run(() => {
        if (holder.scrollTop !== top) applyTop(holder.scrollTop);
        notify(event);
        flash();
      }),
    { passive: true, signal: abort.signal },
  );
  holder.addEventListener("mouseenter", flash, { signal: abort.signal });

  const sync = () => {
    if (disposed || syncing) return;
    syncing = true;
    try {
      const current = `${root.clientWidth}:${holder.offsetWidth}:${holder.offsetHeight}`;
      if (current !== dimensions) {
        dimensions = current;
        options.onChange();
      }
      applyTop(top);
      const alignedLeft = keepInHorizontalRange(
        left,
        options.presentation().scrollX,
        holder.offsetWidth,
      );
      if (left !== alignedLeft) {
        left = alignedLeft;
        options.onChange();
        notify();
      }
      if (!input)
        input = mountVirtualInput(holder, {
          enabled: () => options.presentation().range.useVirtual,
          inVirtual: () => !!options.presentation().range.inVirtual,
          top: () => top,
          max: () => range().maxScrollHeight,
          left: () => left,
          scrollWidth: () => options.presentation().scrollX,
          rtl,
          height: () => options.presentation().scrollY,
          itemHeight: () => options.presentation().itemHeight,
          scroll: applyTop,
          scrollHorizontal: applyLeft,
          triggerScroll: () => notify(),
          scheduler,
        });
      else input.update();
      // Both axes use the same measurements. Do not force layout again
      // between writing the first thumb's CSS and reading the second.
      barPlan = options.presentation();
      syncBars(barPlan);
      scheduleCollect();
    } finally {
      barPlan = undefined;
      syncing = false;
    }
  };
  return {
    metrics,
    ref,
    observeRows(next) {
      if (disposed) return;
      const keep = new Set(next.map((row) => row.element));
      for (const element of rows.keys())
        if (!keep.has(element)) {
          rows.delete(element);
          observer.unobserve(element);
        }
      for (const { key, element } of next) {
        if (element.ownerDocument !== root.ownerDocument)
          throw Error("table: virtual row belongs to a different document");
        if (!rows.has(element)) observer.observe(element);
        rows.set(element, key);
      }
      scheduleCollect();
    },
    sync,
    restore(saved) {
      if (disposed) throw Error("table: disposed virtual scroller");
      target = null;
      cancelFrame(targetFrame);
      targetFrame = undefined;
      heights.clear();
      for (const [key, height] of saved.heights || []) heights.set(key, height);
      top = saved.scrollTop ?? 0;
      left = saved.scrollLeft ?? 0;
      moving = saved.scrollMoving ?? false;
      sync();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      abort.abort();
      observer.disconnect();
      input?.dispose();
      for (const bar of bars.values()) {
        bar.controller.dispose();
        bar.release();
      }
      bars.clear();
      rows.clear();
      for (const id of frames.values()) platform.cancelAnimationFrame(id);
      frames.clear();
      target = null;
    },
  };
}
