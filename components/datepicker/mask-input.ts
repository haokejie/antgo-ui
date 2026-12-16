import type { MaskAction, MaskSelection } from "./native_gen.mjs";

const editKey = /^(?:[0-9]|Arrow(?:Left|Right|Up|Down)|Backspace|Delete)$/;

export function bindMaskInput(
  input: HTMLInputElement,
  signal: AbortSignal,
  dispatch: (action: MaskAction, event: Event) => void,
) {
  const editable = () => !input.disabled && !input.readOnly;
  const focused = () => (input.getRootNode() as Document | ShadowRoot).activeElement === input;
  let held = false;
  let frame = 0;

  input.addEventListener(
    "mousedown",
    (event) => {
      if (event.button !== 0 || !editable()) return;
      held = true;
      dispatch({ type: "maskPointer" }, event);
    },
    { signal },
  );
  input.ownerDocument.addEventListener(
    "mouseup",
    (event) => {
      if (!held || event.button !== 0) return;
      held = false;
      const caret = input.selectionStart;
      if (caret !== null) dispatch({ type: "maskPointer", caret }, event);
    },
    { signal },
  );
  input.addEventListener(
    "paste",
    (event) => {
      if (!editable() || !event.clipboardData) return;
      event.preventDefault();
      dispatch({ type: "maskPaste", text: event.clipboardData.getData("text") }, event);
    },
    { signal },
  );
  input.addEventListener(
    "keydown",
    (event) => {
      if (editable() && (held || editKey.test(event.key))) event.preventDefault();
    },
    { signal },
  );
  signal.addEventListener("abort", () => cancelAnimationFrame(frame), { once: true });

  return (selection?: MaskSelection) => {
    cancelAnimationFrame(frame);
    if (!selection || !editable() || !focused()) return;
    input.setSelectionRange(...selection);
    // The browser can reposition the caret after the event's default action.
    frame = requestAnimationFrame(() => {
      if (editable() && focused()) input.setSelectionRange(...selection);
    });
  };
}
