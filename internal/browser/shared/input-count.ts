import { collectGraphemes } from "unicode-segmenter/grapheme";
import type { InputCount, InputCountNode } from "../generated/protocol";
import { type EvaluationBudget, evaluateExpression, validateExpression } from "./expression";

const calculate = (
  tree: import("../generated/protocol").Expression,
  value: unknown,
  budget?: EvaluationBudget,
) => evaluateExpression(tree, { value }, { graphemes: collectGraphemes }, budget);

const tags = new Set([
  "span",
  "b",
  "strong",
  "em",
  "i",
  "small",
  "s",
  "u",
  "code",
  "sub",
  "sup",
  "mark",
  "br",
]);
const attribute = (name: string) =>
  ["class", "title", "role", "dir", "lang"].includes(name) ||
  (/^(aria|data)-[a-z][a-z0-9-]*$/.test(name) && !name.startsWith("data-antgo-"));

export function validateCount(config: InputCount): void {
  if (config.strategy) validateExpression(config.strategy, false, true);
  if (config.exceedFormatter) validateExpression(config.exceedFormatter, false, true);
  let budget = 2048;
  const visit = (node: InputCountNode, depth: number) => {
    if (--budget < 0 || depth > 16) throw Error("input: count content limit");
    if (node.kind === "expression") {
      if (
        !node.expression ||
        node.tag !== undefined ||
        node.attributes !== undefined ||
        node.children !== undefined
      )
        throw Error("input: invalid count expression node");
      validateExpression(node.expression, false, true);
    } else {
      if (node.expression !== undefined) throw Error("input: invalid count content node");
      if (node.kind === "element") {
        if (!node.tag || !tags.has(node.tag) || (node.tag === "br" && (node.children?.length ?? 0)))
          throw Error("input: invalid count element");
        for (const [name, value] of Object.entries(node.attributes ?? {})) {
          if (--budget < 0) throw Error("input: count content limit");
          if (!attribute(name)) throw Error("input: invalid count attribute");
          validateExpression(value, false, true);
        }
      } else if (node.tag !== undefined || node.attributes !== undefined)
        throw Error("input: invalid count fragment");
      for (const child of node.children ?? []) visit(child, depth + 1);
    }
  };
  if (config.formatter) visit(config.formatter, 0);
}

type Content = {
  dataCount?: string;
  tag?: string;
  attributes?: Record<string, string>;
  children?: Content[];
  text?: string;
};
const escapeHTML = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char,
  );
function contentPlan(
  tree: InputCountNode,
  info: Record<string, unknown>,
  work: EvaluationBudget,
): Content {
  let budget = 100000;
  let characters = 1000000;
  const limited = (text: string): string => {
    characters -= text.length;
    if (characters < 0) throw Error("input: count output limit");
    return text;
  };
  const scalar = (value: unknown): Content => {
    if (--budget < 0) throw Error("input: count result limit");
    if (value === undefined || value === null || typeof value === "boolean") return {};
    if (Array.isArray(value)) return { children: value.map(scalar) };
    if (value === "") return { dataCount: "" };
    if (typeof value === "string" || typeof value === "number")
      return typeof value === "string"
        ? { text: limited(value), dataCount: value }
        : { text: limited(String(value)) };
    throw Error("input: count formatter must return renderable scalar/array content");
  };
  const visit = (node: InputCountNode): Content => {
    if (--budget < 0) throw Error("input: count result limit");
    if (node.expression) return scalar(calculate(node.expression, info, work));
    const children = node.children?.map(visit) ?? [];
    if (!node.tag) return { children };
    const attributes: Record<string, string> = { "data-antgo-reset": "false" };
    for (const [name, expr] of Object.entries(node.attributes ?? {})) {
      const value = calculate(expr, info, work);
      if (value === undefined || value === null) continue;
      if (!["string", "number", "boolean"].includes(typeof value))
        throw Error("input: count attribute requires scalar");
      if (typeof value === "boolean" && !/^(aria|data)-/.test(name)) continue;
      limited(name);
      attributes[name] = limited(String(value));
    }
    return { tag: node.tag, attributes, children };
  };
  return visit(tree);
}
function html(content: Content): string {
  if (content.text !== undefined) return escapeHTML(content.text);
  const body = content.children?.map(html).join("") ?? "";
  if (!content.tag) return body;
  const attrs = Object.entries(content.attributes ?? {})
    .map(([name, value]) => ` ${name}="${escapeHTML(value)}"`)
    .join("");
  return `<${content.tag}${attrs}>${content.tag === "br" ? "" : `${body}</${content.tag}>`}`;
}
export function countLength(config: InputCount, value: string, work?: EvaluationBudget): number {
  const result = config.strategy ? calculate(config.strategy, value, work) : value.length;
  if (typeof result !== "number") throw Error("input: count strategy must return number");
  return result;
}
export function countView(config: InputCount, show: boolean, value: string, maxLength?: number) {
  const work: EvaluationBudget = { remaining: 100000 };
  const max = config.max ?? maxLength;
  const count = countLength(config, value, work);
  const info = { value, count, maxLength: max };
  let content: Content = {};
  if (show) {
    if (config.formatter) content = contentPlan(config.formatter, info, work);
    else {
      const text = `${count}${max !== undefined && max > 0 ? ` / ${max}` : ""}`;
      content = { text, dataCount: text };
    }
  }
  const rendered = html(content);
  if (rendered.length > 1000000) throw Error("input: count output limit");
  return {
    outOfRange: !!max && count > max,
    content,
    html: rendered,
    dataCount: content.dataCount,
  };
}
export function countSSR(config: {
  count: InputCount;
  showCount: boolean;
  value: string;
  maxLength?: number;
}) {
  validateCount(config.count);
  const result = countView(config.count, config.showCount, config.value, config.maxLength);
  return { html: result.html, outOfRange: result.outOfRange, dataCount: result.dataCount };
}
export function exceedCount(config: InputCount, value: string, composing: boolean): string {
  if (composing || !config.exceedFormatter || !config.max) return value;
  const work: EvaluationBudget = { remaining: 100000 };
  if (!(countLength(config, value, work) > config.max)) return value;
  const result = calculate(config.exceedFormatter, { value, max: config.max }, work);
  if (typeof result !== "string") throw Error("input: exceed formatter must return string");
  return result;
}
// Keep stable inline nodes when only their text/attributes change. No innerHTML,
// business code, event attributes or inline styles enter this renderer.
export function renderCount(parent: HTMLElement, content: Content): void {
  const flatten = (node: Content): Content[] =>
    node.tag || node.text !== undefined ? [node] : (node.children ?? []).flatMap(flatten);
  const reconcile = (host: Node, children: Content[]) => {
    children.forEach((next, index) => {
      let node = host.childNodes[index];
      if (next.text !== undefined) {
        if (!(node instanceof Text)) {
          const fresh = document.createTextNode(next.text);
          if (node) host.replaceChild(fresh, node);
          else host.appendChild(fresh);
          node = fresh;
        } else if (node.data !== next.text) node.data = next.text;
      } else {
        if (!(node instanceof HTMLElement) || node.localName !== next.tag) {
          const fresh = document.createElement(next.tag ?? "span");
          if (node) host.replaceChild(fresh, node);
          else host.appendChild(fresh);
          node = fresh;
        }
        const element = node as HTMLElement;
        for (const name of element.getAttributeNames())
          if (!Object.hasOwn(next.attributes ?? {}, name)) element.removeAttribute(name);
        for (const [name, value] of Object.entries(next.attributes ?? {}))
          if (element.getAttribute(name) !== value) element.setAttribute(name, value);
        reconcile(element, (next.children ?? []).flatMap(flatten));
      }
    });
    while (host.childNodes.length > children.length) host.lastChild?.remove();
  };
  reconcile(parent, flatten(content));
}
