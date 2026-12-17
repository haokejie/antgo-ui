import { isRecord } from "../../internal/browser/shared/schema";
import {
  fixPosition,
  getCenter,
  getDistance,
  type Point,
  type Transform,
  wheelRatio,
  zoom,
} from "./native_gen.mjs";

const initial = (): Transform => ({ x: 0, y: 0, rotate: 0, scale: 1, flipX: false, flipY: false });
export type TransformSaved = {
  transform: Transform;
  queue: Transform[];
  action: string | null;
  moving: boolean;
  touching: boolean;
  start: { diffX: number; diffY: number; transformX: number; transformY: number };
  touch: { point1: Point; point2: Point; eventType: string };
};
export function createImageTransform(options: {
  signal: AbortSignal;
  image: () => HTMLImageElement | undefined;
  open: () => boolean;
  movable: () => boolean;
  wheel: () => boolean;
  bounds: () => { min: number; max: number; step: number };
  commit: (action: () => void) => void;
  paint: () => void;
  change: (transform: Transform, action: string) => void;
}) {
  let transform = initial(),
    queue: Transform[] = [],
    action: string | null = null,
    frame = 0,
    moving = false,
    touching = false;
  let start = { diffX: 0, diffY: 0, transformX: 0, transformY: 0 },
    touch = { point1: { x: 0, y: 0 }, point2: { x: 0, y: 0 }, eventType: "none" };
  const actual = () => {
    const node = options.image();
    if (!node) throw Error("image: the rendered Origin has no preview image");
    return node;
  };
  const viewport = () => ({
    width: document.documentElement.clientWidth,
    height: window.innerHeight || document.documentElement.clientHeight,
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
  });
  function schedule() {
    if (frame || !queue.length || options.signal.aborted) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      options.commit(() => {
        const next = queue,
          kind = action;
        queue = [];
        action = null;
        for (const item of next) transform = { ...transform, ...item };
        if (kind !== null) options.change({ ...transform }, kind);
        options.paint();
      });
    });
  }
  function update(value: Partial<Transform>, kind: string) {
    if (action === null) action = kind;
    queue.push({ ...transform, ...value });
    schedule();
  }
  function reset(kind: string) {
    const old = transform;
    transform = initial();
    if (
      Object.keys(transform).some(
        (k) => old[k as keyof Transform] !== transform[k as keyof Transform],
      )
    )
      options.change({ ...transform }, kind);
  }
  function scale(
    ratio: number,
    kind: string,
    centerX?: number,
    centerY?: number,
    isTouch?: boolean,
  ) {
    const image = actual(),
      bounds = options.bounds();
    const value = zoom(
      transform,
      bounds.min,
      bounds.max,
      image,
      viewport(),
      ratio,
      centerX,
      centerY,
      isTouch,
    );
    update(value, kind);
  }
  function rebound() {
    const image = actual(),
      width = image.offsetWidth * transform.scale,
      height = image.offsetHeight * transform.scale,
      rect = image.getBoundingClientRect(),
      rotated = transform.rotate % 180 !== 0;
    const value = fixPosition(
      rotated ? height : width,
      rotated ? width : height,
      rect.left,
      rect.top,
      viewport(),
    );
    if (value) update(value, "dragRebound");
  }
  const mouseDown = (event: MouseEvent) => {
    if (!options.movable() || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    options.commit(() => {
      start = {
        diffX: event.pageX - transform.x,
        diffY: event.pageY - transform.y,
        transformX: transform.x,
        transformY: transform.y,
      };
      moving = true;
      options.paint();
    });
  };
  const mouseMove = (event: MouseEvent) => {
    if (options.open() && moving)
      update({ x: event.pageX - start.diffX, y: event.pageY - start.diffY }, "move");
  };
  const mouseUp = () => {
    if (options.open() && moving)
      options.commit(() => {
        moving = false;
        if (transform.x !== start.transformX && transform.y !== start.transformY) rebound();
        options.paint();
      });
  };
  const wheel = (event: WheelEvent) => {
    if (!options.open() || !options.wheel()) return;
    const ratio = wheelRatio(event.deltaY, options.bounds().step);
    if (ratio !== undefined) scale(ratio, "wheel", event.clientX, event.clientY);
  };
  const doubleClick = (event: MouseEvent) => {
    if (!options.open()) return;
    if (transform.scale !== 1) update({ x: 0, y: 0, scale: 1 }, "doubleClick");
    else scale(1 + options.bounds().step, "doubleClick", event.clientX, event.clientY);
  };
  const touchStart = (event: TouchEvent) => {
    if (!options.movable()) return;
    event.stopPropagation();
    options.commit(() => {
      touching = true;
      const a = event.touches[0],
        b = event.touches[1];
      if (!a) throw Error("image: touchstart has no touch");
      if (b)
        touch = {
          point1: { x: a.clientX, y: a.clientY },
          point2: { x: b.clientX, y: b.clientY },
          eventType: "touchZoom",
        };
      else
        touch = {
          ...touch,
          point1: { x: a.clientX - transform.x, y: a.clientY - transform.y },
          eventType: "move",
        };
      options.paint();
    });
  };
  const touchMove = (event: TouchEvent) => {
    const a = event.touches[0],
      b = event.touches[1];
    if (!a) return;
    if (b && touch.eventType === "touchZoom") {
      const n1 = { x: a.clientX, y: a.clientY },
        n2 = { x: b.clientX, y: b.clientY },
        center = getCenter(touch.point1, touch.point2, n1, n2);
      scale(
        getDistance(n1, n2) / getDistance(touch.point1, touch.point2),
        "touchZoom",
        center[0],
        center[1],
        true,
      );
      touch = { point1: n1, point2: n2, eventType: "touchZoom" };
    } else if (touch.eventType === "move") {
      update({ x: a.clientX - touch.point1.x, y: a.clientY - touch.point1.y }, "move");
    }
  };
  const touchEnd = () => {
    if (!options.open()) return;
    options.commit(() => {
      touching = false;
      touch = { ...touch, eventType: "none" };
      const bounds = options.bounds();
      if (bounds.min > transform.scale) update({ x: 0, y: 0, scale: bounds.min }, "touchZoom");
      else rebound();
      options.paint();
    });
  };
  function actionByName(kind: string) {
    if (kind === "zoomIn") scale(1 + options.bounds().step, kind);
    else if (kind === "zoomOut") scale(1 / (1 + options.bounds().step), kind);
    else if (kind === "rotateLeft") update({ rotate: transform.rotate - 90 }, kind);
    else if (kind === "rotateRight") update({ rotate: transform.rotate + 90 }, kind);
    else if (kind === "flipX") update({ flipX: !transform.flipX }, kind);
    else if (kind === "flipY") update({ flipY: !transform.flipY }, kind);
    else if (kind === "reset") reset(kind);
    else throw Error("image: invalid transform action");
  }
  let listeners: AbortController | undefined;
  function bind(node: HTMLImageElement | undefined) {
    listeners?.abort();
    listeners = undefined;
    if (!node) return;
    const controller = new AbortController();
    listeners = controller;
    const signal = controller.signal;
    options.signal.addEventListener("abort", () => controller.abort(), { once: true });
    node.addEventListener("mousedown", mouseDown, { signal });
    node.addEventListener("wheel", wheel, { signal });
    node.addEventListener("dblclick", doubleClick, { signal });
    node.addEventListener("touchstart", touchStart, { signal });
    node.addEventListener("touchmove", touchMove, { signal });
    node.addEventListener("touchend", touchEnd, { signal });
    node.addEventListener("touchcancel", touchEnd, { signal });
  }
  const signal = options.signal;
  window.addEventListener("mousemove", mouseMove, { signal });
  window.addEventListener("mouseup", mouseUp, { signal });
  window.addEventListener(
    "touchmove",
    (event) => {
      if (options.open() && options.movable() && event.cancelable) event.preventDefault();
    },
    { signal, passive: false },
  );
  try {
    if (window.top && window.top !== window) {
      window.top.addEventListener("mousemove", mouseMove, { signal });
      window.top.addEventListener("mouseup", mouseUp, { signal });
    }
  } catch (error) {
    console.warn(`[rc-image] ${error}`);
  }
  function snapshot(): TransformSaved {
    return structuredClone({ transform, queue, action, moving, touching, start, touch });
  }
  function restore(saved: unknown) {
    if (
      !isRecord(saved) ||
      !Array.isArray(saved.queue) ||
      (saved.action !== null && typeof saved.action !== "string") ||
      typeof saved.moving !== "boolean" ||
      typeof saved.touching !== "boolean" ||
      !isRecord(saved.start) ||
      !isRecord(saved.touch)
    )
      throw Error("image: invalid transform snapshot");
    const readPoint = (raw: unknown): Point => {
      if (
        !isRecord(raw) ||
        typeof raw.x !== "number" ||
        !Number.isFinite(raw.x) ||
        typeof raw.y !== "number" ||
        !Number.isFinite(raw.y)
      )
        throw Error("image: invalid point");
      return { x: raw.x, y: raw.y };
    };
    const readTransform = (raw: unknown): Transform => {
      const point = readPoint(raw);
      if (
        !isRecord(raw) ||
        typeof raw.rotate !== "number" ||
        !Number.isFinite(raw.rotate) ||
        typeof raw.scale !== "number" ||
        !Number.isFinite(raw.scale) ||
        typeof raw.flipX !== "boolean" ||
        typeof raw.flipY !== "boolean"
      )
        throw Error("image: invalid transform");
      return { ...point, rotate: raw.rotate, scale: raw.scale, flipX: raw.flipX, flipY: raw.flipY };
    };
    const info = saved.start;
    if (
      typeof info.diffX !== "number" ||
      !Number.isFinite(info.diffX) ||
      typeof info.diffY !== "number" ||
      !Number.isFinite(info.diffY) ||
      typeof info.transformX !== "number" ||
      !Number.isFinite(info.transformX) ||
      typeof info.transformY !== "number" ||
      !Number.isFinite(info.transformY) ||
      typeof saved.touch.eventType !== "string" ||
      !["none", "move", "touchZoom"].includes(saved.touch.eventType)
    )
      throw Error("image: invalid gesture snapshot");
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    transform = readTransform(saved.transform);
    queue = saved.queue.map(readTransform);
    action = saved.action;
    moving = saved.moving;
    touching = saved.touching;
    start = {
      diffX: info.diffX,
      diffY: info.diffY,
      transformX: info.transformX,
      transformY: info.transformY,
    };
    touch = {
      point1: readPoint(saved.touch.point1),
      point2: readPoint(saved.touch.point2),
      eventType: saved.touch.eventType,
    };
    schedule();
  }
  function dispose() {
    listeners?.abort();
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    queue = [];
  }
  options.signal.addEventListener("abort", dispose, { once: true });
  return {
    value: () => transform,
    moving: () => moving,
    touching: () => touching,
    update,
    reset,
    scale,
    action: actionByName,
    bind,
    snapshot,
    restore,
    dispose,
  };
}
