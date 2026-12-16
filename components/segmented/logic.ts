export type Choice = { value: unknown; disabled: boolean };

// rc-segmented keeps the current disabled choice in the keyboard cycle.
export function nextOption(options: readonly Choice[], current: unknown, offset: number): unknown {
  const valid = options.filter((option) => option.value === current || !option.disabled);
  const index = valid.findIndex((option) => option.value === current);
  const next = valid[(index + offset + valid.length) % valid.length];
  return next === undefined ? current : next.value;
}

export type ThumbTarget = {
  offsetLeft: number;
  offsetTop: number;
  clientWidth: number;
  clientHeight: number;
  parentElement: { clientWidth: number; clientHeight: number };
};
export type ThumbGeometry = {
  left: number;
  right: number;
  width: number;
  top: number;
  bottom: number;
  height: number;
};
export function thumbGeometry(target: ThumbTarget | null, vertical: boolean): ThumbGeometry | null {
  if (!target) return null;
  const left = target.offsetLeft,
    top = target.offsetTop,
    width = target.clientWidth,
    height = target.clientHeight,
    right = target.parentElement.clientWidth - width - left,
    bottom = target.parentElement.clientHeight - height - top;
  if (vertical) return { left: 0, right: 0, width: 0, top, bottom, height };
  return { left, right, width, top: 0, bottom: 0, height: 0 };
}
