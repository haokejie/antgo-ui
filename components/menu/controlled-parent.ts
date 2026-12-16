import type { MenuConfig } from "../../internal/browser/generated/protocol";
import type { MenuControlledFrame } from "../../internal/browser/shared/menu-controlled-parent";

// Keep the declared row/source indices while projecting the parent's actual
// item list. Omitted rows are absent Menu children, not disabled placeholders.
export function controlledItems(
  items: MenuConfig["items"],
  roots: MenuConfig["roots"],
  frame: MenuControlledFrame,
): Pick<MenuConfig, "items" | "roots"> {
  const visible = new Set(frame.keys),
    declared = new Set(items.filter((item) => item.type !== "null").map((item) => item.key));
  for (const key of visible)
    if (!declared.has(key)) throw Error("menu: controlled item has no declared source");
  for (const item of items)
    if (visible.has(item.key) && item.parent >= 0 && !visible.has(items[item.parent]?.key ?? ""))
      throw Error("menu: controlled item is missing its parent");
  return {
    items: items.map((item) =>
      visible.has(item.key)
        ? {
            ...item,
            children: item.children.filter((index) => visible.has(items[index]?.key ?? "")),
          }
        : { ...item, type: "null", children: [] },
    ),
    roots: roots.filter((index) => visible.has(items[index]?.key ?? "")),
  };
}
