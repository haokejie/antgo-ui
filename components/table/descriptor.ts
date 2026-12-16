import { parseTableConfig } from "../../internal/browser/generated/protocol";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { preparedSpec } from "./logic";
import { initial, plan, readState, summaryLayout } from "./native_gen.mjs";
export function read(root: HTMLElement) {
  const c = parseTableConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    prefix = componentPrefix(root),
    sources = root.nextElementSibling;
  if (
    !root.id ||
    root.dataset.antgoComponent !== "table" ||
    !(sources instanceof HTMLTemplateElement) ||
    sources.dataset.antgoTableSources !== root.id
  )
    throw Error("table: invalid source identity");
  const names = new Set<string>();
  for (const source of sources.content.children) {
    if (
      !(source instanceof HTMLTemplateElement) ||
      !source.dataset.antgoTableSource ||
      names.has(source.dataset.antgoTableSource)
    )
      throw Error("table: invalid content source");
    names.add(source.dataset.antgoTableSource);
    validatePreparedContent(source.content);
  }
  for (const slot of root.querySelectorAll<HTMLElement>("[data-antgo-table-sort-icon]")) {
    if (slot.closest('[data-antgo-component="table"]') !== root) continue;
    const name = slot.dataset.antgoTableSortIcon,
      current = slot.firstElementChild;
    if (
      !name ||
      !(current instanceof HTMLElement) ||
      !current.hasAttribute("data-antgo-table-sort-order") ||
      ["", "ascend", "descend"].some((order) => !names.has(`${name}-${order}`))
    )
      throw Error("table: invalid sort icon source");
  }
  for (const cell of c.cells)
    if (!names.has(cell.source)) throw Error("table: missing Go cell source");
  for (const row of c.expanded ?? [])
    if (!names.has(row.source)) throw Error("table: missing Go expanded-row source");
  if (c.prefix !== prefix) throw Error("table: prefix differs from native root");
  const sp = preparedSpec(c);
  const state = c.renderState === undefined ? initial(sp) : readState(c.renderState, sp);
  if (c.summary) {
    const summary = summaryLayout(plan(state, sp), sp, c.summary);
    if (summary.placement !== "none")
      for (const [r, row] of summary.rows.entries())
        for (const [i, cell] of row.cells.entries()) {
          if (!cell.visible) continue;
          const rowDescriptor = c.summary.rows[r];
          const descriptor = rowDescriptor?.cells[i];
          if (!descriptor || !names.has(descriptor.source))
            throw Error("table: missing visible Go Summary.Cell source");
        }
  }
  return { c, prefix, sources };
}
