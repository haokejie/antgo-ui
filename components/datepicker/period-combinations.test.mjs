import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "../../tools/web/node_modules/esbuild/lib/main.js";

const result = await build({
  stdin: {
    contents:
      'export * from "./logic.ts"; export * from "./range-logic.ts"; export { initial, initialRange, presentation, rangePanelInputs, transition } from "./native_gen.mjs";',
    resolveDir: new URL(".", import.meta.url).pathname,
  },
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
});
const api = await import(
  `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
);
const date = (month, day = 12, year = 2026) => ({ kind: "date-only", civil: { year, month, day } }),
  now = date(11),
  modes = ["month", "quarter", "year", "week"],
  formats = { month: "YYYY-MM", quarter: "YYYY-[Q]Q", year: "YYYY", week: "gggg-wo" },
  locale = {
    name: "zh",
    data: {
      DatePicker: {
        lang: {
          locale: "zh_CN",
          rangePlaceholder: ["起日", "止日"],
          rangeMonthPlaceholder: ["起月", "止月"],
          rangeQuarterPlaceholder: ["起季", "止季"],
          rangeYearPlaceholder: ["起年", "止年"],
          rangeWeekPlaceholder: ["起周", "止周"],
        },
        timePickerLocale: { rangePlaceholder: ["起时", "止时"] },
      },
    },
  },
  common = (picker) => ({
    picker,
    prefixCls: "calendar",
    now,
    locale,
    formats: [formats[picker]],
    controlled: false,
    pickerValueControlled: false,
    modeControlled: false,
    open: true,
    openControlled: false,
    disabled: false,
    allowClear: true,
    inputReadOnly: false,
    preserveInvalidOnBlur: false,
    needConfirm: false,
    valueKind: "date-only",
    valueKindExplicit: true,
    valueOffsetExplicit: false,
    semantics: [{ key: `false:${picker}`, classNames: {}, styles: [] }],
  }),
  range = (picker, extra = {}) => ({
    ...common(picker),
    range: true,
    rangeValues: null,
    rangeModes: [picker, picker],
    rangePickerValues: [now, now],
    activeIndex: 0,
    disabledPair: [false, false],
    allowEmpty: [false, false],
    ...extra,
  }),
  multiple = (picker, values) => ({
    ...common(picker),
    multiple: true,
    values,
    mode: picker,
    pickerValue: now,
    order: false,
  });

test("Period Range bridge preserves picker, endpoint modes, actual prefix and native adjacent panels", () => {
  for (const picker of modes) {
    const c = range(picker),
      sp = api.rangeSpec(c),
      state = api.initialRange(sp),
      plans = api.rangePanels(c, state, sp),
      inputs = api.rangePanelInputs(state, sp);
    assert.equal(sp.picker, picker);
    assert.equal(sp.prefixCls, "calendar");
    assert.deepEqual(sp.mode, [picker, picker]);
    assert.deepEqual(api.rangeModes([picker, "year"]), [picker, "year"]);
    assert.equal(plans.length, 2);
    assert.deepEqual(
      plans.map((plan) => plan.side),
      ["left", "right"],
    );
    assert.ok(plans.every((plan) => plan.className === `calendar-${picker}-panel`));
    const expected = picker === "week" ? date(12) : date(11, 12, picker === "year" ? 2036 : 2027);
    assert.deepEqual(inputs[1].input.pickerValue, expected);
    const keys = plans.flatMap((plan) =>
      plan.rows.flatMap((row) => row.cells.map((cell) => cell.contentKey)),
    );
    assert.equal(new Set(keys).size, keys.length);
    assert.ok(keys.every((key) => key.startsWith("left:") || key.startsWith("right:")));
  }
  const controlled = range("quarter", { modeControlled: true, rangeModes: ["year", "quarter"] }),
    sp = api.rangeSpec(controlled),
    state = api.initialRange(sp);
  assert.deepEqual(sp.mode, ["year", "quarter"]);
  assert.equal(api.rangePanels(controlled, state, sp).length, 1);
  const weeks = range("week", { controlled: true, rangeValues: [date(11, 5), date(11, 19)] }),
    weekSpec = api.rangeSpec(weeks),
    weekState = api.initialRange(weekSpec),
    rows = api.rangePanels(weeks, weekState, weekSpec).flatMap((plan) => plan.rows);
  assert.ok(rows.some((row) => row.className.includes("calendar-week-panel-row-range-start")));
  assert.ok(rows.some((row) => row.className.includes("calendar-week-panel-row-range-end")));
  assert.ok(rows.some((row) => row.className.includes("calendar-week-panel-row-range-hover")));
});

test("Period Multiple bridge keeps full values and actual-format tags before native grain removal", () => {
  const vectors = {
    month: {
      values: [date(3, 1), date(3, 18), date(5, 7)],
      target: date(3, 19),
      labels: ["2026-03", "2026-03", "2026-05"],
    },
    quarter: {
      values: [date(1, 1), date(3, 18), date(5, 7)],
      target: date(2, 19),
      labels: ["2026-Q1", "2026-Q1", "2026-Q2"],
    },
    year: {
      values: [date(1, 1), date(3, 18), date(5, 7, 2027)],
      target: date(2, 19),
      labels: ["2026", "2026", "2027"],
    },
    week: {
      values: [date(11, 12), date(11, 13), date(11, 20)],
      target: date(11, 11),
      labels: ["2026-46周", "2026-46周", "2026-47周"],
    },
  };
  for (const [picker, vector] of Object.entries(vectors)) {
    const c = multiple(picker, vector.values),
      sp = api.spec(c),
      state = api.initial(sp),
      ui = api.presentation(state, sp);
    assert.equal(sp.picker, picker);
    assert.equal(sp.multiple, true);
    assert.deepEqual(sp.values, vector.values);
    assert.deepEqual(state.value, vector.values);
    assert.deepEqual(
      ui.tags.map((tag) => tag.label),
      vector.labels,
    );
    const layout = api.initialTagLayout("period-multiple", c);
    assert.equal(layout.items.length, 3);
    assert.equal(new Set(layout.items.map((tag) => tag.contentKey)).size, 3);
    const removed = api.transition(state, { type: "tagRemove", value: vector.target }, sp);
    assert.deepEqual(removed.state.calendar, [vector.values[2]]);
    assert.deepEqual(removed.state.value, vector.values);
    const confirmed = api.transition(removed.state, { type: "confirm" }, sp);
    assert.deepEqual(confirmed.state.value, [vector.values[2]]);
    const toggled = api.transition(
      state,
      { type: "select", value: vector.target, mode: picker },
      sp,
    );
    assert.deepEqual(toggled.state.calendar, vector.values.slice(1));
  }
});

test("Period Range placeholders retain source pairs and invalid clock/shape gates remain strict", () => {
  for (const [picker, expected] of Object.entries({
    month: ["起月", "止月"],
    quarter: ["起季", "止季"],
    year: ["起年", "止年"],
    week: ["起周", "止周"],
  }))
    assert.deepEqual(api.resolveRangePlaceholder({ locale, picker }), expected);
  const empty = structuredClone(locale);
  empty.data.DatePicker.lang.rangeWeekPlaceholder = ["", ""];
  assert.deepEqual(api.resolveRangePlaceholder({ locale: empty, picker: "week" }), ["", ""]);
  assert.throws(
    () => api.resolveRangePlaceholder({ locale: { name: "zh", data: {} }, picker: "week" }),
    /placeholder locale/,
  );
  for (const picker of modes) {
    const c = multiple(picker, []);
    assert.throws(() => api.spec({ ...c, showTime: {} }), /multiple value mode/);
    assert.throws(() => api.spec({ ...c, time: {} }), /multiple value mode/);
    assert.throws(
      () => api.rangeSpec({ ...range(picker), value: { kind: "null" } }),
      /range value mode/,
    );
  }
  assert.throws(() => api.spec(multiple("time", [])), /multiple value mode/);
  assert.throws(() => api.rangeModes(["quarter"]), /exactly two/);
  assert.throws(() => api.rangeModes(["week", "unsupported"]), /supported modes/);
});

test("TimePicker multiple carries its own clock without enabling date ShowTime", () => {
  const clock = {
    ...multiple("time", []),
    formats: ["HH:mm"],
    valueKind: "local-datetime",
    time: { minuteStep: 15 },
  };
  const spec = api.spec(clock);
  assert.equal(spec.multiple, true);
  assert.equal(spec.picker, "time");
  assert.deepEqual(spec.time, { minuteStep: 15 });
  assert.equal(spec.showTime, undefined);
  assert.throws(() => api.spec({ ...clock, showTime: {} }), /multiple value mode/);
});

test("Period Multiple Renderer probes validate every off-panel selected week before prepare", () => {
  const selected = [date(11, 9), date(12, 14)],
    c = {
      ...multiple("week", selected),
      controlled: true,
      pickerValue: date(10),
      renderer: { disabledDate: true },
    },
    rows = api.probes({ config: c });
  for (const value of selected)
    assert.ok(
      rows.some((row) => row.mode === "week" && api.signature(row.value) === api.signature(value)),
      "off-panel selected week must be probed",
    );
  const prepared = api.prepare({
    id: "period-week-root",
    prefix: "calendar",
    config: {
      ...c,
      disabledDates: rows.map((row) => ({ ...row, disabled: false })),
    },
  });
  assert.deepEqual(
    prepared.tags.map((tag) => tag.value),
    selected,
  );
  assert.equal(prepared.panel.type, "week");
  assert.ok(
    prepared.panel.rows.every((row) =>
      row.cells.every((cell) =>
        selected.every((value) => api.signature(cell.value) !== api.signature(value)),
      ),
    ),
  );
});
