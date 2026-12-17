// @rc-component/menu 1.6.3 的选择、展开和键盘方向规则；DOM 和模型由 Menu 自身生命周期持有。
export const OVERFLOW_KEY = "rc-menu-more";
export type Mode = "inline" | "vertical" | "horizontal";
export function selectKeys(
  keys: readonly string[],
  key: string,
  multiple: boolean,
): { keys: string[]; deselect: boolean } {
  const deselect = keys.includes(key);
  return {
    keys: multiple
      ? deselect
        ? keys.filter((current) => current !== key)
        : [...keys, key]
      : [key],
    deselect,
  };
}
export function changeOpen(
  keys: readonly string[],
  key: string,
  open: boolean,
  mode: Mode,
  descendants: ReadonlySet<string>,
): string[] {
  let next = keys.filter((current) => current !== key);
  if (open) next.push(key);
  else if (mode !== "inline") next = next.filter((current) => !descendants.has(current));
  return next;
}
export function keyboardOffset(
  mode: Mode,
  root: boolean,
  rtl: boolean,
  which: number,
): { offset?: number; sibling?: boolean; inlineTrigger?: boolean } | null {
  if (mode === "inline" && which === 13) return { inlineTrigger: true };
  const inline: Record<number, string> = { 38: "prev", 40: "next" },
    horizontal: Record<number, string> = {
      37: rtl ? "next" : "prev",
      39: rtl ? "prev" : "next",
      40: "children",
      13: "children",
    },
    vertical: Record<number, string> = {
      38: "prev",
      40: "next",
      13: "children",
      27: "parent",
      37: rtl ? "children" : "parent",
      39: rtl ? "parent" : "children",
    };
  const type = (mode === "inline" ? inline : mode === "horizontal" && root ? horizontal : vertical)[
    which
  ];
  if (type === "prev") return { offset: -1, sibling: true };
  if (type === "next") return { offset: 1, sibling: true };
  if (type === "parent") return { offset: -1, sibling: false };
  if (type === "children") return { offset: 1, sibling: false };
  return null;
}
export function keyPath(
  items: readonly { key: string; parent: number; type: string }[],
  index: number,
  overflowed: ReadonlySet<number> = new Set(),
): string[] {
  const path: string[] = [];
  let top = index;
  const seen = new Set<number>();
  while (index >= 0) {
    if (seen.has(index)) throw Error("menu: cyclic path");
    seen.add(index);
    const item = items[index];
    if (!item) throw Error("menu: missing path");
    if (item.type === "item" || item.type === "submenu") path.unshift(item.key);
    top = index;
    index = item.parent;
  }
  if (overflowed.has(top)) path.unshift(OVERFLOW_KEY);
  return path;
}
