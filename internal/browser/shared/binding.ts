import type { Codec, JSONValue, ModelPatch, ValueBinding } from "../generated/protocol";
import type { Models } from "../runtime/models";
import { isRecord } from "./schema";
import { isSparse, maxArrayLength, sparseArray } from "./sparse";
export type NamePath = (string | number)[];
export function namePath(parts: unknown): NamePath {
  if (
    !Array.isArray(parts) ||
    parts.length > 64 ||
    parts.some(
      (part) =>
        typeof part !== "string" &&
        (typeof part !== "number" || !Number.isSafeInteger(part) || part < 0),
    )
  )
    throw new Error("state: invalid name path");
  return parts as NamePath;
}
export function childCodec(codec: Codec, part: string | number): Codec {
  if (typeof part === "number") {
    if (codec.kind !== "array" || !codec.items)
      throw new Error("state: numeric path requires array");
    if (codec.length !== undefined && part >= codec.length)
      throw new Error("state: index exceeds fixed array length");
    if (isSparse(codec) && part >= maxArrayLength)
      throw new Error("state: sparse index exceeds JavaScript array length");
    return codec.items;
  }
  if (codec.kind !== "object") throw new Error("state: string path requires object");
  const next =
    codec.properties && Object.hasOwn(codec.properties, part)
      ? codec.properties[part]
      : codec.additional;
  if (!next) throw new Error(`state: unknown object key ${part}`);
  return next;
}
export function at(
  codec: Codec,
  value: JSONValue | undefined,
  parts: NamePath,
): { codec: Codec; value: JSONValue | undefined } {
  for (const part of parts) {
    const parent = codec;
    codec = childCodec(codec, part);
    if (typeof part === "number") value = arrayItem(parent, value, part);
    else
      value =
        isRecord(value) && Object.hasOwn(value, part) ? (value[part] as JSONValue) : undefined;
  }
  return { codec, value };
}
function put(object: Record<string, JSONValue>, name: string, value: JSONValue): void {
  Object.defineProperty(object, name, {
    value,
    writable: true,
    enumerable: true,
    configurable: true,
  });
}
function merge(codec: Codec, left: JSONValue, right: JSONValue): JSONValue {
  if (codec.kind !== "object" || !isRecord(left) || !isRecord(right)) return structuredClone(right);
  const result = structuredClone(left) as Record<string, JSONValue>;
  for (const [name, value] of Object.entries(right))
    put(
      result,
      name,
      Object.hasOwn(result, name)
        ? merge(childCodec(codec, name), result[name] as JSONValue, value as JSONValue)
        : structuredClone(value as JSONValue),
    );
  return result;
}
function arrayItem(
  codec: Codec,
  value: JSONValue | undefined,
  index: number,
): JSONValue | undefined {
  if (value === undefined || value === null) return undefined;
  if (isSparse(codec)) {
    const entries = sparseArray(value).entries;
    return Object.hasOwn(entries, String(index)) ? entries[String(index)] : undefined;
  }
  return Array.isArray(value) ? value[index] : undefined;
}
function assignPath(
  codec: Codec,
  root: JSONValue,
  path: NamePath,
  leaf: JSONValue | undefined,
  mergeLeaf: boolean,
  create: boolean,
): JSONValue {
  at(codec, root, path);
  const update = (
    shape: Codec,
    value: JSONValue | undefined,
    index: number,
  ): JSONValue | undefined => {
    if (index === path.length) {
      if (mergeLeaf) {
        if (shape.kind !== "object" || leaf === undefined || !isRecord(leaf))
          throw new Error("state: merge requires object");
        return merge(shape, value ?? {}, leaf);
      }
      return leaf === undefined ? undefined : structuredClone(leaf);
    }
    if (!create && (value === undefined || value === null)) return value;
    const part = path[index] as string | number;
    const child = childCodec(shape, part);
    if (typeof part === "number") {
      if (isSparse(shape)) {
        const result =
          value === undefined || value === null
            ? { length: 0, entries: {} }
            : sparseArray(structuredClone(value));
        if (!create && part >= result.length) return result;
        if (create) result.length = Math.max(result.length, part + 1);
        const next = update(child, arrayItem(shape, result, part), index + 1);
        if (next === undefined) delete result.entries[String(part)];
        else put(result.entries, String(part), next);
        return result;
      }
      const result = value === undefined || value === null ? [] : structuredClone(value);
      if (!Array.isArray(result)) throw new Error("state: sparse or non-array field assignment");
      if (!create && !Object.hasOwn(result, part)) return result;
      if (part > result.length) throw new Error("state: sparse or non-array field assignment");
      const next = update(child, result[part], index + 1);
      if (next === undefined)
        throw new Error("state: removing an array slot requires a missing-value codec");
      result[part] = next;
      return result;
    }
    const result = value === undefined || value === null ? {} : structuredClone(value);
    if (!isRecord(result)) throw new Error("state: non-object field assignment");
    const next = update(
      child,
      Object.hasOwn(result, part) ? (result[part] as JSONValue) : undefined,
      index + 1,
    );
    if (next === undefined) delete result[part];
    else put(result as Record<string, JSONValue>, part, next);
    return result as JSONValue;
  };
  const result = update(codec, root, 0);
  if (result === undefined) throw new Error("state: cannot remove a model root");
  return result;
}
export function patchValue(codec: Codec, root: JSONValue, patch: ModelPatch): JSONValue {
  return assignPath(codec, root, namePath(patch.path), patch.value, patch.merge, true);
}
export function bindingPath(binding: ValueBinding): NamePath {
  return namePath(binding.path);
}
export function unsetValue(codec: Codec, root: JSONValue, path: NamePath): JSONValue {
  if (!path.length) throw new Error("state: cannot remove a model root");
  return assignPath(codec, root, path, undefined, false, false);
}

// Display bindings reject missing and nullable numeric sources. Form inputs
// that allow clearing retain their own explicit null handling.
export function readNumberBinding(models: Pick<Models, "source">, binding: ValueBinding): number {
  const { codec, value } = models.source(binding);
  if (
    codec.kind !== "number" ||
    codec.nullable ||
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    Math.abs(value) > Number.MAX_SAFE_INTEGER
  )
    throw Error("state: numeric binding requires a present finite safe number");
  return value;
}

export function readSizeBinding(models: Pick<Models, "read">, binding: ValueBinding) {
  const size = models.read(binding, "string");
  if (size !== "medium" && size !== "middle" && size !== "large" && size !== "small")
    throw Error("state: invalid bound size");
  return size === "medium" ? "middle" : size;
}
