import type { DatePickerConfig, SemanticState } from "../../internal/browser/generated/protocol";
import type { ComponentContext } from "../../internal/browser/runtime/lifecycle";
import type { Cell, Panel } from "../../internal/pickerpanel/native_gen.mjs";
import { cellClasses } from "./logic";
export type PanelSelection = Pick<Cell, "value" | "disabled"> & { doubleClick?: false };
export type PanelRows = Map<
  string,
  { node: HTMLTableRowElement; cells: Map<string, HTMLTableCellElement> }
>;
// The mode button is removed when its view changes. Keep focus on the
// surviving panel so the resulting focusout is recognized as internal.
export function focusPanelForModeChange(view: HTMLElement) {
  if (!view.contains(view.ownerDocument.activeElement)) return;
  const panel = view
    .closest("[data-antgo-datepicker-popup]")
    ?.querySelector<HTMLElement>("[data-antgo-datepicker-panel]");
  panel?.focus({ preventScroll: true });
}

export function paintDatePanel(
  body: HTMLElement,
  plan: Panel,
  options: {
    prefix: string;
    c: DatePickerConfig;
    s: SemanticState;
    panelIndex: number;
    hasSource: (name: string) => boolean;
    rows: PanelRows;
    context: ComponentContext;
    mark: (node: HTMLElement, part: string) => void;
    source: (name: string) => DocumentFragment;
    retire: (node: HTMLElement) => void;
    order: (parent: Node, nodes: readonly Node[]) => void;
  },
) {
  const { prefix, c, s, rows, context, mark, source, retire, order } = options;
  type Row = { node: HTMLTableRowElement; cells: Map<string, HTMLTableCellElement> };
  const current = body.querySelector<HTMLElement>("[data-antgo-datepicker-date-panel]");
  if (!(current instanceof HTMLElement)) throw Error("datepicker: missing panel type");
  current.className = plan.className;
  current.dataset.antgoDatepickerPanelType = plan.type;
  const header = current.querySelector<HTMLElement>(`.${prefix}-header`);
  if (!header) throw Error("datepicker: missing panel header");
  header.className = [`${prefix}-header`, s.classNames["popup.header"]].filter(Boolean).join(" ");
  for (const a of plan.header.actions) {
    let button = header.querySelector<HTMLButtonElement>(
      `[data-antgo-datepicker-header="${a.key}"]`,
    );
    const iconSource = `header-${options.panelIndex}-${a.key}`;
    const custom = options.hasSource(iconSource);
    if (!button) {
      button = document.createElement("button");
      button.type = "button";
      button.tabIndex = -1;
      button.dataset.antgoDatepickerHeader = a.key;
      button.append(custom ? source(iconSource) : document.createElement("span"));
      const center = header.querySelector(`.${prefix}-header-view`);
      if (a.key === "prev" || a.key === "superPrev") header.insertBefore(button, center);
      else header.append(button);
      if (custom) context.mountOwned(button);
    }
    const key = a.key.replace(/[A-Z]/g, (l) => `-${l.toLowerCase()}`);
    button.className = [
      `${prefix}-header-${key}-btn`,
      a.disabled && `${prefix}-header-${key}-btn-disabled`,
    ]
      .filter(Boolean)
      .join(" ");
    button.disabled = a.disabled;
    button.dataset.antgoDatepickerHeaderHidden = String(a.hidden);
    if (a.label !== undefined) button.setAttribute("aria-label", a.label);
    else button.removeAttribute("aria-label");
    if (!custom && button.firstElementChild)
      button.firstElementChild.className = `${prefix}-${key}-icon`;
  }
  for (const node of header.querySelectorAll<HTMLElement>("[data-antgo-datepicker-header]"))
    if (!plan.header.actions.some((a) => a.key === node.dataset.antgoDatepickerHeader))
      retire(node);
  const view = header.querySelector(`.${prefix}-header-view`);
  if (!view) throw Error("datepicker: missing header view");
  const actionNode = (key: string) => {
    const node = header.querySelector<HTMLElement>(`[data-antgo-datepicker-header="${key}"]`);
    if (!node) throw Error("datepicker: missing header action");
    return node;
  };
  order(header, [
    ...plan.header.actions
      .filter((a) => a.key === "superPrev" || a.key === "prev")
      .map((a) => actionNode(a.key)),
    view,
    ...plan.header.actions
      .filter((a) => a.key === "next" || a.key === "superNext")
      .map((a) => actionNode(a.key)),
  ]);
  const viewNodes = plan.header.views.map((v, index) => {
    if (!v.mode) {
      const previous = view.childNodes[index],
        text = previous instanceof Text ? previous : document.createTextNode("");
      if (text.textContent !== v.text) text.textContent = v.text;
      return text;
    }
    const existing = [
        ...view.querySelectorAll<HTMLButtonElement>("button[data-antgo-datepicker-view]"),
      ].find((node) => node.dataset.antgoDatepickerView === v.key),
      button = existing ?? document.createElement("button");
    button.type = "button";
    button.tabIndex = -1;
    button.className = `${prefix}-${v.key}-btn`;
    button.dataset.antgoDatepickerView = v.key;
    if (v.label !== undefined) button.setAttribute("aria-label", v.label);
    else button.removeAttribute("aria-label");
    if (button.textContent !== v.text) button.textContent = v.text;
    return button;
  });
  order(view, viewNodes);
  const panelBody = current.querySelector<HTMLElement>(`.${prefix}-body`),
    table = current.querySelector<HTMLTableElement>("table"),
    tbody = table?.tBodies[0];
  if (!panelBody || !table || !tbody) throw Error("datepicker: missing table");
  panelBody.className = [`${prefix}-body`, s.classNames["popup.body"]].filter(Boolean).join(" ");
  table.className = [`${prefix}-content`, s.classNames["popup.content"]].filter(Boolean).join(" ");
  if (plan.headerCells.length) {
    const head = table.tHead ?? table.createTHead(),
      tr = document.createElement("tr");
    for (const h of plan.headerCells) {
      const th = document.createElement("th");
      if (h.labelStyle) {
        const span = document.createElement("span");
        span.dataset.antgoDatepickerHeaderLabel = h.key;
        span.textContent = h.text;
        th.append(span);
      } else th.textContent = h.text;
      tr.append(th);
    }
    head.replaceChildren(tr);
  } else table.tHead?.remove();
  const empty = !tbody.rows.length;
  const old = new Map<string, HTMLTableCellElement>();
  for (const row of rows.values()) for (const [key, node] of row.cells) old.set(key, node);
  if (!rows.size)
    for (const node of tbody.querySelectorAll<HTMLTableCellElement>(
      "td[data-antgo-datepicker-cell]",
    ))
      old.set(node.dataset.antgoDatepickerCell ?? "", node);
  const nextRows = new Map<string, Row>(),
    added: HTMLElement[] = [],
    nextCells = new Map<HTMLElement, PanelSelection>();
  for (const row of plan.rows) {
    const tr =
        rows.get(row.key)?.node ??
        [...tbody.rows].find((node) => node.dataset.antgoDatepickerRow === row.key) ??
        document.createElement("tr"),
      r: Row = { node: tr, cells: new Map() };
    tr.dataset.antgoDatepickerRow = row.key;
    tr.className = row.className ?? "";
    const ordered: Node[] = [];
    if (row.week) {
      const key = `week:${row.key}`,
        node = old.get(key) ?? document.createElement("td"),
        inner = node.firstElementChild ?? document.createElement("div");
      old.delete(key);
      node.dataset.antgoDatepickerCell = key;
      node.dataset.antgoDatepickerValue = JSON.stringify(row.week.value);
      node.className = row.week.className;
      inner.className = `${prefix}-cell-inner`;
      if (inner.textContent !== row.week.text) inner.textContent = row.week.text;
      if (!inner.parentNode) node.append(inner);
      nextCells.set(node, {
        value: row.week.value,
        disabled: row.week.disabled,
        doubleClick: false,
      });
      r.cells.set(key, node);
      ordered.push(node);
    }
    for (const cell of row.cells) {
      const key = (cell as Cell & { contentKey: string }).contentKey,
        node = old.get(key) ?? document.createElement("td"),
        fresh = !old.has(key);
      old.delete(key);
      node.dataset.antgoDatepickerCell = key;
      node.dataset.antgoDatepickerValue = JSON.stringify(cell.value);
      node.className = cellClasses(prefix, s, cell);
      mark(node, "popup.item");
      if (cell.title === undefined) node.removeAttribute("title");
      else node.title = cell.title;
      if (fresh) {
        const record = c.cells.find((v) => v.key === key && v.mode === cell.type);
        if (record) node.append(source(record.source));
        else {
          const inner = document.createElement("div");
          inner.className = `${prefix}-cell-inner`;
          inner.textContent = cell.text;
          node.append(inner);
        }
        if (record) added.push(node);
      } else if (
        !c.cells.some((v) => v.key === key && v.mode === cell.type) &&
        node.firstElementChild &&
        node.firstElementChild.textContent !== cell.text
      )
        node.firstElementChild.textContent = cell.text;
      nextCells.set(node, cell);
      r.cells.set(key, node);
      ordered.push(node);
    }
    order(tr, ordered);
    nextRows.set(row.key, r);
  }
  order(
    tbody,
    [...nextRows.values()].map((r) => r.node),
  );
  for (const node of old.values()) {
    if (c.cells.length) retire(node);
    else node.remove();
  }

  // All cells of a new body can be committed in a single subtree transaction.
  if (empty && added.length > 1) context.mountOwned(tbody);
  else for (const node of added) context.mountOwned(node);

  return { rows: nextRows, cells: nextCells };
}
