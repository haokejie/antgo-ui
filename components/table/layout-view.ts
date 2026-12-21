import type { TableConfig } from "../../internal/browser/generated/protocol";
import { quote } from "../../internal/browser/shared/semantic-styles";
import { layoutStyle, semantics } from "./logic";
import type { ColPlan, Layout, Plan, SummaryLayout } from "./native_gen.mjs";

const join = (...items: (string | false | undefined)[]) => items.filter(Boolean).join(" ");
function order(parent: Node, nodes: readonly Node[]) {
  const desired = new Set(nodes);
  for (const node of [...parent.childNodes]) if (!desired.has(node)) parent.removeChild(node);
  for (const [index, node] of nodes.entries())
    if (parent.childNodes[index] !== node)
      parent.insertBefore(node, parent.childNodes[index] ?? null);
}
function cols(root: HTMLElement, part: "header" | "body" | "summary", plans: ColPlan[]) {
  const table = [
    ...root.querySelectorAll<HTMLTableElement>(`[data-antgo-table-${part}-table]`),
  ].find((node) => node.closest('[data-antgo-component="table"]') === root);
  if (!table) return;
  let group = table.querySelector<HTMLTableColElement>(":scope > colgroup");
  if (!plans.length) {
    group?.remove();
    return;
  }
  if (!group) {
    group = document.createElement("colgroup");
    table.prepend(group);
  }
  const nodes = plans.map((item, index) => {
    const existing = group.children[index],
      node = existing instanceof HTMLTableColElement ? existing : document.createElement("col");
    node.className = item.className ?? "";
    node.dataset.antgoTableGeometryOwner = root.id;
    node.setAttribute(`data-antgo-table-${part}-col`, String(item.index));
    return node;
  });
  order(group, nodes);
}
// Use measured columns so the same rule works in a phone viewport, a narrow
// panel and a resized desktop table. Leave room for at least one column.
export function fitFixedColumns(root: HTMLElement, plan: Plan, available: number) {
  const release = () => {
    if (!available || !plan.leafColumns.some((column) => column.fixed)) return false;
    const owner = `[data-antgo-table-geometry-owner="${quote(root.id)}"]`;
    const header = root.querySelectorAll<HTMLElement>(`[data-antgo-table-header-col]${owner}`);
    const columns = header.length
      ? header
      : root.querySelectorAll<HTMLElement>(`[data-antgo-table-body-col]${owner}`);
    let pinned = 0,
      total = 0,
      smallest = Infinity;
    for (const col of columns) {
      const index = Number(col.dataset.antgoTableHeaderCol ?? col.dataset.antgoTableBodyCol);
      const column = plan.leafColumns[index],
        width = col.offsetWidth;
      if (!column || !width) continue;
      if (column.fixed) pinned += width;
      total += width;
      smallest = Math.min(smallest, width);
    }
    return total > available && pinned > 0 && available - pinned < smallest;
  };
  root.toggleAttribute("data-antgo-table-unpinned", release());
}

export function paintNativeLayout(
  root: HTMLElement,
  c: TableConfig,
  prefix: string,
  p: Plan,
  l: Layout,
  summary?: SummaryLayout,
): string {
  const s = semantics(c),
    section = root.querySelector<HTMLElement>("[data-antgo-table-section]");
  if (!section) throw Error("table: missing layout section");
  section.className = join(
    prefix,
    c.virtual && `${prefix}-virtual`,
    c.size === "medium" && `${prefix}-medium`,
    c.size === "small" && `${prefix}-small`,
    c.bordered && `${prefix}-bordered`,
    c.rows.length === 0 && `${prefix}-empty`,
    root.dataset.antgoCssVar,
    `${prefix}-css-var`,
    c.hashClass,
    s.classNames.section,
    ...Object.entries(l.classes)
      .filter(([, yes]) => yes)
      .map(([key]) => key),
  );
  cols(root, "body", l.bodyColGroup);
  if (l.fixHeader || l.isSticky) cols(root, "header", l.headerColGroup);
  const owned = (selector: string) =>
    [...root.querySelectorAll<HTMLElement>(selector)].find(
      (node) => node.closest('[data-antgo-component="table"]') === root,
    );
  const header = owned("[data-antgo-table-header-holder]");
  // The structural container has no text content outside its owned sections.
  const container = owned("[data-antgo-table-container]");
  for (const node of container?.childNodes ?? [])
    if (node.nodeType === Node.TEXT_NODE && !node.textContent?.trim()) node.remove();
  if (header) header.className = l.headerHolderClass;
  const summaryHolder = owned("[data-antgo-table-summary-holder]");
  if (summaryHolder && summary) summaryHolder.className = summary.holderClass;
  if (summary?.placement === "bottom") cols(root, "summary", summary.colGroup);
  const scope = `#${CSS.escape(root.id)}`,
    owner = `[data-antgo-table-geometry-owner="${quote(root.id)}"]`;
  const rules: string[] = [];
  const write = (selector: string, style: string) => {
    if (style) rules.push(`${scope} ${selector}{${style}}`);
  };
  if (l.fixColumn) {
    const cell = `${scope}[data-antgo-table-unpinned] .${CSS.escape(prefix)}-cell-fix${owner}`;
    rules.push(
      `${cell}{position:relative;inset-inline:auto;z-index:auto;}${cell}::after{display:none;}`,
    );
  }
  const scroll = layoutStyle({ ...l.scrollXStyle, ...l.scrollYStyle });
  write(`[data-antgo-table-scroll-body]${owner}`, scroll);
  write(`[data-antgo-table-content]${owner}`, scroll);
  write(
    `[data-antgo-table-body-table]${owner}`,
    layoutStyle({ ...l.scrollTableStyle, tableLayout: l.tableLayout }),
  );
  write(`[data-antgo-table-header-holder]${owner}`, layoutStyle(l.headerHolderStyle));
  write(`[data-antgo-table-section]${owner}`, layoutStyle(l.sectionStyle));
  write(
    `[data-antgo-table-header-table]${owner}`,
    layoutStyle({ ...l.scrollTableStyle, minWidth: "100%", tableLayout: l.tableLayout }),
  );
  for (const item of l.bodyColGroup)
    write(
      `[data-antgo-table-body-col="${item.index}"]${owner}`,
      layoutStyle({ width: item.width, minWidth: item.minWidth }),
    );
  for (const item of l.headerColGroup)
    write(
      `[data-antgo-table-header-col="${item.index}"]${owner}`,
      layoutStyle({ width: item.width, minWidth: item.minWidth }),
    );
  for (const row of p.flatRows)
    write(
      `[data-antgo-table-indent-key="${quote(JSON.stringify(row.key))}"]`,
      layoutStyle({ paddingLeft: row.paddingLeft }),
    );
  write('[data-antgo-table-expanded-open="false"]', "display:none;");
  write(`[data-antgo-table-expanded-fixed]${owner}`, layoutStyle(l.expandedStyle));
  write(`[data-antgo-table-empty-fixed]${owner}`, layoutStyle(l.emptyStyle));
  if (summary && summary.placement !== "none") {
    const foot = [
      ...root.querySelectorAll<HTMLTableSectionElement>("[data-antgo-table-summary]"),
    ].find((node) => node.closest('[data-antgo-component="table"]') === root);
    if (!foot) throw Error("table: missing original Summary footer");
    foot.className = summary.tfootClass;
    for (const [r, line] of summary.rows.entries())
      for (const [i, item] of line.cells.entries()) {
        const position = `${r}-${i}`,
          cell = foot.querySelector<HTMLTableCellElement>(
            `[data-antgo-table-summary-position="${position}"]`,
          );
        if (!item.visible) {
          if (cell) throw Error("table: a hidden Summary.Cell has active content");
          continue;
        }
        if (!cell) throw Error("table: missing visible Summary.Cell");
        cell.className = item.className;
        cell.colSpan = item.colSpan;
        if (item.rowSpan === undefined) cell.removeAttribute("rowspan");
        else cell.rowSpan = item.rowSpan;
        write(`[data-antgo-table-summary-position="${position}"]${owner}`, layoutStyle(item.style));
      }
    if (summary.placement === "bottom") {
      write(`[data-antgo-table-summary-holder]${owner}`, layoutStyle(summary.holderStyle));
      write(`[data-antgo-table-summary-table]${owner}`, layoutStyle(summary.tableStyle));
      for (const col of summary.colGroup)
        write(
          `[data-antgo-table-summary-col="${col.index}"]${owner}`,
          layoutStyle({ width: col.width, minWidth: col.minWidth }),
        );
    }
  }
  return rules.join("");
}
