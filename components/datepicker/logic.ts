import type {
  DatePickerConfig,
  DatePickerTimeOptions,
  DateValue,
  SemanticState,
  TooltipAlign,
} from "../../internal/browser/generated/protocol";
import { evaluateExpression, validateExpression } from "../../internal/browser/shared/expression";
import { signature } from "../../internal/browser/shared/json";
import {
  getOverflowData,
  getOverflowItemStyle,
  type OverflowState,
} from "../../internal/browser/shared/overflow";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  prepareSemanticStyle,
  quote,
  type SemanticRule,
  validateCSSProperty,
} from "../../internal/browser/shared/semantic-styles";
import { cssValue } from "../../internal/browser/theme/css";
import { createDateEngine } from "../../internal/dateengine/source";
import { readDateValue } from "../../internal/datevalue/native_gen.mjs";
import {
  buildHeaderCells,
  buildPanel,
  fillLocale,
  type Locale,
  type Mode,
  type Panel,
} from "../../internal/pickerpanel/native_gen.mjs";
import {
  buildTimePanel,
  resolveTimeConfig,
  type TimeOptions,
  type TimeSpec,
} from "../../internal/pickertime/native_gen.mjs";
import {
  type AnySpec,
  type AnyState,
  getPlaceholder,
  getRangePlaceholder,
  initial,
  type LogicalDate,
  multipleRestLabel,
  panelInput,
  placements,
  presentation,
  type Spec,
  timeInput,
} from "./native_gen.mjs";
import { prepareRange, rangeProbes } from "./range-logic";
export const parts = [
  "root",
  "prefix",
  "input",
  "suffix",
  "popup.root",
  "popup.header",
  "popup.body",
  "popup.content",
  "popup.item",
  "popup.footer",
  "popup.container",
];
export function language(c: DatePickerConfig): Locale {
  const value = c.locale.data.DatePicker;
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error("datepicker: missing locale");
  const lang = value.lang;
  if (!lang || typeof lang !== "object" || Array.isArray(lang) || typeof lang.locale !== "string")
    throw Error("datepicker: missing panel locale");
  return lang as Locale;
}
type PlaceholderInput = {
  locale: DatePickerConfig["locale"];
  picker: DatePickerConfig["picker"];
};
function placeholderLocale(arg: PlaceholderInput) {
  const locale = arg.locale.data.DatePicker;
  if (
    !isRecord(locale) ||
    !isRecord(locale.lang) ||
    (arg.picker === "time" && !isRecord(locale.timePickerLocale))
  )
    throw Error("datepicker: missing placeholder locale");
  return locale;
}
export function resolvePlaceholder(arg: PlaceholderInput): string {
  const placeholder = getPlaceholder(
    placeholderLocale(arg) as Parameters<typeof getPlaceholder>[0],
    arg.picker,
  );
  if (typeof placeholder !== "string") throw Error("datepicker: missing picker placeholder");
  return placeholder;
}
export function resolveRangePlaceholder(arg: PlaceholderInput): [string, string] {
  const placeholder = getRangePlaceholder(
    placeholderLocale(arg) as Parameters<typeof getRangePlaceholder>[0],
    arg.picker,
  );
  if (
    !Array.isArray(placeholder) ||
    placeholder.length !== 2 ||
    placeholder.some((value) => typeof value !== "string")
  )
    throw Error("datepicker: missing range picker placeholders");
  return placeholder as [string, string];
}
export function nativeValue(value: unknown): LogicalDate {
  if (value === undefined || value === null) return null;
  const v = readDateValue(value);
  if (v.kind === "null" || v.kind === "undefined") return null;
  return v;
}
export function modelValue(value: LogicalDate | undefined): DateValue {
  if (value === undefined) return { kind: "undefined" };
  return value === null ? { kind: "null" } : value;
}
export { signature };
export function pickerPlacement(name: string): TooltipAlign {
  const placement = Object.hasOwn(placements, name)
    ? placements[name as keyof typeof placements]
    : undefined;
  if (!placement) throw Error("datepicker: unknown placement");
  const { overflow, ...align } = placement;
  return { ...align, ...overflow };
}
export function spec(c: DatePickerConfig): AnySpec {
  if (c.multiple) {
    if (
      !Object.hasOwn(c, "values") ||
      Object.hasOwn(c, "value") ||
      c.showTime ||
      (c.picker === "time") !== (c.time !== undefined)
    )
      throw Error("datepicker: invalid multiple value mode");
  } else if (!Object.hasOwn(c, "value") || Object.hasOwn(c, "values"))
    throw Error("datepicker: invalid single value mode");
  if (!c.mode || !c.pickerValue)
    throw Error("datepicker: single picker requires mode and pickerValue");
  const out: Spec = {
    now: c.now,
    locale: language(c),
    picker: c.picker,
    prefixCls: c.prefixCls,
    value: nativeValue(c.value),
    defaultValue: nativeValue(c.value),
    controlled: c.controlled,
    open: c.open,
    defaultOpen: c.open,
    openControlled: c.openControlled,
    pickerValue: c.pickerValue,
    pickerValueControlled: c.pickerValueControlled,
    mode: c.mode as Mode,
    modeControlled: c.modeControlled,
    format: c.formats,
    ...(c.formatMask ? { formatMask: true } : {}),
    needConfirm: c.needConfirm,
    ...(c.showWeek !== undefined ? { showWeek: c.showWeek } : {}),
    ...(c.previewValue !== undefined ? { previewValue: c.previewValue } : {}),
    ...(c.showNow !== undefined ? { showNow: c.showNow } : {}),
    disabled: c.disabled,
    allowClear: c.allowClear,
    inputReadOnly: c.inputReadOnly,
    preserveInvalidOnBlur: c.preserveInvalidOnBlur,
    valueKind: c.valueKind,
    ...(c.valueZone !== undefined ? { valueZone: c.valueZone } : {}),
    valueKindExplicit: c.valueKindExplicit,
    valueOffsetSeconds: c.valueOffsetSeconds,
    valueOffsetExplicit: c.valueOffsetExplicit,
  };
  if (c.formatItems) {
    if (!c.formatItems.length || c.formatMask) throw Error("datepicker: invalid format items");
    out.displayFormats = c.formatItems.map((item) => {
      if (item.text && !item.expression) return item.text;
      const expression = item.expression;
      if (!expression || item.text !== undefined) throw Error("datepicker: invalid format item");
      validateExpression(expression, false);
      return (value: DateValue) => {
        const text = evaluateExpression(expression, { value });
        if (typeof text !== "string") throw Error("datepicker: format expression must return text");
        return text;
      };
    });
    if (typeof out.displayFormats[0] === "function") out.inputReadOnly = true;
  }
  if (c.time) out.time = timeOptions(c.time);
  if (c.showTime) out.showTime = timeOptions(c.showTime);
  if (c.defaultPickerValue) out.defaultPickerValue = c.defaultPickerValue;
  if (c.minDate) out.minDate = c.minDate;
  if (c.maxDate) out.maxDate = c.maxDate;
  if (c.disabledDate)
    out.disabledDate = (date, info) => {
      const result = evaluateExpression(c.disabledDate as NonNullable<typeof c.disabledDate>, {
        value: { date, info },
      });
      if (typeof result !== "boolean")
        throw Error("datepicker: disabled expression must return boolean");
      return result;
    };
  if (c.renderer?.disabledDate) {
    const dates = new Map(
      (c.disabledDates ?? []).map((row) => [`${row.mode}:${signature(row.value)}`, row.disabled]),
    );
    out.disabledDate = (value, info) => {
      const v = dates.get(`${info.type}:${signature(value)}`);
      if (v === undefined) throw Error("datepicker: disabled callback requires a fresh panel");
      return v;
    };
  }
  if (c.multiple) {
    const {
      value: _value,
      defaultValue: _defaultValue,
      showTime: _showTime,
      multiple: _multiple,
      ...common
    } = out;
    const values = multipleValues(c.values);
    return {
      ...common,
      multiple: true,
      values,
      defaultValues: values,
      order: c.order ?? true,
      ...(c.maxTagCount !== undefined ? { maxTagCount: tagCount(c.maxTagCount) } : {}),
    };
  }
  return out;
}
export function multipleValues(raw: unknown): DateValue[] | null {
  if (raw === null) return null;
  if (!Array.isArray(raw)) throw Error("datepicker: multiple values require array or null");
  return raw.map((value) => {
    const v = readDateValue(value);
    if (!["date-only", "local-datetime", "offset-datetime", "zoned-instant"].includes(v.kind))
      throw Error("datepicker: multiple values require valid dates");
    return v;
  });
}
export function tagCount(raw: unknown): number | "responsive" {
  if (raw === "responsive") return raw;
  if (typeof raw !== "number" || !Number.isFinite(raw))
    throw Error("datepicker: MaxTagCount requires a finite number or responsive");
  return raw;
}
export function eventValue(
  value: LogicalDate | LogicalDate[] | undefined,
  multiple: boolean,
): DateValue | DateValue[] | null {
  if (multiple) {
    if (value === null) return null;
    if (!Array.isArray(value))
      throw Error("datepicker: multiple callback requires an array or null");
    return value.map((v) => modelValue(v));
  }
  if (Array.isArray(value)) throw Error("datepicker: single callback cannot carry an array");
  return modelValue(value);
}
export function tagKeys(values: DateValue[]): string[] {
  const counts = new Map<string, number>();
  return values.map((value) => {
    const key = signature(value),
      index = counts.get(key) ?? 0;
    counts.set(key, index + 1);
    return `${key}#${index}`;
  });
}
export const emptyOverflow = (): OverflowState => ({
  displayCount: null,
  suffixFixedStart: null,
  restReady: false,
});
export function tagLayout(
  id: string,
  tags: {
    key: string;
    contentKey: string;
    value: DateValue;
    label: string;
    disabled: boolean;
    closable: boolean;
  }[],
  count: number | "responsive" | undefined,
  width: number | null,
  overflow: OverflowState,
) {
  const plan = getOverflowData(tags, count, width, overflow, false),
    selector = `[data-antgo-component="datepicker"][id="${quote(id)}"]`,
    rules: string[] = [];
  const css = (slot: string, display: boolean, order: number) => {
    const style = getOverflowItemStyle(plan.shouldResponsive, display, order);
    const declarations = Object.entries(style ?? {})
      .filter(([, v]) => v !== undefined)
      .map(([name, v]) => `${name.replace(/[A-Z]/g, (s) => `-${s.toLowerCase()}`)}:${v}`)
      .join(";");
    rules.push(
      `${selector} [data-antgo-datepicker-overflow-slot="${quote(slot)}"]{${declarations}}`,
    );
  };
  const items = plan.mergedData.map((tag, index) => {
    const display = index <= plan.mergedDisplayCount;
    css(tag.contentKey, display, index);
    return { ...tag, hidden: !!plan.shouldResponsive && !display };
  });
  let restLabel: string | undefined;
  if (plan.showRest) {
    restLabel = multipleRestLabel(plan.omittedItems.length);
    css(
      "rest",
      plan.displayRest,
      plan.displayRest ? plan.mergedDisplayCount : Number.MAX_SAFE_INTEGER,
    );
  }
  return {
    items,
    restLabel,
    restHidden: !!plan.shouldResponsive && !plan.displayRest,
    css: rules.length ? rules.join("") : "/* DatePicker tag layout */",
    plan,
  };
}
export function initialTagLayout(id: string, c: DatePickerConfig) {
  const sp = spec(c),
    state = initial(sp),
    ui = presentation(state, sp);
  const tags = "multiple" in ui && ui.multiple ? ui.tags : [];
  const keys = tagKeys(tags.map((t) => t.value));
  return tagLayout(
    id,
    tags.map((t, i) => ({ ...t, contentKey: keys[i] as string })),
    c.maxTagCount === undefined ? undefined : tagCount(c.maxTagCount),
    null,
    emptyOverflow(),
  );
}
export function timeOptions(
  raw: DatePickerTimeOptions,
  scope?: (range?: unknown, info?: unknown) => Record<string, unknown>,
): TimeOptions {
  const { disabledTime, ...rest } = raw;
  const out: TimeOptions = { ...rest };
  for (const step of [out.hourStep, out.minuteStep, out.secondStep, out.millisecondStep])
    if (step !== undefined && (!Number.isSafeInteger(step) || step <= 0))
      throw Error("datepicker: time steps must be positive safe integers");
  if (disabledTime)
    out.disabledTime = (date, range?: unknown, info?: unknown) => {
      const evaluate = (
        expression: NonNullable<typeof disabledTime.hours>,
        extra: Record<string, number> = {},
      ) => {
        const result = evaluateExpression(expression, {
          value: { date, ...(scope?.(range, info) ?? {}), ...extra },
        });
        if (
          !Array.isArray(result) ||
          Array.from(result).some((v) => typeof v !== "number" || !Number.isSafeInteger(v))
        )
          throw Error("datepicker: disabled time expression must return integer array");
        return result as number[];
      };
      return {
        ...(disabledTime.hours
          ? {
              disabledHours: () =>
                evaluate(disabledTime.hours as NonNullable<typeof disabledTime.hours>),
            }
          : {}),
        ...(disabledTime.minutes
          ? {
              disabledMinutes: (hour: number) =>
                evaluate(disabledTime.minutes as NonNullable<typeof disabledTime.minutes>, {
                  hour,
                }),
            }
          : {}),
        ...(disabledTime.seconds
          ? {
              disabledSeconds: (hour: number, minute: number) =>
                evaluate(disabledTime.seconds as NonNullable<typeof disabledTime.seconds>, {
                  hour,
                  minute,
                }),
            }
          : {}),
        ...(disabledTime.milliseconds
          ? {
              disabledMilliseconds: (hour: number, minute: number, second: number) =>
                evaluate(
                  disabledTime.milliseconds as NonNullable<typeof disabledTime.milliseconds>,
                  { hour, minute, second },
                ),
            }
          : {}),
      };
    };
  return out;
}
export function resolveTime(arg: {
  now: DateValue;
  locale: DatePickerConfig["locale"];
  picker: DatePickerConfig["picker"];
  time?: DatePickerTimeOptions;
  showTime?: DatePickerTimeOptions;
  format?: string[];
  needConfirm?: boolean;
}) {
  const { time: rawTime, showTime: rawShowTime, ...rest } = arg;
  const sp: TimeSpec = { ...rest, locale: language({ locale: arg.locale } as DatePickerConfig) };
  if (arg.time) sp.time = timeOptions(arg.time);
  if (arg.showTime) sp.showTime = timeOptions(arg.showTime);
  return resolveTimeConfig(sp);
}
export function resolveInputs(
  arg: Parameters<typeof resolveTime>[0] & { placeholder?: "single" | "range" },
) {
  const { placeholder, ...options } = arg;
  const { formatList, needConfirm } = resolveTime(options);
  return {
    formatList,
    needConfirm,
    placeholder: placeholder === "single" ? resolvePlaceholder(options) : undefined,
    rangePlaceholder: placeholder === "range" ? resolveRangePlaceholder(options) : undefined,
  };
}
export function timeCellKey(subType: string, value: number | string): string {
  return JSON.stringify([subType, value]);
}
export function timePanel(c: DatePickerConfig, state: AnyState, sp = spec(c)) {
  if (c.picker !== "time" && (!c.showTime || state.mode !== "date")) return null;
  return buildTimePanel(timeInput(state, sp));
}
export function semantic(c: DatePickerConfig, mode: string, disabled = c.disabled): SemanticState {
  const s = c.semantics.find((s) => s.key === `${disabled}:${mode}`);
  if (!s) throw Error("datepicker: missing semantic state");
  return s;
}
function headerStyleRules(id: string, c: DatePickerConfig): SemanticRule[] {
  if (c.picker === "time") return [];
  const headers = buildHeaderCells({
    now: c.now,
    locale: language(c),
    picker: "week",
    mode: "week",
    prefixCls: c.prefixCls,
    pickerValue: c.now,
    values: [],
  });
  return headers
    .filter((cell) => cell.labelStyle)
    .map((cell) => ({
      selector: `[data-antgo-datepicker-popup="${quote(id)}"] [data-antgo-datepicker-panel-type] [data-antgo-datepicker-header-label="${quote(cell.key)}"]`,
      declarations: Object.entries(cell.labelStyle ?? {}).map(([property, value]) => {
        const name = property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
        validateCSSProperty(name);
        return [name, cssValue(String(value)), ""];
      }),
    }));
}
export const stylePlan = (id: string, c: DatePickerConfig) => {
  const owner = quote(id);
  const popup = `[data-antgo-datepicker-popup="${owner}"]`.repeat(8);
  return prepareSemanticStyle(
    id,
    c.semantics,
    parts,
    { ownerWeight: 8, ownedParts: true },
    undefined,
    [
      ...headerStyleRules(id, c),
      ...c.semantics.flatMap((state) => {
        const selector = `${popup}[data-antgo-semantic-state="${quote(state.key)}"]`;
        return state.styles
          .filter((style) => style.part.startsWith("popup."))
          .map((style) => ({
            selector:
              selector +
              (style.part === "popup.root"
                ? ""
                : ` [data-antgo-semantic-part="${style.part}"][data-antgo-semantic-part-owner="${owner}"]`),
            declarations: (style.order ?? Object.keys(style.properties).sort()).map(
              (name) =>
                [name, cssValue(style.properties[name] ?? ""), ""] as [string, string, string],
            ),
          }));
      }),
    ],
  );
};
export function rootClasses(
  prefix: string,
  c: DatePickerConfig,
  state: { focused: boolean; invalid: boolean },
  s: SemanticState,
  cssVar: string | undefined,
  disabled = c.disabled,
  status: string = c.status,
  variant: string = c.variant,
) {
  return [
    prefix,
    c.multiple && `${prefix}-multiple`,
    c.range && `${prefix}-range`,
    state.focused && `${prefix}-focused`,
    disabled && `${prefix}-disabled`,
    state.invalid && `${prefix}-invalid`,
    c.rtl && `${prefix}-rtl`,
    c.size === "large" && `${prefix}-large`,
    c.size === "small" && `${prefix}-small`,
    `${prefix}-${variant}`,
    status && `${prefix}-status-${status}`,
    c.hasFeedback && `${prefix}-has-feedback`,
    c.callerClass,
    c.hashClass,
    cssVar,
    `${prefix}-css-var`,
    c.rootClass,
    s.classNames.root,
  ]
    .filter(Boolean)
    .join(" ");
}
export function cellClasses(
  prefix: string,
  s: SemanticState,
  cell: Panel["rows"][number]["cells"][number],
) {
  return [
    `${prefix}-cell`,
    s.classNames["popup.item"],
    cell.disabled && `${prefix}-cell-disabled`,
    cell.hover && `${prefix}-cell-hover`,
    cell.inRange && `${prefix}-cell-in-range`,
    cell.rangeStart && `${prefix}-cell-range-start`,
    cell.rangeEnd && `${prefix}-cell-range-end`,
    cell.selected && `${prefix}-cell-selected`,
    cell.inView && `${prefix}-cell-in-view`,
    cell.today && `${prefix}-cell-today`,
  ]
    .filter(Boolean)
    .join(" ");
}
function cellDateFormat(mode: string): string {
  if (mode === "date" || mode === "week") return "YYYY-MM-DD";
  if (mode === "month" || mode === "quarter") return "YYYY-MM";
  return "YYYY";
}
export function cellFormatter(now: DateValue, locale: Locale) {
  const { fieldDateFormat } = fillLocale(locale);
  let engine: ReturnType<typeof createDateEngine> | undefined;
  return (mode: Mode, value: DateValue, title?: string) => {
    const format = cellDateFormat(mode);
    // DatePanel and WeekPanel already format each title with fieldDateFormat.
    // Custom display formats must never change the canonical cell key.
    if ((mode === "date" || mode === "week") && fieldDateFormat === format && title !== undefined)
      return `${mode}:${title}`;
    engine ??= createDateEngine({ now, locale: locale.locale });
    return `${mode}:${engine.format(value, format)}`;
  };
}
export function cellKey(arg: { value: DateValue; mode: Mode; now: DateValue; locale: string }) {
  return cellFormatter(arg.now, { locale: arg.locale })(arg.mode, arg.value);
}
export function panel(c: DatePickerConfig, state: AnyState, specification = spec(c)) {
  if (c.picker === "time")
    return {
      type: "time",
      headers: [],
      rows: [],
      header: { actions: [], views: [] },
    } as unknown as Panel;
  const p = buildPanel(panelInput(state, specification)),
    key = cellFormatter(specification.now, specification.locale);
  for (const row of p.rows)
    for (const cell of row.cells)
      Object.assign(cell, {
        contentKey: key(cell.type, cell.value, cell.title),
      });
  return p;
}
export function prepare(arg: {
  browser?: boolean;
  id: string;
  prefix: string;
  cssVar: string;
  config: DatePickerConfig;
}) {
  if (arg.config.range) return prepareRange(arg);
  const c = arg.config,
    sp = spec(c),
    state = initial({ ...sp, pickerValueControlled: true, modeControlled: true }),
    s = semantic(c, state.mode),
    ui = presentation(state, sp);
  const keys = "multiple" in ui && ui.multiple ? tagKeys(ui.tags.map((t) => t.value)) : [];
  const tags =
      "multiple" in ui && ui.multiple
        ? ui.tags.map((tag, index) => ({
            ...tag,
            contentKey: keys[index] as string,
          }))
        : [],
    layout = tagLayout(
      arg.id,
      tags,
      c.maxTagCount === undefined ? undefined : tagCount(c.maxTagCount),
      null,
      emptyOverflow(),
    );
  return {
    panel: arg.browser
      ? {
          type: state.mode,
          className: `${arg.prefix}-${state.mode}-panel`,
          rows: [],
          headers: [],
          header: { actions: [], views: [] },
        }
      : panel(c, state, sp),
    timePanel: timePanel(c, state, sp),
    text: "multiple" in ui && ui.multiple ? ui.inputValue : state.text,
    classes: rootClasses(arg.prefix, c, state, s, arg.cssVar),
    size: "inputSize" in ui ? ui.inputSize : 0,
    tags,
    tagItems: layout.items,
    tagRest: layout.restLabel,
    tagRestHidden: layout.restHidden,
    tagCSS: layout.css,
    state: s,
    clearVisible: ui.showClear,
    showNow: ui.popupShowNow,
    nowDisabled: ui.nowDisabled,
    okDisabled: ui.okDisabled,
    css: stylePlan(arg.id, c).css,
  };
}
export function probes(arg: { config: DatePickerConfig }) {
  if (arg.config.range) return rangeProbes(arg);
  const c = { ...arg.config };
  delete c.renderer;
  delete c.disabledDate;
  const sp = spec(c),
    values: { value: DateValue; mode: Mode | "week" }[] = [];
  sp.disabledDate = (value, info) => {
    values.push({ value, mode: info.type });
    return false;
  };
  const state = initial({ ...sp, pickerValueControlled: true, modeControlled: true });
  presentation(state, sp);
  if (c.picker !== "time") buildPanel(panelInput(state, sp));
  if (state.mode !== "time")
    values.push({
      value:
        c.showTime && state.mode === "date" && !state.multiple && !sp.multiple
          ? timeInput(state, sp).now
          : sp.now,
      mode: state.mode,
    });
  return values;
}

export function popupZIndex(
  c: DatePickerConfig,
  mode: string,
  disabled = c.disabled,
): number | undefined {
  const value = semantic(c, mode, disabled).styles.find((s) => s.part === "popup.root")?.properties[
    "z-index"
  ];
  if (value === undefined) return undefined;
  if (
    !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim()) ||
    !Number.isFinite(Number(value))
  )
    throw Error("datepicker: popup z-index requires a finite numeric literal");
  return Number(value);
}
