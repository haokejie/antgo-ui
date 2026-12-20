import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(new URL("../../tools/web/package.json", import.meta.url));
const { build } = require("esbuild");
const result = await build({
  entryPoints: [new URL("range-logic.ts", import.meta.url).pathname],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const api = await import(
  `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
);
const native = await import("./native_gen.mjs");
const day = (value) => ({ kind: "date-only", civil: { year: 2026, month: 11, day: value } });
const clock = (hour) => ({
  kind: "local-datetime",
  civil: { year: 2026, month: 11, day: 12, hour, minute: 0, second: 0, millisecond: 0 },
});
const locale = require("antd/lib/date-picker/locale/en_US").default;
const config = (extra = {}) => ({
  range: true,
  rangeValues: null,
  rangePickerValues: [day(12), day(12)],
  rangeModes: ["date", "date"],
  activeIndex: 0,
  disabledPair: [false, false],
  allowEmpty: [false, false],
  now: day(12),
  locale: { name: "en_US", data: { DatePicker: locale } },
  picker: "date",
  formats: ["YYYY-MM-DD"],
  controlled: false,
  pickerValueControlled: false,
  modeControlled: false,
  open: false,
  openControlled: false,
  disabled: false,
  allowClear: true,
  inputReadOnly: false,
  preserveInvalidOnBlur: false,
  needConfirm: false,
  valueKind: "date-only",
  valueKindExplicit: true,
  valueOffsetSeconds: 0,
  valueOffsetExplicit: false,
  size: "middle",
  variant: "outlined",
  status: "",
  hasFeedback: false,
  hashClass: "",
  callerClass: "",
  rootClass: "",
  rtl: false,
  semantics: [{ key: "false:date", classNames: {}, styles: [] }],
  ...extra,
});

test("range wire keeps endpoint tags, explicit pairs and the Renderer active frontier", () => {
  assert.equal(api.rangeValues(null), null);
  assert.deepEqual(api.rangeValues([{ kind: "undefined" }, { kind: "null" }]), [undefined, null]);
  for (const invalid of [
    undefined,
    [],
    [day(12)],
    [day(12), day(13), day(14)],
    [{ kind: "invalid" }, null],
  ])
    assert.throws(() => api.rangeValues(invalid));
  const c = config({ activeIndex: 1, rangeValues: [day(12), { kind: "null" }] });
  const sp = api.rangeSpec(c);
  assert.equal(sp.activeIndex, 1);
  const state = native.initialRange(sp);
  assert.equal(state.activeIndex, 1);
  assert.equal(Object.hasOwn(sp, "showNow"), false);
  assert.equal(api.rangeSpec(config({ showNow: false })).showNow, false);
  for (const change of [
    { activeIndex: undefined },
    { activeIndex: 2 },
    { mode: "date" },
    { value: { kind: "null" } },
    { rangePickerValues: [day(12)] },
    { rangeModes: ["time", "date"] },
  ])
    assert.throws(() => api.rangeSpec(config(change)));
});

test("range Go disabled-date rows distinguish from and reject missing or duplicate authorities", () => {
  const c = config({
    renderer: { disabledDate: true },
    disabledDates: [
      { value: day(15), mode: "date", from: day(12), disabled: true },
      { value: day(15), mode: "date", from: day(13), disabled: false },
    ],
  });
  const sp = api.rangeSpec(c);
  assert.equal(sp.disabledDate(day(15), { type: "date", from: day(12) }), true);
  assert.equal(sp.disabledDate(day(15), { type: "date", from: day(13) }), false);
  assert.throws(() => sp.disabledDate(day(15), { type: "date" }), /fresh panel/);
  assert.throws(
    () => api.rangeSpec({ ...c, disabledDate: { op: "literal", value: false } }),
    /duplicate/,
  );
});

test("Range Renderer probes cover the original presentation and both panel roles", () => {
  const c = config({ activeIndex: 1, rangeValues: [day(12), { kind: "null" }] });
  const rows = api.rangeProbes({ config: c });
  assert.ok(rows.length > 0);
  assert.ok(rows.every((row) => row.from === undefined));
  const prepared = api.prepareRange({
    id: "range-root",
    prefix: "ant-picker",
    config: {
      ...c,
      renderer: { disabledDate: true },
      disabledDates: rows.map((row) => ({ ...row, disabled: false })),
    },
  });
  assert.equal(prepared.panels.length, 2);
  assert.deepEqual(
    prepared.panels.map((panel) => panel.side),
    ["left", "right"],
  );
  assert.ok(
    prepared.panels.every((panel) =>
      panel.rows.every((row) =>
        row.cells.every((cell) => cell.contentKey.startsWith(`${panel.side}:`)),
      ),
    ),
  );
  assert.equal(prepared.inputs.length, 2);
});

test("range cell keys stay canonical across localized titles and date boundaries", () => {
  for (const fieldDateFormat of ["YYYY-MM-DD", "DD/MM/YYYY"]) {
    const c = config({ minDate: day(5), maxDate: day(25) });
    c.locale.data.DatePicker = { ...locale, lang: { ...locale.lang, fieldDateFormat } };
    const { panels } = api.prepareRange({ id: "range-root", prefix: "ant-picker", config: c });
    assert.equal(panels.length, 2);
    for (const panel of panels) {
      for (const cell of panel.rows.flatMap((row) => row.cells)) {
        const { year, month, day } = cell.value.civil;
        const mm = String(month).padStart(2, "0"),
          dd = String(day).padStart(2, "0");
        const iso = `${year}-${mm}-${dd}`;
        assert.equal(cell.title, fieldDateFormat === "YYYY-MM-DD" ? iso : `${dd}/${mm}/${year}`);
        assert.equal(cell.contentKey, `${panel.side}:date:${iso}`);
        assert.equal(cell.disabled, iso < "2026-11-05" || iso > "2026-11-25");
      }
    }
  }
});

test("range default clocks retain both slots and reject the upstream-invalid top-level null", () => {
  const c = config({
    valueKind: "local-datetime",
    showTime: {},
    rangeDefaultOpenValues: [clock(9), clock(18)],
  });
  const sp = api.rangeSpec(c);
  assert.deepEqual(sp.showTime.defaultOpenValue, [clock(9), clock(18)]);
  assert.throws(() => api.rangeSpec({ ...c, rangeDefaultOpenValues: null }), /two endpoints/);
  assert.equal(
    Object.hasOwn(api.rangeSpec(config({ showTime: {} })).showTime, "defaultOpenValue"),
    false,
  );
});

test("Renderer context restores the original from frontier without changing the values", () => {
  const c = config({
    activeIndex: 1,
    rangeValues: [day(12), { kind: "null" }],
    rangeRenderContext: { triggeredFields: [{ index: 0, modified: true }] },
  });
  const probes = api.rangeProbes({ config: c });
  assert.ok(probes.some((row) => row.from?.civil.day === 12));
  const prepared = api.prepareRange({
    id: "range-root",
    prefix: "ant-picker",
    config: {
      ...c,
      renderer: { disabledDate: true },
      disabledDates: probes.map((row) => ({ ...row, disabled: false })),
    },
  });
  assert.equal(prepared.panels.length, 2);
  for (const triggeredFields of [
    null,
    [{ index: 2, modified: false }],
    [
      { index: 0, modified: true },
      { index: 0, modified: false },
    ],
    [{ index: 0 }],
  ])
    assert.throws(() => api.rangeSpec({ ...c, rangeRenderContext: { triggeredFields } }));
});

test("Only Renderer frames project resolved cursors and modes over uncontrolled defaults", () => {
  const c = config({
    activeIndex: 1,
    rangeValues: [day(13), day(17)],
    rangePickerValues: [day(13), day(13)],
    rangeModes: ["year", "date"],
  });
  const defaults = api.rangeSpec(c);
  assert.equal(defaults.pickerValueControlled, false);
  assert.equal(defaults.modeControlled, false);
  assert.deepEqual(native.initialRange(defaults), native.initialRange(api.rangeSpec(c, "draft")));
  const incoming = {
    ...c,
    rangeRenderContext: {
      triggeredFields: [
        { index: 0, modified: true },
        { index: 1, modified: false },
      ],
    },
  };
  const prepared = api.rangeSpec(incoming);
  assert.equal(prepared.pickerValueControlled, true);
  assert.equal(prepared.modeControlled, true);
  const resolved = native.initialRange(prepared);
  assert.deepEqual(resolved.pickerValue, [day(13), day(13)]);
  assert.deepEqual(resolved.mode, ["year", "date"]);
  const draft = api.rangeSpec(incoming, "draft");
  assert.equal(draft.pickerValueControlled, false);
  assert.equal(draft.modeControlled, false);
});
