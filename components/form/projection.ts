import type { Codec, JSONValue } from "../../internal/browser/generated/protocol";
import { at, childCodec, type NamePath } from "../../internal/browser/shared/binding";
import { isRecord } from "../../internal/browser/shared/schema";
import { isSparse, sparseArray } from "../../internal/browser/shared/sparse";

type Selection = { whole: boolean; children: Map<string | number, Selection> };
const selection = (): Selection => ({ whole: false, children: new Map() });

export function submissionCodec(codec: Codec): Codec {
  const result = { ...codec };
  if (codec.properties)
    result.properties = Object.fromEntries(
      Object.entries(codec.properties).map(([name, child]) => [name, submissionCodec(child)]),
    );
  if (codec.additional) result.additional = submissionCodec(codec.additional);
  if (codec.items) {
    const child = submissionCodec(codec.items);
    result.items = isSparse(codec) ? child : { kind: "object", properties: { value: child } };
  }
  return result;
}
function encode(codec: Codec, value: JSONValue): JSONValue {
  if (value === null) return null;
  if (codec.kind === "array" && codec.items) {
    if (isSparse(codec)) {
      const sparse = sparseArray(value);
      return {
        length: sparse.length,
        entries: Object.fromEntries(
          Object.entries(sparse.entries).map(([index, item]) => [
            index,
            encode(codec.items as Codec, item),
          ]),
        ),
      };
    }
    if (!Array.isArray(value)) throw new Error("form: invalid array projection");
    return value.map((item) => ({ value: encode(codec.items as Codec, item) }));
  }
  if (codec.kind === "object" && isRecord(value))
    return Object.fromEntries(
      Object.entries(value).map(([name, item]) => [
        name,
        encode(childCodec(codec, name), item as JSONValue),
      ]),
    );
  return structuredClone(value);
}

// Build a tree before materializing arrays: registration order never controls
// which indexes can be selected, and overlapping paths select their full value.
export function projectValues(codec: Codec, value: JSONValue, paths: NamePath[]): JSONValue {
  const root = selection();
  for (const path of paths) {
    at(codec, value, path);
    let node = root;
    for (const part of path) {
      let child = node.children.get(part);
      if (!child) {
        child = selection();
        node.children.set(part, child);
      }
      node = child;
    }
    node.whole = true;
  }
  const visit = (
    shape: Codec,
    source: JSONValue | undefined,
    selected: Selection,
  ): JSONValue | undefined => {
    if (selected.whole) return source === undefined ? undefined : encode(shape, source);
    if (shape.kind === "object")
      return Object.fromEntries(
        [...selected.children].flatMap(([part, child]) => {
          if (typeof part !== "string") throw new Error("form: invalid object selection");
          const entry = at(shape, source, [part]);
          const result = visit(entry.codec, entry.value, child);
          return result === undefined ? [] : [[part, result]];
        }),
      );
    if (shape.kind !== "array" || !shape.items) throw new Error("form: invalid nested selection");
    const entries: [number, JSONValue | undefined][] = [];
    let length = shape.length ?? 0;
    for (const [part, child] of selected.children) {
      if (typeof part !== "number") throw new Error("form: invalid array selection");
      const entry = at(shape, source, [part]);
      entries.push([part, visit(entry.codec, entry.value, child)]);
      length = Math.max(length, part + 1);
    }
    if (isSparse(shape))
      return {
        length,
        entries: Object.fromEntries(entries.filter((entry) => entry[1] !== undefined)),
      } as JSONValue;
    const result: JSONValue[] = Array.from({ length }, () => ({}));
    for (const [index, entry] of entries) if (entry !== undefined) result[index] = { value: entry };
    return result;
  };
  return visit(codec, value, root) as JSONValue;
}

// Decode the existing submission projection into logical callback values. The
// selection stays authoritative; empty transport slots become actual holes.
export function logicalSubmission(codec: Codec, source: JSONValue): unknown {
  if (source === null) return null;
  if (codec.kind === "array" && codec.items) {
    if (isSparse(codec)) {
      const sparse = sparseArray(source);
      const result: unknown[] = [];
      result.length = sparse.length;
      for (const [index, value] of Object.entries(sparse.entries))
        result[Number(index)] = logicalSubmission(codec.items, value);
      return result;
    }
    if (!Array.isArray(source)) throw Error("form: invalid submission array");
    const result: unknown[] = [];
    result.length = source.length;
    source.forEach((slot, index) => {
      if (!isRecord(slot)) throw Error("form: invalid submission slot");
      if (Object.hasOwn(slot, "value"))
        result[index] = logicalSubmission(codec.items as Codec, slot.value as JSONValue);
    });
    return result;
  }
  if (codec.kind === "object" && isRecord(source))
    return Object.fromEntries(
      Object.entries(source).map(([name, value]) => [
        name,
        logicalSubmission(childCodec(codec, name), value as JSONValue),
      ]),
    );
  return structuredClone(source);
}
