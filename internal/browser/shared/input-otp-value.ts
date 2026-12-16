// Adapted from Ant Design 6.6.7 OTP/index.tsx (MIT), pinned in upstream.json.
// This module is the sole default/patch algorithm for SSR and browser input.
import type { Expression } from "../generated/protocol";
import { evaluateExpression, validateExpression } from "./expression";

export type OTPCells = (string | undefined)[];
export function otpFormat(value: string, formatter?: Expression): string {
  if (!formatter) return value;
  validateExpression(formatter, false);
  const result = evaluateExpression(formatter, { value });
  if (typeof result !== "string") throw Error("OTP: formatter must return string");
  return result;
}
export const otpInitial = (value: string, formatter?: Expression): OTPCells =>
  otpFormat(value || "", formatter).split("");
export function otpPatch(
  cells: OTPCells,
  index: number,
  text: string,
  length: number,
  formatter?: Expression,
): OTPCells {
  let next = [...cells];
  for (let i = 0; i < index; i++) if (!next[i]) next[i] = "";
  if (text.length <= 1) next[index] = text;
  else next = next.slice(0, index).concat(text.split(""));
  for (let i = next.length - 1; i >= 0; i--) {
    if (next[i]) break;
    next.pop();
  }
  const formatted = otpFormat(next.map((cell) => cell || " ").join(""), formatter);
  return formatted
    .split("")
    .map((cell, i) => (cell === " " && !next[i] ? next[i] : cell))
    .slice(0, length);
}
export function otpSSR(input: { value: string; formatter?: Expression }): (number[] | null)[] {
  return otpInitial(input.value, input.formatter).map((cell) =>
    cell === undefined
      ? null
      : Array.from({ length: cell.length }, (_, index) => cell.charCodeAt(index)),
  );
}
