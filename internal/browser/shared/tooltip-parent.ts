export type TooltipParentTitle = string | number | boolean | null | undefined;
export type TooltipParent = {
  open?: () => boolean;
  title?: () => TooltipParentTitle | HTMLTemplateElement;
  change?: (open: boolean) => void;
  prepareContent?: (content: HTMLElement, popup: HTMLElement) => void;
  paintContent?: (content: HTMLElement, popup: HTMLElement) => void;
  destroyContent?: () => void;
};
type ParentRegistration = { parent: TooltipParent };
type ObserverRegistration = { update: () => void };
type Entry = { parent?: ParentRegistration; observer?: ObserverRegistration };
const entries = new WeakMap<HTMLElement, Entry>();
function entry(source: HTMLElement): Entry {
  const current = entries.get(source);
  if (current) return current;
  const next: Entry = {};
  entries.set(source, next);
  return next;
}
function release(source: HTMLElement, current: Entry): void {
  if (entries.get(source) === current && !current.parent && !current.observer)
    entries.delete(source);
}

// 父组件保留唯一派生来源；登记只关联真实Tooltip source与当前controller。
export function registerTooltipParent(source: HTMLElement, parent: TooltipParent) {
  if (
    !(source instanceof HTMLTemplateElement) ||
    (parent.open !== undefined && typeof parent.open !== "function") ||
    (parent.title !== undefined && typeof parent.title !== "function") ||
    (parent.change !== undefined && typeof parent.change !== "function") ||
    (parent.prepareContent !== undefined && typeof parent.prepareContent !== "function") ||
    (parent.paintContent !== undefined && typeof parent.paintContent !== "function") ||
    (parent.destroyContent !== undefined && typeof parent.destroyContent !== "function") ||
    (parent.title === undefined && parent.open === undefined)
  )
    throw Error("tooltip: invalid parent capability");
  const current = entry(source);
  if (current.parent) throw Error("tooltip: duplicate parent");
  const registration = { parent };
  current.parent = registration;
  try {
    current.observer?.update();
  } catch (error) {
    if (current.parent === registration) delete current.parent;
    release(source, current);
    throw error;
  }
  return {
    sync(): void {
      if (entries.get(source) !== current || current.parent !== registration)
        throw Error("tooltip: disposed parent");
      current.observer?.update();
    },
    dispose(): void {
      if (entries.get(source) !== current || current.parent !== registration) return;
      delete current.parent;
      release(source, current);
    },
  };
}

export function observeTooltipParent(source: HTMLElement, update: () => void): () => void {
  if (!(source instanceof HTMLTemplateElement) || typeof update !== "function")
    throw Error("tooltip: invalid parent observer");
  const current = entry(source);
  if (current.observer) throw Error("tooltip: duplicate parent observer");
  const registration = { update };
  current.observer = registration;
  try {
    if (current.parent) update();
  } catch (error) {
    if (current.observer === registration) delete current.observer;
    release(source, current);
    throw error;
  }
  return () => {
    if (entries.get(source) !== current || current.observer !== registration) return;
    delete current.observer;
    release(source, current);
  };
}

export function readTooltipParent(
  source: HTMLElement,
): { open?: boolean; title?: TooltipParentTitle; source?: HTMLTemplateElement } | undefined {
  const registration = entries.get(source)?.parent;
  if (!registration) return undefined;
  const getter = registration.parent.open;
  let open: boolean | undefined;
  if (getter !== undefined) {
    open = getter.call(registration.parent);
    if (typeof open !== "boolean") throw Error("tooltip: parent open must be boolean");
  }
  if (registration.parent.title === undefined) return open === undefined ? {} : { open };
  const title = registration.parent.title();
  if (title instanceof HTMLTemplateElement) {
    return open === undefined
      ? { title: true, source: title }
      : { open, title: true, source: title };
  }
  if (
    title !== null &&
    title !== undefined &&
    !["string", "number", "boolean"].includes(typeof title)
  )
    throw Error("tooltip: parent title must be scalar");
  return open === undefined ? { title } : { open, title };
}

// 原生noTitle为!title && title!==0；React不输出布尔子节点。
export function tooltipParentHasTitle(title: TooltipParentTitle): boolean {
  return Boolean(title) || title === 0;
}
export function tooltipParentText(title: TooltipParentTitle): string {
  return tooltipParentHasTitle(title) && (typeof title === "string" || typeof title === "number")
    ? String(title)
    : "";
}

// A controlled popup proposes its source event to its parent; the bridge owns no value.
export function notifyTooltipParentChange(source: HTMLElement, open: boolean): void {
  entries.get(source)?.parent?.parent.change?.(open);
}

export function prepareTooltipParentContent(
  source: HTMLElement,
  content: HTMLElement,
  popup: HTMLElement,
): void {
  entries.get(source)?.parent?.parent.prepareContent?.(content, popup);
}
export function destroyTooltipParentContent(source: HTMLElement): void {
  entries.get(source)?.parent?.parent.destroyContent?.();
}
export function paintTooltipParentContent(
  source: HTMLElement,
  content: HTMLElement,
  popup: HTMLElement,
): void {
  entries.get(source)?.parent?.parent.paintContent?.(content, popup);
}
