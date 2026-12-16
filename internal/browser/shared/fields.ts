import type { ValueBinding } from "../generated/protocol";
import { parseFormField } from "../generated/protocol";
import type { ComponentContext } from "../runtime/lifecycle";
import { bindingPath } from "./binding";
import { evaluateExpression } from "./expression";
import { fieldItem, nearestForm } from "./form-boundaries";
import { logicalValue, storedValue } from "./sparse";

// A detached renderer can replace a native control while its Form.Item stays
// live. Copy the field associations from the same control, never its value.
export function projectFieldAssociations(control: HTMLElement, previous: HTMLElement) {
  if (!control.id || previous.id !== control.id)
    throw Error("form: field control identity changed");
  for (const name of ["aria-labelledby", "aria-describedby", "aria-required"]) {
    const value = previous.getAttribute(name);
    if (value !== null) control.setAttribute(name, value);
  }
}

function notifyField(
  root: HTMLElement,
  trigger: "change" | "blur",
  phase: "value" | "validate",
  changed: boolean,
): void {
  if (!root.dataset.antgoForm) return;
  const form = nearestForm(root);
  if (!form || form.id !== root.dataset.antgoForm) throw Error("form: missing field controller");
  form.dispatchEvent(
    new CustomEvent("antgo:field-change", {
      detail: { control: root.dataset.antgoFieldControl, trigger, phase, changed },
    }),
  );
}
export function fieldChange(root: HTMLElement, trigger: "change" | "blur", changed = false): void {
  notifyField(root, trigger, trigger === "change" ? "value" : "validate", changed);
}
export function fieldValidate(root: HTMLElement): void {
  notifyField(root, "change", "validate", false);
}
export function normalize(
  root: HTMLElement,
  context: ComponentContext,
  binding: ValueBinding,
  value: unknown,
) {
  const source = context.models.source(binding);
  if (!root.dataset.antgoForm) return { value: storedValue(source.codec, value), changed: true };
  const item = fieldItem(root);
  if (!item?.dataset.antgoFormItem) throw new Error("form: missing named Item");
  const config = parseFormField(JSON.parse(item.dataset.antgoFormItem));
  const model = context.models.source({ model: binding.model, path: [] });
  const values = logicalValue(model.codec, model.value);
  let previous = values;
  for (const part of bindingPath(binding)) {
    if (previous === null || typeof previous !== "object" || !Object.hasOwn(previous, part)) {
      previous = undefined;
      break;
    }
    previous = (previous as Record<string | number, unknown>)[part];
  }
  const normalized = config.normalize
    ? evaluateExpression(config.normalize, {
        value,
        previous,
        values,
      })
    : value;
  return {
    value: storedValue(source.codec, normalized),
    changed: previous !== normalized,
  };
}
