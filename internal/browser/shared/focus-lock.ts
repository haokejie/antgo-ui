import { focusedElement } from "./roots";

// Focus candidate selection and lock behavior follow @rc-component/util 1.14.0
// lib/Dom/{focus,isVisible}.js (MIT). Lifecycle and rollback keep real nodes.
type Registration = {
  root: HTMLElement;
  enabled: boolean;
  ignored: HTMLElement | undefined;
  disposed: boolean;
};
type State = {
  document: Document;
  window: Window;
  registrations: Set<Registration>;
  stack: Registration[];
  lastFocus: Element | null;
  listening: boolean;
  focus: () => void;
  keydown: (event: KeyboardEvent) => void;
};
const states = new WeakMap<Window, State>();
const registrations = new WeakMap<HTMLElement, Registration>();

function visible(node: HTMLElement): boolean {
  if (node.offsetParent) return true;
  const vector = node as unknown as SVGGraphicsElement;
  if (vector.getBBox) {
    const { width, height } = vector.getBBox();
    if (width || height) return true;
  }
  if (node.getBoundingClientRect) {
    const { width, height } = node.getBoundingClientRect();
    if (width || height) return true;
  }
  return false;
}
function focusable(node: HTMLElement, includePositive = false): boolean {
  if (!visible(node)) return false;
  const name = node.nodeName.toLowerCase(),
    native =
      ["input", "select", "textarea", "button"].includes(name) ||
      node.isContentEditable ||
      (name === "a" && !!node.getAttribute("href")),
    attribute = node.getAttribute("tabindex"),
    number = Number(attribute);
  let index: number | null = null;
  if (attribute && !Number.isNaN(number)) index = number;
  else if (native && index === null) index = 0;
  if (native && (node as HTMLInputElement).disabled) index = null;
  return index !== null && (index >= 0 || (includePositive && index < 0));
}
function focusNodes(root: HTMLElement, includePositive = false): HTMLElement[] {
  const result = [...root.querySelectorAll<HTMLElement>("*")].filter((node) =>
    focusable(node, includePositive),
  );
  if (focusable(root, includePositive)) result.unshift(root);
  return result;
}
function listen(state: State): void {
  const enabled = state.stack.length > 0;
  if (enabled === state.listening) return;
  if (enabled) {
    state.window.addEventListener("focusin", state.focus);
    state.window.addEventListener("keydown", state.keydown, true);
  } else {
    state.window.removeEventListener("focusin", state.focus);
    state.window.removeEventListener("keydown", state.keydown, true);
  }
  state.listening = enabled;
}
function stateFor(window: Window, document: Document): State {
  const existing = states.get(window);
  if (existing) return existing;
  const state: State = {
    document,
    window,
    registrations: new Set(),
    stack: [],
    lastFocus: null,
    listening: false,
    focus: () => {},
    keydown: () => {},
  };
  state.focus = () => {
    const top = state.stack.at(-1),
      active = focusedElement(state.document);
    if (active && top?.ignored && (top.ignored === active || top.ignored.contains(active))) return;
    if (top && !(top.root === active || top.root.contains(active))) {
      const nodes = focusNodes(top.root),
        target = nodes.includes(state.lastFocus as HTMLElement)
          ? (state.lastFocus as HTMLElement)
          : nodes[0];
      target?.focus({ preventScroll: true });
    } else state.lastFocus = active;
  };
  state.keydown = (event) => {
    if (event.key !== "Tab") return;
    const active = focusedElement(state.document),
      nodes = focusNodes((state.stack.at(-1) as Registration).root),
      last = nodes.at(-1);
    if (event.shiftKey && active === nodes[0]) state.lastFocus = last ?? null;
    else if (!event.shiftKey && active === last) state.lastFocus = nodes[0] ?? null;
  };
  states.set(window, state);
  return state;
}

export function registerFocusLock(root: HTMLElement, options: { enabled: boolean }) {
  if (registrations.has(root)) throw Error("focus-lock: duplicate controller");
  if (typeof options.enabled !== "boolean") throw Error("focus-lock: invalid enabled state");
  const window = root.ownerDocument.defaultView;
  if (!window) throw Error("focus-lock: missing window");
  const state = stateFor(window, root.ownerDocument),
    registration: Registration = { root, enabled: false, ignored: undefined, disposed: false };
  registrations.set(root, registration);
  state.registrations.add(registration);
  const sync = (enabled: boolean) => {
    if (typeof enabled !== "boolean") throw Error("focus-lock: invalid enabled state");
    if (registration.disposed || enabled === registration.enabled) return;
    registration.enabled = enabled;
    state.stack = state.stack.filter((entry) => entry !== registration);
    if (enabled) {
      state.stack.push(registration);
      listen(state);
      state.focus();
    } else {
      state.lastFocus = null;
      registration.ignored = undefined;
      listen(state);
    }
  };
  const dispose = () => {
    if (registration.disposed) return;
    sync(false);
    registration.disposed = true;
    registration.ignored = undefined;
    state.registrations.delete(registration);
    if (registrations.get(root) === registration) registrations.delete(root);
  };
  try {
    sync(options.enabled);
  } catch (error) {
    dispose();
    throw error;
  }
  return {
    sync,
    ignoreElement(node: HTMLElement): void {
      if (!registration.disposed) registration.ignored = node;
    },
    // The caller restores DOM and focus in its existing transaction. Disposed
    // controllers are not revived or replaced by another node with the same ID.
    checkpoint(): () => void {
      const stack = [...state.stack],
        lastFocus = state.lastFocus,
        saved = new Map(
          [...state.registrations].map((entry) => [
            entry,
            {
              enabled: entry.enabled,
              ignored: entry.ignored,
            },
          ]),
        );
      return () => {
        if (registration.disposed) return;
        for (const entry of state.registrations) {
          const previous = saved.get(entry);
          entry.enabled = previous?.enabled ?? false;
          entry.ignored = previous?.ignored;
        }
        state.stack = stack.filter((entry) => !entry.disposed && state.registrations.has(entry));
        state.lastFocus = lastFocus;
        listen(state);
      };
    },
    dispose,
  };
}
