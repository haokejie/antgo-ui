import { parseCalendarConfig } from "../../internal/browser/generated/protocol";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { validateExpression } from "../../internal/browser/shared/expression";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { validateClock } from "../../internal/dateclock/clock";
import { input, stylePlan } from "./logic";
import { header } from "./native_gen.mjs";
export function read(root: HTMLElement) {
  const c = parseCalendarConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    prefix = componentPrefix(root),
    bank = root.nextElementSibling;
  if (
    !root.id ||
    !(bank instanceof HTMLTemplateElement) ||
    bank.dataset.antgoCalendarSources !== root.id
  )
    throw Error("calendar: missing source bank");
  const sources = new Map<string, string>();
  const inspect = (tree: ParentNode) => {
    validatePreparedContent(tree);
    for (const t of tree.querySelectorAll("template")) inspect(t.content);
  };
  for (const source of bank.content.children) {
    if (
      !(source instanceof HTMLTemplateElement) ||
      !source.dataset.antgoCalendarSource ||
      sources.has(source.dataset.antgoCalendarSource)
    )
      throw Error("calendar: invalid source");
    inspect(source.content);
    sources.set(source.dataset.antgoCalendarSource, source.innerHTML);
  }
  for (const cell of c.cells)
    if (!sources.has(cell.source) || (cell.mode !== "month" && cell.mode !== "year"))
      throw Error("calendar: invalid cell source");
  if (c.clockValue && (c.clock.domain !== "browser" || c.controlled || c.binding))
    throw Error("calendar: invalid clock default");
  validateClock(c.clock);
  if (c.disabledDate) validateExpression(c.disabledDate, false);
  header(input(c));
  const styles = stylePlan(root.id, c);
  return { styles, c, prefix, sources };
}
