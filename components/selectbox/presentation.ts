import type { SemanticState } from "../../internal/browser/generated/protocol";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  quote,
  type SemanticRule,
  validateCSSProperty,
} from "../../internal/browser/shared/semantic-styles";
import { propsOf, styleState } from "../../internal/browser/shared/style-declarations";
import { cssValue } from "../../internal/browser/theme/css";
import type { Option, ResolvedFieldNames } from "./data";
import { getOptionMeta } from "./metadata";

export function declarations(
  properties: Record<string, string>,
  order = Object.keys(properties).sort(),
): string {
  return order
    .map((name) => {
      validateCSSProperty(name);
      const value = cssValue(properties[name] as string);
      return value ? `${name}:${value};` : "";
    })
    .join("");
}

export function popupStyleCSS(
  owner: string,
  semantics: SemanticState[],
  ordinary: Record<string, string>,
  popupWidth: unknown,
): string {
  const base = `[data-antgo-select-popup="${quote(owner)}"]`;
  let css = "";
  for (const state of semantics)
    for (const style of state.styles) {
      if (!["popup.root", "popup.list", "popup.listItem"].includes(style.part)) continue;
      const part = `[data-antgo-semantic-part="${style.part}"][data-antgo-semantic-part-owner="${quote(owner)}"]`;
      const selector =
        base.repeat(6) +
        `[data-antgo-select-state="${quote(state.key)}"]` +
        (style.part === "popup.root" ? "" : " ") +
        part +
        (style.part === "popup.listItem" ? ":not([data-antgo-select-option-style])" : "");
      const body = declarations(style.properties, style.order);
      if (body) css += `${selector}{${body}}`;
    }
  const properties = { ...ordinary };
  if (typeof popupWidth === "number") properties.width = `${popupWidth}px`;
  const body = declarations(properties);
  if (body) css += `${base.repeat(10)}{${body}}`;
  return css;
}

// The same finite plan is serialized by option-style.go during SSR. Ordinary
// option styles follow the semantic style spread in rc-select's OptionList;
// ten attributes keep that precedence over the nine-attribute semantic rule.
export function optionStyleCSS(
  owner: string,
  options: Option[],
  fields: ResolvedFieldNames,
  children = true,
): string {
  const selector = `[data-antgo-select-owner="${quote(owner)}"]`.repeat(9);
  let css = "";
  for (const option of options) {
    const styleKey = getOptionMeta(option)?.styleKey;
    if (
      option.style != null &&
      (!isRecord(option.style) ||
        Object.values(option.style).some((value) => typeof value !== "string"))
    )
      throw Error("selectbox: invalid option style");
    if (
      (option.style != null && (typeof styleKey !== "string" || !styleKey)) ||
      (option.style == null && styleKey !== undefined)
    )
      throw Error("selectbox: invalid option style identity");
    if (typeof styleKey === "string" && isRecord(option.style)) {
      const body = declarations(option.style as Record<string, string>);
      if (body)
        for (const part of ["value", "option"])
          css += `${selector}[data-antgo-select-${part}-style="${quote(styleKey)}"]{${body}}`;
    }
    if (children && Array.isArray(option[fields.options]))
      css += optionStyleCSS(owner, option[fields.options] as Option[], fields, false);
  }
  return css;
}

// Styled rows get the actual object-spread result, rather than independent
// cascaded declarations. An explicit empty value must remove the semantic
// property and expose the structural rule, exactly as native inline style does.
export function optionSemanticRules(
  owner: string,
  options: Option[],
  fields: ResolvedFieldNames,
  states: SemanticState[],
): SemanticRule[] {
  const rules: SemanticRule[] = [];
  const visit = (list: Option[], children: boolean) => {
    for (const option of list) {
      const key = getOptionMeta(option)?.styleKey;
      if (key !== undefined) {
        if (!isRecord(option.style)) throw Error("selectbox: invalid option style");
        const ordinary = option.style as Record<string, string>;
        declarations(ordinary);
        for (const state of states) {
          const semantic = state.styles.find((style) => style.part === "popup.listItem");
          const combined = { ...(semantic ? propsOf(semantic) : {}), ...ordinary };
          const style = styleState("selectbox option");
          style.apply(combined);
          rules.push({
            selector:
              `[data-antgo-select-popup="${quote(owner)}"]`.repeat(9) +
              `[data-antgo-select-state="${quote(state.key)}"] [data-antgo-select-option-style="${quote(key)}"]`,
            ...style.ordered(),
          });
        }
      }
      if (children && Array.isArray(option[fields.options]))
        visit(option[fields.options] as Option[], false);
    }
  };
  visit(options, true);
  return rules;
}

// @rc-component/select 1.10.1 SelectInput/Content/MultipleContent.renderItem.
// Truncation is presentation only; title and callback labels retain the source.
export function tagLabel(label: unknown, maxTagTextLength: number | undefined): unknown {
  if (
    typeof maxTagTextLength === "number" &&
    (typeof label === "string" || typeof label === "number")
  ) {
    const value = String(label);
    if (value.length > maxTagTextLength) return `${value.slice(0, maxTagTextLength)}...`;
  }
  return label;
}
