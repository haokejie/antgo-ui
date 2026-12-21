import type { MentionsConfig, SemanticState } from "../../internal/browser/generated/protocol";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { evaluateExpression } from "../../internal/browser/shared/expression";
import {
  prepareSemanticStyle,
  quote,
  type SemanticOverrides,
} from "../../internal/browser/shared/semantic-styles";
import { cssValue } from "../../internal/browser/theme/css";
import {
  type Filter,
  getMentions,
  getOptions,
  type MentionOption,
  type State,
} from "./native_gen.mjs";
export const parts = ["root", "textarea", "popup", "suffix"];
export function initial(): State {
  return {
    measuring: false,
    measureText: "",
    measurePrefix: "",
    measureLocation: 0,
    activeIndex: 0,
  };
}
export function records(c: MentionsConfig): MentionOption[] {
  return c.options.map((option) => {
    const raw = readComputed(option.record);
    if (raw === null || typeof raw !== "object" || Array.isArray(raw))
      throw Error("mentions: option record required");
    const record = raw as MentionOption;
    if (record.value !== undefined && typeof record.value !== "string")
      throw Error("mentions: option value must be string");
    if (record.key !== undefined && typeof record.key !== "string")
      throw Error("mentions: option key must be string");
    if (record.disabled !== undefined && typeof record.disabled !== "boolean")
      throw Error("mentions: option disabled must be boolean");
    return record;
  });
}
export function filter(c: MentionsConfig, prefix: string): Filter | undefined {
  if (!c.filter) return false;
  if (!c.filterExpr) return undefined;
  const expression = c.filterExpr;
  return (input, option) => {
    const result = evaluateExpression(expression, { value: { input, option, prefix } });
    if (typeof result !== "boolean") throw Error("mentions: filter expression must return boolean");
    return result;
  };
}
export function validator(c: MentionsConfig) {
  const expression = c.validateSearch;
  if (!expression) return undefined;
  return (text: string, split: string) => {
    const result = evaluateExpression(expression, { value: { text, split } });
    if (typeof result !== "boolean")
      throw Error("mentions: validateSearch expression must return boolean");
    return result;
  };
}
export function options(c: MentionsConfig, state: State, uniqueKey: string) {
  if (c.loading)
    return getOptions([{ value: "ANTD_SEARCHING", disabled: true }], uniqueKey, "", false);
  return getOptions(records(c), uniqueKey, state.measureText, filter(c, state.measurePrefix));
}
export function semantics(
  c: MentionsConfig,
  disabled: boolean,
  variant = c.variant,
): SemanticState {
  const state = c.semantics.find((s) => s.key === `${disabled}:${variant}`);
  if (!state) throw Error("mentions: missing semantic state");
  return state;
}
export const stylePlan = (id: string, c: MentionsConfig, overrides?: SemanticOverrides) =>
  prepareSemanticStyle(
    id,
    c.semantics,
    parts,
    { ownerWeight: 8, ownedParts: true },
    overrides,
    c.semantics.map((state) => {
      const style = state.styles.find((s) => s.part === "popup");
      return {
        selector:
          `[data-antgo-mentions-popup="${quote(id)}"]`.repeat(8) +
          `[data-antgo-mentions-popup-state="${quote(state.key)}"]`,
        declarations: (style?.order ?? Object.keys(style?.properties ?? {}).sort()).map(
          (name) => [name, cssValue(style?.properties[name] ?? ""), ""] as [string, string, string],
        ),
      };
    }),
  );
export function rootClasses(
  prefix: string,
  c: MentionsConfig,
  state: SemanticState,
  disabled: boolean,
  focused: boolean,
  variant = c.variant,
  status = c.status,
  affix = c.allowClear,
  cssVar = "",
) {
  return [
    affix ? `${prefix}-affix-wrapper` : prefix,
    disabled && `${prefix}-disabled`,
    affix && disabled && `${prefix}-affix-wrapper-disabled`,
    !affix && focused && `${prefix}-focused`,
    !affix && c.rtl && `${prefix}-rtl`,
    c.hashClass,
    `${prefix}-${variant}`,
    status && `${prefix}-status-${status}`,
    affix && prefix,
    c.callerClass,
    c.rootClass,
    cssVar,
    `${prefix}-css-var`,
    state.classNames.root,
    c.size === "small" && `${prefix}-sm`,
    c.size === "large" && `${prefix}-lg`,
    affix && `${prefix}-has-suffix`,
  ]
    .filter(Boolean)
    .join(" ");
}
export function prepare(input: {
  id: string;
  prefix: string;
  config: MentionsConfig;
  affix: boolean;
  cssVar: string;
}) {
  const state = semantics(input.config, input.config.disabled);
  records(input.config);
  return {
    css: stylePlan(input.id, input.config).css,
    classes: rootClasses(
      input.prefix,
      input.config,
      state,
      input.config.disabled,
      false,
      input.config.variant,
      input.config.status,
      input.affix,
      input.cssVar,
    ),
    state,
  };
}
export function parseMentions(input: {
  text: string;
  config: { prefix?: string | string[]; split?: string };
}) {
  return getMentions(input.text, input.config);
}

export function encodeOptions(options: unknown[]) {
  return options.map((option) => computedValue(option));
}

export function optionKeys(input: { options: MentionsConfig["options"]; id: string }) {
  const keys = getOptions(
    records({ options: input.options } as MentionsConfig),
    input.id,
    "",
    false,
  ).map((o) => o.key);
  if (new Set(keys).size !== keys.length) throw Error("mentions: duplicate option key");
  return keys;
}

export function loadingKey(id: string) {
  return getOptions([{ value: "ANTD_SEARCHING", disabled: true }], id, "", false)[0]?.key;
}
