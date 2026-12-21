import { parseDatePickerConfig } from "../../internal/browser/generated/protocol";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { validateExpression } from "../../internal/browser/shared/expression";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { validateClock } from "../../internal/dateclock/clock";
import { spec, stylePlan } from "./logic";
import { initial, initialRange } from "./native_gen.mjs";
import { validatePresets } from "./presets";
import { rangeSpec } from "./range-logic";
export function read(root: HTMLElement) {
  const c = parseDatePickerConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (c.onSelect && (c.picker !== "time" || c.multiple || c.range))
    throw Error("datepicker: onSelect requires a single TimePicker");
  validatePresets(c);
  let inputSelector = 'input[data-antgo-part="datepicker-input"]';
  if (c.range) inputSelector = 'input[data-antgo-datepicker-range-input="0"]';
  else if (c.multiple) inputSelector = "input[data-antgo-datepicker-multiple-input]";
  const input = root.querySelector<HTMLInputElement>(inputSelector),
    bank = root.nextElementSibling,
    prefix = componentPrefix(root);
  if (
    !root.id ||
    !input ||
    (!c.multiple && !c.range && root.id !== `${input.id}-root`) ||
    !(bank instanceof HTMLTemplateElement) ||
    bank.dataset.antgoDatepickerSources !== root.id
  )
    throw Error("datepicker: invalid input/source identity");
  if (c.range) {
    const inputs = [
      ...root.querySelectorAll<HTMLInputElement>("input[data-antgo-datepicker-range-input]"),
    ];
    if (
      c.multiple ||
      Object.hasOwn(c, "value") ||
      Object.hasOwn(c, "values") ||
      !Object.hasOwn(c, "rangeValues") ||
      !Array.isArray(c.rangeInputIds) ||
      c.rangeInputIds.length !== 2 ||
      inputs.length !== 2 ||
      inputs.some((input, index) => input.id !== c.rangeInputIds?.[index])
    )
      throw Error("datepicker: invalid range inputs");
  }
  const sources = new Map<string, string>();
  function inspect(tree: ParentNode) {
    validatePreparedContent(tree);
    for (const t of tree.querySelectorAll("template")) inspect(t.content);
  }
  for (const source of bank.content.children) {
    if (
      !(source instanceof HTMLTemplateElement) ||
      !source.dataset.antgoDatepickerSource ||
      sources.has(source.dataset.antgoDatepickerSource)
    )
      throw Error("datepicker: invalid finite source");
    inspect(source.content);
    sources.set(source.dataset.antgoDatepickerSource, source.innerHTML);
  }
  if (c.multiple && !sources.has("remove-icon"))
    throw Error("datepicker: missing remove icon source");
  if (!sources.has("panel") || !sources.has("clear"))
    throw Error("datepicker: missing panel/clear source");
  for (const cell of c.cells)
    if (!sources.has(cell.source)) throw Error("datepicker: missing cell source");
  for (const cell of c.timeCells ?? [])
    if (!sources.has(cell.source)) throw Error("datepicker: missing time cell source");
  for (const time of [c.time, c.showTime])
    if (time?.disabledTime)
      for (const expression of Object.values(time.disabledTime))
        if (expression) validateExpression(expression, false);
  for (const tag of c.tags ?? [])
    if (!sources.has(tag.source)) throw Error("datepicker: missing tag source");
  if (
    c.clockCursors &&
    (c.clock.domain !== "browser" ||
      c.clockCursors.length !== (c.range ? 2 : 1) ||
      (c.clockCursors.some(Boolean) && (c.pickerValueControlled || c.pickerValueBinding)))
  )
    throw Error("datepicker: invalid browser clock cursors");
  validateClock(c.clock);
  if (c.disabledDate) validateExpression(c.disabledDate, false);
  if (!c.formats.length || c.formats.some((f) => !f)) throw Error("datepicker: empty format");
  const styles = stylePlan(root.id, c);
  if (c.range) {
    const preparedSpec = rangeSpec(c);
    return {
      range: true as const,
      styles,
      c,
      prefix,
      input,
      sources,
      preparedSpec,
      preparedState: initialRange(preparedSpec),
    };
  }
  const preparedSpec = spec(c);
  return {
    range: false as const,
    styles,
    c,
    prefix,
    input,
    sources,
    preparedSpec,
    preparedState: initial(preparedSpec),
  };
}
