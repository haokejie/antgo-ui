import type {
  DatePickerConfig,
  DatePickerTimeOptions,
  DateValue,
} from "../../internal/browser/generated/protocol";
import { evaluateExpression } from "../../internal/browser/shared/expression";
import { isRecord } from "../../internal/browser/shared/schema";
import { readDateValue } from "../../internal/datevalue/native_gen.mjs";
import { buildPanel } from "../../internal/pickerpanel/native_gen.mjs";
import { buildTimePanel } from "../../internal/pickertime/native_gen.mjs";
import {
  cellFormatter,
  rootClasses,
  semantic,
  signature,
  spec,
  stylePlan,
  timeOptions,
} from "./logic";
import {
  initialRange,
  type Mode,
  type RangeRenderContext,
  type RangeSpec,
  type RangeState,
  type RangeTimeOptions,
  type RangeValue,
  rangePanelInputs,
  rangePresentation,
  rangeTimeInput,
} from "./native_gen.mjs";

export function rangeValues(value: unknown): RangeValue | null {
  if (value === null) return null;
  if (!Array.isArray(value) || value.length !== 2)
    throw Error("datepicker: range value requires exactly two endpoints or null");
  return value.map((item) => {
    if (item === null || item === undefined) return item;
    const v = readDateValue(item);
    if (v.kind === "null") return null;
    if (v.kind === "undefined") return undefined;
    if (v.kind === "invalid")
      throw Error("datepicker: range endpoints must be valid dates or empty");
    return v;
  }) as RangeValue;
}
export function rangeModes(value: unknown): [Mode, Mode] {
  if (
    !Array.isArray(value) ||
    value.length !== 2 ||
    value.some(
      (mode) =>
        typeof mode !== "string" ||
        !["date", "month", "quarter", "year", "decade", "week", "time"].includes(mode),
    )
  )
    throw Error("datepicker: range modes require exactly two supported modes");
  return value as ReturnType<typeof rangeModes>;
}
function pair<T>(value: unknown, read: (item: unknown) => T): [T, T] {
  if (!Array.isArray(value) || value.length !== 2)
    throw Error("datepicker: range configuration requires a pair");
  return [read(value[0]), read(value[1])];
}
function renderContext(value: unknown): RangeRenderContext {
  if (
    !isRecord(value) ||
    !Array.isArray(value.triggeredFields) ||
    value.triggeredFields.length > 2 ||
    Object.keys(value).some((key) => key !== "triggeredFields")
  )
    throw Error("datepicker: invalid range render context");
  const seen = new Set<number>();
  return {
    triggeredFields: value.triggeredFields.map((field: unknown) => {
      if (
        !isRecord(field) ||
        Object.keys(field).some((key) => key !== "index" && key !== "modified")
      )
        throw Error("datepicker: invalid triggered range field");
      const index = field.index;
      if ((index !== 0 && index !== 1) || typeof field.modified !== "boolean" || seen.has(index))
        throw Error("datepicker: invalid triggered range field");
      seen.add(index);
      return { index, modified: field.modified };
    }),
  };
}
function time(raw: DatePickerTimeOptions, defaults: unknown): RangeTimeOptions {
  const { defaultOpenValue: _single, ...options } = timeOptions(raw, (range, info) => ({
    range,
    ...(isRecord(info) && info.from !== undefined ? { from: info.from } : {}),
  }));
  const out: RangeTimeOptions = { ...options };
  if (defaults !== undefined) {
    const values = rangeValues(defaults);
    if (values === null) throw Error("datepicker: default range clocks require two endpoints");
    out.defaultOpenValue = values;
  }
  return out;
}
export function rangeSpec(c: DatePickerConfig): RangeSpec {
  if (
    c.range !== true ||
    c.multiple ||
    ["value", "values", "mode", "pickerValue", "defaultPickerValue"].some((key) =>
      Object.hasOwn(c, key),
    ) ||
    !Object.hasOwn(c, "rangeValues")
  )
    throw Error("datepicker: invalid range value mode");
  const modes = rangeModes(c.rangeModes),
    cursors = pair(c.rangePickerValues, readDateValue),
    index = c.activeIndex;
  if (index !== 0 && index !== 1) throw Error("datepicker: invalid active range index");
  for (const cursor of cursors)
    if (["undefined", "null", "invalid"].includes(cursor.kind))
      throw Error("datepicker: range picker cursors must be valid dates");
  if (
    (c.picker === "time" && modes.some((mode) => mode !== "time")) ||
    (c.picker !== "time" && modes.includes("time"))
  )
    throw Error("datepicker: range modes do not match picker");
  const scalarConfig: DatePickerConfig = {
    ...c,
    value: { kind: "null" },
    pickerValue: cursors[index],
    mode: modes[index],
  };
  delete scalarConfig.range;
  delete scalarConfig.multiple;
  const scalar = spec(scalarConfig);
  if (scalar.multiple) throw Error("datepicker: range common configuration is not scalar");
  const {
    value: _value,
    defaultValue: _defaultValue,
    mode: _mode,
    pickerValue: _cursor,
    disabled: _disabled,
    time: _time,
    showTime: _showTime,
    disabledDate: _disabledDate,
    multiple: _multiple,
    ...common
  } = scalar;
  const out: RangeSpec = {
    ...common,
    range: true,
    activeIndex: index,
    values: rangeValues(c.rangeValues),
    defaultValues: rangeValues(c.rangeValues),
    mode: modes,
    pickerValue: cursors,
    disabled: pair(c.disabledPair, (item) => {
      if (typeof item !== "boolean") throw Error("datepicker: invalid range disabled");
      return item;
    }),
    allowEmpty: pair(c.allowEmpty, (item) => {
      if (typeof item !== "boolean") throw Error("datepicker: invalid allowEmpty");
      return item;
    }),
  };
  if (c.disabledDate) {
    const expression = c.disabledDate;
    out.disabledDate = (value, info) => {
      const disabled = evaluateExpression(expression, { value: { date: value, info } });
      if (typeof disabled !== "boolean")
        throw Error("datepicker: range disabled expression must return boolean");
      return disabled;
    };
  }
  if (c.order !== undefined) out.order = c.order;
  if (c.rangeRenderContext !== undefined) out.renderContext = renderContext(c.rangeRenderContext);
  if (c.showNow !== undefined) out.showNow = c.showNow;
  if (c.rangeDefaultPickerValues !== undefined)
    out.defaultPickerValue = rangeValues(c.rangeDefaultPickerValues);
  if (c.time) out.time = time(c.time, c.rangeDefaultOpenValues);
  if (c.showTime) out.showTime = time(c.showTime, c.rangeDefaultOpenValues);
  if (c.renderer?.disabledDate) {
    if (c.disabledDate) throw Error("datepicker: duplicate range disabled sources");
    const dates = new Map(
      (c.disabledDates ?? []).map((row) => [
        signature({ value: row.value, mode: row.mode, from: row.from }),
        row.disabled,
      ]),
    );
    out.disabledDate = (value, info) => {
      const disabled = dates.get(signature({ value, mode: info.type, from: info.from }));
      if (disabled === undefined)
        throw Error("datepicker: range disabled callback requires a fresh panel");
      return disabled;
    };
  }
  return out;
}
export function rangePanels(c: DatePickerConfig, state: RangeState, sp = rangeSpec(c)) {
  const key = cellFormatter(sp.now, sp.locale);
  return rangePanelInputs(state, sp).map(({ side, input }) => {
    const panel = buildPanel(input);
    for (const row of panel.rows)
      for (const cell of row.cells)
        Object.assign(cell, {
          contentKey: `${side}:${key(cell.type, cell.value, cell.title)}`,
        });
    return { side, ...panel };
  });
}
export function rangeTimePanel(c: DatePickerConfig, state: RangeState, sp = rangeSpec(c)) {
  if (c.picker !== "time" && (!c.showTime || state.mode[state.activeIndex] !== "date"))
    return undefined;
  return buildTimePanel(rangeTimeInput(state, sp));
}
export function rangePreparedState(c: DatePickerConfig, sp = rangeSpec(c)) {
  // Renderer requests carry an already resolved cursor/mode frontier. A fresh
  // uncontrolled declaration still derives its initial window from the source.
  if (c.rangeRenderContext !== undefined)
    return initialRange({ ...sp, pickerValueControlled: true, modeControlled: true });
  return initialRange(sp);
}
export function prepareRange(arg: {
  id: string;
  prefix: string;
  cssVar: string;
  config: DatePickerConfig;
}) {
  const c = arg.config,
    sp = rangeSpec(c),
    state = rangePreparedState(c, sp),
    ui = rangePresentation(state, sp),
    panels = rangePanels(c, state, sp),
    mode = state.mode[state.activeIndex],
    s = semantic(c, mode);
  if (c.picker !== "time" && !panels.length)
    throw Error("datepicker: range date panel plan is empty");
  return {
    panels,
    panel:
      c.picker === "time"
        ? { type: "time", headers: [], rows: [], header: { actions: [], views: [] } }
        : panels[0],
    timePanel: rangeTimePanel(c, state, sp),
    inputs: ui.inputs,
    classes: rootClasses(
      arg.prefix,
      c,
      { focused: state.focused, invalid: state.invalid.some(Boolean) },
      s,
      arg.cssVar,
      (c.disabledPair ?? []).every(Boolean),
    ),
    text: state.text[0],
    state: s,
    clearVisible: ui.showClear,
    showNow: ui.showNow,
    nowDisabled: ui.nowDisabled,
    okDisabled: ui.okDisabled,
    css: stylePlan(arg.id, c).css,
  };
}
export function rangeProbes(arg: { config: DatePickerConfig }) {
  const c = { ...arg.config };
  delete c.renderer;
  delete c.disabledDate;
  const sp = rangeSpec(c),
    state = rangePreparedState(c, sp),
    values: { value: DateValue; mode: string; from?: DateValue }[] = [];
  sp.disabledDate = (value, info) => {
    values.push({ value, mode: info.type, ...(info.from ? { from: info.from } : {}) });
    return false;
  };
  for (const { input } of rangePanelInputs(state, sp)) buildPanel(input);
  rangePresentation(state, sp);
  return values;
}
