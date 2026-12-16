import type { JSONValue } from "../../internal/browser/generated/protocol";
import { quote } from "../../internal/browser/shared/semantic-styles";
import { layoutStyle } from "./logic";
import type { CellPresentation, PresentedCell, PresentedRow } from "./native_gen.mjs";

const attributes = new WeakMap<HTMLElement, Set<string>>();
const booleanAttributes = new Set([
  "hidden",
  "inert",
  "disabled",
  "checked",
  "multiple",
  "readonly",
  "required",
  "autofocus",
]);
export function paintNativeAttributes(node: HTMLElement, attrs: Record<string, JSONValue>) {
  const next = new Set(Object.keys(attrs));
  for (const name of attributes.get(node) ?? []) if (!next.has(name)) node.removeAttribute(name);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === null || (value === false && booleanAttributes.has(name.toLowerCase())))
      node.removeAttribute(name);
    else if (typeof value === "string" || typeof value === "number" || typeof value === "boolean")
      node.setAttribute(
        name,
        value === true && booleanAttributes.has(name.toLowerCase()) ? "" : String(value),
      );
    else throw Error("table: native attribute requires a scalar");
  }
  attributes.set(node, next);
}

export function paintPresentedRow(
  root: HTMLElement,
  node: HTMLTableRowElement,
  row: PresentedRow,
  part: "body" | "header",
) {
  paintNativeAttributes(node, row.attrs);
  node.className = row.className;
  node.dataset.antgoTablePresent = `${part}-${row.index}`;
  node.dataset.antgoTableGeometryOwner = root.id;
}

export function paintPresentedCell(
  root: HTMLElement,
  node: HTMLTableCellElement,
  cell: PresentedCell,
  row: PresentedRow,
  part: "body" | "header",
) {
  paintNativeAttributes(node, cell.attrs);
  node.className = cell.className;
  if (cell.colSpan === 1) node.removeAttribute("colspan");
  else node.colSpan = cell.colSpan;
  if (cell.rowSpan === 1) node.removeAttribute("rowspan");
  else node.rowSpan = cell.rowSpan;
  node.dataset.antgoTablePresent = `${part}-${row.index}-cell-${cell.columnIndex}`;
  node.dataset.antgoTableGeometryOwner = root.id;
}

export function presentedCSS(root: HTMLElement, presentation: CellPresentation) {
  const selector = `#${CSS.escape(root.id)}`,
    owner = `[data-antgo-table-geometry-owner="${quote(root.id)}"]`,
    rules: string[] = [];
  for (const part of ["body", "header"] as const)
    for (const row of presentation[part]) {
      const position = `${part}-${row.index}`;
      const write = (position: string, style: Record<string, JSONValue>) => {
        const value = layoutStyle(style);
        if (value)
          rules.push(`${selector} [data-antgo-table-present="${position}"]${owner}{${value}}`);
      };
      write(position, row.style);
      for (const cell of row.cells)
        if (cell.visible) write(`${position}-cell-${cell.columnIndex}`, cell.style);
    }
  return rules.join("");
}
