// Gesture handling for rc-virtual-list's overflow-hidden viewport. Direction,
// wheel accumulation and the Firefox scroll events belong to each holder.
import { latestFrame } from "./frame";

type Bounds = {
  top: number;
  maxTop: number;
  height: number;
  itemHeight: number;
  left?: number;
  maxLeft?: number;
};
type ScrollOwner = {
  signal: AbortSignal;
  bounds(): Bounds | undefined;
  vertical(nextTop: number, maxTop: number): void;
  horizontal?(delta: number): void;
};
type Handled = { _virtualHandled?: boolean };
type Wheel = Handled &
  Pick<WheelEvent, "deltaX" | "deltaY"> & { shiftKey?: boolean; preventDefault?(): void };

function capture(event: Handled) {
  if (event._virtualHandled) return false;
  event._virtualHandled = true;
  return true;
}

// A gesture that starts inside the list keeps its last few deltas at the edge.
// Momentum, unlike a new gesture, stops as soon as it reaches the edge.
function scrollLock(signal: AbortSignal) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const release = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  signal.addEventListener("abort", release, { once: true });
  return (edge: boolean, momentum = false) => {
    if (edge && (momentum || timer === undefined)) {
      release();
      return false;
    }
    release();
    timer = setTimeout(release, 50);
    return true;
  };
}
function atEdge(range: Bounds, delta: number, horizontal = false) {
  const offset = horizontal ? (range.left ?? 0) : range.top;
  const limit = horizontal ? (range.maxLeft ?? 0) : range.maxTop;
  return (delta < 0 && offset <= 0) || (delta > 0 && offset >= limit);
}

export function mountVirtualScroll(holder: HTMLElement, owner: ScrollOwner) {
  const { signal, bounds } = owner;
  const firefox = /firefox/i.test(navigator.userAgent);
  const wheelAllowed = scrollLock(signal),
    touchAllowed = scrollLock(signal);
  let directionFrame = 0,
    pending = 0,
    horizontalDelta = 0,
    mouseWheel = false;
  let lastDelta: number | null = null,
    direction: "x" | "y" | "sx" | null = null;
  function vertical(delta: number) {
    const range = bounds();
    if (range) owner.vertical(range.top + delta, range.maxTop);
  }
  const scroll = latestFrame(() => {
    const x = horizontalDelta,
      y = pending;
    horizontalDelta = 0;
    pending = 0;
    if (x) owner.horizontal?.(x);
    if (y) vertical(y * (mouseWheel ? 10 : 1));
  }, signal);
  function wheel(event: Wheel) {
    const range = bounds();
    if (!range) return;
    if (directionFrame) cancelAnimationFrame(directionFrame);
    directionFrame = requestAnimationFrame(() => {
      directionFrame = requestAnimationFrame(() => {
        directionFrame = 0;
        direction = null;
      });
    });
    if (!direction) {
      if (event.shiftKey && event.deltaY && !event.deltaX) direction = "sx";
      else
        direction = owner.horizontal && Math.abs(event.deltaX) > Math.abs(event.deltaY) ? "x" : "y";
    }
    if (direction !== "y") {
      horizontalDelta += direction === "sx" ? event.deltaY : event.deltaX;
      scroll.schedule(undefined);
      if (!firefox) event.preventDefault?.();
      return;
    }
    if (!wheelAllowed(atEdge(range, event.deltaY)) || !capture(event)) return;
    pending += event.deltaY;
    lastDelta = event.deltaY;
    if (!firefox) event.preventDefault?.();
    scroll.schedule(undefined);
  }
  holder.addEventListener("wheel", wheel, { passive: false, signal });
  holder.addEventListener(
    "DOMMouseScroll",
    (event) => {
      if (bounds()) mouseWheel = (event as UIEvent).detail === lastDelta;
    },
    { passive: true, signal },
  );
  holder.addEventListener(
    "MozMousePixelScroll",
    (event) => {
      const range = bounds();
      if (range && !atEdge(range, (event as UIEvent).detail)) event.preventDefault();
    },
    { passive: false, signal },
  );

  let touch: AbortController | undefined;
  let inertia: ReturnType<typeof setInterval> | undefined;
  function stopInertia() {
    if (inertia !== undefined) clearInterval(inertia);
    inertia = undefined;
  }
  function endTouch() {
    touch?.abort();
    touch = undefined;
  }
  holder.addEventListener(
    "touchstart",
    (event) => {
      endTouch();
      if (!bounds() || event.touches.length !== 1 || !event.target) return;
      const first = event.touches[0];
      if (!first) return;
      let x = Math.ceil(first.pageX),
        y = Math.ceil(first.pageY);
      touch = new AbortController();
      event.target.addEventListener(
        "touchmove",
        (raw) => {
          const e = raw as TouchEvent & Handled;
          if (e.touches.length !== 1) return;
          const point = e.touches[0];
          if (!point) return;
          const nextX = Math.ceil(point.pageX),
            nextY = Math.ceil(point.pageY);
          const dx = x - nextX,
            dy = y - nextY,
            horizontal = Math.abs(dx) > Math.abs(dy);
          if (horizontal) x = nextX;
          else y = nextY;
          let speed = horizontal ? dx : dy;
          const move = (delta: number, momentum: boolean) => {
            const range = bounds();
            if (!range || !touchAllowed(atEdge(range, delta, horizontal), momentum)) return false;
            if (!momentum && !capture(e)) return false;
            wheel({ deltaX: horizontal ? delta : 0, deltaY: horizontal ? 0 : delta });
            return true;
          };
          stopInertia();
          if (!move(speed, false)) return;
          e.preventDefault();
          inertia = setInterval(() => {
            speed *= 14 / 15;
            const delta = Math.trunc(speed);
            if (!move(delta, true) || !delta) stopInertia();
          }, 16);
        },
        { passive: false, signal: touch.signal },
      );
      event.target.addEventListener("touchend", endTouch, { passive: true, signal: touch.signal });
      event.target.addEventListener(
        "touchcancel",
        () => {
          endTouch();
          stopInertia();
        },
        { passive: true, signal: touch.signal },
      );
    },
    { passive: true, signal },
  );

  // HTML drag suppresses mousemove. Use the row-height band inside the
  // holder for it, and the area outside the holder for ordinary mouse drags.
  let dragFrame = 0,
    offset = 0;
  let mouse: AbortController | undefined;
  function stopDrag() {
    if (dragFrame) cancelAnimationFrame(dragFrame);
    dragFrame = 0;
    offset = 0;
  }
  function endDrag() {
    mouse?.abort();
    mouse = undefined;
    stopDrag();
  }
  function advance() {
    dragFrame = 0;
    if (!offset || signal.aborted || !bounds()) return;
    vertical(offset);
    if (offset) dragFrame = requestAnimationFrame(advance);
  }
  function edge(clientY: number, band: number) {
    const { top, bottom } = holder.getBoundingClientRect();
    const up = top + band - clientY,
      down = clientY - (bottom - band);
    offset = 0;
    if (up > 0) offset = -Math.floor(Math.sqrt(up));
    else if (down > 0) offset = Math.floor(Math.sqrt(down));
    if (!offset) stopDrag();
    else if (!dragFrame) dragFrame = requestAnimationFrame(advance);
  }
  const document = holder.ownerDocument;
  holder.addEventListener(
    "mousedown",
    (event) => {
      if (event.button !== 0 || !bounds()) return;
      for (let node = event.target; node instanceof Element; node = node.parentElement) {
        if (node instanceof HTMLElement && node.draggable) return;
      }
      if (!capture(event as MouseEvent & Handled)) return;
      endDrag();
      mouse = new AbortController();
      document.addEventListener("mousemove", (e) => edge(e.clientY, 0), { signal: mouse.signal });
      document.addEventListener("mouseup", endDrag, { capture: true, signal: mouse.signal });
    },
    { signal },
  );
  holder.addEventListener(
    "dragover",
    (event) => {
      const range = bounds();
      if (!range || !capture(event as DragEvent & Handled)) {
        stopDrag();
        return;
      }
      edge(event.clientY, Math.min(range.itemHeight * 1.2, range.height / 4));
    },
    { signal },
  );
  holder.addEventListener(
    "dragleave",
    (event) => {
      if (!(event.relatedTarget instanceof Node) || !holder.contains(event.relatedTarget))
        stopDrag();
    },
    { signal },
  );
  for (const type of ["drop", "dragend"])
    document.addEventListener(type, endDrag, { capture: true, signal });
  signal.addEventListener(
    "abort",
    () => {
      if (directionFrame) cancelAnimationFrame(directionFrame);
      endTouch();
      stopInertia();
      endDrag();
    },
    { once: true },
  );
}
