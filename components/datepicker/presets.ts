import type { DatePickerConfig, DateValue } from "../../internal/browser/generated/protocol";
import { evaluateExpression, validateExpression } from "../../internal/browser/shared/expression";
import { createDateEngine } from "../../internal/dateengine/source";
import { readDateValue } from "../../internal/datevalue/native_gen.mjs";
import { language } from "./logic";

function date(value: unknown): DateValue {
  const parsed = readDateValue(value);
  if (!["date-only", "local-datetime", "offset-datetime", "zoned-instant"].includes(parsed.kind))
    throw Error("datepicker: preset requires a valid date");
  return parsed;
}

export function validatePresets(config: DatePickerConfig): void {
  for (const preset of config.presets ?? []) {
    if (preset.values.length !== (config.range ? 2 : 1))
      throw Error("datepicker: invalid preset arity");
    for (const value of preset.values) {
      if (Object.keys(value).length !== 1) throw Error("datepicker: invalid preset value");
      if (value.date) date(value.date);
      else if (value.expression) validateExpression(value.expression, false);
      else if (!Number.isSafeInteger(value.days)) throw Error("datepicker: invalid preset offset");
    }
  }
}

export function presetValues(config: DatePickerConfig, index: number, now: DateValue): DateValue[] {
  const preset = config.presets?.[index];
  if (!preset) throw Error("datepicker: preset is missing");
  const engine = createDateEngine({ now, locale: language(config).locale });
  return preset.values.map((value) => {
    if (value.date) return date(value.date);
    if (value.expression) return date(evaluateExpression(value.expression, { value: now }));
    if (value.days === undefined) throw Error("datepicker: preset value is missing");
    return engine.add(now, "date", value.days);
  });
}

export function bindPresets(
  popup: HTMLElement,
  signal: AbortSignal,
  choose: (index: number, event: Event) => void,
  preview: (index: number | null, event: Event) => void,
): void {
  const target = (event: Event) =>
    event.target instanceof Element
      ? event.target.closest<HTMLElement>("[data-antgo-datepicker-preset]")
      : null;
  const index = (node: HTMLElement) => Number(node.dataset.antgoDatepickerPreset);
  popup.addEventListener(
    "click",
    (event) => {
      const node = target(event);
      if (node) choose(index(node), event);
    },
    { signal },
  );
  popup.addEventListener(
    "keydown",
    (event) => {
      const node = target(event);
      if (node && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        event.stopPropagation();
        choose(index(node), event);
      }
    },
    { signal },
  );
  for (const type of ["mouseover", "mouseout"] as const)
    popup.addEventListener(
      type,
      (event) => {
        const node = target(event);
        if (node && !(event.relatedTarget instanceof Node && node.contains(event.relatedTarget)))
          preview(type === "mouseover" ? index(node) : null, event);
      },
      { signal },
    );
}
