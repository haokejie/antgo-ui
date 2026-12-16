// Portal escape ownership and 200ms IME lock from @rc-component/portal 2.2.1. MIT.
type Entry = { node: HTMLElement; close: (event: KeyboardEvent) => void };
type State = { stack: Entry[]; lastComposition: number; controller: AbortController };
const states = new WeakMap<Window, State>();
function attach(win: Window, state: State): void {
  state.controller = new AbortController();
  try {
    win.addEventListener(
      "compositionend",
      () => {
        state.lastComposition = Date.now();
      },
      { signal: state.controller.signal },
    );
    win.addEventListener(
      "keydown",
      (e) => {
        if (
          e.key === "Escape" &&
          !e.defaultPrevented &&
          !e.isComposing &&
          Date.now() - state.lastComposition >= 200
        )
          state.stack.at(-1)?.close(e);
      },
      { signal: state.controller.signal },
    );
  } catch (error) {
    state.controller.abort();
    throw error;
  }
}
export function ownEscape(node: HTMLElement, close: (event: KeyboardEvent) => void): () => void {
  const win = node.ownerDocument.defaultView;
  if (!win) throw Error("portal: missing window");
  let state = states.get(win);
  if (!state) {
    state = { stack: [], lastComposition: 0, controller: new AbortController() };
    attach(win, state);
    states.set(win, state);
  }
  const entry = { node, close };
  state.stack.push(entry);
  const own = state;
  return () => {
    const i = own.stack.indexOf(entry);
    if (i >= 0) own.stack.splice(i, 1);
    if (!own.stack.length) {
      own.controller.abort();
      if (states.get(win) === own) states.delete(win);
    }
  };
}
export function checkpointEscapes(node: HTMLElement): () => void {
  const win = node.ownerDocument.defaultView;
  if (!win) throw Error("portal: missing window");
  const original = states.get(win),
    stack = original ? [...original.stack] : [];
  return () => {
    const current = states.get(win);
    if (!original) {
      current?.controller.abort();
      states.delete(win);
      return;
    }
    if (current !== original) {
      current?.controller.abort();
      if (original.controller.signal.aborted) attach(win, original);
      states.set(win, original);
    } else if (original.controller.signal.aborted) attach(win, original);
    original.stack = [...stack];
  };
}
