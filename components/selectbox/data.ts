// Pure data behavior translated from @rc-component/select 1.12.1:
// utils/valueUtil, utils/commonUtil, hooks/useFilterOptions, hooks/useOptions,
// hooks/useCache and Select's convert2LabelValues/sorter. React memoization and
// development warnings stay outside this module.
export type RawValue = string | number;
export type OptionValue = RawValue | null | undefined;
export type Option = Record<string, unknown>;
export type FieldNames = {
  label?: string;
  value?: string;
  options?: string;
  groupLabel?: string;
};
export type ResolvedFieldNames = Required<FieldNames>;
export type FlatOption<OptionType extends Option = Option> = {
  key: unknown;
  data: OptionType;
  label?: unknown;
  value?: OptionValue;
  group?: boolean;
  groupOption?: boolean;
};
// Virtual accessibility rows use option positions rather than flattened indexes.
// Derive these once per option list, never once per scroll or active change.
export function optionAccessibility(rows: readonly FlatOption[]) {
  let size = 0,
    group: FlatOption | undefined;
  const positions: number[] = [];
  const groups: (FlatOption | undefined)[] = [];
  for (const row of rows) {
    if (row.group) group = row;
    else size++;
    positions.push(size);
    groups.push(row.groupOption ? group : undefined);
  }
  return { positions, groups, size };
}
export type FilterOption<OptionType extends Option = Option> =
  | boolean
  | ((inputValue: string, option: OptionType) => boolean);
export type FilterSort<OptionType extends Option = Option> = (
  a: OptionType,
  b: OptionType,
  info: { searchValue: string },
) => number;
export type LabeledValue = {
  value: OptionValue;
  label?: unknown;
  key?: unknown;
  disabled?: unknown;
  title?: unknown;
  [name: string]: unknown;
};
export type DraftValue = OptionValue | LabeledValue;
export type ValueCache<OptionType extends Option = Option> = {
  values: Map<OptionValue, LabeledValue>;
  options: Map<OptionValue, OptionType | undefined>;
};

function toArray(value: unknown): unknown[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

export function fillFieldNames(
  fieldNames?: FieldNames | null,
  childrenAsData?: boolean,
): ResolvedFieldNames {
  const { label, value, options, groupLabel } = fieldNames || {};
  const mergedLabel = label || (childrenAsData ? "children" : "label");
  return {
    label: mergedLabel,
    value: value || "value",
    options: options || "options",
    groupLabel: groupLabel || mergedLabel,
  };
}

function getKey(data: Option, index: number): unknown {
  const { key } = data;
  let value: unknown;
  // Native keys read literal `value`, including when fieldNames remaps values.
  if ("value" in data) ({ value } = data);
  if (key !== null && key !== undefined) return key;
  if (value !== undefined) return value;
  return `rc-index-key-${index}`;
}

export function flattenOptions<OptionType extends Option>(
  options: OptionType[],
  { fieldNames, childrenAsData }: { fieldNames?: FieldNames; childrenAsData?: boolean } = {},
): FlatOption<OptionType>[] {
  const result: FlatOption<OptionType>[] = [];
  const {
    label: fieldLabel,
    value: fieldValue,
    options: fieldOptions,
    groupLabel,
  } = fillFieldNames(fieldNames, false);
  const dig = (list: OptionType[], isGroupOption: boolean) => {
    if (!Array.isArray(list)) return;
    list.forEach((data) => {
      if (isGroupOption || !(fieldOptions in data)) {
        result.push({
          key: getKey(data, result.length),
          groupOption: isGroupOption,
          data,
          label: data[fieldLabel],
          value: data[fieldValue] as OptionValue,
        });
      } else {
        let label = data[groupLabel];
        if (label === undefined && childrenAsData) label = data.label;
        result.push({ key: getKey(data, result.length), group: true, data, label });
        dig(data[fieldOptions] as OptionType[], true);
      }
    });
  };
  dig(options, false);
  return result;
}

export function injectPropsWithOption<OptionType extends Option>(option: OptionType): OptionType {
  const result = { ...option };
  if (!("props" in result))
    Object.defineProperty(result, "props", {
      get() {
        return result;
      },
    });
  return result;
}

export function getSeparatedContent(
  text: string,
  tokens?: readonly string[] | null,
  end?: number,
): string[] | null {
  if (!tokens?.length) return null;
  let matched = false;
  const separate = (str: string, [token, ...rest]: readonly string[]): string[] => {
    if (!token) return [str];
    const list = str.split(token);
    matched = matched || list.length > 1;
    return list
      .reduce<string[]>((previous, part) => {
        previous.push(...separate(part, rest));
        return previous;
      }, [])
      .filter(Boolean);
  };
  const list = separate(text, tokens);
  if (!matched) return null;
  return end !== undefined ? list.slice(0, end) : list;
}

function includes(test: unknown, search: string): boolean {
  return toArray(test).join("").toUpperCase().includes(search);
}

export function filterOptions<OptionType extends Option>(
  options: OptionType[],
  fieldNames: ResolvedFieldNames,
  searchValue?: string | null,
  filterOption?: FilterOption<OptionType>,
  optionFilterProp?: readonly string[],
): OptionType[] {
  if (!searchValue || filterOption === false) return options;
  const { options: fieldOptions, label: fieldLabel, value: fieldValue } = fieldNames;
  const filtered: OptionType[] = [];
  const customized = typeof filterOption === "function";
  const upperSearch = searchValue.toUpperCase();
  const filter =
    typeof filterOption === "function"
      ? filterOption
      : (_: string, option: OptionType) => {
          if (optionFilterProp?.length)
            return optionFilterProp.some((prop) => includes(option[prop], upperSearch));
          if (option[fieldOptions])
            return includes(option[fieldLabel !== "children" ? fieldLabel : "label"], upperSearch);
          return includes(option[fieldValue], upperSearch);
        };
  const wrap = (option: OptionType) => (customized ? injectPropsWithOption(option) : option);
  options.forEach((item) => {
    if (item[fieldOptions]) {
      if (filter(searchValue, wrap(item))) filtered.push(item);
      else {
        const children = (item[fieldOptions] as OptionType[]).filter((child) =>
          filter(searchValue, wrap(child)),
        );
        if (children.length) filtered.push({ ...item, [fieldOptions]: children });
      }
      return;
    }
    if (filter(searchValue, wrap(item))) filtered.push(item);
  });
  return filtered;
}

export function sortFilteredOptions<OptionType extends Option>(
  options: OptionType[],
  filterSort?: FilterSort<OptionType> | null,
  searchValue = "",
): OptionType[] {
  if (!filterSort) return options;
  const sorter = (input: OptionType[]): OptionType[] => {
    const sorted = [...input].sort((a, b) => filterSort(a, b, { searchValue }));
    return sorted.map((item) => {
      // Select's actual sorter recurses literal `options`, not fieldNames.options.
      if (Array.isArray(item.options)) {
        let children = item.options;
        if (children.length > 0) children = sorter(children as OptionType[]);
        return { ...item, options: children };
      }
      return item;
    });
  };
  return sorter(options);
}

export function collectOptions<OptionType extends Option>(
  options: OptionType[],
  fieldNames: ResolvedFieldNames,
  optionFilterProp: readonly string[] = [],
  optionLabelProp?: string,
): {
  options: OptionType[];
  valueOptions: Map<OptionValue, OptionType>;
  labelOptions: Map<unknown, OptionType>;
} {
  const valueOptions = new Map<OptionValue, OptionType>();
  const labelOptions = new Map<unknown, OptionType>();
  const setLabel = (option: OptionType, name: string | undefined) => {
    if (name && typeof name === "string") labelOptions.set(option[name], option);
  };
  const dig = (list: OptionType[], isChildren = false) => {
    for (let index = 0; index < list.length; index++) {
      const option = list[index] as OptionType;
      if (!option[fieldNames.options] || isChildren) {
        valueOptions.set(option[fieldNames.value] as OptionValue, option);
        setLabel(option, fieldNames.label);
        optionFilterProp.forEach((name) => {
          setLabel(option, name);
        });
        setLabel(option, optionLabelProp);
      } else dig(option[fieldNames.options] as OptionType[], true);
    }
  };
  dig(options);
  return { options, valueOptions, labelOptions };
}

export function convert2LabelValues<OptionType extends Option>(
  draftValues: DraftValue | readonly DraftValue[],
  valueOptions: ReadonlyMap<OptionValue, OptionType>,
  fieldNames: ResolvedFieldNames,
  optionLabelProp?: string,
): LabeledValue[] {
  return toArray(draftValues).map((value) => {
    let rawValue: OptionValue;
    let label: unknown;
    let disabled: unknown;
    let title: unknown;
    if (!value || typeof value !== "object") rawValue = value as OptionValue;
    else {
      label = (value as LabeledValue).label;
      rawValue = (value as LabeledValue).value;
    }
    const option = valueOptions.get(rawValue);
    if (option) {
      if (label === undefined) label = option[optionLabelProp || fieldNames.label];
      disabled = option.disabled;
      title = option.title;
    }
    return { label, value: rawValue, key: rawValue, disabled, title };
  });
}

export function createValueCache<OptionType extends Option = Option>(): ValueCache<OptionType> {
  return { values: new Map(), options: new Map() };
}

export function updateValueCache<OptionType extends Option>(
  labeledValues: LabeledValue[],
  valueOptions: ReadonlyMap<OptionValue, OptionType>,
  previous: ValueCache<OptionType>,
): { labeledValues: LabeledValue[]; cache: ValueCache<OptionType> } {
  const patched = labeledValues.map((item) => {
    if (item.label === undefined) return { ...item, label: previous.values.get(item.value)?.label };
    return item;
  });
  const cache = createValueCache<OptionType>();
  patched.forEach((item) => {
    cache.values.set(item.value, item);
    cache.options.set(item.value, valueOptions.get(item.value) || previous.options.get(item.value));
  });
  return { labeledValues: patched, cache };
}

export function getCachedOption<OptionType extends Option>(
  value: OptionValue,
  valueOptions: ReadonlyMap<OptionValue, OptionType>,
  cache: ValueCache<OptionType>,
): OptionType | undefined {
  return valueOptions.get(value) || cache.options.get(value);
}
