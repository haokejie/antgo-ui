import { parseListyConfig } from "../../internal/browser/generated/protocol";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { key, plan, stylePlan } from "./logic";
import { toTaggedKey } from "./native_gen.mjs";
export function read(root: HTMLElement) {
  if (!(root instanceof HTMLDivElement) || !root.id) throw Error("listy: invalid root");
  const c = parseListyConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (c.prefix !== componentPrefix(root)) throw Error("listy: prefix mismatch");
  const sources = new Map<string, HTMLTemplateElement>();
  for (const node of root.children)
    if (node instanceof HTMLTemplateElement && node.dataset.antgoListySource) {
      const name = node.dataset.antgoListySource;
      if (sources.has(name)) throw Error("listy: duplicate source");
      validatePreparedContent(node.content);
      sources.set(name, node);
    }
  const seen = new Set<string>();
  for (const item of c.items) {
    const tagged = toTaggedKey(key(item.key), "item");
    if (seen.has(tagged) || !sources.has(item.source))
      throw Error("listy: invalid item source/key");
    seen.add(tagged);
    if (c.grouped) key(item.groupKey);
  }
  const p = plan(c);
  for (const group of c.groups) {
    key(group.key);
    if (
      !sources.has(group.source) ||
      (p.options.virtual && c.sticky && !sources.has(group.stickySource ?? ""))
    )
      throw Error("listy: missing group source");
  }
  validateDOMEvents(c.events);
  stylePlan(root.id, c);
  const holder = p.options.virtual
    ? Array.from(root.children).find(
        (node) => node instanceof HTMLDivElement && node.hasAttribute("data-antgo-listy-holder"),
      )
    : root;
  if (!(holder instanceof HTMLDivElement)) throw Error("listy: missing real scroll holder");
  const inner = p.options.virtual
    ? holder.querySelector<HTMLElement>("[data-antgo-listy-inner]")
    : root;
  if (!inner) throw Error("listy: missing virtual inner");
  return { c, sources, holder, inner };
}
