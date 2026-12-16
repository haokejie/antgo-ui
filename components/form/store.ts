import {
  type FormConfig,
  type FormField,
  type FormList,
  type JSONValue,
  parseFormConfig,
  parseFormField,
} from "../../internal/browser/generated/protocol";
import type { Models } from "../../internal/browser/runtime/models";
import { at, namePath, patchValue, unsetValue } from "../../internal/browser/shared/binding";
import { equalJSON } from "../../internal/browser/shared/json";
import { isRecord } from "../../internal/browser/shared/schema";

export type Registration = { id: string; field: FormField };
export function registrationSnapshot(value: JSONValue): {
  config: FormConfig;
  fields: Registration[];
} {
  if (!isRecord(value) || !Array.isArray(value.fields))
    throw new Error("form: invalid registration snapshot");
  return {
    config: parseFormConfig(value.config),
    fields: value.fields.map((item) => {
      if (!isRecord(item) || typeof item.id !== "string")
        throw new Error("form: invalid field registration");
      return { id: item.id, field: parseFormField(item.field) };
    }),
  };
}
export function resetRemoved(
  models: Models,
  config: FormConfig,
  fields: FormField[],
  removedLists: FormList[] = [],
): void {
  const outer = removedLists.filter(
    (list) =>
      !removedLists.some(
        (parent) =>
          parent !== list &&
          parent.name.length < list.name.length &&
          equalJSON(list.name.slice(0, parent.name.length), parent.name),
      ),
  );
  const removed = outer.map((list) => ({
    name: list.name,
    preserveInherited: true,
    preserve: config.preserve,
  }));
  removed.push(
    ...fields.filter(
      (field) =>
        !outer.some(
          (list) =>
            list.name.length <= field.name.length &&
            equalJSON(field.name.slice(0, list.name.length), list.name),
        ),
    ),
  );
  const reset = removed.filter(
    (field) => !(field.preserveInherited ? config.preserve : field.preserve),
  );
  // Even an equal HTTP assignment advances the response order for this model.
  // An unrelated callback must not supersede a pending Form.List operation.
  if (!reset.length) return;
  let value = models.get(config.model);
  for (const field of reset) {
    const path = namePath(field.name);
    const initial = at(config.codec, config.initial, path).value;
    value =
      initial === undefined
        ? unsetValue(config.codec, value, path)
        : patchValue(config.codec, value, { path, value: initial, merge: false });
  }
  models.set(config.model, value);
}
