import {
  type FormConfig,
  type FormField,
  type FormList,
  parseFormConfig,
} from "../generated/protocol";
import { at, namePath } from "./binding";
import { componentPrefix } from "./configuration";
import { formBoundary } from "./form-boundaries";
import { equalJSON } from "./json";

// A field renderer may change its List snapshot, never the owning Form contract.
export function synchronizedForm(marker: HTMLElement, form: HTMLElement): FormConfig {
  formBoundary(form);
  const next = parseFormConfig(JSON.parse(marker.dataset.antgoProps ?? ""));
  const previous = parseFormConfig(JSON.parse(form.dataset.antgoProps ?? ""));
  const fixed = ({ lists: _lists, values: _values, ...rest }: FormConfig) => rest;
  if (
    !(marker instanceof HTMLTemplateElement) ||
    !next.fieldRegion ||
    !next.onList ||
    next.values === undefined ||
    marker.id !== `${next.fieldRegion}-form-sync` ||
    marker.dataset.antgoFormItems !== form.id ||
    marker.dataset.antgoFormSync !== next.fieldRegion ||
    componentPrefix(marker) !== componentPrefix(form) ||
    !equalJSON(fixed(next), fixed(previous))
  )
    throw Error("form: invalid field renderer synchronization");
  const ids = new Set<string>(),
    names = new Set<string>();
  for (const list of next.lists ?? []) {
    const path = namePath(list.name),
      source = at(next.codec, next.values, path),
      name = JSON.stringify(path);
    const length = Array.isArray(source.value) ? source.value.length : 0;
    if (
      source.codec.kind !== "array" ||
      source.codec.format === "sparse" ||
      !list.id ||
      ids.has(list.id) ||
      names.has(name) ||
      list.keys.length !== length ||
      new Set(list.keys).size !== length ||
      list.keys.some((key) => key < 0 || key >= list.next)
    )
      throw Error("form: invalid synchronized List snapshot");
    ids.add(list.id);
    names.add(name);
  }
  return next;
}
export function listFieldConfig(config: FormConfig, list: FormList, form: string): FormField {
  return {
    name: list.name,
    binding: { model: config.model, path: list.name },
    control: list.id,
    form,
    label: "",
    noStyle: true,
    notifyParent: false,
    parent: "",
    preserve: config.preserve,
    preserveInherited: true,
    rules: list.rules ?? [],
    triggers: list.triggers,
    validationOrder: "all",
    debounce: 0,
    dependencies: [],
    ...(list.initialValue === undefined ? {} : { initialValue: list.initialValue }),
  };
}
export function stableFieldName(
  name: (string | number)[],
  config: FormConfig,
): (string | number)[] {
  return name.map((part, index) => {
    if (typeof part !== "number") return part;
    const list = config.lists?.find((list) => equalJSON(list.name, name.slice(0, index)));
    if (!list) return part;
    const key = list.keys[part];
    if (key === undefined) throw Error("form: stable field index outside List");
    return key;
  });
}
