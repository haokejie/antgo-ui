import { type FormConfig, type JSONValue, parseFormField } from "../generated/protocol";
import type { Models } from "../runtime/models";
import { validateValue } from "../runtime/models";
import { at, type NamePath, namePath, patchValue, unsetValue } from "./binding";
import { formElements } from "./form-boundaries";
import { equalJSON } from "./json";

export type InitialField = { id: string; name: JSONValue[]; initialValue: JSONValue | undefined };
export function formInitialFields(root: HTMLElement, config: FormConfig): InitialField[] {
  const fields: InitialField[] = (config.lists ?? []).map((list) => ({
    id: list.id,
    name: list.name,
    initialValue: list.initialValue,
  }));
  for (const node of formElements(root, "[data-antgo-form-item]")) {
    if (!node.dataset.antgoFormItem) continue;
    const field = parseFormField(JSON.parse(node.dataset.antgoFormItem));
    if (field.form !== root.id) throw new Error("form: initial field belongs to another Form");
    fields.push({ id: node.id, name: field.name, initialValue: field.initialValue });
  }
  return fields;
}
export function initializeFields(
  models: Models,
  config: FormConfig,
  fields: InitialField[],
  registered: ReadonlyMap<string, JSONValue[]> = new Map(),
): void {
  for (const field of [...fields].sort((left, right) => left.name.length - right.name.length)) {
    if (field.initialValue === undefined) continue;
    const path = namePath(field.name);
    const value = models.get(config.model);
    const source = at(config.codec, value, path);
    validateValue(source.codec, field.initialValue);
    const previous = registered.get(field.id);
    const registeredList = (config.lists ?? []).some((list) => list.id === field.id);
    if (
      (previous && (registeredList || equalJSON(previous, field.name))) ||
      source.value !== undefined
    )
      continue;
    const orphan = (config.lists ?? []).some((parent) => {
      if (
        parent.name.length >= path.length ||
        !equalJSON(path.slice(0, parent.name.length), parent.name)
      )
        return false;
      const index = path[parent.name.length],
        array = at(config.codec, value, namePath(parent.name)).value;
      return typeof index === "number" && (!Array.isArray(array) || index >= array.length);
    });
    if (!orphan) models.write({ model: config.model, path: field.name }, field.initialValue);
  }
}
export function resetStore(
  models: Models,
  config: FormConfig,
  fields: InitialField[],
  names?: NamePath[],
  current = models.get(config.model),
): JSONValue {
  const preview = models.preview([]);
  if (names === undefined) {
    preview.set(config.model, config.initial);
    initializeFields(preview, config, fields);
    return preview.get(config.model);
  }
  let result = current;
  for (const name of names) {
    at(config.codec, current, name);
    const value = at(config.codec, config.initial, name).value;
    result =
      value === undefined
        ? unsetValue(config.codec, result, name)
        : patchValue(config.codec, result, { path: name, value, merge: false });
  }
  preview.set(config.model, result);
  initializeFields(
    preview,
    config,
    fields.filter((field) => names.some((name) => equalJSON(name, field.name))),
  );
  return preview.get(config.model);
}
