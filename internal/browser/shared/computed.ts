import { type ComputedValue, parseComputedValue } from "../generated/protocol";

// Lossless callback transport. JSON alone loses undefined, holes, NaN and -0.
export function computedValue(value: unknown, depth = 0): ComputedValue {
  if (depth > 16) throw new Error("value: nesting limit");
  if (value === undefined) return { kind: "undefined" };
  if (value === null) return { kind: "null" };
  if (typeof value === "boolean" || typeof value === "string")
    return { kind: typeof value, scalar: value } as ComputedValue;
  if (typeof value === "number")
    return { kind: "number", number: Object.is(value, -0) ? "-0" : String(value) };
  if (Array.isArray(value))
    return {
      kind: "array",
      array: {
        length: value.length,
        items: Object.fromEntries(
          Object.keys(value).map((key) => [key, computedValue(value[Number(key)], depth + 1)]),
        ),
      },
    };
  if (
    typeof value === "object" &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
  )
    return {
      kind: "object",
      object: {
        fields: Object.fromEntries(
          Object.entries(value).map(([key, item]) => [key, computedValue(item, depth + 1)]),
        ),
      },
    };
  throw new Error("value: unsupported callback value");
}

export function readComputed(raw: unknown, depth = 0): unknown {
  if (depth > 16) throw new Error("value: nesting limit");
  const value = parseComputedValue(raw);
  const present = ["scalar", "number", "array", "object"].filter((key) =>
    Object.hasOwn(value, key),
  );
  let expected: string[] = [];
  if (value.kind === "boolean" || value.kind === "string") expected = ["scalar"];
  else if (["number", "array", "object"].includes(value.kind)) expected = [value.kind];
  if (present.length !== expected.length || present.some((key) => !expected.includes(key)))
    throw new Error("value: invalid representation");
  switch (value.kind) {
    case "undefined":
      return undefined;
    case "null":
      return null;
    case "string":
    case "boolean":
      if (typeof value.scalar !== value.kind) throw new Error("value: invalid scalar");
      return value.scalar;
    case "number": {
      const text = value.number as string;
      if (
        !["NaN", "Infinity", "-Infinity"].includes(text) &&
        !/^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?$/.test(text)
      )
        throw new Error("value: invalid number");
      const number = Number(text);
      if (!["NaN", "Infinity", "-Infinity"].includes(text) && !Number.isFinite(number))
        throw new Error("value: invalid finite number");
      return number;
    }
    case "array": {
      const array = value.array;
      if (!array || array.length < 0 || array.length > 4294967295)
        throw new Error("value: invalid array");
      const result: unknown[] = [];
      result.length = array.length;
      for (const [key, item] of Object.entries(array.items)) {
        const index = Number(key);
        if (!Number.isInteger(index) || index < 0 || index >= array.length || String(index) !== key)
          throw new Error("value: invalid index");
        result[index] = readComputed(item, depth + 1);
      }
      return result;
    }
    case "object":
      if (!value.object) throw new Error("value: invalid object");
      return Object.fromEntries(
        Object.entries(value.object.fields).map(([key, item]) => [
          key,
          readComputed(item, depth + 1),
        ]),
      );
  }
}
