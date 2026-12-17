// rc-collapse 1.3.0 preserves unknown keys, duplicates and the first accordion key.
export function normalizeKeys(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  return typeof value === "string" || typeof value === "number" ? [String(value)] : [];
}
export function isActive(keys: string[], key: string, accordion: boolean): boolean {
  return accordion ? keys[0] === key : keys.includes(key);
}
export function nextKeys(keys: string[], key: string, accordion: boolean): string[] {
  if (accordion) return keys[0] === key ? [] : [key];
  return keys.includes(key) ? keys.filter((item) => item !== key) : [...keys, key];
}
