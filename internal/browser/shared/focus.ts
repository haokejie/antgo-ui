import { focusPart, resolveFocusPart } from "./focus-control";
import { findDOMID, focusedElement } from "./roots";
// Logical component identity may retain value across a native slot replacement.
export const focusKey = (owner: HTMLElement | null | undefined): string =>
  owner?.dataset.antgoFocusKey ?? owner?.dataset.antgoStateKey ?? "";

export type Focus = {
  element: HTMLElement;
  owner: HTMLElement | null;
  part?: string;
  key: string;
  type: string;
  start: number | null;
  end: number | null;
  direction: "forward" | "backward" | "none" | null;
  value: string | null;
};

// A deferred bookmark carries identity and selection only, never a detached
// element. Its consumer owns cancellation and the point at which it expires.
export type FocusBookmark = Pick<
  Focus,
  "key" | "type" | "start" | "end" | "direction" | "value"
> & {
  id: string;
};

export function captureFocus(): Focus | null {
  const element = focusedElement();
  if (!(element instanceof HTMLElement)) return null;
  const part = element.id ? undefined : focusPart(element);
  const owner = part?.owner ?? element.closest<HTMLElement>("[data-antgo-component]");
  let start: number | null = null;
  let end: number | null = null;
  let direction: Focus["direction"] = null;
  let value: string | null = null;
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    start = element.selectionStart;
    end = element.selectionEnd;
    direction = element.selectionDirection;
    value = element.value;
  }
  return {
    element,
    owner,
    ...(part ? { part: part.key } : {}),
    key: focusKey(owner),
    type: owner?.dataset.antgoComponent ?? "",
    start,
    end,
    direction,
    value,
  };
}

export function captureFocusBookmark(focus: Focus | null = captureFocus()): FocusBookmark | null {
  if (!focus?.element.id || !focus.key || !focus.type) return null;
  return {
    id: focus.element.id,
    key: focus.key,
    type: focus.type,
    start: focus.start,
    end: focus.end,
    direction: focus.direction,
    value: focus.value,
  };
}

export function parseFocusBookmark(raw: unknown): FocusBookmark {
  const invalid = () => Error("focus: invalid bookmark");
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw invalid();
  const fields = ["id", "key", "type", "start", "end", "direction", "value"];
  const keys = Reflect.ownKeys(raw);
  if (
    keys.length !== fields.length ||
    keys.some((key) => typeof key !== "string" || !fields.includes(key))
  )
    throw invalid();
  const value = raw as Record<string, unknown>;
  if (
    typeof value.id !== "string" ||
    !value.id ||
    typeof value.key !== "string" ||
    !value.key ||
    typeof value.type !== "string" ||
    !value.type ||
    (value.value !== null && typeof value.value !== "string") ||
    (value.direction !== null &&
      value.direction !== "forward" &&
      value.direction !== "backward" &&
      value.direction !== "none")
  )
    throw invalid();
  if (value.start === null && value.end === null) {
    if (value.direction !== null) throw invalid();
  } else if (
    typeof value.start !== "number" ||
    typeof value.end !== "number" ||
    !Number.isSafeInteger(value.start) ||
    !Number.isSafeInteger(value.end) ||
    value.start < 0 ||
    value.end < value.start ||
    typeof value.value !== "string"
  )
    throw invalid();
  return {
    id: value.id,
    key: value.key,
    type: value.type,
    start: value.start as number | null,
    end: value.end as number | null,
    direction: value.direction,
    value: value.value,
  };
}

// Framework restoration is distinct from a new user/Ref focus operation.
// Password's native cleanup hook can observe that distinction without changing
// the existing restoration order or selection algorithm.
const restoringFocus = new WeakMap<HTMLElement, number>();
export const isRestoringFocus = (element: HTMLElement): boolean =>
  (restoringFocus.get(element) ?? 0) > 0;

function applyFocus(
  candidate: HTMLElement,
  selection: Pick<Focus, "start" | "end" | "direction" | "value">,
): void {
  const depth = restoringFocus.get(candidate) ?? 0;
  restoringFocus.set(candidate, depth + 1);
  try {
    candidate.focus({ preventScroll: true });
  } finally {
    if (depth) restoringFocus.set(candidate, depth);
    else restoringFocus.delete(candidate);
  }
  if (
    selection.start !== null &&
    selection.end !== null &&
    (candidate instanceof HTMLInputElement || candidate instanceof HTMLTextAreaElement) &&
    (candidate instanceof HTMLTextAreaElement ||
      ["text", "search", "url", "tel", "password"].includes(candidate.type))
  )
    if (candidate.value === selection.value)
      candidate.setSelectionRange(selection.start, selection.end, selection.direction ?? "none");
    else candidate.setSelectionRange(candidate.value.length, candidate.value.length);
}

export function restoreFocus(focus: Focus | null): void {
  if (!focus) return;
  if (focus.element.isConnected) {
    applyFocus(focus.element, focus);
    return;
  }
  if (!focus.key || !focus.type) return;
  if (focus.part !== undefined && focus.owner) {
    const owner = findDOMID(focus.owner.id);
    if (!owner || focusKey(owner) !== focus.key || owner.dataset.antgoComponent !== focus.type)
      return;
    const next = resolveFocusPart(owner, focus.part);
    if (next) applyFocus(next, focus);
    return;
  }
  const bookmark = captureFocusBookmark(focus);
  if (bookmark) restoreFocusBookmark(bookmark);
}

export function restoreFocusBookmark(bookmark: FocusBookmark): boolean {
  const candidate = findDOMID(bookmark.id);
  const owner = candidate?.closest<HTMLElement>("[data-antgo-component]");
  if (
    !(candidate instanceof HTMLElement) ||
    !bookmark.key ||
    !bookmark.type ||
    focusKey(owner) !== bookmark.key ||
    owner?.dataset.antgoComponent !== bookmark.type
  )
    return false;
  applyFocus(candidate, bookmark);
  return focusedElement() === candidate;
}

// Retained controls may be repainted while they are reattached. Preserve their
// native selection only when the authoritative value has remained unchanged.
export function captureSelections(tree: ParentNode): () => void {
  const nodes = [
    ...tree.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input,textarea"),
  ];
  if (tree instanceof HTMLInputElement || tree instanceof HTMLTextAreaElement) nodes.unshift(tree);
  const ranges = nodes.flatMap((element) => {
    const start = element.selectionStart,
      end = element.selectionEnd;
    if (start === null || end === null) return [];
    return [{ element, value: element.value, start, end, direction: element.selectionDirection }];
  });
  return () => {
    for (const range of ranges) {
      const element = range.element;
      if (element.isConnected && element.value === range.value && element.selectionStart !== null)
        element.setSelectionRange(range.start, range.end, range.direction ?? "none");
    }
  };
}
