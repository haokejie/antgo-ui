import { parseFloatGroupConfig } from "../../internal/browser/generated/protocol";

type Store = { active: boolean; templates: Map<boolean, HTMLTemplateElement> };
type Delegate = {
  defer: (resume: () => void) => boolean;
  change: (swap: () => void, old: HTMLElement | null) => void;
};
const stores = new WeakMap<HTMLElement, Store>();
const delegates = new WeakMap<HTMLElement, Delegate>();
const actualIcon = (button: HTMLElement) =>
  [...button.children].find(
    (node) => node instanceof HTMLElement && node.dataset.antgoBtnIconKind === "regular",
  ) as HTMLElement | undefined;

function read(group: HTMLElement, button: HTMLElement): Store {
  const prior = stores.get(group);
  if (prior && [...prior.templates.values()].every((node) => node.parentNode === group)) {
    prior.active = group.dataset.antgoFloatIconActive === "true";
    return prior;
  }
  const config = parseFloatGroupConfig(JSON.parse(group.dataset.antgoProps ?? ""));
  const templates = new Map<boolean, HTMLTemplateElement>();
  for (const child of group.children) {
    if (!(child instanceof HTMLTemplateElement) || !child.dataset.antgoFloatIconSource) continue;
    const name = child.dataset.antgoFloatIconSource;
    if (name !== "closed" && name !== "open")
      throw Error("floatbutton: invalid trigger icon source");
    if (templates.has(name === "open")) throw Error("floatbutton: duplicate trigger icon source");
    const present = child.dataset.antgoFloatIconPresent;
    if (present !== "true" && present !== "false")
      throw Error("floatbutton: invalid trigger icon presence");
    templates.set(name === "open", child);
  }
  if (templates.size !== 1 || templates.has(config.open))
    throw Error("floatbutton: incomplete trigger icon sources");
  const initial = document.createElement("template");
  initial.dataset.antgoFloatIconSource = config.open ? "open" : "closed";
  initial.dataset.antgoFloatIconPresent = button.dataset.antgoBtnHasIcon ?? "";
  group.append(initial);
  templates.set(config.open, initial);
  const store = { active: config.open, templates };
  group.dataset.antgoFloatIconActive = String(config.open);
  stores.set(group, store);
  return store;
}

function syncButton(button: HTMLElement, live: HTMLElement | null) {
  const present = live !== null,
    prefix = button.dataset.antgoPrefix;
  if (!prefix) throw Error("floatbutton: missing Button prefix");
  let source = [...button.children].find(
    (node) =>
      node instanceof HTMLTemplateElement && node.dataset.antgoButtonIconSource === "regular",
  ) as HTMLTemplateElement | undefined;
  if (present) {
    if (!source) {
      source = document.createElement("template");
      source.dataset.antgoButtonIconSource = "regular";
      button.insertBefore(source, button.firstChild);
    }
    source.content.replaceChildren(live.cloneNode(true));
  } else source?.remove();
  button.dataset.antgoBtnHasIcon = String(present);
  const only = present && button.dataset.antgoBtnHasContent === "false";
  button.dataset.antgoBtnIconOnly = String(only);
  button.classList.toggle(`${prefix}-icon-only`, only);
  const content = [...button.children].find(
    (node) => node instanceof HTMLElement && node.dataset.antgoPart === "button-content",
  ) as HTMLElement | undefined;
  if (content && [...content.childNodes].every((node) => node.nodeType === Node.TEXT_NODE)) {
    let text = content.textContent ?? "";
    if (content.dataset.antgoBtnSpaced === "true") text = text.replace(" ", "");
    const spaced =
      !present &&
      button.dataset.antgoFloatAutoSpace === "true" &&
      /^[\u4e00-\u9fa5]{2}$/.test(text);
    content.textContent = spaced ? `${text[0]} ${text[1]}` : text;
    content.dataset.antgoBtnSpaced = String(spaced);
    button.classList.toggle(`${prefix}-two-chinese-chars`, spaced);
  }
}

export function setTriggerIcon(group: HTMLElement, button: HTMLElement, open: boolean): void {
  const delegate = delegates.get(button);
  if (delegate?.defer(() => setTriggerIcon(group, button, open))) return;
  const store = read(group, button);
  if (store.active === open) return;
  const previous = store.templates.get(store.active),
    next = store.templates.get(open);
  if (!previous || !next) throw Error("floatbutton: missing trigger icon source");
  const old = actualIcon(button) ?? null;
  const wanted = next.content.firstElementChild;
  if (next.dataset.antgoFloatIconPresent === "true" && !(wanted instanceof HTMLElement))
    throw Error("floatbutton: missing trigger icon payload");
  const replacement = wanted instanceof HTMLElement ? wanted : null;
  const swap = () => {
    let live: HTMLElement | null = null;
    if (old && replacement) {
      const bank = old.cloneNode(false) as HTMLElement;
      bank.replaceChildren(...old.childNodes);
      previous.content.replaceChildren(bank);
      old.replaceChildren(...replacement.childNodes);
      live = old;
    } else {
      if (old) previous.content.replaceChildren(old);
      if (replacement) {
        const content = [...button.children].find(
          (node) => node instanceof HTMLElement && node.dataset.antgoPart === "button-content",
        );
        if (!content) throw Error("floatbutton: missing Button content");
        button.insertBefore(replacement, content);
        live = replacement;
      }
    }
    syncButton(button, live);
    store.active = open;
    group.dataset.antgoFloatIconActive = String(open);
  };
  if (delegate) delegate.change(swap, old);
  else swap();
}

export function registerIconDelegate(button: HTMLElement, delegate: Delegate): () => void {
  if (delegates.has(button)) throw Error("floatbutton: duplicate Button controller");
  delegates.set(button, delegate);
  return () => delegates.delete(button);
}

export function forgetTriggerIcons(group: HTMLElement): void {
  stores.delete(group);
}
