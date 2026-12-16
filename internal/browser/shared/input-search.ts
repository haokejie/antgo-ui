import type { InputConfig, SemanticState } from "../generated/protocol";
import type { ComponentContext } from "../runtime/lifecycle";
import { variantState, variants } from "./form-variant";
import type { TextControl } from "./input-control";
import { semanticCSS } from "./semantic-styles";

export const searchParts = [
  "root",
  "input",
  "prefix",
  "suffix",
  "clear",
  "count",
  "button.root",
  "button.icon",
  "button.content",
];
const words = (value: string | undefined) => (value ?? "").split(/[\t\n\f\r ]+/).filter(Boolean);
export function searchCSS(owner: string, states: SemanticState[]): string {
  return semanticCSS(
    owner,
    states.map((state) => ({
      ...state,
      styles: state.styles.filter((style) => style.part === "root"),
    })),
    searchParts,
    { ownedParts: true, ownerWeight: 3, namespace: "search" },
  );
}
export function readSearch(root: HTMLElement, input: TextControl, config: InputConfig) {
  const search = config.search;
  if (!search) return undefined;
  if (!(input instanceof HTMLInputElement)) throw Error("Search: requires input");
  const container = root.parentElement;
  const button =
    container && Array.from(container.children).find((node) => node.id === search.buttonID);
  if (
    !(container instanceof HTMLElement) ||
    container.id !== search.rootID ||
    container.dataset.antgoSearch !== "true" ||
    container.dataset.antgoSearchInput !== input.id ||
    container.dataset.antgoSearchPrefix !== search.prefix ||
    container.dataset.antgoSearchWithButton !== String(search.withButton) ||
    container.dataset.antgoSearchOwner !== container.id ||
    !(button instanceof HTMLButtonElement || button instanceof HTMLAnchorElement) ||
    button.parentElement !== container ||
    button.dataset.antgoComponent !== (search.kind === "native" ? "element" : "button") ||
    button.dataset.antgoSearchControl !== search.kind ||
    button.dataset.antgoSearchControlOwner !== container.id ||
    button.dataset.antgoSearchControlInput !== input.id ||
    (search.kind === "native" && !(button instanceof HTMLButtonElement)) ||
    input.type !== "search"
  )
    throw Error("input.Search: invalid control ownership");
  const disabled = config.disabledWhen && !config.disabled ? [false, true] : [config.disabled];
  let values = ["", ...variants];
  if (config.variantSource.explicit) values = [config.variantSource.explicit];
  else if (config.variantSource.borderless) values = ["borderless"];
  const keys = disabled.flatMap((value) => values.map((variant) => `${value}:${variant}`));
  if (
    search.semantics.length !== keys.length ||
    !search.semantics.some((state) => state.key === container.dataset.antgoSearchState) ||
    search.semantics.some(
      (state, index) =>
        state.key !== keys[index] ||
        state.styles.length !== searchParts.length ||
        state.styles.some((style, i) => style.part !== searchParts[i]),
    ) ||
    !root.dataset.antgoSemanticState?.startsWith(`${container.dataset.antgoSearchState}:`)
  )
    throw Error("Search: invalid finite semantics");
  if (
    search.kind === "standard" &&
    (button.dataset.antgoSearchPart !== "button.root" ||
      button.dataset.antgoSearchPartOwner !== container.id)
  )
    throw Error("Search: invalid standard Button owner");
  return { container, button, css: searchCSS(container.id, search.semantics) };
}
export type SearchView = ReturnType<typeof readSearch>;
export function updateSearch(
  root: HTMLElement,
  config: InputConfig,
  context: ComponentContext,
  view: SearchView,
  disabled: boolean,
): string {
  const search = config.search;
  if (!search || !view) throw Error("Search: missing presentation");
  const { container, button } = view;
  const variant = variantState(
    root,
    config.variantSource,
    context.themes.graph.require(root.dataset.antgoTheme ?? "").settings,
    "inputSearch",
    context.parentOf,
  );
  const key = `${disabled}:${variant.configured ? variant.value : ""}`;
  const state = search.semantics.find((state) => state.key === key);
  if (!state) throw Error("Search: missing finite semantic selection");
  container.dataset.antgoSearchState = key;
  container.dataset.antgoSearchVariant = variant.value;
  const fixed = words(container.dataset.antgoSearchFixedClass);
  container.dataset.antgoCssVarCaller = [...fixed, ...words(state.classNames.root)].join(" ");
  for (const name of new Set(search.semantics.flatMap((state) => words(state.classNames.root))))
    context.themes.componentClass(
      container,
      name,
      fixed.includes(name) || words(state.classNames.root).includes(name),
    );
  if (search.kind === "native") return key;
  if (search.kind === "antd") {
    const fixed = new Set(words(button.dataset.antgoSearchFixedClass));
    const selected = variant.configured ? [`${search.prefix}-btn-${variant.value}`] : [];
    button.dataset.antgoCssVarCaller = [...fixed, ...selected].join(" ");
    for (const current of variants) {
      const cls = `${search.prefix}-btn-${current}`;
      context.themes.componentClass(
        button,
        cls,
        fixed.has(cls) || (variant.configured && current === variant.value),
      );
    }
    button.dispatchEvent(new Event("antgo:button-refresh"));
    return key;
  }
  button.dispatchEvent(new Event("antgo:button-refresh"));
  return key;
}
