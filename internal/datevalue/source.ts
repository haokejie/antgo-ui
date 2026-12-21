import type { DateCivil, DateValue } from "../browser/generated/protocol.js";

const clip = 8640000000000000n;
const dateFields = ["year", "month", "day"];
const clockFields = ["hour", "minute", "second", "millisecond"];

function fail(message: string): never {
  throw new Error(`date: ${message}`);
}
function record(value: unknown, name: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    fail(`${name} must be an object`);
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) fail(`${name} must be plain data`);
  const descriptors = Object.getOwnPropertyDescriptors(value);
  for (const key of Reflect.ownKeys(descriptors)) {
    const descriptor = typeof key === "string" ? descriptors[key] : undefined;
    if (!descriptor?.enumerable || !("value" in descriptor)) {
      fail(`${name} must contain data fields only`);
    }
  }
  return value as Record<string, unknown>;
}
function fields(value: Record<string, unknown>, required: readonly string[], name: string) {
  const keys = Reflect.ownKeys(value);
  if (keys.length !== required.length || required.some((key) => !Object.hasOwn(value, key))) {
    fail(`${name} has missing or extra fields`);
  }
}
function integer(value: unknown, name: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    fail(`${name} must be a finite safe integer`);
  }
  return value;
}
function civil(value: unknown, clock: boolean): DateCivil {
  const c = record(value, "civil");
  fields(c, clock ? [...dateFields, ...clockFields] : dateFields, "civil");
  const year = integer(c.year, "year");
  const month = integer(c.month, "month");
  const day = integer(c.day, "day");
  if (month < 1 || month > 12) fail("month is out of range");
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (days === undefined || day < 1 || day > days) fail("day is out of range");
  if (clock) {
    const maxima = { hour: 23, minute: 59, second: 59, millisecond: 999 };
    for (const [key, maximum] of Object.entries(maxima)) {
      const n = integer(c[key], key);
      if (n < 0 || n > maximum) fail(`${key} is out of range`);
    }
  }
  return c as unknown as DateCivil;
}
function floorDivide(n: bigint, d: bigint): bigint {
  const quotient = n / d;
  return n < 0n && n % d !== 0n ? quotient - 1n : quotient;
}
// Proleptic Gregorian civil days relative to 1970-01-01. BigInt keeps the
// intermediate civil carrier and offset exact even when they exceed 2^53.
function carrier(c: DateCivil, clock: boolean): bigint {
  const year = BigInt(c.year) - (c.month <= 2 ? 1n : 0n);
  const era = floorDivide(year, 400n);
  const yoe = year - era * 400n;
  const month = BigInt(c.month) + (c.month > 2 ? -3n : 9n);
  const doy = (153n * month + 2n) / 5n + BigInt(c.day) - 1n;
  const doe = yoe * 365n + yoe / 4n - yoe / 100n + doy;
  const days = era * 146097n + doe - 719468n;
  if (!clock) return days * 86400000n;
  return (
    (((days * 24n + BigInt(integer(c.hour, "hour"))) * 60n + BigInt(integer(c.minute, "minute"))) *
      60n +
      BigInt(integer(c.second, "second"))) *
      1000n +
    BigInt(integer(c.millisecond, "millisecond"))
  );
}
function clipped(value: bigint): number {
  if (value < -clip || value > clip) fail("epoch exceeds TimeClip");
  return Number(value);
}
export function epoch(value: DateCivil, offsetSeconds: number): number {
  return checkedEpoch(value, offsetSeconds);
}
function checkedEpoch(value: unknown, offsetSeconds: unknown) {
  const c = civil(value, true);
  const offset = integer(offsetSeconds, "offsetSeconds");
  return clipped(carrier(c, true) - BigInt(offset) * 1000n);
}
export function validateDateValue(value: unknown): asserts value is DateValue {
  const v = record(value, "value");
  switch (v.kind) {
    case "undefined":
    case "null":
    case "invalid":
      fields(v, ["kind"], "value");
      return;
    case "date-only":
    case "local-datetime": {
      fields(v, ["kind", "civil"], "value");
      const clock = v.kind === "local-datetime";
      clipped(carrier(civil(v.civil, clock), clock));
      return;
    }
    case "offset-datetime":
    case "zoned-instant": {
      const zoned = v.kind === "zoned-instant";
      fields(
        v,
        zoned
          ? ["kind", "civil", "epochMs", "offsetSeconds", "zone"]
          : ["kind", "civil", "epochMs", "offsetSeconds"],
        "value",
      );
      const expected = checkedEpoch(v.civil, v.offsetSeconds);
      if (integer(v.epochMs, "epochMs") !== expected) fail("civil/offset/epoch equation mismatch");
      if (zoned) {
        if (
          typeof v.zone !== "string" ||
          v.zone.length > 255 ||
          !/^[A-Za-z0-9_+-]+(?:\/[A-Za-z0-9_.+-]+)*$/.test(v.zone) ||
          v.zone.split("/").some((part) => part === "." || part === "..")
        ) {
          fail("zone must be a nonempty bounded zone identifier");
        }
      }
      return;
    }
    default:
      fail("unknown kind");
  }
}
export function readDateValue(value: unknown): DateValue {
  validateDateValue(value);
  const copy: DateValue = { ...value };
  if (value.civil) copy.civil = { ...value.civil };
  return copy;
}
export function dateValueStatus(value: unknown): "empty" | "invalid" | "valid" {
  validateDateValue(value);
  if (value.kind === "undefined" || value.kind === "null") return "empty";
  return value.kind === "invalid" ? "invalid" : "valid";
}
