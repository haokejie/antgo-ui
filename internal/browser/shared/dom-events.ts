import metadata from "../../schema/domevents/events.json";
import type { DOMListener, JSONValue } from "../generated/protocol";
import type { ComponentContext } from "../runtime/lifecycle";
import { computedValue } from "./computed";
import { finishStoppedNativeEvent } from "./native-event";

const namePattern = new RegExp(metadata.namePattern);
export function validateDOMEvents(listeners: DOMListener[]): void {
  const seen = new Set<string>();
  for (const listener of listeners) {
    const key = `${listener.type}:${listener.capture}`;
    if (
      !namePattern.test(listener.type) ||
      seen.has(key) ||
      (listener.passive && listener.preventDefault)
    )
      throw Error("event: invalid or duplicate DOM listener");
    seen.add(key);
  }
}
const identity = (target: EventTarget | null): string =>
  target instanceof Element ? target.id : "";
type NativePseudoElement = {
  readonly type: string;
  readonly element: Element;
  readonly parent: Element | NativePseudoElement;
};
function data(value: unknown, depth = 0): unknown {
  if (depth > 16) throw Error("event: snapshot nesting limit");
  if (
    value === null ||
    value === undefined ||
    ["string", "boolean", "number"].includes(typeof value)
  )
    return value;
  if (value instanceof Element) return { kind: "element", id: value.id, tag: value.tagName };
  const PseudoElement = (
    globalThis as unknown as {
      CSSPseudoElement?: new () => NativePseudoElement;
    }
  ).CSSPseudoElement;
  if (PseudoElement && value instanceof PseudoElement)
    return {
      kind: "pseudo-element",
      type: value.type,
      element: data(value.element, depth + 1),
      parent: data(value.parent, depth + 1),
    };
  if (value instanceof Document) return { kind: "document" };
  // Firefox's native MouseEvent.rangeParent can be a Text node. Transport
  // finite node metadata without serializing a live DOM tree or dropping it.
  if (value instanceof Node)
    return { kind: "node", nodeType: value.nodeType, nodeName: value.nodeName };
  if (value instanceof Window) return { kind: "window" };
  if (value instanceof File)
    return {
      name: value.name,
      type: value.type,
      size: value.size,
      lastModified: value.lastModified,
    };
  if (value instanceof Blob) return { type: value.type, size: value.size };
  if (typeof TouchList !== "undefined" && value instanceof TouchList)
    return Array.from(value).map((touch) => ({
      identifier: touch.identifier,
      clientX: touch.clientX,
      clientY: touch.clientY,
      pageX: touch.pageX,
      pageY: touch.pageY,
      screenX: touch.screenX,
      screenY: touch.screenY,
      radiusX: touch.radiusX,
      radiusY: touch.radiusY,
      rotationAngle: touch.rotationAngle,
      force: touch.force,
      targetID: identity(touch.target),
    }));
  if (value instanceof DataTransfer)
    return {
      dropEffect: value.dropEffect,
      effectAllowed: value.effectAllowed,
      types: Array.from(value.types),
      data: Object.fromEntries(Array.from(value.types).map((type) => [type, value.getData(type)])),
      files: Array.from(value.files).map((file) => data(file, depth + 1)),
    };
  if (typeof Animation !== "undefined" && value instanceof Animation) {
    const snapshot: Record<string, unknown> = {
      kind: "animation",
      id: value.id,
      playState: value.playState,
      pending: value.pending,
      replaceState: value.replaceState,
      currentTime: data(value.currentTime, depth + 1),
      startTime: data(value.startTime, depth + 1),
      playbackRate: value.playbackRate,
    };
    if ("animationName" in value) {
      snapshot.kind = "css-animation";
      snapshot.animationName = value.animationName;
    }
    if ("transitionProperty" in value) {
      snapshot.kind = "css-transition";
      snapshot.transitionProperty = value.transitionProperty;
    }
    if (value.effect) {
      snapshot.effect = {
        timing: data(value.effect.getTiming(), depth + 1),
        computedTiming: data(value.effect.getComputedTiming(), depth + 1),
      };
      if (value.effect instanceof KeyframeEffect) {
        snapshot.targetID = identity(value.effect.target);
        snapshot.keyframes = data(value.effect.getKeyframes(), depth + 1);
      }
    }
    return snapshot;
  }
  if (typeof CSSStyleValue !== "undefined" && value instanceof CSSStyleValue)
    return { kind: "css-value", text: value.toString() };
  if (Array.isArray(value)) return value.map((item) => data(item, depth + 1));
  if (typeof value === "object") {
    if ("firesTouchEvents" in value) return { firesTouchEvents: value.firesTouchEvents };
    if (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
      return Object.fromEntries(
        Object.entries(value).map(([name, item]) => [name, data(item, depth + 1)]),
      );
  }
  throw Error("event: unsupported native snapshot property");
}
export function domSnapshot(root: Element, event: Event): JSONValue {
  const fields: Record<string, JSONValue> = Object.create(null);
  const seen = new Set<string>();
  for (
    let source = event;
    source && source !== Object.prototype;
    source = Object.getPrototypeOf(source)
  ) {
    for (const name of Object.getOwnPropertyNames(source)) {
      if (
        seen.has(name) ||
        ["constructor", "type", "target", "currentTarget", "relatedTarget", "srcElement"].includes(
          name,
        )
      )
        continue;
      seen.add(name);
      const value = Reflect.get(event, name);
      if (typeof value !== "function") {
        try {
          fields[name] = computedValue(data(value)) as unknown as JSONValue;
        } catch (error) {
          throw new Error(`event: invalid snapshot ${event.type}.${name}`, { cause: error });
        }
      }
    }
  }
  const related =
    "relatedTarget" in event && event.relatedTarget instanceof EventTarget
      ? event.relatedTarget
      : null;
  return {
    type: event.type,
    targetID: identity(event.target),
    currentTargetID: root.id,
    relatedTargetID: identity(related),
    properties: fields,
  };
}
export function mountDOMEvents(
  root: HTMLElement,
  listeners: DOMListener[],
  context: ComponentContext,
  signal: AbortSignal,
  allow?: (listener: DOMListener, event: Event) => boolean,
): void {
  mountElementDOMEvents(root, root, listeners, context, signal, allow);
}
export function mountElementDOMEvents(
  root: Element,
  origin: HTMLElement | (() => HTMLElement),
  listeners: DOMListener[],
  context: ComponentContext,
  signal: AbortSignal,
  allow?: (listener: DOMListener, event: Event) => boolean,
): void {
  for (const listener of listeners) {
    root.addEventListener(
      listener.type,
      (event) => {
        if (allow && !allow(listener, event)) return;
        if (
          root instanceof HTMLButtonElement &&
          root.disabled &&
          metadata.disabledMouseEvents.includes(listener.type)
        )
          return;
        if (listener.preventDefault) event.preventDefault();
        if (listener.stopPropagation) event.stopPropagation();
        let payload: JSONValue;
        try {
          payload = domSnapshot(root, event);
        } catch (error) {
          context.report(error);
          finishStoppedNativeEvent(event);
          return;
        }
        context.events.emit(
          typeof origin === "function" ? origin() : origin,
          `dom.${listener.type}.${listener.capture ? "capture" : "bubble"}`,
          listener.binding,
          payload,
        );
        finishStoppedNativeEvent(event);
      },
      { capture: listener.capture, passive: listener.passive, signal },
    );
  }
}
