import { parsePaginationConfig } from "../generated/protocol";
export type PaginationParent = {
  current: () => number | undefined;
  pageSize: () => number | undefined;
  total?: () => number | undefined;
  change: (current: number, pageSize: number, recommendPage?: number) => void;
  showSizeChange: (current: number, pageSize: number) => void;
};
type ParentRegistration = { parent: PaginationParent };
type ObserverRegistration = { update: () => void; resize: ((value: number) => void) | undefined };
type Entry = { sourceID: string; parent?: ParentRegistration; observer?: ObserverRegistration };
const entries = new WeakMap<HTMLElement, Entry>();

function validateSource(source: HTMLElement): void {
  if (
    !(source instanceof HTMLTemplateElement) ||
    !source.id ||
    source.dataset.antgoComponent !== "pagination" ||
    source.dataset.antgoPaginationSource !== source.id
  )
    throw Error("pagination: parent capability requires its source template");
  const current = entries.get(source);
  if (current && current.sourceID !== source.id)
    throw Error("pagination: parent source identity changed");
}
function entry(source: HTMLElement): Entry {
  validateSource(source);
  const current = entries.get(source);
  if (current) return current;
  const next: Entry = { sourceID: source.id };
  entries.set(source, next);
  return next;
}
function release(source: HTMLElement, current: Entry): void {
  if (entries.get(source) === current && !current.parent && !current.observer)
    entries.delete(source);
}

// current/pageSize/可选total只从父组件读取，不复制模型或缓存派生结果。
export function registerPaginationParent(source: HTMLElement, parent: PaginationParent) {
  validateSource(source);
  if (
    typeof parent.current !== "function" ||
    typeof parent.pageSize !== "function" ||
    typeof parent.change !== "function" ||
    typeof parent.showSizeChange !== "function" ||
    (parent.total !== undefined && typeof parent.total !== "function")
  )
    throw Error("pagination: invalid parent capability");
  const current = entry(source);
  if (current.parent) throw Error("pagination: duplicate parent");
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
      validateSource(source);
      if (entries.get(source) !== current || current.parent !== registration)
        throw Error("pagination: disposed parent");
      current.observer?.update();
    },
    dispose(): void {
      if (entries.get(source) !== current || current.parent !== registration) return;
      delete current.parent;
      release(source, current);
    },
  };
}

export function observePaginationParent(
  source: HTMLElement,
  update: () => void,
  resize?: (value: number) => void,
): () => void {
  validateSource(source);
  if (typeof update !== "function") throw Error("pagination: invalid parent observer");
  const current = entry(source);
  if (current.observer) throw Error("pagination: duplicate parent observer");
  const registration = { update, resize };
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

// The actual resize executes in Pagination's transaction, which records its
// model and DOM rollback with the surrounding event publication.
export function preparePaginationResize(source: HTMLElement, value: unknown) {
  validateSource(source);
  const config = parsePaginationConfig(JSON.parse(source.dataset.antgoProps ?? ""));
  if (
    !config.customSizeChanger ||
    !config.showSizeChanger ||
    !finite(value) ||
    value <= 0 ||
    value > Number.MAX_SAFE_INTEGER
  )
    throw Error("pagination: invalid size changer command");
  return () => {
    const current = source.isConnected ? source : document.getElementById(source.id);
    const resize = current && entries.get(current)?.observer?.resize;
    if (!resize) throw Error("pagination: custom size changer is not mounted");
    resize(value);
  };
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}
export function readPaginationParent(
  source: HTMLElement,
):
  | { current: number | undefined; pageSize: number | undefined; total?: number | undefined }
  | undefined {
  validateSource(source);
  const registration = entries.get(source)?.parent;
  if (!registration) return undefined;
  const current = registration.parent.current(),
    pageSize = registration.parent.pageSize();
  if ((current !== undefined && !finite(current)) || (pageSize !== undefined && !finite(pageSize)))
    throw Error("pagination: parent current/pageSize must be finite numbers or undefined");
  if (registration.parent.total === undefined) return { current, pageSize };
  const total = registration.parent.total();
  if (total !== undefined && !finite(total))
    throw Error("pagination: parent total must be a finite number or undefined");
  return { current, pageSize, total };
}

function notify(
  source: HTMLElement,
  name: "change" | "showSizeChange",
  current: number,
  pageSize: number,
  recommendPage?: number,
): void {
  validateSource(source);
  const registration = entries.get(source)?.parent;
  if (!registration) return;
  if (!finite(current) || !finite(pageSize))
    throw Error("pagination: parent callback values must be finite numbers");
  if (name === "change" && recommendPage !== undefined) {
    if (!finite(recommendPage)) throw Error("pagination: invalid recommended page");
    registration.parent.change(current, pageSize, recommendPage);
  } else registration.parent[name](current, pageSize);
}
export function notifyPaginationParentChange(
  source: HTMLElement,
  current: number,
  pageSize: number,
  recommendPage?: number,
): void {
  notify(source, "change", current, pageSize, recommendPage);
}
export function notifyPaginationParentShowSizeChange(
  source: HTMLElement,
  current: number,
  pageSize: number,
): void {
  notify(source, "showSizeChange", current, pageSize);
}
