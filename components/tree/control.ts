import {
  parseTreeScrollOptions,
  type TreeScrollOptions,
} from "../../internal/browser/generated/protocol";
import type { PreparedChange } from "../../internal/browser/runtime/lifecycle";
import { isRecord } from "../../internal/browser/shared/schema";

export type TreeScroll = TreeScrollOptions | number | null | undefined;
export type TreeScrollHandle = {
  scrollTo: (options: TreeScroll) => void;
  checkpoint: () => () => void;
};
type Registration = {
  root: HTMLElement;
  target: HTMLElement;
  handle: TreeScrollHandle;
};
const owners = new WeakMap<HTMLElement, Registration>();
const targets = new WeakMap<HTMLElement, Registration>();

function controlOwner(target: HTMLElement): HTMLElement {
  const root = target.parentElement;
  if (
    !(target instanceof HTMLDivElement) ||
    !target.id ||
    target.getAttribute("role") !== "tree" ||
    !(root instanceof HTMLDivElement) ||
    root.dataset.antgoComponent !== "tree" ||
    root.id !== `${target.id}-root` ||
    target.dataset.antgoTreeOwner !== root.id
  )
    throw Error("tree: Ref target owner mismatch");
  const lists = [...root.children].filter(
    (node) => node instanceof HTMLDivElement && node.getAttribute("role") === "tree",
  );
  if (lists.length !== 1 || lists[0] !== target)
    throw Error("tree: Ref target must be its unique native list");
  return root;
}

// 滚动状态与测量仍归真实Tree controller；此登记只保存其方法和节点身份。
export function registerTreeScroll(root: HTMLElement, handle: TreeScrollHandle): () => void {
  if (!(root instanceof HTMLDivElement) || root.dataset.antgoComponent !== "tree")
    throw Error("tree: invalid scroll owner");
  const target = [...root.children].find(
    (node) => node instanceof HTMLDivElement && node.getAttribute("role") === "tree",
  );
  if (!(target instanceof HTMLElement) || controlOwner(target) !== root)
    throw Error("tree: missing native scroll target");
  if (typeof handle.scrollTo !== "function" || typeof handle.checkpoint !== "function")
    throw Error("tree: invalid scroll controller");
  if (owners.has(root) || targets.has(target)) throw Error("tree: duplicate scroll controller");
  const registration = { root, target, handle };
  owners.set(root, registration);
  targets.set(target, registration);
  return () => {
    if (owners.get(root) === registration) owners.delete(root);
    if (targets.get(target) === registration) targets.delete(target);
  };
}

function parseScroll(data: unknown): TreeScroll {
  if (data === undefined || data === null) return data;
  if (typeof data === "number") {
    if (!Number.isFinite(data)) throw Error("tree: scrollTop must be finite");
    return data;
  }
  if (!isRecord(data)) throw Error("tree: invalid scroll argument");
  const parsed = parseTreeScrollOptions(data),
    index = Object.hasOwn(parsed, "index"),
    key = Object.hasOwn(parsed, "key"),
    target = index || key,
    position = Object.hasOwn(parsed, "top") || Object.hasOwn(parsed, "left");
  if ((index && key) || (target && position))
    throw Error("tree: scroll target and position branches cannot be mixed");
  if (!target && (Object.hasOwn(parsed, "align") || Object.hasOwn(parsed, "offset")))
    throw Error("tree: scroll align and offset require index or key");
  if (Object.hasOwn(parsed, "autoExpand") && !key)
    throw Error("tree: scroll autoExpand requires a key");
  if (
    key &&
    typeof parsed.key !== "string" &&
    !(typeof parsed.key === "number" && Number.isFinite(parsed.key))
  )
    throw Error("tree: scroll key must be a string or finite number");
  return structuredClone(parsed);
}

// Region片段可以先准备命令；接入真实DOM并挂载controller之后才执行滚动。
export function prepareTreeScroll(target: HTMLElement, data: unknown): PreparedChange {
  const root = controlOwner(target),
    targetID = target.id,
    ownerID = root.id,
    action = parseScroll(data);
  let committed: Registration | undefined, undo: (() => void) | undefined;
  return {
    commit: () => {
      if (
        !target.isConnected ||
        target.id !== targetID ||
        root.id !== ownerID ||
        controlOwner(target) !== root
      )
        throw Error("tree: Ref target is no longer connected to its owner");
      const registration = owners.get(root);
      if (!registration || registration.target !== target || targets.get(target) !== registration)
        throw Error("tree: Ref target is not mounted");
      committed = registration;
      undo = registration.handle.checkpoint();
      registration.handle.scrollTo(action);
    },
    rollback: () => {
      // 已销毁或被替换的controller不能用旧checkpoint写入后继实例。
      if (!committed || owners.get(root) !== committed || targets.get(target) !== committed) return;
      undo?.();
    },
  };
}
