// rc-rate 1.0.2 preserves fractional/out-of-range controlled values; it does not clamp.
export function starClasses(
  prefix: string,
  index: number,
  value: number | null | undefined,
  allowHalf: boolean,
  focused: boolean,
): string[] {
  const star = index + 1,
    classes = [prefix];
  if (value === 0 && index === 0 && focused) classes.push(`${prefix}-focused`);
  else if (allowHalf && (value as number) + 0.5 >= star && (value as number) < star) {
    classes.push(`${prefix}-half`, `${prefix}-active`);
    if (focused) classes.push(`${prefix}-focused`);
  } else {
    classes.push(star <= (value as number) ? `${prefix}-full` : `${prefix}-zero`);
    if (star === value && focused) classes.push(`${prefix}-focused`);
  }
  return classes;
}
export function starValue(
  index: number,
  x: number | undefined,
  left: number,
  width: number,
  allowHalf: boolean,
  rtl: boolean,
): number {
  let value = index + 1;
  if (allowHalf && (rtl ? (x as number) - left > width / 2 : (x as number) - left < width / 2))
    value -= 0.5;
  return value;
}
export function keyValue(
  value: number | null | undefined,
  keyCode: number,
  count: number,
  allowHalf: boolean,
  rtl: boolean,
): number | undefined {
  const step = allowHalf ? 0.5 : 1;
  if ((keyCode === 39 && !rtl) || (keyCode === 37 && rtl))
    return (value as number) < count ? (value as number) + step : undefined;
  if ((keyCode === 37 && !rtl) || (keyCode === 39 && rtl))
    return (value as number) > 0 ? (value as number) - step : undefined;
  return undefined;
}
