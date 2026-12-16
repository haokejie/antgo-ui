import type {
  Expression,
  JSONValue,
  TableColumn,
  TableConfig,
  TableRow,
} from "../../internal/browser/generated/protocol";
import type { ClientModule } from "../../internal/browser/runtime/lifecycle";
import { evaluateExpression } from "../../internal/browser/shared/expression";
import { read } from "./descriptor";
import type { Key } from "./native_gen.mjs";

export function shouldUpdateCell(expression: Expression, record: JSONValue, prevRecord: JSONValue) {
  const update = evaluateExpression(expression, { value: { record, prevRecord } });
  if (typeof update !== "boolean") throw Error("table: ShouldCellUpdate must return a boolean");
  return update;
}

// Row keys keep their original type. An extra virtual row does not share its
// physical cell with the normal row that represents the same record.
const identity = (row: JSONValue, column: string, extra: boolean) =>
  JSON.stringify([row, column, extra]);
type KeptCell = { cell: HTMLElement; record: JSONValue; text?: string };
const retained = new WeakMap<HTMLElement, Map<string, KeptCell>>();

export function retainedText(root: HTMLElement, key: Key, column: string, extra = false) {
  const cells = retained.get(root);
  if (!cells) return;
  const id = identity(key, column, extra);
  const entry = cells.get(id);
  if (entry && root.contains(entry.cell)) return entry.text;
  cells.delete(id);
}

export function cellChildren(cell: HTMLElement) {
  return [...cell.childNodes].filter(
    (node) =>
      !(
        node instanceof HTMLElement &&
        node.matches(
          "[data-antgo-table-expand],[data-antgo-table-expand-wrapper],[data-antgo-table-indent-key],[data-antgo-table-indent-row]",
        )
      ),
  );
}

function expressions(columns: TableColumn[], result = new Map<string, Expression>()) {
  for (const column of columns) {
    if (column.children) expressions(column.children, result);
    else if (column.shouldCellUpdate) result.set(column.key, column.shouldCellUpdate);
  }
  return result;
}

function records(rows: TableRow[], result = new Map<JSONValue, JSONValue>()) {
  for (const row of rows) {
    result.set(row.key, row.record);
    if (row.children) records(row.children, result);
  }
  return result;
}

function mounted(root: HTMLElement, updates: Map<string, Expression>) {
  const result = new Map<string, { cell: HTMLElement; key: JSONValue; expression: Expression }>();
  for (const cell of root.querySelectorAll<HTMLElement>("[data-antgo-table-cell]")) {
    if (cell.closest('[data-antgo-component="table"]') !== root) continue;
    const column = cell.dataset.antgoTableCell;
    const expression = column && updates.get(column);
    const row = cell.parentElement;
    if (!column || !expression || !row?.hasAttribute("data-antgo-table-row")) continue;
    const key = JSON.parse(row.dataset.antgoTableRow as string) as JSONValue;
    result.set(identity(key, column, row.hasAttribute("data-antgo-table-virtual-extra-row")), {
      cell,
      key,
      expression,
    });
  }
  return result;
}

function declarations(config: TableConfig, sources: HTMLTemplateElement) {
  const byName = new Map<string, HTMLTemplateElement>();
  for (const source of sources.content.children)
    if (source instanceof HTMLTemplateElement && source.dataset.antgoTableSource)
      byName.set(source.dataset.antgoTableSource, source);
  const result = new Map<string, HTMLTemplateElement>();
  for (const entry of config.cells) {
    const declaration = byName.get(entry.source);
    if (declaration)
      result.set(
        identity(entry.row, entry.column, entry.source.startsWith("cell-extra-")),
        declaration,
      );
  }
  return result;
}

// A replacement must keep the incoming Region's resource and identity declarations.
// Projection only reuses compatible inert content, never live controller markup.
function sameOwners(a: DocumentFragment, b: DocumentFragment) {
  const selector = "[id],[data-antgo-component],[data-antgo-region],[data-antgo-content-owner]";
  const left = [...a.querySelectorAll(selector)],
    right = [...b.querySelectorAll(selector)];
  return (
    left.length === right.length &&
    left.every((node, index) => node.isEqualNode(right[index] ?? null))
  );
}

export const project: NonNullable<ClientModule["project"]> = (
  root,
  _snapshot,
  _context,
  preserve,
  previousRoot,
) => {
  if (!preserve || !previousRoot || root === previousRoot || root.isConnected) return;
  const next = read(root);
  const updates = expressions(next.c.columns);
  if (!updates.size) return;
  const prior = read(previousRoot);
  if (prior.c.renderer?.version !== next.c.renderer?.version) return;
  const previousCells = mounted(previousRoot, updates);
  const previousRecords = records(prior.c.rows),
    currentRecords = records(next.c.rows);
  const previousSources = declarations(prior.c, prior.sources);
  const currentSources = declarations(next.c, next.sources);
  const last = retained.get(previousRoot),
    keep = new Map<string, KeptCell>();
  for (const [id, { cell, key, expression }] of mounted(root, updates)) {
    const previous = previousCells.get(id);
    const record = currentRecords.get(key);
    if (!previous || record === undefined) continue;
    const memo = last?.get(id);
    const prevRecord = memo?.cell === previous.cell ? memo.record : previousRecords.get(key);
    if (prevRecord === undefined || shouldUpdateCell(expression, record, prevRecord)) continue;
    const from = previousSources.get(id),
      to = currentSources.get(id);
    if (from && to) {
      if (!sameOwners(from.content, to.content)) continue;
      to.content.replaceChildren(from.content.cloneNode(true));
      for (const node of cellChildren(cell)) node.remove();
      cell.append(to.content.cloneNode(true));
      keep.set(id, { cell, record: prevRecord });
    } else if (!from && !to) {
      const children = cellChildren(previous.cell);
      if (children.some((node) => !(node instanceof Text))) continue;
      const text = children.map((node) => node.textContent).join("");
      for (const node of cellChildren(cell)) node.remove();
      if (text) cell.append(text);
      keep.set(id, { cell, record: prevRecord, text });
    }
  }
  retained.set(root, keep);
};
