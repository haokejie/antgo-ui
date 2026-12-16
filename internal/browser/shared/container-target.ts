import type { ContainerTarget } from "../generated/protocol";
import { findDOMID } from "./roots";

export function validateContainerTarget(spec: ContainerTarget | undefined): void {
  if (!spec) return;
  if (spec.kind === "element") {
    if (typeof spec.id !== "string" || spec.id.length === 0 || /[\t\n\r \0]/.test(spec.id))
      throw Error("container: invalid element ID");
  } else if (spec.id !== undefined || !["window", "null"].includes(spec.kind))
    throw Error("container: invalid target");
}
// Resolve at use time, after the DOM commit. An absent element is a native null
// result, never a request to silently fall back to the window.
export function resolveContainerTarget(
  spec: ContainerTarget | undefined,
): Window | HTMLElement | null {
  validateContainerTarget(spec);
  if (!spec || spec.kind === "window") return window;
  if (spec.kind === "null") return null;
  const node = findDOMID(spec.id as string);
  if (node !== null && !(node instanceof HTMLElement))
    throw Error("container: target is not an HTMLElement");
  return node;
}

export function validateScrollTarget(spec: ContainerTarget | undefined) {
  if (spec?.kind === "frame-document") {
    validateContainerTarget({ ...spec, kind: "element" });
    return;
  }
  validateContainerTarget(spec);
}

function frameTarget(spec: ContainerTarget): HTMLIFrameElement | null {
  validateScrollTarget(spec);
  const frame = findDOMID(spec.id as string);
  if (frame && !(frame instanceof HTMLIFrameElement))
    throw Error("container: expected an iframe for the document target");
  return frame;
}

export function resolveScrollTarget(owner: HTMLElement, spec: ContainerTarget | undefined) {
  if (!spec) return owner.ownerDocument;
  if (spec.kind === "frame-document") return frameTarget(spec)?.contentDocument ?? null;
  return resolveContainerTarget(spec);
}

// Keep the listener bound to the live document when its iframe navigates.
// An inaccessible document must never redirect scrolling to the parent page.
export function subscribeScrollTarget(
  owner: HTMLElement,
  spec: ContainerTarget | undefined,
  signal: AbortSignal,
  update: (target: Window | Document | HTMLElement | null, changed: boolean) => void,
) {
  const frame = spec?.kind === "frame-document" ? frameTarget(spec) : null;
  let current = resolveScrollTarget(owner, spec);
  const onScroll = () => update(current, false);
  current?.addEventListener("scroll", onScroll);
  signal.addEventListener("abort", () => current?.removeEventListener("scroll", onScroll), {
    once: true,
  });
  frame?.addEventListener(
    "load",
    () => {
      current?.removeEventListener("scroll", onScroll);
      current = frame.contentDocument;
      current?.addEventListener("scroll", onScroll);
      update(current, true);
    },
    { signal },
  );
}
