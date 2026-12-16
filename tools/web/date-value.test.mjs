import assert from "node:assert/strict";
import { test } from "node:test";
import {
  dateValueStatus,
  epoch,
  readDateValue,
  validateDateValue,
} from "../../internal/datevalue/native_gen.mjs";

const clock = { hour: 0, minute: 0, second: 0, millisecond: 0 };
test("strict date atom preserves presence and returns independent copies", () => {
  for (const kind of ["undefined", "null", "invalid"]) {
    assert.deepEqual(readDateValue({ kind }), { kind });
    assert.equal(dateValueStatus({ kind }), kind === "invalid" ? "invalid" : "empty");
    assert.throws(() => validateDateValue({ kind, civil: undefined }));
  }
  const day = { kind: "date-only", civil: { year: 2024, month: 2, day: 29 } };
  const copy = readDateValue(day);
  copy.civil.day = 28;
  assert.equal(day.civil.day, 29);
  assert.equal(dateValueStatus(day), "valid");
  assert.throws(() => readDateValue(Object.defineProperty({}, "kind", { value: "null" })));
  for (const value of [
    { ...day, civil: { ...day.civil, hour: 0 } },
    { kind: "local-datetime", civil: day.civil },
    { ...day, civil: { ...day.civil, year: 2023 } },
    { ...day, civil: { ...day.civil, day: 1.5 } },
    { kind: "unknown" },
    new Date(),
    null,
  ])
    assert.throws(() => validateDateValue(value));
});
test("civil equation matches native UTC Gregorian dates without 0..99 coercion", () => {
  for (const year of [-10000, 0, 99, 1900, 2000, 2024]) {
    const native = new Date(0);
    native.setUTCFullYear(year, 2, 1);
    native.setUTCHours(12, 34, 56, 789);
    const civil = { year, month: 3, day: 1, hour: 12, minute: 34, second: 56, millisecond: 789 };
    assert.equal(epoch(civil, 19800), native.valueOf() - 19800000);
  }
  assert.equal(epoch({ year: 275760, month: 9, day: 13, ...clock }, 0), 8640000000000000);
  assert.throws(() => epoch({ year: 275760, month: 9, day: 13, ...clock, millisecond: 1 }, 0));
  assert.throws(() =>
    epoch({ year: 2024, month: 1, day: 1, ...clock }, Number.MAX_SAFE_INTEGER + 1),
  );
});
test("instant validation checks exact equation and zone shape without resolving IANA", () => {
  const civil = { year: 2024, month: 1, day: 15, ...clock };
  const value = {
    kind: "zoned-instant",
    civil,
    offsetSeconds: 19800,
    epochMs: epoch(civil, 19800),
    zone: "Future/Unknown",
  };
  validateDateValue(value);
  assert.throws(() => validateDateValue({ ...value, epochMs: value.epochMs + 1 }));
  for (const zone of ["", "../UTC", "A/../B", "a b", "x".repeat(256)]) {
    assert.throws(() => validateDateValue({ ...value, zone }));
  }
  assert.throws(() => validateDateValue({ ...value, kind: "offset-datetime" }));
});
