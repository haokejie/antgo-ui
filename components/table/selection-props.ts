import { isRecord } from "../../internal/browser/shared/schema";
import type { NativeAttributes } from "./native_gen.mjs";

// Expressions describe finite native input props; checked remains owned by
// useSelection. Event functions are declared through the typed Table bindings.
export function selectionProps(raw: unknown): NativeAttributes {
  if (!isRecord(raw)) throw Error("table: GetCheckboxProps must return an object");
  const props: NativeAttributes = {};
  for (const [name, value] of Object.entries(raw)) {
    if (
      /^on/i.test(name) ||
      ["checked", "defaultChecked", "children", "key", "ref", "id", "type"].includes(name) ||
      name.startsWith("data-antgo-")
    )
      throw Error(`table: reserved selection prop ${name}`);
    if (name === "style") throw Error("table: selection expressions support native scalar props");
    if (
      value !== null &&
      typeof value !== "string" &&
      typeof value !== "number" &&
      typeof value !== "boolean"
    )
      throw Error("table: selection props require native scalars");
    if (
      ["disabled", "indeterminate", "required", "autoFocus"].includes(name) &&
      typeof value !== "boolean"
    )
      throw Error(`table: selection ${name} must be boolean`);
    if (["className", "name", "title"].includes(name) && typeof value !== "string")
      throw Error(`table: selection ${name} must be a string`);
    props[name] = value;
  }
  return props;
}
