import { parseFormField, parseFormList } from "../generated/protocol";
import type { NamePath } from "./binding";
import {
  type Boundary,
  boundaryContains,
  formElements,
  itemBoundary,
  listBoundary,
} from "./form-boundaries";
import { equalJSON } from "./json";

export function resetBoundaries(
  root: HTMLElement,
  names?: NamePath[],
  registered?: ReadonlySet<string>,
): Boundary[] {
  const boundaries: Boundary[] = [];
  for (const node of formElements(root, "[data-antgo-form-item]")) {
    if (!node.dataset.antgoFormItem || (registered && !registered.has(node.id))) continue;
    const field = parseFormField(JSON.parse(node.dataset.antgoFormItem));
    if (field.form !== root.id) throw Error("form: reset field ownership mismatch");
    if (names === undefined || names.some((name) => equalJSON(name, field.name)))
      boundaries.push(itemBoundary(node));
  }
  for (const node of formElements(root, "[data-antgo-form-list]")) {
    const field = parseFormList(JSON.parse(node.dataset.antgoFormList ?? ""));
    if (names === undefined || names.some((name) => equalJSON(name, field.name)))
      boundaries.push(listBoundary(node));
  }
  return boundaries.filter(
    (item) =>
      !boundaries.some(
        (parent) =>
          parent !== item &&
          boundaryContains(parent, item.start) &&
          boundaryContains(parent, item.end),
      ),
  );
}
export function resetKeys(
  root: HTMLElement,
  fields: { key: string; name: NamePath }[],
  names?: NamePath[],
): Set<string> {
  const selected = resetBoundaries(root, names);
  const nodes = new Map([...formElements(root, "[id]")].map((node) => [node.id, node]));
  return new Set(
    fields
      .filter((field) => {
        if (names === undefined || names.some((name) => equalJSON(name, field.name))) return true;
        const node = nodes.get(field.key);
        return node !== undefined && selected.some((boundary) => boundaryContains(boundary, node));
      })
      .map((field) => field.key),
  );
}
