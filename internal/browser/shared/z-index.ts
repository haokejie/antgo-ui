import { logicalParent } from "./logical-tree";

export type ZIndexKind =
  | "Modal"
  | "Drawer"
  | "Popover"
  | "Popconfirm"
  | "Tooltip"
  | "Tour"
  | "FloatButton"
  | "SelectLike"
  | "Dropdown"
  | "DatePicker"
  | "Menu"
  | "ImagePreview";
const containers = new Set<ZIndexKind>([
  "Modal",
  "Drawer",
  "Popover",
  "Popconfirm",
  "Tooltip",
  "Tour",
  "FloatButton",
]);
const consumers = new Map<ZIndexKind, number>([
  ["SelectLike", 50],
  ["Dropdown", 50],
  ["DatePicker", 50],
  ["Menu", 50],
  ["ImagePreview", 1],
]);
const frontiers = new WeakMap<HTMLElement, { read: () => number }>();

export function registerZIndex(node: HTMLElement, read: () => number): () => void {
  if (frontiers.has(node)) throw Error("z-index: duplicate context frontier");
  const entry = { read };
  frontiers.set(node, entry);
  return () => {
    if (frontiers.get(node) === entry) frontiers.delete(node);
  };
}

// Ant Design useZIndex: an absent parent differs from a present zero context.
export function zIndexPlan(kind: ZIndexKind, base: number, parent?: number, custom?: number) {
  for (const value of [base, parent, custom])
    if (value !== undefined && !Number.isFinite(value)) throw Error("z-index: non-finite value");
  if (!containers.has(kind) && !consumers.has(kind)) throw Error("z-index: invalid component");
  if (custom !== undefined) return { zIndex: custom, context: custom };
  let context = parent ?? 0;
  if (containers.has(kind)) context += (parent ? 0 : base) + 100;
  else context += consumers.get(kind) as number;
  return { zIndex: parent === undefined ? undefined : context, context };
}

export function resolveZIndex(node: HTMLElement, kind: ZIndexKind, base: number, custom?: number) {
  const seen = new Set<Node>();
  for (let current = logicalParent(node); current; current = logicalParent(current)) {
    if (seen.has(current)) throw Error("z-index: logical ownership cycle");
    seen.add(current);
    const context = current instanceof HTMLElement ? frontiers.get(current) : undefined;
    if (context) return zIndexPlan(kind, base, context.read(), custom);
  }
  return zIndexPlan(kind, base, undefined, custom);
}
