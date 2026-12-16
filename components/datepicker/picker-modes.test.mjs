import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "../../tools/web/node_modules/esbuild/lib/main.js";

const result = await build({
  stdin: {
    contents:
      'export * from "./logic.ts"; export { initial } from "./native_gen.mjs"; export { rangeSpec } from "./range-logic.ts";',
    resolveDir: new URL(".", import.meta.url).pathname,
  },
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
});
const {
  spec,
  initial,
  panel,
  cellKey,
  stylePlan,
  resolvePlaceholder,
  resolveTime,
  rangeSpec,
  probes,
} = await import(
  `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
);
const now = { kind: "date-only", civil: { year: 2026, month: 11, day: 12 } },
  locale = {
    name: "zh",
    data: {
      DatePicker: {
        lang: {
          locale: "zh_CN",
          placeholder: "日期",
          monthPlaceholder: "月份",
          quarterPlaceholder: "季度",
          yearPlaceholder: "年份",
          weekPlaceholder: "周",
        },
        timePickerLocale: { placeholder: "时间" },
      },
    },
  },
  formats = { month: "YYYY-MM", quarter: "YYYY-[Q]Q", year: "YYYY", week: "gggg-wo" },
  config = (picker) => ({
    picker,
    prefixCls: "calendar",
    mode: picker,
    pickerValue: now,
    value: { kind: "null" },
    now,
    locale,
    valueKind: "date-only",
    valueKindExplicit: false,
    valueOffsetExplicit: false,
    controlled: false,
    pickerValueControlled: false,
    modeControlled: false,
    open: false,
    openControlled: false,
    disabled: false,
    allowClear: true,
    needConfirm: false,
    formats: [formats[picker]],
    semantics: [{ key: `false:${picker}`, classNames: {}, styles: [] }],
  });

test("Picker bridge retains all four native modes, formats and complete placeholder locale", () => {
  for (const picker of Object.keys(formats)) {
    const c = config(picker),
      sp = spec(c);
    assert.equal(sp.picker, picker);
    assert.equal(sp.prefixCls, "calendar");
    assert.equal(sp.mode, picker);
    assert.deepEqual(sp.format, [formats[picker]]);
    assert.equal(resolveTime({ now, locale, picker }).internalPicker, picker);
    assert.equal(resolveTime({ now, locale, picker }).needConfirm, false);
  }
  for (const [picker, expected] of Object.entries({
    month: "月份",
    quarter: "季度",
    year: "年份",
    week: "周",
    time: "时间",
  }))
    assert.equal(resolvePlaceholder({ picker, locale }), expected);
  const empty = structuredClone(locale);
  empty.data.DatePicker.lang.placeholder = "";
  assert.equal(resolvePlaceholder({ picker: "date", locale: empty }), "");
  assert.throws(
    () => resolvePlaceholder({ picker: "week", locale: { name: "zh", data: {} } }),
    /placeholder locale/,
  );
});

test("Picker Go sources have unique quarter and week cell identities with the actual prefix", () => {
  for (const picker of Object.keys(formats)) {
    const c = config(picker),
      sp = spec(c),
      p = panel(c, initial(sp), sp),
      cells = p.rows.flatMap((row) => row.cells);
    assert.equal(p.className, `calendar-${picker}-panel`);
    assert.equal(new Set(cells.map((cell) => cell.contentKey)).size, cells.length);
    for (const cell of cells)
      assert.equal(
        cell.contentKey,
        cellKey({ value: cell.value, mode: cell.type, now, locale: "zh_CN" }),
      );
    if (picker === "quarter")
      assert.deepEqual(
        cells.map((cell) => cell.contentKey),
        ["quarter:2026-01", "quarter:2026-04", "quarter:2026-07", "quarter:2026-10"],
      );
    if (picker === "week") {
      assert.equal(cells.length, 42);
      assert.equal(p.rows.length, 6);
      assert.ok(
        p.rows.every(
          (row) =>
            row.className === "calendar-week-panel-row" &&
            row.week.className === "calendar-cell calendar-cell-week",
        ),
      );
      assert.ok(
        cells.every(
          (cell) => cell.type === "week" && /^week:\d{4}-\d{2}-\d{2}$/.test(cell.contentKey),
        ),
      );
      assert.ok(probes({ config: c }).some((probe) => probe.mode === "week"));
      const css = stylePlan("week-root", c).css;
      assert.equal(p.type, "week");
      assert.ok(
        css.startsWith(
          '[data-antgo-datepicker-popup="week-root"] [data-antgo-datepicker-panel-type] [data-antgo-datepicker-header-label="empty"]{',
        ),
      );
      assert.match(css, /data-antgo-datepicker-header-label="empty"/);
      assert.match(css, /width:0;height:0;position:absolute;overflow:hidden;opacity:0;/);
      assert.equal(p.headerCells[0].key, "empty");
      assert.deepEqual(p.headerCells[0].labelStyle, {
        width: 0,
        height: 0,
        position: "absolute",
        overflow: "hidden",
        opacity: 0,
      });
    }
  }
});

test("The hidden week heading also belongs to date panels when ShowWeek is enabled", () => {
  const c = { ...config("date"), formats: ["YYYY-MM-DD"], showWeek: true };
  const sp = spec(c);
  const p = panel(c, initial(sp), sp);
  assert.equal(p.type, "date");
  assert.equal(p.headerCells[0].key, "empty");
  assert.equal(p.headerCells.length, 8);
  assert.equal(
    stylePlan("date-root", c).css,
    '[data-antgo-datepicker-popup="date-root"] [data-antgo-datepicker-panel-type] [data-antgo-datepicker-header-label="empty"]{width:0;height:0;position:absolute;overflow:hidden;opacity:0;}',
  );
  const hidden = { ...c, showWeek: false };
  const off = spec(hidden);
  assert.equal(panel(hidden, initial(off), off).headerCells.length, 7);
});

test("Picker periods still reject clocked multiple and mixed range value shapes", () => {
  for (const picker of Object.keys(formats)) {
    const c = config(picker),
      multi = { ...c, multiple: true, values: [], showTime: {} };
    delete multi.value;
    assert.throws(() => spec(multi), /multiple value mode/);
    assert.throws(() => rangeSpec({ ...c, range: true }), /range value mode/);
  }
});
