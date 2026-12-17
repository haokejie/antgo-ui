// Ant Design 6.7.4 components/statistic/utils.ts, MIT.
const units: readonly [string, number][] = [
  ["Y", 1000 * 60 * 60 * 24 * 365],
  ["M", 1000 * 60 * 60 * 24 * 30],
  ["D", 1000 * 60 * 60 * 24],
  ["H", 1000 * 60 * 60],
  ["m", 1000 * 60],
  ["s", 1000],
  ["S", 1],
];

export function formatTimeStr(duration: number, format: string): string {
  let left = duration;
  const escapePattern = /\[[^\]]*]/g;
  const keep = (format.match(escapePattern) ?? []).map((part) => part.slice(1, -1));
  const template = format.replace(escapePattern, "[]");
  const result = units.reduce((current, [name, unit]) => {
    if (!current.includes(name)) return current;
    const value = Math.floor(left / unit);
    left -= value * unit;
    return current.replace(new RegExp(`${name}+`, "g"), (match) =>
      value.toString().padStart(match.length, "0"),
    );
  }, template);
  let index = 0;
  return result.replace(escapePattern, () => keep[index++] as string);
}

export function formatCounter(
  value: string | number,
  now: number,
  format: string,
  down: boolean,
): string {
  const target = new Date(value).getTime();
  return formatTimeStr(Math.max(down ? target - now : now - target, 0), format);
}
