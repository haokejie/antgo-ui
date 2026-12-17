// Select's local search pipeline, shared by browser interaction and Go SSR.
// Order follows @rc-component/select 1.12.1 Select.tsx: tag fill, group-first
// filtering, search tag insertion, recursive stable sorting, then flattening.
import type { Expression } from "../../internal/browser/generated/protocol";
import { evaluateExpression, validateExpression } from "../../internal/browser/shared/expression";
import {
  fillFieldNames,
  filterOptions,
  getSeparatedContent,
  type LabeledValue,
  type Option,
  type OptionValue,
  type ResolvedFieldNames,
  sortFilteredOptions,
} from "./data";

// BaseSelect.splitByTokenSeparators: execute the complete synchronous callback,
// reject unchanged/non-array results, then cap before Select filters or dedupes.
export function splitSearchTokens(
  text: string,
  tokens: readonly string[],
  expression?: Expression,
  end?: number,
): string[] | null {
  if (!expression) return getSeparatedContent(text, tokens, end);
  validateExpression(expression, false);
  const result = evaluateExpression(expression, { value: text });
  const unchanged = Array.isArray(result) && result.length === 1 && result[0] === text;
  if (!Array.isArray(result) || !result.length || unchanged) return null;
  if (result.some((item) => typeof item !== "string"))
    throw Error("selectbox: tokenSeparators expression array items must be strings");
  return end === undefined ? result : result.slice(0, end);
}

type Tags = {
  labels: LabeledValue[];
  valueOptions: Map<OptionValue, Option | undefined>;
};

export function resolveSearchOptions(
  options: Option[],
  search: string,
  filter: boolean,
  props: string[],
  filterExpr?: Expression,
  sortExpr?: Expression,
  tags?: Tags,
  fields: ResolvedFieldNames = fillFieldNames(),
): Option[] {
  if (filterExpr) validateExpression(filterExpr, false);
  if (sortExpr) validateExpression(sortExpr, false);
  const filled = [...options];
  if (tags) {
    [...tags.labels]
      .sort((a, b) => ((a.value as string | number) < (b.value as string | number) ? -1 : 1))
      .forEach((item) => {
        if (!tags.valueOptions.has(item.value))
          filled.push({ [fields.value]: item.value, [fields.label]: item.label ?? item.value });
      });
  }
  const filterCallback = filterExpr
    ? (inputValue: string, option: Option) =>
        Boolean(evaluateExpression(filterExpr, { value: { inputValue, option } }))
    : filter;
  let filtered = filterOptions(filled, fields, search, filterCallback, props);
  if (
    tags &&
    search &&
    !filtered.some((item) =>
      props.length ? props.some((prop) => item[prop] === search) : item.value === search,
    ) &&
    !filtered.some((item) => item[fields.value] === search) &&
    !tags.valueOptions.get(search)?.disabled
  )
    filtered = [{ [fields.value]: search, [fields.label]: search }, ...filtered];
  return sortFilteredOptions(
    filtered,
    sortExpr
      ? (optionA, optionB, { searchValue }) => {
          const result = evaluateExpression(sortExpr, { value: { optionA, optionB, searchValue } });
          if (typeof result !== "number") throw Error("selectbox: filterSort must return a number");
          // Array.sort treats NaN and both signed zeroes as equality. The SSR
          // VM's native sorter distinguishes -0, so pass the specified +0 tie.
          if (result === 0 || Number.isNaN(result)) return 0;
          return result;
        }
      : undefined,
    search,
  );
}

export function searchSSR(input: {
  options: Option[];
  search: string;
  filter: boolean;
  props: string[];
  filterExpr?: Expression;
  sortExpr?: Expression;
  fields?: ResolvedFieldNames;
}): Option[] {
  return resolveSearchOptions(
    input.options,
    input.search,
    input.filter,
    input.props,
    input.filterExpr,
    input.sortExpr,
    undefined,
    input.fields,
  );
}
