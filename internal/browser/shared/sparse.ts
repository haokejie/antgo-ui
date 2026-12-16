import { readDateValue } from "../../datevalue/native_gen.mjs";
import type { Codec, JSONValue } from "../generated/protocol";
import { computedValue, readComputed } from "./computed";
import { isExact, readExact } from "./exact";
import { isRecord } from "./schema";

export const maxArrayLength = 0xffff_ffff;
export type SparseArray = { length: number; entries: Record<string, JSONValue> };
export function sparseArray(value: unknown): SparseArray {
  if (
    !isRecord(value) ||
    Object.keys(value).length !== 2 ||
    !Object.hasOwn(value, "length") ||
    !Object.hasOwn(value, "entries") ||
    typeof value.length !== "number" ||
    !Number.isInteger(value.length) ||
    value.length < 0 ||
    value.length > maxArrayLength ||
    !isRecord(value.entries)
  )
    throw new Error("state: invalid sparse array");
  for (const index of Object.keys(value.entries)) {
    if (!/^(0|[1-9]\d*)$/.test(index) || Number(index) >= value.length)
      throw new Error("state: invalid sparse index");
  }
  return value as SparseArray;
}
export function isSparse(codec: Codec): boolean {
  return codec.format === "sparse";
}

// Only adapters receive logical JS arrays. Store and transport keep tagged data.
export function logicalValue(codec: Codec, value: JSONValue | undefined): unknown {
  if (value === undefined || value === null) return value;
  if (isExact(codec.kind)) return readExact(codec.kind, value);
  if (codec.kind === "date") return readDateValue(value);
  if (codec.kind === "value") return readComputed(value);
  if (codec.kind === "array" && codec.items) {
    if (isSparse(codec)) {
      const sparse = sparseArray(value);
      const array: unknown[] = [];
      array.length = sparse.length;
      for (const [index, entry] of Object.entries(sparse.entries))
        array[Number(index)] = logicalValue(codec.items, entry);
      return array;
    }
    if (!Array.isArray(value)) throw new Error("state: invalid array");
    return value.map((item) => logicalValue(codec.items as Codec, item));
  }
  if (codec.kind === "object" && isRecord(value))
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => {
        const child =
          codec.properties && Object.hasOwn(codec.properties, key)
            ? codec.properties[key]
            : codec.additional;
        if (!child) throw new Error("state: unknown object key");
        return [key, logicalValue(child, item as JSONValue)];
      }),
    );
  return value;
}

// Convert a synchronous result to the bound model's presence/array contract.
// Validation remains in Models.write, before the model or observers are changed.
export function storedValue(codec: Codec, value: unknown): JSONValue | undefined {
  // A nullable pointer's null belongs to the outer Go type. A value.Value's
  // null/undefined belongs to its lossless payload and must keep its tag.
  if (value === null && codec.nullable) return null;
  if (codec.kind === "date") {
    if (value === undefined) return { kind: "undefined" };
    if (value === null) return { kind: "null" };
    return readDateValue(value) as JSONValue;
  }
  if (codec.kind === "value") return computedValue(value) as JSONValue;
  if (value === undefined || value === null) return value;
  if (isExact(codec.kind)) return readExact(codec.kind, value);
  if (codec.kind === "array" && codec.items && Array.isArray(value)) {
    if (isSparse(codec)) {
      const entries: Record<string, JSONValue> = {};
      for (const key of Object.keys(value)) {
        const next = storedValue(codec.items, value[Number(key)]);
        if (next !== undefined)
          Object.defineProperty(entries, key, { value: next, enumerable: true });
      }
      return { length: value.length, entries };
    }
    const items: JSONValue[] = [];
    for (let index = 0; index < value.length; index++) {
      const next = storedValue(codec.items, value[index]);
      if (!Object.hasOwn(value, index) || next === undefined)
        throw new Error("state: ordinary array cannot contain undefined or holes");
      items.push(next);
    }
    return items;
  }
  if (codec.kind === "object" && isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).flatMap(([key, item]) => {
        const child =
          codec.properties && Object.hasOwn(codec.properties, key)
            ? codec.properties[key]
            : codec.additional;
        if (!child) throw new Error("state: unknown object key");
        const next = storedValue(child, item);
        return next === undefined ? [] : [[key, next]];
      }),
    );
  }
  return value as JSONValue;
}
