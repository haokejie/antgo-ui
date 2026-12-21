import { parseMentionsConfig } from "../../internal/browser/generated/protocol";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { validateExpression } from "../../internal/browser/shared/expression";
import { variants } from "../../internal/browser/shared/form-variant";
import { validateCount } from "../../internal/browser/shared/input-count";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { records, stylePlan } from "./logic";
import { validateMenuSource } from "./source";
export function read(root: HTMLElement) {
  const c = parseMentionsConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    prefix = componentPrefix(root);
  if (c.count) validateCount(c.count);
  const wrapper = c.showCount
    ? root.querySelector<HTMLElement>(":scope > .rc-textarea-affix-wrapper")
    : undefined;
  const counter = wrapper?.querySelector<HTMLElement>(
    ":scope > .rc-textarea-suffix > .rc-textarea-data-count",
  );
  if (c.showCount && (!c.count || !wrapper || !counter))
    throw Error("mentions: invalid count structure");
  const input = (wrapper ?? root).querySelector(":scope > textarea");
  if (!(input instanceof HTMLTextAreaElement) || !input.id || root.id !== `${input.id}-root`)
    throw Error("mentions: invalid textarea identity");
  const source = validateMenuSource(root.nextElementSibling, root.id);
  if (!variants.some((v) => v === c.variant)) throw Error("mentions: invalid variant");
  validateDOMEvents(c.events);
  if (c.filterExpr) validateExpression(c.filterExpr, false);
  if (c.validateSearch) validateExpression(c.validateSearch, false);
  const inspect = (tree: ParentNode) => {
    validatePreparedContent(tree);
    for (const t of tree.querySelectorAll("template")) inspect(t.content);
  };
  inspect(source.content);
  records(c);
  const styles = stylePlan(root.id, c);
  return { styles, c, prefix, input, source, wrapper, counter };
}
