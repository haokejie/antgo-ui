import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";

const result = await build({
  stdin: {
    resolveDir: new URL("../../", import.meta.url).pathname,
    contents:
      "export * from './components/form/rules';export * from './components/form/projection';",
  },
  bundle: true,
  nodePaths: [new URL("./node_modules", import.meta.url).pathname],
  write: false,
  platform: "node",
  format: "esm",
});
const { evaluateRule, projectValues, logicalSubmission, submissionCodec } = await import(
  `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
);
const date = { kind: "date" },
  day = { kind: "date-only", civil: { year: 2026, month: 11, day: 12 } };
const context = (codec) => ({
  codec,
  name: ["date"],
  label: "Date",
  messages: {},
  read: () => undefined,
  remote: async () => {
    throw Error("unexpected remote date validation");
  },
});
const check = (value, rule = {}, codec = date) =>
  evaluateRule(rule, value, context(codec), new AbortController().signal, "date");

test("Form date required and type rules distinguish empty, invalid and valid atoms", async () => {
  for (const value of [undefined, null, { kind: "undefined" }, { kind: "null" }]) {
    assert.deepEqual(await check(value, { required: true, message: "Required date" }), [
      "Required date",
    ]);
    assert.deepEqual(await check(value, { type: "date" }), []);
    assert.deepEqual(
      await check(value, { type: "any", required: true, message: "Required date" }),
      ["Required date"],
    );
  }
  assert.deepEqual(await check({ kind: "invalid" }, { type: "date", message: "Invalid date" }), [
    "Invalid date",
  ]);
  assert.deepEqual(await check({ kind: "invalid" }, { required: true, message: "Invalid date" }), [
    "Invalid date",
  ]);
  assert.deepEqual(await check(day, { type: "date", required: true }), []);
  assert.deepEqual(await check(day, { required: true }), []);
  assert.ok(
    (await check(day, { type: "date" }, { kind: "object", additional: { kind: "string" } })).length,
    "ordinary object must not become a date by its tag",
  );
  await assert.rejects(() =>
    check({ kind: "date-only", civil: { year: 2026, month: 2, day: 29 } }, { type: "date" }),
  );
});

test("Form nested date rules keep item codec and explicit instant bounds", async () => {
  const rule = {
    type: "array",
    defaultField: { type: "date", required: true, message: "Required date item" },
  };
  assert.deepEqual(
    await check([day, { kind: "undefined" }], rule, { kind: "array", items: date }),
    ["Required date item"],
  );
  const instant = {
    kind: "offset-datetime",
    civil: { year: 1970, month: 1, day: 1, hour: 0, minute: 0, second: 0, millisecond: 0 },
    epochMs: 0,
    offsetSeconds: 0,
  };
  assert.deepEqual(await check(instant, { type: "date", min: 0, max: 0 }), []);
  assert.deepEqual(await check(instant, { type: "date", min: 1, message: "Before minimum" }), [
    "Before minimum",
  ]);
  await assert.rejects(() => check(day, { type: "date", min: 0 }), /civil dates have no epoch/);
  const local = {
    kind: "local-datetime",
    civil: { year: 2026, month: 11, day: 12, hour: 12, minute: 0, second: 0, millisecond: 0 },
  };
  await assert.rejects(() => check(local, { type: "date", max: 1 }), /civil dates have no epoch/);
});

test("Form projection keeps date envelopes atomic and array presence authoritative", () => {
  const codec = {
    kind: "object",
    properties: {
      dates: { kind: "array", items: date },
      pointer: { kind: "date", nullable: true },
    },
  };
  const source = { dates: [day, { kind: "undefined" }, { kind: "null" }], pointer: null };
  const projected = projectValues(codec, source, [["dates", 1], ["dates", 2], ["pointer"]]);
  assert.deepEqual(projected, {
    dates: [{}, { value: { kind: "undefined" } }, { value: { kind: "null" } }],
    pointer: null,
  });
  const logical = logicalSubmission(codec, projected);
  assert.equal(Object.hasOwn(logical.dates, 0), false);
  assert.deepEqual(logical.dates[1], { kind: "undefined" });
  assert.deepEqual(logical.dates[2], { kind: "null" });
  assert.equal(logical.pointer, null);
  assert.deepEqual(submissionCodec(date), date);
  assert.throws(() => projectValues(codec, source, [["dates", 0, "civil"]]));
  assert.deepEqual(source.dates[0], day);
});
