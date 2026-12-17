import type { Expression } from "../../internal/browser/generated/protocol";
import { evaluateExpression } from "../../internal/browser/shared/expression";

type SuffixState = {
  searchValue: string;
  open: boolean;
  focused: boolean;
  showSearch: boolean;
  loading: boolean;
};

export function suffixKey(
  conditions: readonly Expression[],
  provider: boolean,
  state: SuffixState,
): string {
  // Provider suffix is the default down icon, after loading and open search.
  if (provider) {
    if (state.loading) return "loading";
    if (state.open && state.showSearch) return "search";
  }
  for (const [index, condition] of conditions.entries()) {
    const match = evaluateExpression(condition, { value: state });
    if (typeof match !== "boolean")
      throw Error("selectbox: SuffixRender condition must return a boolean");
    if (match) return `suffix-case-${index}`;
  }
  return provider ? "down" : "suffix";
}

export function suffixSSR({
  conditions,
  provider,
  loading,
  showSearch,
  searchValue,
}: Omit<SuffixState, "open" | "focused"> & { conditions: Expression[]; provider: boolean }) {
  // rc-select's useOpen always defers initial opening until after hydration.
  return suffixKey(conditions, provider, {
    loading,
    showSearch,
    searchValue,
    focused: false,
    open: false,
  });
}
