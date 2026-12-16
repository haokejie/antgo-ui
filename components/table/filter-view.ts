import type { JSONValue } from "../../internal/browser/generated/protocol";
import { isRecord } from "../../internal/browser/shared/schema";
import { quote } from "../../internal/browser/shared/semantic-styles";
import { layoutStyle } from "./logic";
import type { FilterDropdownPlan, FilterNode } from "./native_gen.mjs";
import { paintNativeAttributes } from "./presentation-view";

const nodes = new WeakMap<HTMLElement, Map<string, HTMLElement>>();
const componentTypes = new Set(["Menu", "Tree", "Input", "Checkbox", "Radio", "Button", "Empty"]);
export function filterNode(value: unknown): FilterNode {
  if (!isRecord(value) || typeof value.type !== "string" || !isRecord(value.props))
    throw Error("table: invalid original filter node");
  return value as unknown as FilterNode;
}
export function filterComponents(value: unknown, type: string): FilterNode[] {
  if (Array.isArray(value)) return value.flatMap((item) => filterComponents(item, type));
  if (!isRecord(value) || typeof value.type !== "string") return [];
  const node = filterNode(value);
  return [...(node.type === type ? [node] : []), ...filterComponents(node.children, type)];
}

// A component's inert source bank belongs to the same physical declaration as
// its visible root. Keep it beside that root when the filter content is moved.
export function filterOwnedNodes(root: HTMLElement, type: string): Node[] {
  if (type === "Menu") {
    const bank = root.nextElementSibling;
    if (!(bank instanceof HTMLElement) || bank.dataset.antgoMenuBank !== root.id)
      throw Error("table: actual Menu bank is missing");
    return [root, bank];
  }
  if (type === "Tree") {
    const sources = root.nextElementSibling,
      icons = sources?.nextElementSibling;
    if (
      !(sources instanceof HTMLTemplateElement) ||
      sources.dataset.antgoTreeSources !== root.id ||
      !(icons instanceof HTMLTemplateElement) ||
      icons.dataset.antgoTreeIcons !== root.id
    )
      throw Error("table: actual Tree sources are missing");
    return [root, sources, icons];
  }
  return [root];
}

function paintElement(node: HTMLElement, value: FilterNode, owner: string, path: string): string {
  const { className, style, ...attrs } = value.props;
  paintNativeAttributes(node, attrs);
  if (className !== undefined && typeof className !== "string")
    throw Error("table: filter className must be a string");
  node.className = className ?? "";
  node.dataset.antgoTableFilterLayout = path;
  if (style === undefined) return "";
  if (!isRecord(style)) throw Error("table: filter style must be an object");
  const selector = `[data-antgo-table-filter-popup="${quote(owner)}"] [data-antgo-table-filter-layout="${quote(path)}"]`;
  return `${selector}{${layoutStyle(style)}}`;
}

export function paintFilterTrigger(trigger: HTMLElement, plan: FilterDropdownPlan): string {
  const { className, style, ...attrs } = plan.trigger.props;
  paintNativeAttributes(trigger, attrs);
  if (typeof className !== "string") throw Error("table: filter trigger className is missing");
  // Dropdown owns its open class on this same native trigger.
  const active = new Set(className.split(/\s+/).filter(Boolean));
  for (const name of [...trigger.classList])
    if (name.endsWith("-filter-trigger") || name === "active") trigger.classList.remove(name);
  for (const name of active) trigger.classList.add(name);
  if (style === undefined) return "";
  if (!isRecord(style)) throw Error("table: filter trigger style must be an object");
  return `#${CSS.escape(trigger.id)}{${layoutStyle(style)}}`;
}

export function paintFilterContent(
  root: HTMLElement,
  plan: FilterDropdownPlan,
  component: (type: string, node: FilterNode) => Node[],
  retire: (node: HTMLElement) => void,
): string {
  if (plan.content.type !== "div") throw Error("table: original filter wrapper is not a div");
  const owner = root.dataset.antgoTableFilterPopup;
  if (!owner) throw Error("table: missing filter wrapper owner");
  const styleOwner = owner;
  const styles: string[] = [];
  const { className, style, ...attrs } = plan.content.props;
  paintNativeAttributes(root, attrs);
  if (typeof className !== "string") throw Error("table: filter wrapper className is missing");
  root.className = className;
  if (style !== undefined) {
    if (!isRecord(style)) throw Error("table: filter wrapper style must be an object");
    styles.push(
      `[data-antgo-table-filter-popup="${quote(owner)}"][data-antgo-table-filter-column="${quote(root.dataset.antgoTableFilterColumn ?? "")}"]{${layoutStyle(style)}}`,
    );
  }
  // The Go factory owns custom content, including fragments and child controls.
  // Keep that source until the matching Renderer response replaces this Table.
  if (plan.custom) return styles.join("");
  let cache = nodes.get(root);
  if (!cache) {
    cache = new Map();
    nodes.set(root, cache);
  }
  const used = new Set<string>(),
    claimed = new Set<Node>(),
    reserved = new Set<Node>();
  for (const actual of root.querySelectorAll<HTMLElement>(
    '[data-antgo-component="menu"],[data-antgo-component="tree"]',
  ))
    for (const physical of filterOwnedNodes(
      actual,
      actual.dataset.antgoComponent === "menu" ? "Menu" : "Tree",
    ))
      reserved.add(physical);
  function reconcile(parent: HTMLElement, desired: Node[]): void {
    const retained = new Set(desired),
      previous = [...parent.childNodes];
    let cursor: ChildNode | null = parent.firstChild;
    for (const node of desired) {
      if (node === cursor) cursor = cursor.nextSibling;
      else parent.insertBefore(node, cursor);
    }
    for (const node of previous) {
      if (
        retained.has(node) ||
        (node instanceof HTMLTemplateElement && node.dataset.antgoTableFilterTemplate !== undefined)
      )
        continue;
      if (node instanceof HTMLElement) retire(node);
      if (node.parentNode === parent) node.remove();
    }
  }
  function children(value: JSONValue | undefined, parent: HTMLElement, path: string): Node[] {
    if (value === undefined || value === null || typeof value === "boolean") return [];
    if (Array.isArray(value))
      return value.flatMap((child, index) => children(child, parent, `${path}-${index}`));
    if (typeof value === "string" || typeof value === "number")
      return [root.ownerDocument.createTextNode(String(value))];
    const node = filterNode(value);
    if (node.type === "Fragment" || node.type === "OverrideProvider")
      return children(node.children, parent, path);
    if (componentTypes.has(node.type)) {
      const physical = component(node.type, node);
      for (const child of physical) {
        if (claimed.has(child)) throw Error("table: filter component source was adopted twice");
        claimed.add(child);
      }
      return physical;
    }
    if (node.type !== "div" && node.type !== "span")
      throw Error(`table: unsupported original filter element ${node.type}`);
    let actual = cache?.get(path);
    if (
      !actual ||
      actual.tagName.toLowerCase() !== node.type ||
      claimed.has(actual) ||
      reserved.has(actual)
    ) {
      actual = [...parent.children].find(
        (child): child is HTMLElement =>
          child instanceof HTMLElement &&
          child.tagName.toLowerCase() === node.type &&
          !child.dataset.antgoComponent &&
          !claimed.has(child) &&
          !reserved.has(child) &&
          ![...used].some((key) => cache?.get(key) === child),
      );
      actual ??= root.ownerDocument.createElement(node.type);
      cache?.set(path, actual);
    }
    used.add(path);
    styles.push(paintElement(actual, node, styleOwner, `${String(plan.key)}-${path}`));
    reconcile(actual, children(node.children, actual, `${path}-children`));
    return [actual];
  }
  reconcile(root, children(plan.content.children, root, "content"));
  for (const key of cache.keys()) if (!used.has(key)) cache.delete(key);
  return styles.join("");
}
