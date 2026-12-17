export type Actions = { show: Set<string>; hide: Set<string> };

// 固定 rc-trigger 在指针定位时只比较浮层 point；取原 placement 表的首次匹配。
export function popupPlacement(
  placements: Record<string, { points?: string[] }>,
  points: readonly string[],
  alignPoint: boolean,
): string {
  for (const [name, placement] of Object.entries(placements)) {
    const candidate = placement.points ?? [];
    if ((candidate[0] || "") !== (points[0] || "")) continue;
    if (alignPoint || (candidate[1] || "") === (points[1] || "")) return name;
  }
  return "";
}
// @rc-component/dropdown 2.0.2的contextMenu仅改变未声明hideAction；
// @rc-component/trigger 3.10.1为纯hover添加touch，不改变显式空触发集合。
export function dropdownActions(trigger: string[], disabled: boolean): Actions {
  const show = new Set(disabled ? [] : trigger),
    hide = new Set(disabled ? [] : trigger.includes("contextMenu") ? ["click"] : trigger);
  if (show.has("hover") && !show.has("click")) show.add("touch");
  if (hide.has("hover") && !hide.has("click")) hide.add("touch");
  return { show, hide };
}

export function accessibilityKey(
  key: number,
  focusMenu: () => boolean,
  close: () => void,
  focused: boolean,
): { focused: boolean; prevent: boolean } {
  if (key === 27) {
    close();
    return { focused, prevent: false };
  }
  if (key === 9) {
    if (!focused && focusMenu()) return { focused: true, prevent: true };
    close();
  }
  return { focused, prevent: false };
}
