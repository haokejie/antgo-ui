import { type InputOTP, parseInputOTP, parseInputOTPControl } from "../generated/protocol";
import type { PreparedChange } from "../runtime/lifecycle";
import { captureFocus, restoreFocus } from "./focus";

// These registries retain live ownership/functions only. The group is the sole
// owner of cells; each real Input reads them through this presentation bridge.
export type OTPRange = [
  number | null,
  number | null,
  "none" | "forward" | "backward" | null,
  number,
  number,
];
type RangeOwner = { snapshot: () => OTPRange; restore: (range: OTPRange) => void };
type Cell = {
  value: () => string;
  variant: () => string;
  repaint?: (render: boolean) => void;
  range?: RangeOwner;
};
const cells = new WeakMap<HTMLInputElement, Cell>();
export function ownOTPCell(
  input: HTMLInputElement,
  value: () => string,
  variant: () => string,
): { notify: (render?: boolean) => void; dispose: () => void } {
  if (cells.has(input)) throw Error("OTP: duplicate cell owner");
  const entry: Cell = { value, variant };
  cells.set(input, entry);
  return {
    notify: (render = false) => entry.repaint?.(render),
    dispose: () => {
      if (cells.get(input) === entry) cells.delete(input);
    },
  };
}
export function otpCell(input: HTMLInputElement | HTMLTextAreaElement) {
  const entry = input instanceof HTMLInputElement ? cells.get(input) : undefined;
  if (!entry) throw Error("OTP: parent cell owner is not mounted");
  return entry;
}
export function ownOTPRepaint(
  input: HTMLInputElement | HTMLTextAreaElement,
  repaint: (render: boolean) => void,
  range: RangeOwner,
): () => void {
  const entry = otpCell(input);
  if (entry.repaint) throw Error("OTP: duplicate cell Input");
  entry.repaint = repaint;
  entry.range = range;
  return () => {
    if (entry.repaint === repaint) {
      delete entry.repaint;
      delete entry.range;
    }
  };
}
export function otpDeclaration(root: HTMLElement): {
  config: InputOTP;
  inputs: HTMLInputElement[];
} {
  if (
    !(root instanceof HTMLDivElement) ||
    root.dataset.antgoInputOtp !== "true" ||
    root.getAttribute("role") !== "group"
  )
    throw Error("OTP: invalid group root");
  const config = parseInputOTP(JSON.parse(root.dataset.antgoProps ?? ""));
  if (
    !Number.isFinite(config.length) ||
    config.length > 4294967295 ||
    config.cellIDs.length !== Math.max(0, Math.floor(config.length))
  )
    throw Error("OTP: invalid native array length");
  if (new Set(config.cellIDs).size !== config.cellIDs.length)
    throw Error("OTP: duplicate cell IDs");
  const inputs = config.cellIDs.map((id, index) => {
    const node = [...root.querySelectorAll("input")].find((node) => node.id === id);
    if (
      !node ||
      node.dataset.antgoOtpCellOwner !== root.id ||
      node.dataset.antgoOtpCellIndex !== String(index) ||
      node.closest('[data-antgo-input-otp="true"]') !== root
    )
      throw Error("OTP: invalid cell ownership");
    return node;
  });
  return { config, inputs };
}
export function prepareOTPControl(
  root: HTMLElement,
  data: unknown,
  explicitFocus: () => void,
): PreparedChange {
  const { inputs } = otpDeclaration(root),
    action = parseInputOTPControl(data);
  let undo: (() => void) | undefined;
  return {
    commit: () => {
      const focus = captureFocus();
      undo = () => restoreFocus(focus);
      explicitFocus();
      if (action.action === "focus") inputs[0]?.focus();
      else for (const input of inputs) input.blur();
    },
    rollback: () => undo?.(),
  };
}
