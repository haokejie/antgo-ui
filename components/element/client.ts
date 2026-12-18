import { parseElementConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  prepareSearchControl,
  validateSearchControl,
} from "../../internal/browser/shared/search-control";
import { ownSemanticStyle, semanticCSS } from "../../internal/browser/shared/semantic-styles";

function read(root: HTMLElement, context: ComponentContext) {
  const config = parseElementConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (
    root.localName !== config.tag ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoSemanticState !== "static" ||
    config.semantics.length !== 1 ||
    config.semantics[0]?.key !== "static" ||
    (!(root instanceof HTMLButtonElement) &&
      !(root instanceof HTMLInputElement) &&
      (config.disabled || config.disabledWhen))
  )
    throw Error("element: invalid native declaration");
  validateDOMEvents(config.events);
  validateSearchControl(root);
  if (config.disabledWhen) context.models.condition(config.disabledWhen);
  return { config, css: semanticCSS(root.id, config.semantics, ["root"], { ownedParts: true }) };
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  read(root, context);
};
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { config, css } = read(root, context);
    owner.cleanup(ownSemanticStyle(root, css));
    const update = () => {
      if (root instanceof HTMLButtonElement || root instanceof HTMLInputElement)
        root.disabled =
          config.disabled ||
          (config.disabledWhen !== undefined && context.models.condition(config.disabledWhen));
    };
    update();
    owner.cleanup(context.models.subscribe(update, [config.disabledWhen]));
    const searchControl = prepareSearchControl(root, owner.signal);
    mountDOMEvents(root, config.events, context, owner.signal);
    searchControl.attach();
    const editor =
      root instanceof HTMLTextAreaElement ||
      (root instanceof HTMLInputElement && root.type !== "file")
        ? root
        : undefined;
    const snapshot = () =>
      editor
        ? {
            tag: editor.localName,
            value: editor.value,
            defaultValue: editor.defaultValue,
            checked: editor instanceof HTMLInputElement ? editor.checked : null,
            start: editor.selectionStart,
            end: editor.selectionEnd,
            direction: editor.selectionDirection,
            top: editor.scrollTop,
            left: editor.scrollLeft,
          }
        : null;
    const restore = (
      state: import("../../internal/browser/generated/protocol").JSONValue,
      native = false,
    ) => {
      if (state === null) {
        if (native && editor) throw Error("element: invalid native editor checkpoint");
        return;
      }
      if (
        !isRecord(state) ||
        !["input", "textarea"].includes(state.tag as string) ||
        typeof state.value !== "string" ||
        typeof state.defaultValue !== "string" ||
        (state.checked !== null && typeof state.checked !== "boolean") ||
        (state.start !== null && typeof state.start !== "number") ||
        (state.end !== null && typeof state.end !== "number") ||
        ![null, "none", "forward", "backward"].includes(state.direction as null | string) ||
        typeof state.top !== "number" ||
        typeof state.left !== "number"
      )
        throw Error("element: invalid native editor snapshot");
      if (!editor || state.tag !== editor.localName) {
        if (native) throw Error("element: native editor checkpoint target changed");
        return;
      }
      editor.value = state.value;
      if (native) editor.defaultValue = state.defaultValue;
      if (editor instanceof HTMLInputElement && typeof state.checked === "boolean")
        editor.checked = state.checked;
      if (editor.selectionStart !== null && state.start !== null && state.end !== null)
        editor.setSelectionRange(
          state.start,
          state.end,
          state.direction as "none" | "forward" | "backward",
        );
      editor.scrollTop = state.top;
      editor.scrollLeft = state.left;
    };
    return {
      update,
      snapshot,
      native: { snapshot, restore: (state) => restore(state, true) },
      restore: (state) => {
        restore(state);
        update();
      },
    };
  });
