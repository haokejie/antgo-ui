import type {
  StepPlanInput,
  StepsPlan,
  StepsPlanItem,
} from "../../internal/browser/generated/protocol";

// Ant Design 6.7.4 useDisplaySteps; rc-steps 1.2.5 status calculation.
function collapsedIndexes(total: number, current: number, limit: number): (number | null)[] {
  const safe = Math.min(Math.max(current, 0), total - 1);
  const target = Math.min(limit, total);
  const indexes = new Set([0, safe, total - 1]);
  for (let distance = 1; indexes.size < target && distance < total; distance++) {
    for (const index of [safe - distance, safe + distance, distance, total - 1 - distance]) {
      if (indexes.size >= target) break;
      if (index >= 0 && index < total) indexes.add(index);
    }
  }
  return [...indexes]
    .sort((a, b) => a - b)
    .flatMap((index, order, sorted) => {
      const previous = sorted[order - 1];
      if (order > 0 && previous !== undefined && index - previous > 1) return [null, index];
      return [index];
    });
}

export function plan(input: StepPlanInput): StepsPlan {
  for (const value of [input.current, input.initial, input.maxCount, input.percent])
    if (value !== undefined && !Number.isFinite(value))
      throw Error("steps: layout numbers must be finite");
  let type = input.type;
  if ((!type || type === "default") && input.progressDot) type = "dot";
  let orientation = "horizontal";
  if (
    type !== "panel" &&
    ((input.responsive && input.xs) || (input.orientation || input.direction) === "vertical")
  )
    orientation = "vertical";
  let titlePlacement = input.titlePlacement || input.labelPlacement || "horizontal";
  if (type === "dot" || type === "inline" || orientation === "vertical") {
    titlePlacement = orientation === "vertical" ? "horizontal" : "vertical";
  } else if (input.type === "navigation") titlePlacement = "horizontal";
  const canApplyMaxCount =
    input.maxCount !== undefined && input.maxCount >= 3 && input.items.length > input.maxCount;
  const mapped = input.current - input.initial;
  const indexes = canApplyMaxCount
    ? collapsedIndexes(input.items.length, mapped, input.maxCount as number)
    : input.items.map((_, index) => index);
  const entries = indexes.map((source, displayIndex) => {
    if (source === null) {
      const previous = indexes[displayIndex - 1],
        next = indexes[displayIndex + 1];
      if (typeof previous !== "number" || typeof next !== "number")
        throw Error("steps: invalid collapsed range");
      const hasError = input.items
        .slice(previous + 1, next)
        .some((item) => item.status === "error");
      let status = "wait";
      if (hasError) status = "error";
      else if (next - 1 < mapped) status = "finish";
      return { sourceIndex: -1, previousIndex: previous, nextIndex: next, status };
    }
    const item = input.items[source];
    if (!item) throw new TypeError("steps: collapsed current does not identify an item");
    return { sourceIndex: source, previousIndex: -1, nextIndex: -1, status: item.status };
  });
  const found = entries.findIndex((item) => item.sourceIndex === mapped);
  const current = found >= 0 ? found : mapped;
  const statuses = entries.map((item, index) => {
    if (item.status) return item.status;
    if (index === current) return input.status || "process";
    return index < current ? "finish" : "wait";
  });
  const display: StepsPlanItem[] = entries.map((item, index) => ({
    ...item,
    index: item.sourceIndex >= 0 ? input.initial + item.sourceIndex : index,
    active: index === current,
    status: statuses[index] as string,
    nextStatus: statuses[index + 1] ?? "",
  }));
  return {
    type,
    orientation,
    titlePlacement,
    canApplyMaxCount,
    mappedDisplayCurrent: current,
    display,
    ...(type !== "inline" && input.percent !== undefined ? { percent: input.percent } : {}),
  };
}
