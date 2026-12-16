import assert from "node:assert/strict";
import { before, test } from "node:test";
import { build } from "esbuild";

let api;
before(async () => {
  const result = await build({
    stdin: {
      contents:
        'export {Models,validateValue} from "../../internal/browser/runtime/models"; export {logicalValue,storedValue} from "../../internal/browser/shared/sparse"; export {at,patchValue} from "../../internal/browser/shared/binding"; export {submissionCodec,projectValues} from "../../components/form/projection";',
      resolveDir: new URL(".", import.meta.url).pathname,
      loader: "ts",
    },
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
  });
  api = await import(
    `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
  );
});
const date = { kind: "date" },
  day = { kind: "date-only", civil: { year: 2024, month: 2, day: 29 } },
  missing = { kind: "undefined" },
  empty = { kind: "null" };
test("Date models reject partial atoms and protect the original value/version", () => {
  const codec = { kind: "object", properties: { when: date }, required: ["when"] };
  const models = new api.Models([{ name: "calendar", codec, initial: { when: day } }]);
  const version = models.version("calendar");
  assert.throws(() => models.write({ model: "calendar", path: ["when"] }, { kind: "date-only" }));
  assert.throws(
    () => models.write({ model: "calendar", path: ["when", "civil", "year"] }, 2025),
    /requires object/,
  );
  assert.throws(
    () =>
      models.patched("calendar", models.get("calendar"), {
        path: ["when"],
        value: { civil: { year: 2025 } },
        merge: true,
      }),
    /merge requires object/,
  );
  assert.equal(models.version("calendar"), version);
  assert.deepEqual(models.get("calendar"), { when: day });
  models.write({ model: "calendar", path: ["when"] }, missing);
  assert.deepEqual(models.get("calendar"), { when: missing });
});
test("Date logical and stored values preserve tags, pointer null and independent copies", () => {
  for (const value of [day, missing, empty, { kind: "invalid" }]) {
    const logical = api.logicalValue(date, value);
    assert.deepEqual(logical, value);
    assert.notEqual(logical, value);
    const stored = api.storedValue(date, logical);
    assert.deepEqual(stored, value);
    assert.notEqual(stored, logical);
  }
  assert.deepEqual(api.storedValue(date, undefined), missing);
  assert.deepEqual(api.storedValue(date, null), empty);
  const pointer = { ...date, nullable: true };
  assert.equal(api.storedValue(pointer, null), null);
  assert.equal(api.logicalValue(pointer, null), null);
  assert.deepEqual(api.storedValue(pointer, api.logicalValue(pointer, empty)), empty);
});
test("Sparse date arrays retain a hole, a tagged undefined endpoint and tagged null", () => {
  const codec = { kind: "array", format: "sparse", items: date };
  const wire = { length: 3, entries: { 1: missing, 2: empty } };
  const logical = api.logicalValue(codec, wire);
  assert.equal(0 in logical, false);
  assert.deepEqual(logical[1], missing);
  assert.deepEqual(logical[2], empty);
  assert.deepEqual(api.storedValue(codec, logical), wire);
  api.validateValue(codec, wire);
});
test("A date codec cannot acquire object metadata even behind a nullable pointer", () => {
  assert.throws(
    () =>
      api.validateValue(
        { ...date, nullable: true, properties: { civil: { kind: "object" } } },
        null,
      ),
    /atomic leaf/,
  );
  assert.throws(() => api.validateValue(date, null));
  api.validateValue({ ...date, nullable: true }, null);
  assert.deepEqual(api.at({ kind: "object", properties: { when: date } }, {}, ["when"]), {
    codec: date,
    value: undefined,
  });
});

test("Fixed nullable date pairs reject truncation and keep model versions on invalid writes", () => {
  const pair = { kind: "array", items: date, length: 2, nullable: true };
  const models = new api.Models([{ name: "range", codec: pair, initial: [missing, empty] }]);
  const version = models.version("range");
  for (const invalid of [[], [day], [day, empty, missing]]) {
    assert.throws(() => models.write({ model: "range", path: [] }, invalid));
    assert.deepEqual(models.get("range"), [missing, empty]);
    assert.equal(models.version("range"), version);
  }
  assert.throws(() => api.at(pair, null, [2]), /fixed array length/);
  models.write({ model: "range", path: [0] }, day);
  assert.deepEqual(models.get("range"), [day, empty]);
  models.write({ model: "range", path: [] }, null);
  assert.equal(models.get("range"), null);
  for (const length of [-1, 1.5, Infinity])
    assert.throws(() => api.validateValue({ ...pair, length }, null), /fixed length/);
  assert.throws(() => api.validateValue({ ...pair, format: "sparse" }, null), /fixed length/);
  assert.throws(
    () => api.validateValue({ kind: "date", nullable: true, length: 2 }, null),
    /fixed length/,
  );
  api.validateValue({ kind: "array", items: date, length: 0 }, []);
  assert.throws(() => api.validateValue({ kind: "array", items: date, length: 0 }, [day]));
});

test("Selecting one fixed date endpoint retains the other transport slot as absent", () => {
  const pair = { kind: "array", items: date, length: 2, nullable: true };
  const projected = api.projectValues(pair, [day, empty], [[0]]);
  assert.deepEqual(projected, [{ value: day }, {}]);
  api.validateValue(api.submissionCodec(pair), projected);
  assert.throws(() => api.validateValue(api.submissionCodec(pair), [{ value: day }]));
});
