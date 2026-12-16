import { type Codec, parseRadioGroupConfig, type RadioContext } from "../generated/protocol";
import { validateValue } from "../runtime/models";
import { readComputed } from "./computed";
import { configuration } from "./configuration";
import { equalJSON } from "./json";
import { logicalParent } from "./logical-tree";

export type Parent = (node: Node) => ParentNode | null;
// Context readers reference the existing Group owner; no selection is stored here.
const readers = new WeakMap<HTMLElement, () => RadioContext>();
export function ownRadioContext(root: HTMLElement, read: () => RadioContext): () => void {
  if (readers.has(root)) throw Error("radio: duplicate Group context reader");
  readers.set(root, read);
  return () => {
    readers.delete(root);
  };
}
export function nearestRadioGroup(root: HTMLElement, parent?: Parent): HTMLElement | undefined {
  const next = parent ?? logicalParent;
  let current = next(root);
  while (current) {
    if (current instanceof HTMLElement && current.matches('[data-antgo-radio-kind="group"]'))
      return current;
    current = next(current);
  }
  return undefined;
}
export function validateRadioItem(item: Codec): void {
  if (
    !["string", "number", "boolean", "value"].includes(item.kind) ||
    item.nullable ||
    item.items !== undefined ||
    item.properties !== undefined ||
    item.required !== undefined ||
    item.additional !== undefined ||
    (item.format !== undefined &&
      (item.kind !== "number" || !["integer", "float"].includes(item.format)))
  )
    throw Error("radio: invalid scalar item codec");
}
export function validateRadioScalar(value: unknown): void {
  if (
    value !== undefined &&
    value !== null &&
    typeof value !== "string" &&
    typeof value !== "boolean" &&
    (typeof value !== "number" ||
      !Number.isFinite(value) ||
      Math.abs(value) > Number.MAX_SAFE_INTEGER)
  )
    throw Error("radio: scalar value required");
}
export function validateRadioContext(value: RadioContext): void {
  if (!value.owner || !value.prefix) throw Error("radio: missing Group owner or prefix");
  configuration({ prefixCls: value.prefix });
  validateRadioItem(value.item);
  const selected = readComputed(value.value);
  validateRadioScalar(selected);
  if (selected === undefined || selected === null) return;
  validateValue(value.item, value.item.kind === "value" ? value.value : selected);
}
export function currentRadioContext(
  root: HTMLElement,
  value: RadioContext | undefined,
  current: boolean,
): RadioContext | undefined {
  const group = nearestRadioGroup(root);
  if (!value) {
    if (group) throw Error("radio: missing Region Group context");
    return undefined;
  }
  validateRadioContext(value);
  if (!group || group.id !== value.owner) throw Error("radio: Region Group owner mismatch");
  const source = parseRadioGroupConfig(JSON.parse(group.dataset.antgoProps ?? "")).context;
  validateRadioContext(source);
  if (
    source.owner !== group.id ||
    !equalJSON({ ...source, value: null }, { ...value, value: null })
  )
    throw Error("radio: Region Group context mismatch");
  if (!current) return value;
  const read = readers.get(group);
  if (!read) throw Error("radio: Group context owner is not mounted");
  const actual = read();
  validateRadioContext(actual);
  return actual;
}
