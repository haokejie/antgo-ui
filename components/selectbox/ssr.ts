// SSR initial values use the same raw records, metadata, value cache and search
// algorithms as browser interaction. This module renders no Go content.
import type {
  Codec,
  ComputedValue,
  Expression,
  JSONValue,
  SelectFieldNames,
  SelectOptionMetadata,
} from "../../internal/browser/generated/protocol";
import { validateBaseSelectFrame } from "../../internal/browser/shared/base-select-parent";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { isRecord } from "../../internal/browser/shared/schema";
import { logicalValue } from "../../internal/browser/shared/sparse";
import { comboNoValue, comboSearch } from "../autocomplete/native_gen.mjs";
import {
  collectOptions,
  convert2LabelValues,
  createValueCache,
  type DraftValue,
  fillFieldNames,
  flattenOptions,
  type LabeledValue,
  updateValueCache,
} from "./data";
import {
  contentID,
  getOptionMeta,
  hydrateOptions,
  optionSourcePath,
  renderText,
  resolveValueContent,
} from "./metadata";
import { resolveSearchOptions } from "./search";

type Input = {
  baseSelect?: ComputedValue;
  baseDisplayRendered?: boolean;
  options: unknown;
  optionMetadata: SelectOptionMetadata[];
  fieldNames: SelectFieldNames;
  value?: JSONValue;
  valueCodec: Codec;
  multiple: boolean;
  tags: boolean;
  labelInValue: boolean;
  optionLabelProp: string;
  search: string;
  filter: boolean;
  props: string[];
  filterExpr?: Expression;
  sortExpr?: Expression;
  rootTitle?: string;
  combobox?: boolean;
};

function title(item: { title?: unknown; label?: unknown } | undefined): string | undefined {
  if (typeof item?.title === "string" || typeof item?.title === "number") return String(item.title);
  if (typeof item?.label === "string" || typeof item?.label === "number") return String(item.label);
  return undefined;
}

function validateValue(value: unknown, labelInValue: boolean): void {
  if (value === undefined) return;
  const list = Array.isArray(value) ? value : [value];
  for (const item of list) {
    let raw = item;
    // null is also a valid empty single value in labelInValue mode. Only a
    // supplied non-null value has to carry the labeled object shape.
    if (labelInValue && item !== null) {
      if (!item || typeof item !== "object" || Array.isArray(item) || !Object.hasOwn(item, "value"))
        throw Error("selectbox: LabelInValue requires objects with value");
      raw = (item as { value: unknown }).value;
    }
    if (
      raw !== undefined &&
      raw !== null &&
      typeof raw !== "string" &&
      !(typeof raw === "number" && Number.isFinite(raw) && Math.abs(raw) <= Number.MAX_SAFE_INTEGER)
    )
      throw Error("selectbox: selected value must be a safe string, number, null or undefined");
  }
}

export function prepareSSR(input: Input) {
  if (input.baseSelect !== undefined) {
    const frame = readComputed(input.baseSelect);
    validateBaseSelectFrame(frame);
    return frame.displayValues.map((item) => ({
      ...projectDisplayValue(item, item.label, input.rootTitle ?? title(item), {
        goDisplay: input.baseDisplayRendered,
      }),
      DisplayComputed: computedValue(item),
      RequiresContent: !scalarLabel(item.label),
    }));
  }
  const fields = fillFieldNames(input.fieldNames);
  const options = hydrateOptions(input.options, input.optionMetadata, fields);
  const base = collectOptions(options, fields, input.props, input.optionLabelProp);
  const logical = logicalValue(input.valueCodec, input.value);
  const value = input.multiple && logical === null ? [] : logical;
  if (input.multiple && value !== undefined && !Array.isArray(value))
    throw Error("selectbox: multiple and tags require an array value");
  validateValue(value, input.labelInValue);
  let converted = convert2LabelValues(
    resolveValueContent(value, base.valueOptions) as DraftValue | DraftValue[],
    base.valueOptions,
    fields,
    input.optionLabelProp,
  );
  if (input.combobox && comboNoValue(converted[0]?.value)) converted = [];
  const { labeledValues } = updateValueCache(converted, base.valueOptions, createValueCache());
  const selected =
    !input.multiple &&
    labeledValues.length === 1 &&
    labeledValues[0]?.value === null &&
    labeledValues[0].label == null
      ? []
      : labeledValues.map((item) => ({ ...item, label: item.label ?? item.value }));
  const filtered = resolveSearchOptions(
    options,
    input.search,
    input.filter,
    input.props,
    input.filterExpr,
    input.sortExpr,
    input.tags ? { labels: labeledValues, valueOptions: base.valueOptions } : undefined,
    fields,
  );
  const flat = flattenOptions(filtered, { fieldNames: fields });
  return selected.map((item: LabeledValue, index: number) => {
    const source = base.valueOptions.get(item.value);
    let decoration = title(item);
    let className = "";
    let styleKey = "";
    let styled = false;
    let ownVisibility = false;
    if (!input.multiple) {
      const option = flat.find((row) => row.value === item.value)?.data;
      if (option) {
        className = typeof option.className === "string" ? option.className : "";
        styleKey = getOptionMeta(option)?.styleKey ?? "";
        styled = !!option.className || !!option.style;
        ownVisibility = isRecord(option.style) && Object.hasOwn(option.style, "visibility");
        decoration = title(option) || decoration;
      }
    }
    if (!input.multiple && input.rootTitle !== undefined) decoration = input.rootTitle;
    return projectDisplayValue(item, labeledValues[index]?.label, decoration, {
      combobox: input.combobox,
      sourcePath: source ? optionSourcePath(source) : undefined,
      className,
      styleKey,
      styled,
      ownVisibility,
    });
  });
}

function projectDisplayValue(
  item: LabeledValue,
  label: unknown,
  decoration: string | undefined,
  details: {
    combobox?: boolean | undefined;
    goDisplay?: boolean | undefined;
    sourcePath?: readonly number[] | undefined;
    className?: string;
    styleKey?: string;
    styled?: boolean;
    ownVisibility?: boolean;
  } = {},
) {
  return {
    ...(details.combobox ? { InputValue: comboSearch(item.value) } : {}),
    Value: item.value,
    ValueComputed: computedValue(item.value),
    LabelComputed: computedValue(label),
    KeyComputed: computedValue(item.key),
    TitleComputed: computedValue(item.title),
    SourcePath: details.sourcePath,
    Text: details.goDisplay && !scalarLabel(item.label) ? "" : renderText(item.label),
    Title: decoration ?? "",
    TitleSet: decoration !== undefined,
    Disabled: Boolean(item.disabled),
    HasValue: item.label != null && String(item.label).trim() !== "",
    ContentID: contentID(item.label) ?? "",
    Class: details.className ?? "",
    StyleKey: details.styleKey ?? "",
    Styled: details.styled ?? false,
    OwnVisibility: details.ownVisibility ?? false,
    Truncatable: typeof item.label === "string" || typeof item.label === "number",
  };
}

function scalarLabel(label: unknown): boolean {
  return (
    label == null ||
    ["undefined", "string", "number", "boolean"].includes(typeof label) ||
    (Array.isArray(label) && label.every(scalarLabel))
  );
}
