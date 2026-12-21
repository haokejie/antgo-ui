import type {
  CalendarConfig,
  DateValue,
  SemanticState,
} from "../../internal/browser/generated/protocol";
import { evaluateExpression } from "../../internal/browser/shared/expression";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import { createDateEngine } from "../../internal/dateengine/source";
import { readDateValue } from "../../internal/datevalue/native_gen.mjs";
import {
  buildPanel,
  header,
  type Input,
  type Locale,
  type Mode,
  type Panel,
  probePanel,
} from "./model.mjs";
export const parts = ["root", "header", "body", "content", "item", "itemContent"];
export function lang(c: CalendarConfig): Locale {
  const value = c.locale.data.Calendar;
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw Error("calendar: missing locale");
  const l = value.lang;
  if (l === null || typeof l !== "object" || Array.isArray(l) || typeof l.locale !== "string")
    throw Error("calendar: missing panel locale");
  return l as Locale;
}
export function signature(value: DateValue) {
  const c = value.civil;
  return JSON.stringify([
    value.kind,
    c?.year,
    c?.month,
    c?.day,
    c?.hour,
    c?.minute,
    c?.second,
    c?.millisecond,
    value.epochMs,
    value.offsetSeconds,
    value.zone,
  ]);
}
export function input(
  c: CalendarConfig,
  value = c.value,
  mode = c.mode as Mode,
  now = c.now,
): Input {
  const out: Input = {
    value: readDateValue(value),
    mode,
    now: readDateValue(now),
    locale: lang(c),
    showWeek: c.showWeek,
  };
  if (c.validRange) {
    if (c.validRange.length !== 2) throw Error("calendar: validRange requires two dates");
    out.validRange = c.validRange as [DateValue, DateValue];
  }
  if (c.disabledDate)
    out.disabledDate = (v) => {
      const result = evaluateExpression(c.disabledDate as NonNullable<typeof c.disabledDate>, {
        value: v,
      });
      if (typeof result !== "boolean")
        throw Error("calendar: disabled expression must return boolean");
      return result;
    };
  if (c.renderer?.disabledDate) {
    const values = new Map((c.disabledDates ?? []).map((v) => [signature(v.value), v.disabled]));
    out.disabledDate = (v) => {
      const result = values.get(signature(v));
      if (result === undefined)
        throw Error("calendar: renderer disabled date requires a fresh panel");
      return result;
    };
  }
  return out;
}
export function semantic(c: CalendarConfig, mode = c.mode) {
  const state = c.semantics.find((s) => s.key === mode);
  if (!state) throw Error("calendar: missing semantic state");
  return state;
}
export const stylePlan = (id: string, c: CalendarConfig) =>
  prepareSemanticStyle(id, c.semantics, parts, { ownerWeight: 8, ownedParts: true }, undefined, [
    {
      selector: `[data-antgo-component="calendar"][id="${id.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"] [data-antgo-calendar-week-label]`,
      declarations: [
        ["width", "0", ""],
        ["height", "0", ""],
        ["position", "absolute", ""],
        ["overflow", "hidden", ""],
        ["opacity", "0", ""],
      ],
    },
  ]);
export function rootClasses(prefix: string, c: CalendarConfig, s: SemanticState) {
  const cal = `${prefix}-calendar`;
  return [
    cal,
    c.fullscreen ? `${cal}-full` : `${cal}-mini`,
    c.rtl && `${cal}-rtl`,
    c.callerClass,
    c.rootClass,
    s.classNames.root,
    c.hashClass,
  ]
    .filter(Boolean)
    .join(" ");
}
export function cellClasses(
  prefix: string,
  s: SemanticState,
  cell: Panel["rows"][number]["cells"][number],
  hover = false,
) {
  return [
    `${prefix}-cell`,
    s.classNames.item,
    cell.disabled && `${prefix}-cell-disabled`,
    hover && `${prefix}-cell-hover`,
    cell.selected && `${prefix}-cell-selected`,
    cell.inView && `${prefix}-cell-in-view`,
    cell.today && `${prefix}-cell-today`,
  ]
    .filter(Boolean)
    .join(" ");
}
export function prepare(arg: {
  id: string;
  prefix: string;
  config: CalendarConfig;
  headerOnly?: boolean;
}) {
  const c = arg.config,
    i = input(c),
    state = semantic(c);
  const panel = arg.headerOnly
      ? { type: c.mode === "year" ? "month" : "date", rows: [], headers: [] }
      : buildPanel(i),
    engine = createDateEngine({ now: i.now, locale: i.locale.locale });
  for (const row of panel.rows)
    for (const cell of row.cells)
      Object.assign(cell, {
        contentKey: `${panel.type}:${engine.format(cell.value, panel.type === "month" ? "YYYY-MM" : "YYYY-MM-DD")}`,
      });
  return {
    panel,
    header: header(i),
    state,
    classes: rootClasses(arg.prefix, c, state),
    css: stylePlan(arg.id, c).css,
  };
}
export function probes(arg: { config: CalendarConfig }) {
  const config = { ...arg.config };
  delete config.renderer;
  const i = input(config);
  const values: DateValue[] = [];
  i.disabledDate = (value) => {
    values.push(value);
    return false;
  };
  probePanel(i);
  return values;
}
export function cellKey(arg: { value: DateValue; mode: Mode; now: DateValue; locale: string }) {
  const engine = createDateEngine({ now: arg.now, locale: arg.locale });
  return `${arg.mode === "year" ? "month" : "date"}:${engine.format(arg.value, arg.mode === "year" ? "YYYY-MM" : "YYYY-MM-DD")}`;
}
export { clockValue } from "../../internal/dateclock/clock";
