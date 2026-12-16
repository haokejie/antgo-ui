import type { ValueBinding } from "../../internal/browser/generated/protocol";
import type { ComponentContext } from "../../internal/browser/runtime/lifecycle";
import { fieldChange, fieldValidate, normalize } from "../../internal/browser/shared/fields";
import type { Key } from "./native_gen.mjs";

// Dropdown's forwarded trigger and inert controller source are sibling owners.
export function replaceHeaderDropdown(
  header: HTMLElement,
  content: DocumentFragment,
  before: HTMLElement,
  destroy: (tree: HTMLElement) => void,
): void {
  const source = header.querySelector<HTMLElement>('[data-antgo-component="dropdown"]');
  if (!(source instanceof HTMLTemplateElement)) throw Error("transfer: missing Header Dropdown");
  const triggers = [
    ...header.querySelectorAll<HTMLElement>("[data-antgo-dropdown-trigger]"),
  ].filter((trigger) => trigger.dataset.antgoDropdownTrigger === source.id);
  const trigger = triggers[0];
  if (triggers.length !== 1 || !trigger) throw Error("transfer: invalid Header Dropdown trigger");
  destroy(source);
  destroy(trigger);
  header.insertBefore(content, before);
}

export function changeTargetKeys(
  root: HTMLElement,
  context: ComponentContext,
  binding: ValueBinding | undefined,
  keys: Key[],
  notify: () => void,
): void {
  let changed = false;
  if (binding) {
    const normalized = normalize(root, context, binding, keys);
    changed = normalized.changed;
    context.models.write(binding, normalized.value);
  }
  fieldChange(root, "change", changed);
  notify();
  fieldValidate(root);
}
