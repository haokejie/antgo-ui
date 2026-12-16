import {
  type FormConfig,
  type FormFieldData,
  type JSONValue,
  parseFormField,
} from "../generated/protocol";
import { namePath, patchValue } from "./binding";
import { formElements } from "./form-boundaries";

// Resolve the current registration, including literal keys and moved List paths.
export function fieldControl(root: HTMLElement, name: JSONValue[]): HTMLElement | undefined {
  const path = namePath(name);
  if (!path.length) throw new Error("form: empty field path");
  const key = JSON.stringify(path);
  for (const node of formElements(root, "[data-antgo-form-item]")) {
    if (!node.dataset.antgoFormItem) continue;
    const field = parseFormField(JSON.parse(node.dataset.antgoFormItem));
    if (field.form !== root.id || JSON.stringify(namePath(field.name)) !== key) continue;
    const control = [...formElements(root, "[id]")].find((element) => element.id === field.control);
    if (!control) throw new Error("form: registered field control missing");
    return control;
  }
  // List registers a value but has no focusable field instance.
  return undefined;
}

export function fieldsValue(
  config: FormConfig,
  value: JSONValue,
  fields: FormFieldData[],
): JSONValue {
  let result = value;
  for (const field of fields) {
    const path = namePath(field.name);
    if (!path.length) throw new Error("form: empty field path");
    if (field.value !== undefined)
      result = patchValue(config.codec, result, { path, value: field.value, merge: false });
  }
  return result;
}
