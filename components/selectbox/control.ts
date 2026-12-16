import {
  type JSONValue,
  parseSelectControl,
  type SelectControl,
  type SelectFocusOptions,
} from "../../internal/browser/generated/protocol";
import type { PreparedChange } from "../../internal/browser/runtime/lifecycle";
import { readComputed } from "../../internal/browser/shared/computed";
import { isRecord } from "../../internal/browser/shared/schema";
import { quote } from "../../internal/browser/shared/semantic-styles";

export type FocusOptions = SelectFocusOptions;
export type SelectHandle = {
  focus: (options?: FocusOptions) => void;
  blur: () => void;
  scrollTo: (arg: JSONValue | undefined) => void;
  remove: (value: unknown) => void;
  refresh: () => void;
  checkpoint: () => () => void;
};

// Only methods of the existing mounted controller are registered here. Values,
// selection, popup state and the rollback checkpoint stay with that controller.
const handles = new WeakMap<HTMLElement, SelectHandle>();

export function registerSelectControl(root: HTMLElement, handle: SelectHandle): () => void {
  if (!(root instanceof HTMLElement) || !root.id || root.dataset.antgoComponent !== "selectbox")
    throw Error("selectbox: invalid control owner");
  if (handles.has(root)) throw Error("selectbox: duplicate control registration");
  handles.set(root, handle);
  let registered = true;
  return () => {
    if (!registered) return;
    registered = false;
    if (handles.get(root) === handle) handles.delete(root);
  };
}

function controlOwner(target: HTMLElement): HTMLElement {
  if (
    target instanceof HTMLElement &&
    target.dataset.antgoComponent === "selectbox" &&
    target.dataset.antgoSelectCombobox === "true"
  ) {
    selectControlInput(target);
    return target;
  }
  if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) || !target.id)
    throw Error("selectbox: Ref target must be its native text control or AutoComplete root");
  const root = target.closest<HTMLElement>('[data-antgo-component="selectbox"]');
  if (
    !(root instanceof HTMLElement) ||
    (root.dataset.antgoSelectCombobox !== "true" && root.id !== `${target.id}-root`) ||
    selectControlInput(root) !== target
  )
    throw Error("selectbox: Ref target owner mismatch");
  return root;
}

export function selectControlInput(root: HTMLElement): HTMLInputElement | HTMLTextAreaElement {
  const matches = [
    ...root.querySelectorAll(
      `[data-antgo-part="select-input"][data-antgo-semantic-part-owner="${quote(root.id)}"], [data-antgo-combobox-owner="${quote(root.id)}"]`,
    ),
  ].filter(
    (node) =>
      (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement) &&
      node.closest('[data-antgo-component="selectbox"]') === root,
  );
  const input = matches[0];
  if (
    matches.length !== 1 ||
    !(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement)
  )
    throw Error("selectbox: missing actual text control");
  return input;
}

// A command can be prepared against a Region fragment before it is connected or
// mounted. Resolve the live controller only after the enclosing transaction has
// installed that DOM and reached commit.
export function prepareSelectControl(
  target: HTMLElement,
  data: unknown,
  explicitFocus: () => void,
): PreparedChange {
  const root = controlOwner(target);
  const inputID = target.id;
  const ownerID = root.id;
  const parsed = parseSelectControl(data);
  validateControl(parsed);
  const action = structuredClone(parsed);
  let undo: (() => void) | undefined;
  return {
    commit: () => {
      if (
        !target.isConnected ||
        target.id !== inputID ||
        root.id !== ownerID ||
        controlOwner(target) !== root
      )
        throw Error("selectbox: Ref target is no longer connected to its owner");
      const handle = handles.get(root);
      if (!handle) throw Error("selectbox: Ref target is not mounted");
      undo = handle.checkpoint();
      switch (action.action) {
        case "focus":
          explicitFocus();
          handle.focus(action.focus);
          break;
        case "blur":
          explicitFocus();
          handle.blur();
          break;
        case "scroll":
          handle.scrollTo(action.scroll);
          break;
        case "remove":
          handle.remove(readComputed(action.value));
          break;
        case "refresh":
          handle.refresh();
          break;
      }
    },
    rollback: () => undo?.(),
  };
}

function validateControl(action: SelectControl): void {
  if (
    (action.action !== "focus" && action.focus !== undefined) ||
    (action.action !== "scroll" && action.scroll !== undefined) ||
    (action.action !== "remove" && action.value !== undefined)
  )
    throw Error("selectbox: control parameters do not match action");
  if (action.action === "scroll") validateScroll(action.scroll);
  if (action.action === "remove") {
    const value = readComputed(action.value);
    if (value !== undefined && value !== null && typeof value !== "string" && !finiteSafe(value))
      throw Error("selectbox: invalid remove value");
  }
}

function finiteSafe(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    Math.abs(value) <= Number.MAX_SAFE_INTEGER
  );
}

function validateScroll(arg: JSONValue | undefined): void {
  if (arg === undefined || arg === null) return;
  if (typeof arg === "number") {
    if (!finiteSafe(arg)) throw Error("selectbox: scroll index must be a finite, safe number");
    return;
  }
  if (!isRecord(arg)) throw Error("selectbox: invalid scroll argument");
  const fields = new Set(["index", "key", "align", "offset", "top", "left"]);
  for (const name of Object.keys(arg))
    if (!fields.has(name)) throw Error("selectbox: unknown scroll field");
  const index = Object.hasOwn(arg, "index"),
    key = Object.hasOwn(arg, "key"),
    target = index || key;
  const position = Object.hasOwn(arg, "top") || Object.hasOwn(arg, "left");
  if ((index && key) || (target && position))
    throw Error("selectbox: scroll target and position branches cannot be mixed");
  if (!target && (Object.hasOwn(arg, "align") || Object.hasOwn(arg, "offset")))
    throw Error("selectbox: scroll align and offset require index or key");
  if (
    Object.hasOwn(arg, "align") &&
    arg.align !== "top" &&
    arg.align !== "bottom" &&
    arg.align !== "auto"
  )
    throw Error("selectbox: invalid scroll align");
  if (key && typeof arg.key !== "string" && !finiteSafe(arg.key))
    throw Error("selectbox: scroll key must be a string or finite, safe number");
  for (const name of ["index", "offset", "top", "left"])
    if (Object.hasOwn(arg, name) && !finiteSafe(arg[name]))
      throw Error(`selectbox: scroll ${name} must be a finite, safe number`);
}
