import type {
  ComputedValue,
  SemanticState,
  TypographyConfig,
} from "../../internal/browser/generated/protocol";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { evaluateExpression, validateExpression } from "../../internal/browser/shared/expression";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import {
  getNode,
  getNodesLen,
  isReactRenderable,
  isValidText,
  sliceNodes,
  toList,
  wrapperDecorations,
} from "./native_gen.mjs";

export { resolveShimmer } from "./native_gen.mjs";

export type State = {
  editing: boolean;
  expanded: boolean;
  css: boolean;
  lineClamp: boolean;
  textOverflow: boolean;
  canEllipsis: boolean;
  cut: number | null;
  nativeEllipsis: boolean;
};
export const parts = ["root", "actions", "action", "textarea"];
export function values(c: TypographyConfig): unknown[] {
  return c.nodes.map((node) => readComputed(node.value));
}
export function contentLength(c: TypographyConfig): number {
  return getNodesLen(values(c));
}
export function cutValues(c: TypographyConfig, cut: number): unknown[] {
  return sliceNodes(values(c), cut);
}
export function flags(c: TypographyConfig, state: State) {
  const enabled = !!c.ellipsis && (!state.expanded || c.ellipsis.expandable === "collapsible");
  const measure =
    enabled &&
    !!(
      c.ellipsis?.suffix !== undefined ||
      c.ellipsis?.onEllipsis ||
      c.ellipsis?.expandable !== "false" ||
      c.edit ||
      c.copy
    );
  const rows = c.ellipsis?.rows ?? 1;
  return {
    enabled,
    measure,
    rows,
    single: enabled && state.css && rows === 1,
    multiple: enabled && state.css && rows > 1,
    merged:
      enabled && (state.css ? !!c.ellipsis?.tooltip && state.nativeEllipsis : state.canEllipsis),
  };
}
export function canUseCSS(c: TypographyConfig, state: State): boolean {
  const f = flags(c, state);
  return !f.measure && (f.rows === 1 ? state.textOverflow : state.lineClamp);
}
export function ariaText(c: TypographyConfig, state: State): string | undefined {
  if (!c.ellipsis || state.css) return undefined;
  return [
    c.edit ? readComputed(c.edit.rawText) : undefined,
    readComputed(c.children),
    c.title,
    c.ellipsis ? readComputed(c.ellipsis.tooltipTitle) : undefined,
  ]
    .find(isValidText)
    ?.toString();
}
export function copiedText(c: TypographyConfig, resolved?: string): string {
  const original = readComputed(c.children);
  let text: unknown = resolved;
  if (resolved === undefined) {
    if (c.copy?.source) throw Error("typography: copy text source requires a resolved response");
    if (c.copy?.expression) text = evaluateExpression(c.copy.expression, { value: original });
    else if (c.copy) text = readComputed(c.copy.text);
  }
  if (text !== null && text !== undefined && typeof text !== "string")
    throw Error("typography: copy text must be string");
  return text || toList(original, { skipEmpty: true }).join("") || "";
}
export function decorationTags(flags: Record<string, boolean>): string[] {
  type Decoration = { tag: string; child: Decoration } | null;
  const result = wrapperDecorations<Decoration>(
    flags,
    null,
    (tag: string, _attrs: object, child: Decoration) => ({
      tag,
      child,
    }),
  );
  const tags: string[] = [];
  let current = result;
  while (current && typeof current === "object" && "tag" in current) {
    tags.push(current.tag);
    current = current.child;
  }
  return tags;
}
export function copyTitles(input: { titles: ComputedValue[]; locale: string[] }): ComputedValue[] {
  const raw = input.titles.map(readComputed);
  return [
    computedValue(getNode(raw[0], input.locale[0])),
    computedValue(getNode(raw[1], input.locale[1])),
  ];
}
export function encode(raw: unknown[]): ComputedValue[] {
  return raw.map(computedValue);
}
export function present(owner: string, c: TypographyConfig, state: State) {
  const f = flags(c, state);
  const semantic = c.semantics[0];
  if (!semantic) throw Error("typography: missing semantic state");
  const styles = semantic.styles.map((style) => ({
    ...style,
    properties: { ...style.properties },
    ...(style.order ? { order: [...style.order] } : {}),
  }));
  if (!state.editing && c.kind !== "article") {
    const root = styles.find((style) => style.part === "root");
    if (!root) throw Error("typography: missing root style");
    const shimmer = c.semantics.find((entry) => entry.key === "shimmer");
    if (shimmer) {
      const variables = shimmer.styles[0];
      if (variables?.part !== "root") throw Error("typography: missing shimmer style");
      for (const [key, value] of Object.entries(variables.properties)) {
        root.properties[key] = value;
        if (root.order && !root.order.includes(key)) root.order.push(key);
      }
    }
    root.properties["-webkit-line-clamp"] = f.multiple ? String(f.rows) : "";
    if (root.order && !root.order.includes("-webkit-line-clamp"))
      root.order.push("-webkit-line-clamp");
  }
  const states: SemanticState[] = [{ ...semantic, styles }];
  const prepared = prepareSemanticStyle(owner, states, parts, {
    ownedParts: true,
    ownerWeight: 8,
    namespace: "typography",
  });
  return { flags: f, prepared, css: prepared.css, states, aria: ariaText(c, state) };
}
export function prepareSSR(input: { owner: string; config: TypographyConfig }) {
  const c = input.config;
  if (c.copy?.expression) validateExpression(c.copy.expression, false);
  const state: State = {
    editing: c.edit?.editing ?? false,
    expanded: c.ellipsis?.expanded ?? false,
    css: !!c.ellipsis && (!c.ellipsis.expanded || c.ellipsis.expandable === "collapsible"),
    lineClamp: false,
    textOverflow: false,
    canEllipsis: false,
    cut: null,
    nativeEllipsis: false,
  };
  const result = present(input.owner, c, state);
  return {
    state,
    css: result.css,
    states: result.states,
    iconOnly: !isReactRenderable(readComputed(c.children)),
  };
}

export function encodeContent(input: {
  nodes: { undefined: boolean; value: unknown }[];
  array: boolean;
  absent: boolean;
}) {
  const nodes = input.nodes.map((node) => (node.undefined ? undefined : node.value));
  return {
    children: computedValue(input.absent ? undefined : input.array ? nodes : nodes[0]),
    nodes: nodes.map(computedValue),
  };
}
