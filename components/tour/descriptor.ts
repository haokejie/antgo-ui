import { parseTourConfig } from "../../internal/browser/generated/protocol";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { stylePlan } from "./logic";
export function sharedParts(panel: ParentNode, id: string) {
  const parts = new Map<string, HTMLElement>();
  for (const node of panel.querySelectorAll<HTMLElement>("[data-antgo-tour-shared]")) {
    const { antgoTourPart: part, antgoTourShared: first, antgoTourPartOwner: owner } = node.dataset;
    if (
      owner !== id ||
      (part !== "description" && part !== "title" && part !== "cover") ||
      !first ||
      !/^(0|[1-9]\d*)$/.test(first)
    )
      throw Error("tour: invalid shared part");
    const key = `${part}-${first}`;
    if (parts.has(key)) throw Error("tour: duplicate shared part");
    parts.set(key, node);
  }
  return parts;
}

export function read(root: HTMLElement) {
  const c = parseTourConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    prefix = componentPrefix(root);
  if (!root.id || !root.hidden) throw Error("tour: invalid declaration");
  if (!Number.isSafeInteger(c.current)) throw Error("tour: current must be an integer");
  const sources = new Map<string, string>(),
    shared = new Map<string, string>(),
    ids = new Set<string>(),
    keys = new Set<string>();
  const inspect = (tree: ParentNode) => {
    for (const id of validatePreparedContent(tree).keys()) {
      if (ids.has(id)) throw Error("tour: duplicate content ID");
      ids.add(id);
    }
    for (const t of tree.querySelectorAll("template")) inspect(t.content);
  };
  for (const child of root.children) {
    if (
      !(child instanceof HTMLTemplateElement) ||
      !child.dataset.antgoTourSource ||
      sources.has(child.dataset.antgoTourSource) ||
      child.content.children.length !== 1 ||
      !(child.content.firstElementChild instanceof HTMLDivElement)
    )
      throw Error("tour: invalid panel source");
    inspect(child.content);
    for (const [key, node] of sharedParts(child.content, root.id)) {
      const first = Number(node.dataset.antgoTourShared);
      if (child.dataset.antgoTourSource === c.steps[first]?.source) shared.set(key, node.innerHTML);
      else if (!shared.has(key) || node.childNodes.length !== 0)
        throw Error("tour: invalid shared source");
    }
    sources.set(child.dataset.antgoTourSource, child.innerHTML);
  }
  for (const s of c.steps) {
    if (!sources.has(s.source) || keys.has(s.key))
      throw Error("tour: missing/duplicate step source");
    keys.add(s.key);
    if (
      ![
        "",
        "center",
        "left",
        "right",
        "top",
        "bottom",
        "topLeft",
        "leftTop",
        "topRight",
        "rightTop",
        "bottomRight",
        "rightBottom",
        "bottomLeft",
        "leftBottom",
      ].includes(s.placement)
    )
      throw Error("tour: invalid placement");
    if (s.scroll.boolean !== undefined && Object.keys(s.scroll).length !== 1)
      throw Error("tour: invalid scroll config");
  }
  stylePlan(root.id, c);
  return { c, prefix, sources, shared };
}
