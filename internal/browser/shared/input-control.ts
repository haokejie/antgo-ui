import { type InputControl, parseInputControl } from "../generated/protocol";
import type { PreparedChange } from "../runtime/lifecycle";
import { captureFocus, restoreFocus } from "./focus";

export type TextControl = HTMLInputElement | HTMLTextAreaElement;
const textControl = (node: Element): node is TextControl =>
  node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement;

type Registration = { root: HTMLElement; input: TextControl };
const owners = new WeakMap<HTMLElement, Registration>();
const controls = new WeakMap<TextControl, Registration>();

// A composite control lends its actual input to the existing Ref operations.
// Registration retains node identity only, with no value or model projection.
export function registerInputControl(root: HTMLElement, actualInput: TextControl): () => void {
  if (!(root instanceof HTMLElement) || !textControl(actualInput) || !root.contains(actualInput))
    throw Error("input: registered control must belong to its actual owner");
  if (owners.has(root)) throw Error("input: duplicate control owner");
  if (controls.has(actualInput)) throw Error("input: duplicate control target");
  const registration = { root, input: actualInput };
  owners.set(root, registration);
  controls.set(actualInput, registration);
  return () => {
    if (owners.get(root) === registration) owners.delete(root);
    if (controls.get(actualInput) === registration) controls.delete(actualInput);
  };
}

function validateRegistration(registration: Registration): void {
  if (
    owners.get(registration.root) !== registration ||
    controls.get(registration.input) !== registration ||
    !registration.root.contains(registration.input)
  )
    throw Error("input: registered control owner mismatch");
}

function customAffixOwner(root: HTMLElement, input: TextControl): boolean {
  const owner = input.dataset.antgoComboboxOwner;
  if (
    !owner ||
    input.dataset.antgoComboboxInput !== "true" ||
    root.id !== `${owner}-custom-input-root`
  )
    return false;
  for (let parent = root.parentElement; parent; parent = parent.parentElement) {
    if (parent.id !== owner) continue;
    return (
      parent.dataset.antgoComponent === "selectbox" && parent.dataset.antgoSelectCombobox === "true"
    );
  }
  return false;
}

export function inputElement(root: HTMLElement): TextControl {
  if (textControl(root)) {
    if (root.dataset.antgoInputAffix !== "false" || !root.id)
      throw Error("input: invalid bare identity");
    return root;
  }
  const inputs = [...root.children].filter(textControl);
  const input = inputs[0];
  if (
    !(root instanceof HTMLSpanElement) ||
    root.dataset.antgoInputAffix !== "true" ||
    inputs.length !== 1 ||
    !input ||
    !textControl(input) ||
    !input.id ||
    (root.id !== `${input.id}-root` && !customAffixOwner(root, input))
  )
    throw Error("input: invalid affix identity");
  return input;
}

// Registered composite controls share the same native Ref implementation. Input
// itself keeps its existing bare/affix topology and component identity check.
export function prepareInputControl(
  target: HTMLElement,
  value: unknown,
  explicitFocus: () => void,
): PreparedChange {
  if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement))
    throw Error("input: Ref target must be its native text control");
  const registration = controls.get(target);
  if (registration) validateRegistration(registration);
  else {
    const root = target.closest<HTMLElement>('[data-antgo-component="input"]');
    if (!root || inputElement(root) !== target) throw Error("input: Ref target owner mismatch");
  }
  const action = parseInputControl(value);
  validateControl(action);
  let undo: (() => void) | undefined;
  return {
    commit: () => {
      if (registration) validateRegistration(registration);
      const focus = captureFocus();
      const originalValue = target.value;
      const start = target.selectionStart,
        end = target.selectionEnd,
        direction = target.selectionDirection;
      const ancestors = new Set<HTMLElement>();
      for (const element of [target, focus?.element])
        for (let node: HTMLElement | null = element ?? null; node; node = node.parentElement)
          ancestors.add(node);
      const scroll = [...ancestors].map((node) => ({
        node,
        left: node.scrollLeft,
        top: node.scrollTop,
      }));
      const viewport = { left: window.scrollX, top: window.scrollY };
      undo = () => {
        const errors: unknown[] = [];
        const attempt = (work: () => void) => {
          try {
            work();
          } catch (error) {
            errors.push(error);
          }
        };
        attempt(() => {
          if (
            target.isConnected &&
            target.value === originalValue &&
            start !== null &&
            end !== null
          )
            target.setSelectionRange(start, end, direction ?? "none");
        });
        attempt(() => {
          if (document.activeElement === target && focus?.element !== target) target.blur();
          restoreFocus(focus);
        });
        for (const position of scroll)
          attempt(() => {
            if (position.node.isConnected) {
              position.node.scrollLeft = position.left;
              position.node.scrollTop = position.top;
            }
          });
        attempt(() => window.scrollTo(viewport.left, viewport.top));
        if (errors.length) throw new AggregateError(errors, "input: control rollback failed");
      };
      if (action.action !== "selection") explicitFocus();
      switch (action.action) {
        case "focus": {
          target.focus({ preventScroll: action.focus?.preventScroll ?? false });
          const cursor = action.focus?.cursor;
          if (cursor) {
            const length = target.value.length;
            if (cursor === "start") target.setSelectionRange(0, 0);
            else if (cursor === "end") target.setSelectionRange(length, length);
            else target.setSelectionRange(0, length);
          }
          break;
        }
        case "blur":
          target.blur();
          break;
        case "select":
          target.select();
          break;
        case "selection": {
          const range = action.selection;
          if (!range) throw Error("input: missing selection range");
          target.setSelectionRange(range.start, range.end, range.direction);
          break;
        }
      }
    },
    rollback: () => undo?.(),
  };
}
function validateControl(action: InputControl): void {
  if (
    (action.action !== "focus" && action.focus !== undefined) ||
    (action.action !== "selection" && action.selection !== undefined) ||
    (action.action === "selection" && action.selection === undefined)
  )
    throw Error("input: control parameters do not match action");
  if (
    action.selection &&
    (!Number.isSafeInteger(action.selection.start) || !Number.isSafeInteger(action.selection.end))
  )
    throw Error("input: selection offsets must be safe integers");
}
