import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import Module, { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { build } from "esbuild";
import {
  buildHeaderCells,
  buildPanel,
  createPanelEnvironment,
  eventPlan,
  fillTime,
  probePanel,
} from "../../internal/pickerpanel/model.mjs";

const require = createRequire(import.meta.url);
const React = require("react"),
  { renderToStaticMarkup } = require("react-dom/server");
const dayjs = require("dayjs");
dayjs.extend(require("dayjs/plugin/utc"));
require("dayjs/locale/zh-cn");
const adapter = require("@rc-component/picker/generate/dayjs").default;
const pickerRoot = path.resolve(path.dirname(require.resolve("@rc-component/picker")), "..");
const locale = require("@rc-component/picker/locale/zh_CN").default;
const date = (year, month, day) => ({ kind: "date-only", civil: { year, month, day } });
const base = {
  now: date(2026, 11, 12),
  locale,
  picker: "date",
  mode: "date",
  pickerValue: date(2026, 11, 17),
  values: [date(2026, 11, 17)],
};
function native(value) {
  const c = value.civil,
    d = new Date(0);
  d.setUTCFullYear(c.year, c.month - 1, c.day);
  d.setUTCHours(c.hour || 0, c.minute || 0, c.second || 0, c.millisecond || 0);
  return dayjs.utc(d.valueOf());
}
function wire(value) {
  if (Array.isArray(value)) return value.map(wire);
  return date(value.year(), value.month() + 1, value.date());
}
function instrument(relative, needle, append) {
  const filename = path.join(pickerRoot, relative),
    module = new Module(filename);
  module.filename = filename;
  module.paths = Module._nodeModulePaths(path.dirname(filename));
  const raw = readFileSync(filename, "utf8");
  assert.ok(raw.includes(needle));
  module._compile(raw.replace(needle, append + needle), filename);
  require.cache[filename] = module;
  return module.exports;
}
const headerModule = instrument(
  "lib/PickerPanel/PanelHeader.js",
  "  if (hideHeader) {",
  "  exports.__capture={onOffset,onSuperOffset,disabledOffsetPrev,disabledOffsetNext,disabledSuperOffsetPrev,disabledSuperOffsetNext};\n",
);
const pickerModule = instrument(
  "lib/PickerPanel/index.js",
  "  // ======================= Hover Date",
  "  exports.__capture={onPanelValueSelect,setPickerValue,triggerModeChange};\n",
);
const PickerPanel = pickerModule.default;
function original(input) {
  const values = [],
    events = [],
    config = { ...adapter, getNow: () => native(input.now) };
  const value = input.multiple ? input.values.map(native) : native(input.values[0]),
    props = {
      ...input,
      value,
      hoverValue: input.hoverValue?.map(native),
      hoverRangeValue: input.hoverRangeValue?.map((value) => (value ? native(value) : value)),
      values: undefined,
      pickerValue: native(input.pickerValue),
      minDate: input.minDate ? native(input.minDate) : undefined,
      maxDate: input.maxDate ? native(input.maxDate) : undefined,
      generateConfig: config,
      prefixCls: input.prefixCls ?? "ant-picker",
      disabledDate: input.disabledDate ? (d, info) => input.disabledDate(wire(d), info) : undefined,
      cellRender(d, info) {
        values.push({ value: wire(d), text: String(info.originNode.props.children) });
        return info.originNode;
      },
      onSelect: (d) => events.push({ type: "select", value: wire(d) }),
      onChange: (d) => events.push({ type: "change", value: wire(d) }),
      onPickerValueChange: (d) => events.push({ type: "pickerValueChange", value: wire(d) }),
      onPanelChange: (d, mode) =>
        events.push({ type: "panelChange", ...(d ? { value: wire(d) } : {}), mode }),
    };
  const html = renderToStaticMarkup(React.createElement(PickerPanel, props));
  return { html, values, events, handlers: pickerModule.__capture, header: headerModule.__capture };
}
test("week headers retain native labels and styles without evaluating the grid", () => {
  const input = { ...base, picker: "week", mode: "week", values: [] };
  const headers = buildPanel(input).headerCells;
  assert.ok(headers.some((item) => item.labelStyle));
  assert.deepEqual(
    buildHeaderCells({
      ...input,
      disabledDate: () => assert.fail("a header projection must not visit disabled dates"),
    }),
    headers,
  );
});

test("five panel cells and navigation limits match original PickerPanel SSR", () => {
  for (const mode of ["date", "month", "year", "decade", "quarter"]) {
    const input = {
        ...base,
        mode,
        showWeek: mode === "date",
        minDate: date(2026, 2, 1),
        maxDate: date(2028, 6, 30),
        disabledDate: (d) => d.civil.day === 13,
      },
      expected = original(input),
      actual = buildPanel(input);
    assert.deepEqual(
      actual.rows.flatMap((row) =>
        row.cells.map((cell) => ({ value: cell.value, text: cell.text })),
      ),
      expected.values,
    );
    const cells = [...expected.html.matchAll(/<td([^>]*)>/g)].filter(
      (match) => !match[1].includes("ant-picker-cell-week"),
    );
    assert.deepEqual(
      actual.rows.flatMap((row) =>
        row.cells.map((cell) => ({
          disabled: cell.disabled,
          selected: cell.selected,
          inView: cell.inView,
        })),
      ),
      cells.map((match) => ({
        disabled: match[1].includes("ant-picker-cell-disabled"),
        selected: match[1].includes("ant-picker-cell-selected"),
        inView: match[1].includes("ant-picker-cell-in-view"),
      })),
    );
    const sourceButtons = {
      prev: expected.header.disabledOffsetPrev,
      next: expected.header.disabledOffsetNext,
      superPrev: expected.header.disabledSuperOffsetPrev,
      superNext: expected.header.disabledSuperOffsetNext,
    };
    for (const button of actual.header.actions)
      assert.equal(button.disabled, sourceButtons[button.key]);
  }
});
test("selection, mode queue and header callbacks preserve original event order", () => {
  for (const mode of ["date", "month", "year", "decade", "quarter"]) {
    const input = { ...base, mode },
      panel = buildPanel(input),
      expected = original(input),
      selected = panel.rows[0].cells[1].value;
    expected.handlers.onPanelValueSelect(native(selected));
    assert.deepEqual(eventPlan(input, { type: "select", value: selected }).events, expected.events);
    const header = original(input);
    header.header.onSuperOffset(1);
    assert.deepEqual(eventPlan(input, { type: "header", key: "superNext" }).events, header.events);
  }
  const input = { ...base, mode: "date" },
    expected = original(input);
  expected.handlers.triggerModeChange("month", native(base.pickerValue));
  assert.deepEqual(
    eventPlan(input, { type: "mode", mode: "month", value: base.pickerValue }).events,
    expected.events,
  );
});
test("multiple PickerPanel keeps every selection and toggles only the first duplicate", () => {
  const input = {
    ...base,
    multiple: true,
    values: [base.values[0], base.values[0], date(2026, 11, 20)],
  };
  const expected = original(input);
  expected.handlers.onPanelValueSelect(native(base.values[0]));
  assert.deepEqual(
    eventPlan(input, { type: "select", value: base.values[0] }).events,
    expected.events,
  );
  const actual = buildPanel(input),
    cells = [...expected.html.matchAll(/<td([^>]*)>/g)];
  assert.deepEqual(
    actual.rows.flatMap((row) => row.cells.map((cell) => cell.selected)),
    cells.map((match) => match[1].includes("ant-picker-cell-selected")),
  );
});
test("same shared source executes in Goja without React runtime", async () => {
  const bundle = await build({
      entryPoints: [new URL("../../internal/pickerpanel/model.mjs", import.meta.url).pathname],
      bundle: true,
      format: "iife",
      globalName: "PickerMath",
      write: false,
    }),
    directory = await mkdtemp(path.join(os.tmpdir(), "antgo-picker-panel-"));
  try {
    const filename = path.join(directory, "main.go");
    await writeFile(
      filename,
      `package main
import("encoding/json";"fmt";"os";"github.com/dop251/goja")
func main(){raw,err:=os.ReadFile(os.Args[1]);if err!=nil{panic(err)};var input struct{Program string;Input json.RawMessage};if err:=json.Unmarshal(raw,&input);err!=nil{panic(err)};v:=goja.New();if _,err:=v.RunString(input.Program);err!=nil{panic(err)};result,err:=v.RunString("JSON.stringify([PickerMath.buildPanel("+string(input.Input)+"),PickerMath.eventPlan("+string(input.Input)+",{type:'header',key:'superNext'})])");if err!=nil{panic(err)};fmt.Print(result.String())}`,
    );
    // A large program can fill the synchronous stdin pipe before go run
    // closes its inherited descriptors. Keep the fixture beside the probe.
    const fixture = path.join(directory, "panel.json");
    await writeFile(fixture, JSON.stringify({ Program: bundle.outputFiles[0].text, Input: base }));
    const run = spawnSync("go", ["run", filename, fixture], {
      cwd: new URL("../..", import.meta.url).pathname,
      encoding: "utf8",
    });
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(JSON.parse(run.stdout), [
      buildPanel(base),
      eventPlan(base, { type: "header", key: "superNext" }),
    ]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("week panel rows, prefix cells and hidden labels match the original WeekPanel", () => {
  for (const extra of [
    {},
    { hoverValue: [date(2026, 11, 25)] },
    { hoverRangeValue: [date(2026, 11, 9), date(2026, 11, 25)] },
  ]) {
    const input = {
        ...base,
        picker: "week",
        mode: "week",
        ...extra,
        disabledDate: (value, info) => {
          assert.equal(info.type, "week");
          return value.civil.day === 16;
        },
      },
      expected = original(input),
      actual = buildPanel(input);
    assert.equal(actual.className, "ant-picker-week-panel");
    assert.ok(expected.html.includes(`class="${actual.className}"`));
    assert.deepEqual(
      actual.rows.flatMap((row) =>
        row.cells.map((cell) => ({ value: cell.value, text: cell.text })),
      ),
      expected.values,
    );
    const tbody = expected.html.match(/<tbody>(.*?)<\/tbody>/s)[1];
    assert.deepEqual(
      actual.rows.map((row) => row.className),
      [...tbody.matchAll(/<tr class="([^"]*)"/g)].map((match) => match[1]),
    );
    const prefixes = [
      ...tbody.matchAll(
        /<td class="([^"]*ant-picker-cell-week[^"]*)"><div[^>]*>(.*?)<\/div><\/td>/g,
      ),
    ];
    assert.deepEqual(
      actual.rows.map((row) => ({
        className: row.week.className,
        text: row.week.text,
        disabled: row.week.disabled,
      })),
      prefixes.map((match) => ({
        className: match[1],
        text: match[2],
        disabled: match[1].includes("ant-picker-cell-disabled"),
      })),
    );
    assert.ok(actual.rows.every((row) => row.cells.every((cell) => !cell.selected)));
    assert.equal(actual.rows.length, 6);
    assert.ok(
      expected.html.includes(
        renderToStaticMarkup(
          React.createElement(
            "span",
            { style: actual.headerCells[0].labelStyle },
            actual.headerCells[0].text,
          ),
        ),
      ),
    );
  }
  const custom = { ...base, picker: "week", mode: "week", prefixCls: "tenant-picker" },
    projected = buildPanel(custom),
    expected = original(custom);
  assert.equal(projected.className, "tenant-picker-week-panel");
  assert.ok(expected.html.includes(`class="${projected.className}"`));
  assert.ok(
    projected.rows.every((row) => row.className.startsWith("tenant-picker-week-panel-row")),
  );
});

test("month quarter year week picker finishes only its own mode and preserves original event order", () => {
  for (const [picker, mode] of [
    ["month", "year"],
    ["quarter", "year"],
    ["year", "decade"],
    ["week", "month"],
  ]) {
    const input = { ...base, picker, mode },
      expected = original(input),
      selected = buildPanel(input).rows[0].cells[1].value;
    expected.handlers.onPanelValueSelect(native(selected));
    const actual = eventPlan(input, { type: "select", value: selected });
    assert.deepEqual(actual.events, expected.events);
    assert.equal(actual.mode, picker);
    assert.ok(!actual.events.some((event) => event.type === "change"));
    const final = { ...input, mode: picker, pickerValue: selected },
      finalSource = original(final),
      target = buildPanel(final).rows.at(-1).cells.at(-1).value;
    finalSource.handlers.onPanelValueSelect(native(target));
    assert.deepEqual(
      eventPlan(final, { type: "select", value: target }).events,
      finalSource.events,
    );
    const same = { ...final, values: [target] },
      sameSource = original(same);
    sameSource.handlers.onPanelValueSelect(native(target));
    assert.deepEqual(eventPlan(same, { type: "select", value: target }).events, sameSource.events);
    assert.ok(!sameSource.events.some((event) => event.type === "change"));
  }
});

test("disabled date probes visit the same cells and week prefixes in the same order", () => {
  for (const mode of ["date", "week", "month", "quarter", "year", "decade"]) {
    const collect = (project) => {
      const calls = [];
      project({
        ...base,
        mode,
        showWeek: true,
        disabledDate(value, info) {
          calls.push([value, info.type]);
          return value.civil.day % 2 === 0;
        },
      });
      return calls;
    };
    const expected = collect(buildPanel);
    assert.ok(expected.length, mode);
    assert.deepEqual(collect(probePanel), expected, mode);
  }
});

test("filling civil time preserves the ordered setters for instants and boundaries", () => {
  const { generateConfig: config, engine } = createPanelEnvironment(base);
  const local = (hour, minute) => ({
    kind: "local-datetime",
    civil: { year: 2024, month: 3, day: 10, hour, minute, second: 12, millisecond: 345 },
  });
  const start = local(1, 30);
  const values = [
    base.now,
    start,
    {
      kind: "offset-datetime",
      civil: start.civil,
      offsetSeconds: -18000,
      epochMs: Date.UTC(2024, 2, 10, 6, 30, 12, 345),
    },
    engine.zoned(start.civil, "America/New_York"),
    date(275760, 9, 13),
  ];
  for (const value of values) {
    for (const time of [undefined, local(2, 45), local(15, 0)]) {
      const original = structuredClone(value);
      let expected = value;
      for (const field of ["Hour", "Minute", "Second", "Millisecond"]) {
        expected = config[`set${field}`](expected, time ? config[`get${field}`](time) : 0);
      }
      assert.deepEqual(fillTime(config, value, time), expected);
      assert.deepEqual(value, original);
    }
  }
  assert.throws(() => fillTime(config, start, local(24, 0)), /hour/);
});
