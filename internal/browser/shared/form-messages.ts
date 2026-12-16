import { isRecord } from "./schema";

export function mergeMessages(
  left: Record<string, unknown>,
  right: Record<string, unknown>,
): Record<string, unknown> {
  const result = { ...left };
  for (const [key, value] of Object.entries(right)) {
    const previous = left[key];
    Object.defineProperty(result, key, {
      value: isRecord(previous) && isRecord(value) ? mergeMessages(previous, value) : value,
      enumerable: true,
      configurable: true,
      writable: true,
    });
  }
  return result;
}
export function interpolate(message: string, variables: Record<string, unknown>): string {
  return message.replace(/\\?\$\{\w+\}/g, (match) => {
    if (match.startsWith("\\")) return match.slice(1);
    return String(variables[match.slice(2, -1)]);
  });
}
