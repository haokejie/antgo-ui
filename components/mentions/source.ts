import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";

function menuParts(
  content: DocumentFragment,
  owner: string,
  kind: string | undefined,
): HTMLUListElement | undefined {
  let [menu, bank] = content.children;
  if (kind !== undefined) {
    const ids = validatePreparedContent(content);
    menu = ids.get(`${owner}-menu`);
    bank = ids.get(`${owner}-menu-sources`);
    if (kind === "replace" && !menu && !bank) return;
    if (kind !== "wrap") throw Error("mentions: invalid popup content");
  }
  if (
    (kind === undefined && content.children.length !== 2) ||
    !(menu instanceof HTMLUListElement) ||
    menu.id !== `${owner}-menu` ||
    menu.dataset.antgoComponent !== "menu" ||
    !(bank instanceof HTMLElement) ||
    bank.id !== `${menu.id}-sources` ||
    bank.dataset.antgoMenuBank !== menu.id ||
    menu.nextElementSibling !== bank
  )
    throw Error("mentions: invalid menu source siblings");
  return menu;
}

export function validateMenuSource(source: Element | null, owner: string): HTMLTemplateElement {
  if (!(source instanceof HTMLTemplateElement) || source.dataset.antgoMentionsSources !== owner)
    throw Error("mentions: missing menu source");
  menuParts(source.content, owner, source.dataset.antgoMentionsTemplate);
  return source;
}

// The Menu owns both its live UL and the adjacent inert candidate bank.
export function appendMenuSource(
  source: HTMLTemplateElement,
  owner: string,
  target: HTMLElement,
): HTMLUListElement | undefined {
  validateMenuSource(source, owner);
  const template = document.createElement("template");
  template.innerHTML = source.innerHTML;
  const menu = menuParts(template.content, owner, source.dataset.antgoMentionsTemplate);
  target.append(template.content);
  return menu;
}
