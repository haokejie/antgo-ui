import type { Binding } from "../generated/protocol";
import { isRecord } from "./schema";

export type TreeParentFrame = {
  props: Record<string, unknown>;
  loadDataEnabled: boolean;
  filterKeys: readonly unknown[];
  semanticOwner: string;
  semanticState: string;
};
export type TreeParent = {
  frame: () => TreeParentFrame;
  event: (name: string, args: unknown[]) => void;
  nodeDisabled: (node: Record<string, unknown>) => boolean;
  checkpoint: () => () => void;
  loadBinding?: Binding;
  load?: (node: Record<string, unknown>, afterCommit: () => void) => Promise<void>;
};
type Observer = {
  update: () => void;
  keyDown: (event: KeyboardEvent) => void;
  scrollTo: (value: unknown) => void;
};
type Entry = { parent?: { value: TreeParent }; observer?: { value: Observer } };
const entries = new WeakMap<HTMLElement, Entry>();
function entry(root: HTMLElement) {
  if (!(root instanceof HTMLElement) || !root.id || root.dataset.antgoComponent !== "tree")
    throw Error("tree: parent requires the actual Tree root");
  let current = entries.get(root);
  if (!current) {
    current = {};
    entries.set(root, current);
  }
  return current;
}
function release(root: HTMLElement, current: Entry) {
  if (entries.get(root) === current && !current.parent && !current.observer) entries.delete(root);
}
export function registerTreeParent(root: HTMLElement, parent: TreeParent) {
  for (const name of ["frame", "event", "nodeDisabled", "checkpoint"] as const)
    if (typeof parent[name] !== "function") throw Error(`tree: missing parent ${name}`);
  if (parent.load !== undefined && typeof parent.load !== "function")
    throw Error("tree: invalid parent loader");
  const current = entry(root);
  if (current.parent) throw Error("tree: duplicate parent");
  const registration = { value: parent };
  current.parent = registration;
  try {
    current.observer?.value.update();
  } catch (error) {
    delete current.parent;
    release(root, current);
    throw error;
  }
  const mounted = () => {
    if (entries.get(root) !== current || current.parent !== registration || !current.observer)
      throw Error("tree: parent command requires its mounted Tree");
    return current.observer.value;
  };
  return {
    sync() {
      if (entries.get(root) !== current || current.parent !== registration)
        throw Error("tree: disposed parent");
      current.observer?.value.update();
    },
    keyDown(event: KeyboardEvent) {
      mounted().keyDown(event);
    },
    scrollTo(value: unknown) {
      mounted().scrollTo(value);
    },
    dispose() {
      if (entries.get(root) !== current || current.parent !== registration) return;
      delete current.parent;
      release(root, current);
    },
  };
}
export function observeTreeParent(root: HTMLElement, observer: Observer) {
  for (const name of ["update", "keyDown", "scrollTo"] as const)
    if (typeof observer[name] !== "function") throw Error(`tree: missing observer ${name}`);
  const current = entry(root);
  if (current.observer) throw Error("tree: duplicate parent observer");
  const registration = { value: observer };
  current.observer = registration;
  try {
    if (current.parent) observer.update();
  } catch (error) {
    delete current.observer;
    release(root, current);
    throw error;
  }
  return () => {
    if (entries.get(root) !== current || current.observer !== registration) return;
    delete current.observer;
    release(root, current);
  };
}
export function readTreeParent(root: HTMLElement) {
  return entries.get(root)?.parent?.value;
}
export function validateTreeParentFrame(value: unknown): asserts value is TreeParentFrame {
  if (
    !isRecord(value) ||
    !isRecord(value.props) ||
    !Array.isArray(value.filterKeys) ||
    typeof value.loadDataEnabled !== "boolean" ||
    typeof value.semanticOwner !== "string" ||
    !value.semanticOwner ||
    typeof value.semanticState !== "string" ||
    !value.semanticState
  )
    throw Error("tree: invalid parent frame");
}
