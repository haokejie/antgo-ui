import patterns from "../../schema/exact/patterns.json";
import { type ExactNumber, parseExactNumber } from "../generated/protocol";

const formats = {
  bigint: new RegExp(patterns.bigint),
  decimal: new RegExp(patterns.decimal),
};

export function isExact(kind: string): kind is ExactNumber["kind"] {
  return kind === "bigint" || kind === "decimal";
}

// The codec chooses the type. Numeric-looking strings never acquire a tag.
export function readExact(kind: ExactNumber["kind"], raw: unknown): ExactNumber {
  const value = parseExactNumber(raw);
  if (value.kind !== kind || !formats[kind].test(value.text)) throw Error(`value: invalid ${kind}`);
  return { kind, text: value.text };
}
