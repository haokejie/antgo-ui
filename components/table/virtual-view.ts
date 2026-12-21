import { quote } from "../../internal/browser/shared/semantic-styles";
import { sha256 } from "../../internal/browser/shared/sha256";
import { virtualStyle } from "./logic";
import type {
  ElementPlan,
  Key,
  VirtualCellPlan,
  VirtualPresentation,
  VirtualRowPlan,
} from "./native_gen.mjs";
import { paintNativeAttributes } from "./presentation-view";

type Axis = "vertical" | "horizontal";
type BarPlan = { root: ElementPlan; thumb: ElementPlan };
export type VirtualViewHooks = {
  prefix: string;
  scalar: boolean;
  reuse: boolean;
  // Undefined is a pending source; a resolved empty value uses an empty Text/Fragment.
  content: (row: VirtualRowPlan, cell: VirtualCellPlan) => Node | undefined;
  expanded: (row: VirtualRowPlan) => Node | undefined;
  wire: (node: HTMLElement, row: VirtualRowPlan, cell?: VirtualCellPlan) => void;
  retire: (node: HTMLElement) => void;
  mount: (node: HTMLElement) => void;
  contentKey?: (row: VirtualRowPlan, cell?: VirtualCellPlan) => string;
  refreshContent?: boolean;
  place?: (body: HTMLElement) => void;
  styles: (css: string, offset: string) => void;
};

const hashKey = (key: Key) =>
  sha256(new TextEncoder().encode(`${typeof key}\0${String(key)}`)).slice(0, 16);
const rowPart = (row: VirtualRowPlan) => `${row.extra ? "extra" : "row"}-${hashKey(row.key)}`;
// SSR 为预先挂载的收起行写入 display:none。展开后使用独立选择器，保留主题的显示方式。
const expandedPart = (part: string, row: VirtualRowPlan) =>
  row.expanded?.row.style.display === "none" ? `${part}-expanded` : `${part}-expanded-open`;
const identity = (row: VirtualRowPlan) => `${typeof row.key}\0${String(row.key)}\0${row.extra}`;
function direct(parent: HTMLElement, selector: string): HTMLElement | undefined {
  return [...parent.children].find(
    (node): node is HTMLElement => node instanceof HTMLElement && node.matches(selector),
  );
}
function owned(root: HTMLElement, selector: string): HTMLElement | undefined {
  return [...root.querySelectorAll<HTMLElement>(selector)].find(
    (node) => node.closest('[data-antgo-component="table"]') === root,
  );
}
function element(root: HTMLElement, node: HTMLElement, plan: ElementPlan, part: string) {
  if (plan.component !== "div") throw Error("table: unsupported virtual element");
  paintNativeAttributes(node, plan.attrs);
  if (plan.className) node.className = plan.className;
  else node.removeAttribute("class");
  node.dataset.antgoTableVirtualPart = part;
  node.dataset.antgoTableGeometryOwner = root.id;
}
function create(root: HTMLElement, plan: ElementPlan, part: string) {
  const node = root.ownerDocument.createElement("div");
  element(root, node, plan, part);
  return node;
}
function cssRule(owner: string, part: string, style: string) {
  return style
    ? `#${CSS.escape(owner)} [data-antgo-table-virtual-part="${quote(part)}"][data-antgo-table-geometry-owner="${quote(owner)}"]{${style}}`
    : "";
}
function barCSS(owner: string, axis: Axis, plan: BarPlan) {
  return (
    cssRule(owner, `bar-${axis}`, virtualStyle(plan.root.style)) +
    cssRule(owner, `bar-${axis}-thumb`, virtualStyle(plan.thumb.style))
  );
}

// The caller can install geometry before mounting newly prepared child components.
function virtualGeometryCSS(owner: string, plan: VirtualPresentation, scalar: boolean): string {
  const rules: string[] = [];
  for (const part of ["root", "holder", "filler"] as const) {
    const node = plan[part];
    if (node) rules.push(cssRule(owner, part, virtualStyle(node.style)));
  }
  // Scalar rows have neither per-record styles nor merged cells.
  // One rule per column stays valid as different records enter the window.
  for (const row of scalar ? plan.rows.slice(0, 1) : [...plan.rows, ...plan.extraRows]) {
    const part = scalar ? "row" : rowPart(row);
    rules.push(cssRule(owner, part, virtualStyle(row.row.style)));
    if (row.wrapper) rules.push(cssRule(owner, `${part}-wrapper`, virtualStyle(row.wrapper.style)));
    for (const cell of row.cells) {
      if (!cell.domPresent) continue;
      const cellPart = `${part}-cell-${cell.columnIndex}`;
      rules.push(cssRule(owner, cellPart, virtualStyle(cell.style)));
      if (cell.append?.paddingLeft)
        rules.push(
          cssRule(owner, `${cellPart}-indent`, `padding-left:${cell.append.paddingLeft};`),
        );
    }
    if (row.expanded) {
      rules.push(cssRule(owner, expandedPart(part, row), virtualStyle(row.expanded.row.style)));
      rules.push(cssRule(owner, `${part}-expanded-cell`, virtualStyle(row.expanded.cell.style)));
    }
  }
  return rules.join("");
}

export function paintVirtualScrollbar(root: HTMLElement, axis: Axis, plan: BarPlan): string {
  const body = owned(root, "[data-antgo-table-virtual-root]");
  if (!body) throw Error("table: virtual scrollbar has no Grid owner");
  let bar = direct(body, `[data-antgo-table-virtual-scrollbar="${axis}"]`);
  if (!bar) {
    bar = create(root, plan.root, `bar-${axis}`);
    body.append(bar);
  } else element(root, bar, plan.root, `bar-${axis}`);
  bar.dataset.antgoTableVirtualScrollbar = axis;
  let thumb = direct(bar, "[data-antgo-table-virtual-scrollbar-thumb]");
  if (!thumb) {
    thumb = create(root, plan.thumb, `bar-${axis}-thumb`);
    bar.append(thumb);
  } else element(root, thumb, plan.thumb, `bar-${axis}-thumb`);
  thumb.dataset.antgoTableVirtualScrollbarThumb = "";
  return barCSS(root.id, axis, plan);
}

export function paintVirtual(
  root: HTMLElement,
  plan: VirtualPresentation,
  hooks: VirtualViewHooks,
): { rows: { key: Key; element: HTMLElement }[] } {
  if (plan.bodyKind !== "virtual" || !plan.root || !plan.holder || !plan.filler || !plan.inner)
    throw Error("table: virtual View requires a complete Grid plan");
  const css = virtualGeometryCSS(root.id, plan, hooks.scalar);
  hooks.styles(css, cssRule(root.id, "inner", virtualStyle(plan.inner.style)));
  const mounts = new Set<HTMLElement>();
  const retire = (node: Node) => {
    const parent = node.parentNode;
    if (node instanceof HTMLElement) hooks.retire(node);
    if (parent && node.parentNode === parent) parent.removeChild(node);
  };
  const order = (parent: HTMLElement, nodes: readonly Node[]) => {
    const keep = new Set(nodes);
    for (const [index, node] of nodes.entries())
      if (parent.childNodes[index] !== node)
        parent.insertBefore(node, parent.childNodes[index] ?? null);
    // Move retained descendants out of a retired wrapper before disposing it.
    for (const node of [...parent.childNodes]) if (!keep.has(node)) retire(node);
  };
  let body = owned(root, "[data-antgo-table-virtual-root]");
  if (!body) {
    body = create(root, plan.root, "root");
    body.dataset.antgoTableVirtualRoot = "";
    if (hooks.place) hooks.place(body);
    else {
      const container = owned(root, "[data-antgo-table-container]");
      if (!container) throw Error("table: missing virtual body container");
      container.insertBefore(body, direct(container, "[data-antgo-table-summary-holder]") ?? null);
    }
  } else if (!hooks.reuse) element(root, body, plan.root, "root");
  const shell = (parent: HTMLElement, part: "holder" | "filler" | "inner", value: ElementPlan) => {
    let node = direct(parent, `[data-antgo-table-virtual-${part}]`);
    if (!node) {
      node = create(root, value, part);
      node.setAttribute(`data-antgo-table-virtual-${part}`, "");
      parent.prepend(node);
    } else if (!hooks.reuse) element(root, node, value, part);
    return node;
  };
  const holder = shell(body, "holder", plan.holder),
    filler = shell(holder, "filler", plan.filler),
    inner = shell(filler, "inner", plan.inner);
  if (!inner.hasAttribute("data-antgo-table-body")) inner.dataset.antgoTableBody = "";
  const previous = new Map<string, { outer: HTMLElement; row: HTMLElement }>();
  for (const outer of [...inner.children]) {
    if (!(outer instanceof HTMLElement)) throw Error("table: invalid virtual row node");
    const row = outer.hasAttribute("data-antgo-table-row")
      ? outer
      : direct(outer, "[data-antgo-table-row]");
    if (!row) throw Error("table: missing virtual row identity");
    const key: unknown = JSON.parse(row.dataset.antgoTableRow ?? "");
    if (typeof key !== "string" && (typeof key !== "number" || !Number.isFinite(key)))
      throw Error("table: invalid virtual row key");
    const token = `${typeof key}\0${String(key)}\0${row.hasAttribute("data-antgo-table-virtual-extra-row")}`;
    if (previous.has(token)) throw Error("table: duplicate virtual physical row");
    previous.set(token, { outer, row });
  }
  const contents = (
    target: HTMLElement,
    required: boolean,
    stamp: string,
    initial: boolean,
    get: () => Node | undefined,
    append: readonly HTMLElement[] = [],
  ) => {
    const before = target.dataset.antgoTableVirtualContent,
      pending = target.hasAttribute("data-antgo-table-virtual-pending");
    const contentNodes = () =>
      [...target.childNodes].filter((node) => !append.includes(node as HTMLElement));
    if (!required) {
      for (const node of contentNodes()) retire(node);
      target.dataset.antgoTableVirtualContent = stamp;
      delete target.dataset.antgoTableVirtualPending;
      return;
    }
    if (initial && !pending && !hooks.refreshContent) {
      target.dataset.antgoTableVirtualContent = stamp;
      return;
    }
    if (before === stamp && !pending && !hooks.refreshContent) return;
    const next = get();
    if (next === undefined) {
      for (const node of contentNodes()) retire(node);
      target.dataset.antgoTableVirtualPending = "";
      delete target.dataset.antgoTableVirtualContent;
      return;
    }
    const nodes = next instanceof DocumentFragment ? [...next.childNodes] : [next],
      keep = new Set<Node>([...append, ...nodes]);
    for (const node of [...target.childNodes]) if (!keep.has(node)) retire(node);
    for (const node of nodes) if (node.parentNode !== target) target.append(node);
    target.dataset.antgoTableVirtualContent = stamp;
    delete target.dataset.antgoTableVirtualPending;
    mounts.add(target);
  };
  const result: { key: Key; element: HTMLElement }[] = [],
    ordered: HTMLElement[] = [];
  for (const row of [...plan.rows, ...plan.extraRows]) {
    const part = hooks.scalar ? "row" : rowPart(row),
      key = identity(row),
      old = previous.get(key);
    if (hooks.reuse && old) previous.delete(key);
    if (hooks.reuse && old && old.row.dataset.antgoTableVirtualIndex === String(row.index)) {
      ordered.push(old.outer);
      result.push({ key: row.key, element: old.outer });
      continue;
    }
    let node = old?.row;
    const created = !node;
    if (!node) node = create(root, row.row, part);
    else element(root, node, row.row, part);
    node.dataset.antgoTableRow = JSON.stringify(row.key);
    node.dataset.antgoTableVirtualIndex = String(row.index);
    if (row.extra) node.dataset.antgoTableVirtualExtraRow = "";
    else delete node.dataset.antgoTableVirtualExtraRow;
    node.dataset.antgoSemanticPart = "body.row";
    node.dataset.antgoSemanticPartOwner = root.id;
    hooks.wire(node, row);
    const cells = new Map(
      [...node.children].flatMap((child) =>
        child instanceof HTMLElement && child.hasAttribute("data-antgo-table-cell-index")
          ? [[child.dataset.antgoTableCellIndex, child] as const]
          : [],
      ),
    );
    const children: HTMLElement[] = [];
    for (const cell of row.cells) {
      if (!cell.domPresent) continue;
      const cellPart = `${part}-cell-${cell.columnIndex}`;
      let target = cells.get(String(cell.columnIndex));
      const initial = !!target && target.dataset.antgoTableVirtualContent === undefined;
      if (!target) target = create(root, cell, cellPart);
      else element(root, target, cell, cellPart);
      target.dataset.antgoTableCell = String(cell.columnKey);
      target.dataset.antgoTableCellIndex = String(cell.columnIndex);
      target.dataset.antgoTableHoverSpan = String(cell.rowSpan);
      target.dataset.antgoSemanticPart = "body.cell";
      target.dataset.antgoSemanticPartOwner = root.id;
      const append: HTMLElement[] = [];
      const oldAppend = [...target.children].filter(
        (item): item is HTMLElement =>
          item instanceof HTMLElement &&
          (item.hasAttribute("data-antgo-table-virtual-append") ||
            item.dataset.antgoTableVirtualPart === `${cellPart}-indent` ||
            (!!cell.append && item.hasAttribute("data-antgo-table-expand"))),
      );
      if (cell.append) {
        let indent = direct(target, `[data-antgo-table-virtual-part="${cellPart}-indent"]`);
        if (!indent) indent = root.ownerDocument.createElement("span");
        indent.className = `${hooks.prefix}-row-indent indent-level-${row.indent}`;
        indent.dataset.antgoTableVirtualPart = `${cellPart}-indent`;
        indent.dataset.antgoTableGeometryOwner = root.id;
        indent.dataset.antgoTableVirtualAppend = "indent";
        append.push(indent);
        const icon = cell.append.icon;
        if (icon) {
          let button = direct(target, "[data-antgo-table-expand]");
          if (!(button instanceof HTMLButtonElement))
            button = root.ownerDocument.createElement("button");
          button.setAttribute("type", "button");
          button.className = icon.classNames.join(" ");
          button.setAttribute("aria-label", icon.ariaLabel);
          button.setAttribute("aria-expanded", String(icon.ariaExpanded));
          button.dataset.antgoTableExpand = JSON.stringify(row.key);
          button.dataset.antgoTableVirtualAppend = "icon";
          append.push(button);
        }
      }
      for (const item of oldAppend) if (!append.includes(item)) retire(item);
      for (const [index, item] of append.entries())
        if (target.childNodes[index] !== item)
          target.insertBefore(item, target.childNodes[index] ?? null);
      const stamp = `${cell.contentRequired}\0${cell.kind}\0${!!cell.append}\0${hooks.contentKey?.(row, cell) ?? ""}`;
      contents(
        target,
        cell.contentRequired,
        stamp,
        initial,
        () => hooks.content(row, cell),
        append,
      );
      hooks.wire(target, row, cell);
      children.push(target);
    }
    order(node, children);
    let outer = node;
    if (row.wrapper) {
      outer = old?.outer !== node && old ? old.outer : create(root, row.wrapper, `${part}-wrapper`);
      element(root, outer, row.wrapper, `${part}-wrapper`);
      outer.dataset.antgoTableVirtualWrapper = JSON.stringify(row.key);
      if (node.parentNode !== outer) outer.prepend(node);
      const wrapperChildren: HTMLElement[] = [node];
      if (row.expanded) {
        let expanded = direct(outer, "[data-antgo-table-expanded-row]");
        if (!expanded) expanded = create(root, row.expanded.row, expandedPart(part, row));
        else element(root, expanded, row.expanded.row, expandedPart(part, row));
        expanded.dataset.antgoTableExpandedRow = JSON.stringify(row.key);
        if (expanded.dataset.antgoTableExpandedClass)
          expanded.className = [expanded.className, expanded.dataset.antgoTableExpandedClass]
            .filter(Boolean)
            .join(" ");
        let detail = direct(expanded, `[data-antgo-table-virtual-part="${part}-expanded-cell"]`);
        const initial = !!detail && detail.dataset.antgoTableVirtualContent === undefined;
        if (!detail) detail = create(root, row.expanded.cell, `${part}-expanded-cell`);
        else element(root, detail, row.expanded.cell, `${part}-expanded-cell`);
        contents(
          detail,
          row.expanded.contentRequired,
          `${row.expanded.contentRequired}\0${hooks.contentKey?.(row) ?? ""}`,
          initial,
          () => hooks.expanded(row),
        );
        order(expanded, [detail]);
        wrapperChildren.push(expanded);
      }
      order(outer, wrapperChildren);
    }
    if (created) mounts.add(outer);
    ordered.push(outer);
    if (!row.extra) result.push({ key: row.key, element: outer });
  }
  // Remove departing scalar rows first so retained rows never leave the DOM.
  if (hooks.reuse) for (const { outer } of previous.values()) retire(outer);
  order(inner, ordered);
  for (const axis of ["vertical", "horizontal"] as const) {
    if (!plan.scrollbars[axis]) {
      const bar = direct(body, `[data-antgo-table-virtual-scrollbar="${axis}"]`);
      if (bar) retire(bar);
    }
  }
  for (const node of mounts)
    if (![...mounts].some((other) => other !== node && other.contains(node))) hooks.mount(node);
  return { rows: result };
}
