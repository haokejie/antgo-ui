import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import Module, { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { build } from "esbuild";
import * as math from "../../components/calendar/native_gen.mjs";

const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const dayjs = require("dayjs");
dayjs.extend(require("dayjs/plugin/utc"));
require("dayjs/locale/zh-cn");
const generateConfig = require("@rc-component/picker/generate/dayjs").default;
const generateCalendar = require("antd/lib/calendar/generateCalendar").default;
const directory = path.dirname(require.resolve("antd"));
const lang = (name) => require(`antd/lib/calendar/locale/${name}`).default.lang;
const date = (year, month, day) => ({ kind: "date-only", civil: { year, month, day } });
const input = (extra = {}) => ({
  value: date(2024, 2, 15),
  now: date(2024, 2, 20),
  mode: "month",
  locale: lang("en_US"),
  ...extra,
});
function native(value) {
  const c = value.civil;
  const carrier = new Date(0);
  carrier.setUTCFullYear(c.year, c.month - 1, c.day);
  carrier.setUTCHours(c.hour || 0, c.minute || 0, c.second || 0, c.millisecond || 0);
  if (value.kind === "offset-datetime")
    return dayjs.utc(value.epochMs).utcOffset(value.offsetSeconds / 60);
  return dayjs.utc(carrier.valueOf());
}
function wire(value, kind) {
  const c = { year: value.year(), month: value.month() + 1, day: value.date() };
  if (kind !== "date-only")
    Object.assign(c, {
      hour: value.hour(),
      minute: value.minute(),
      second: value.second(),
      millisecond: value.millisecond(),
    });
  const result = { kind, civil: c };
  if (kind === "offset-datetime")
    Object.assign(result, { epochMs: value.valueOf(), offsetSeconds: value.utcOffset() * 60 });
  return result;
}
const text = (html) => html.replace(/<[^>]*>/g, "").replaceAll("&amp;", "&");
function originalPanel(spec) {
  const records = [];
  const Calendar = generateCalendar({ ...generateConfig, getNow: () => native(spec.now) });
  const html = renderToStaticMarkup(
    React.createElement(Calendar, {
      value: native(spec.value),
      mode: spec.mode,
      showWeek: spec.showWeek,
      validRange: spec.validRange?.map(native),
      locale: { lang: spec.locale },
      disabledDate: spec.disabledDate
        ? (d) =>
            spec.disabledDate(wire(d, spec.value.kind), {
              type: spec.mode === "year" ? "month" : "date",
            })
        : undefined,
      cellRender(current, info) {
        records.push({
          value: wire(current, spec.value.kind),
          originText: String(info.originNode.props.children),
        });
        return null;
      },
    }),
  );
  let index = 0;
  const rows = [];
  for (const tr of html.matchAll(/<tr[^>]*>(.*?)<\/tr>/gs)) {
    const cells = [],
      row = { key: String(rows.length), cells };
    for (const td of tr[1].matchAll(/<td([^>]*)>(.*?)<\/td>/gs)) {
      const attributes = td[1],
        content = td[2];
      const classes = /class="([^"]*)"/.exec(attributes)?.[1].split(" ") || [];
      const has = (suffix) => classes.includes(`ant-picker-cell-${suffix}`);
      if (has("week")) {
        row.week = {
          value: records[index].value,
          text: text(content),
          disabled: has("disabled"),
          className: classes.join(" "),
        };
        continue;
      }
      const record = records[index++];
      const result = {
        key: String(cells.length),
        ...record,
        text: /<div class="ant-picker-calendar-date-value">([^<]*)<\/div>/.exec(content)[1],
        inView: has("in-view"),
        selected: has("selected"),
        today: has("today"),
        contentToday: /ant-picker-calendar-date-today/.test(content),
        disabled: has("disabled"),
        type: spec.mode === "year" ? "month" : "date",
      };
      const title = /title="([^"]*)"/.exec(attributes)?.[1];
      if (title !== undefined) result.title = title;
      cells.push(result);
    }
    if (cells.length) rows.push(row);
  }
  const thead = /<thead[^>]*>(.*?)<\/thead>/s.exec(html)?.[1] || "";
  return {
    type: spec.mode === "year" ? "month" : "date",
    headers: [...thead.matchAll(/<th[^>]*>(.*?)<\/th>/gs)].map((match) => text(match[1])),
    rows,
  };
}
// Instrumentation replaces hooks/render dependencies and exposes existing
// private CJS functions. Their event and header algorithms are untouched.
function instrument(file, overrides, append = "") {
  const filename = path.join(directory, file);
  const module = new Module(filename);
  module.filename = filename;
  module.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalRequire = module.require.bind(module);
  module.require = (name) =>
    Object.hasOwn(overrides, name) ? overrides[name] : originalRequire(name);
  module._compile(readFileSync(filename, "utf8") + append, filename);
  return module.exports;
}
const virtualReact = {
  createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
  useMemo: (fn) => fn(),
  useCallback: (fn) => fn,
  useRef: () => ({ current: null }),
  useImperativeHandle() {},
  forwardRef: (fn) => fn,
};
function originalEvents(spec, action) {
  const events = [];
  const Calendar = instrument("calendar/generateCalendar.js", {
    react: virtualReact,
    "@rc-component/picker": { PickerPanel: "panel" },
    "@rc-component/util": {
      merge: require("@rc-component/util").merge,
      useControlledState: (initial, value) => [
        value === undefined ? (typeof initial === "function" ? initial() : initial) : value,
        () => {},
      ],
    },
    "../_util/hooks/useMergeSemantic": {
      useSemanticRootStyle: (value) => value,
      useMergeSemantic: () => [{}, {}],
    },
    "../_util/warning": { devUseWarning: () => ({ deprecated() {} }) },
    "../config-provider/context": {
      useComponentConfig: () => ({ getPrefixCls: () => "ant-picker" }),
    },
    "../locale": { useLocale: () => [{ lang: spec.locale }] },
    "./Header": "header",
    "./style": () => ["hash", "vars"],
  }).default({ ...generateConfig, getNow: () => native(spec.now) });
  const tree = Calendar({
    value: native(spec.value),
    mode: spec.mode,
    onChange: (value) => events.push({ type: "change", value: wire(value, spec.value.kind) }),
    onPanelChange: (value, mode) =>
      events.push({ type: "panelChange", value: wire(value, spec.value.kind), mode }),
    onSelect: (value, info) =>
      events.push({ type: "select", value: wire(value, spec.value.kind), source: info.source }),
  });
  action(tree.props.children[0].props, tree.props.children[1].props);
  return events;
}
const headerFunctions = instrument(
  "calendar/Header.js",
  { react: virtualReact },
  "\nexports.__original={YearSelect,MonthSelect};",
).__original;

test("date/week and month panels match original Calendar SSR without a second date algorithm", () => {
  for (const spec of [
    input({
      showWeek: true,
      validRange: [date(2024, 2, 3), date(2024, 3, 7)],
      disabledDate: (value) => value.civil.day === 13,
    }),
    input({
      mode: "year",
      locale: lang("zh_CN"),
      validRange: [date(2024, 2, 12), date(2024, 10, 3)],
    }),
  ])
    assert.deepEqual(math.buildPanel(spec), originalPanel(spec));
});
test("header options and clamping retain original Select behavior and source event order", () => {
  const spec = input({
    value: date(2025, 11, 30),
    validRange: [date(2023, 3, 10), date(2026, 6, 8)],
    locale: lang("zh_CN"),
  });
  const props = {
    value: native(spec.value),
    validRange: spec.validRange.map(native),
    locale: spec.locale,
    generateConfig,
  };
  const year = headerFunctions.YearSelect(props).props;
  const month = headerFunctions.MonthSelect(props).props;
  assert.deepEqual(math.header(spec), {
    year: year.value,
    month: month.value,
    yearOptions: year.options,
    monthOptions: month.options,
  });
  for (const [unit, selected] of [
    ["year", 2026],
    ["month", 0],
  ]) {
    let value;
    headerFunctions[unit === "year" ? "YearSelect" : "MonthSelect"]({
      ...props,
      onChange: (next) => {
        value = next;
      },
    }).props.onChange(selected);
    const expected = originalEvents(spec, (header) => header.onChange(value, unit));
    assert.deepEqual(math.headerChange(spec, unit, selected).events, expected);
  }
  assert.deepEqual(
    math.changeMode(spec, "year").events,
    originalEvents(spec, (header) => header.onModeChange("year")),
  );
  const next = date(2025, 12, 1);
  assert.deepEqual(
    math.select(spec, next, "date").events,
    originalEvents(spec, (_, panel) => panel.onSelect(native(next))),
  );
  assert.deepEqual(
    math.select(spec, spec.value, "date").events,
    originalEvents(spec, (_, panel) => panel.onSelect(native(spec.value))),
  );
});
test("cell projections preserve local/offset identity and explicit now domain", () => {
  const local = {
    kind: "local-datetime",
    civil: { year: 2024, month: 2, day: 15, hour: 9, minute: 30, second: 0, millisecond: 123 },
  };
  const offset = {
    ...local,
    kind: "offset-datetime",
    offsetSeconds: 19800,
    epochMs: 1707969600123,
  };
  for (const value of [local, offset]) {
    const spec = input({ value, now: value });
    assert.deepEqual(math.buildPanel(spec), originalPanel(spec));
    assert.equal(math.buildPanel(spec).rows[0].cells[0].value.civil.hour, 9);
  }
  assert.deepEqual(math.initial({ now: local }), { value: local, mode: "month" });
  assert.deepEqual(
    math.initial({ now: local, defaultValue: date(2020, 1, 1), value: offset, mode: "year" }),
    { value: offset, mode: "year" },
  );
  const zoned = { ...offset, kind: "zoned-instant", zone: "Asia/Kolkata" };
  const panel = math.buildPanel(input({ value: zoned }));
  for (const cell of panel.rows.flatMap((row) => row.cells)) {
    assert.equal(cell.value.zone, zoned.zone);
    assert.equal(cell.value.civil.hour, 9);
    assert.equal(cell.value.offsetSeconds, 19800);
  }
  assert.throws(
    () => math.buildPanel(input({ value: { ...zoned, zone: "Europe/London" } })),
    /zone rules/,
  );
});
test("Goja runs the exact bundled panel and event functions", async () => {
  const result = await build({
    entryPoints: [new URL("../../components/calendar/native_gen.mjs", import.meta.url).pathname],
    bundle: true,
    format: "iife",
    globalName: "CalendarMath",
    write: false,
  });
  const temporary = await mkdtemp(path.join(os.tmpdir(), "antgo-calendar-math-"));
  try {
    const filename = path.join(temporary, "main.go");
    await writeFile(
      filename,
      `package main
import("encoding/json";"fmt";"io";"os";"github.com/dop251/goja")
func main(){raw,_:=io.ReadAll(os.Stdin);var in struct{Program string; Input json.RawMessage};if err:=json.Unmarshal(raw,&in);err!=nil{panic(err)};v:=goja.New();if _,err:=v.RunString(in.Program);err!=nil{panic(err)};value,err:=v.RunString("JSON.stringify([CalendarMath.buildPanel("+string(in.Input)+"),CalendarMath.changeMode("+string(in.Input)+",'year')])");if err!=nil{panic(err)};fmt.Print(value.String())}`,
    );
    const spec = input({ showWeek: true });
    const run = spawnSync("go", ["run", filename], {
      cwd: new URL("../..", import.meta.url).pathname,
      input: JSON.stringify({ Program: result.outputFiles[0].text, Input: spec }),
      encoding: "utf8",
    });
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(JSON.parse(run.stdout), [
      math.buildPanel(spec),
      math.changeMode(spec, "year"),
    ]);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});
