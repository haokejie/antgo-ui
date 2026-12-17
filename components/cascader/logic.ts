import type { CascaderConfig, JSONValue } from "../../internal/browser/generated/protocol";
import { computedValue } from "../../internal/browser/shared/computed";
import { evaluateExpression } from "../../internal/browser/shared/expression";
import { logicalValue } from "../../internal/browser/shared/sparse";
import {
  fillFieldNames,
  initial,
  type Option,
  presentation,
  readState,
  type Spec,
  type State,
  toPathKey,
  toPathOptions,
} from "./native_gen.mjs";

export type Inputs = { value?: unknown; search?: string; open?: boolean; disabled?: boolean };
export function spec(c: CascaderConfig, input: Inputs = {}): Spec {
  const search: Exclude<Spec["showSearch"], boolean | undefined> = {};
  if (c.search.matchInputWidth !== undefined) search.matchInputWidth = c.search.matchInputWidth;
  if (c.search.limit !== undefined) search.limit = c.search.limit as number | false;
  if (c.search.autoClearSearchValue !== undefined)
    search.autoClearSearchValue = c.search.autoClearSearchValue;
  const filter = c.search.filter,
    sort = c.search.sort;
  if (filter)
    search.filter = (text, path, fields) => {
      const result = evaluateExpression(filter, {
        value: { inputValue: text, path, fieldNames: fields },
      });
      if (typeof result !== "boolean") throw Error("cascader: search filter must return boolean");
      return result;
    };
  if (sort)
    search.sort = (a, b, text, fields) => {
      const result = evaluateExpression(sort, {
        value: { optionA: a, optionB: b, inputValue: text, fieldNames: fields },
      });
      if (typeof result !== "number" || !Number.isFinite(result))
        throw Error("cascader: search sort must return a finite number");
      return result;
    };
  const result: Spec = {
    id: c.baseRoot || "cascader-panel",
    panel: c.panel,
    multiple: c.multiple,
    options: c.options as Option[],
    fieldNames: c.fieldNames,
    open: input.open ?? c.open ?? c.defaultOpen ?? false,
    showSearch: c.search.enabled ? search : false,
    showCheckedStrategy: c.showCheckedStrategy,
    changeOnSelect: c.changeOnSelect,
    checkStrictly: !!c.checkStrictly,
    expandTrigger: c.expandTrigger,
    disabled: input.disabled ?? c.disabled,
    direction: c.rtl ? "rtl" : "ltr",
    prefixCls: c.prefix,
    popupPrefixCls: c.prefix,
    notFoundContent: c.notFoundContent,
    ...(c.popupMatchSelectWidth === undefined
      ? {}
      : { popupMatchSelectWidth: c.popupMatchSelectWidth as boolean | number }),
    ...(c.popupStyle === undefined ? {} : { popupStyle: c.popupStyle }),
    callbacks: {
      change: !!c.binding || !!c.onChange,
      search: !!c.searchBinding || !!c.onSearch,
      open: !!c.openBinding || !!c.onOpenChange,
      loadData: !!c.loadData,
    },
  };
  if (Object.hasOwn(input, "value")) Object.assign(result, { value: input.value });
  else if (Object.hasOwn(c, "value"))
    Object.assign(result, { value: logicalValue(c.valueCodec, c.value) });
  if (Object.hasOwn(c, "defaultValue"))
    Object.assign(result, { defaultValue: logicalValue(c.valueCodec, c.defaultValue) });
  if (Object.hasOwn(input, "search")) Object.assign(result, { searchValue: input.search });
  else if (c.searchValue !== undefined) result.searchValue = c.searchValue;
  return result;
}
export function sources(c: CascaderConfig) {
  const fields = fillFieldNames(c.fieldNames),
    out: {
      route: number[];
      key: string;
      path: ReturnType<typeof computedValue>;
      option: ReturnType<typeof computedValue>;
    }[] = [];
  const walk = (options: Option[], parent: unknown[], route: number[]) => {
    options.forEach((option, index) => {
      const path = [...parent, option[fields.value]],
        own = [...route, index];
      out.push({
        route: own,
        key: toPathKey(path),
        path: computedValue(path),
        option: computedValue(option),
      });
      const children = option[fields.children];
      if (Array.isArray(children)) walk(children, path, own);
    });
  };
  walk(c.options as Option[], [], []);
  return out;
}
export function prepare(input: { config: CascaderConfig }) {
  const s = preparedSpec(input.config),
    state =
      input.config.renderState === undefined ? initial(s) : readState(input.config.renderState, s),
    p = presentation(state, s);
  const fields = fillFieldNames(input.config.fieldNames);
  const displays = (p.baseSelect?.displayValues ?? []).map((item) => {
    const path = toPathOptions(item.valueCells, input.config.options as Option[], fields);
    return {
      key: item.value,
      path: computedValue(item.valueCells),
      labels: computedValue(path.map((entry) => entry.option?.[fields.label] ?? entry.value)),
      options: computedValue(path.map((entry) => entry.option)),
      label: computedValue(item.label),
      disabled: !!item.disabled,
    };
  });
  return {
    state,
    presentation: p,
    nodes: sources(input.config),
    displays,
    searchValue: p.baseSelect?.searchValue ?? "",
  };
}
export function snapshot(state: State): JSONValue {
  return state as unknown as JSONValue;
}

export function preparedSpec(c: CascaderConfig): Spec {
  const s = spec(c);
  if (c.renderContext === undefined) return s;
  const input = c.renderContext as Record<string, unknown>;
  if (Object.hasOwn(input, "value")) Object.assign(s, { value: input.value });
  if (typeof input.searchValue === "string") s.searchValue = input.searchValue;
  if (typeof input.open === "boolean") s.open = input.open;
  if (typeof input.disabled === "boolean") s.disabled = input.disabled;
  return s;
}

export function encode(input: { value: unknown }) {
  return computedValue(input.value);
}
