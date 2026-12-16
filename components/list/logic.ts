export { prepareList } from "./native_gen.mjs";

import type { SemanticStyle } from "../../internal/browser/generated/protocol";
import type { Input } from "./native_gen.mjs";
import { prepareList } from "./native_gen.mjs";
// On the zero/zero edge, List's own slice uses a NaN current. Carry only
// the original finite source across JSON and derive that page in the pager.
export function paginationPlan(input: Input) {
  const plan = prepareList(input);
  if (input.pagination && plan.pageSize === 0 && plan.total === 0 && Number.isNaN(plan.current))
    return { ...plan, current: input.pagination.current ?? input.paginationCurrent };
  if (!Number.isFinite(plan.current)) throw Error("list: nonfinite page");
  return plan;
}
export function prepareSSR(input: Input & { style: SemanticStyle; loading: boolean }) {
  const plan = paginationPlan(input);
  return {
    ...plan,
    styles: styles(input.style, plan.colStyle, input.loading && plan.indices.length === 0),
  };
}
export function styles(
  style: SemanticStyle,
  column: Record<string, string> | null,
  placeholder = false,
): SemanticStyle[] {
  const properties: Record<string, string> = {};
  for (const [name, value] of Object.entries(column ?? {}))
    properties[name === "maxWidth" ? "max-width" : name] = value;
  const result: SemanticStyle[] = [
    { ...style, part: "root" },
    { part: "column", properties, order: Object.keys(properties) },
  ];
  if (placeholder)
    result.push({ part: "loading", properties: { "min-height": "53px" }, order: ["min-height"] });
  return result;
}
