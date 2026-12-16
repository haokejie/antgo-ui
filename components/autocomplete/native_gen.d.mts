// Generated interface for the locked @rc-component/select 1.10.1 combobox rules.
export type ComboClearOptions = {
  allowClear?: boolean;
  clearIcon?: unknown;
  label?: string;
};
export type ComboSearchGate = {
  search: { value: string; source: "typing" | "effect" } | null;
  // true means request an open; false does not request a close.
  open: boolean;
};
export function comboNoValue(value: unknown): boolean;
export function comboSearch(value: unknown): string;
export function comboInput(
  search: string,
  activeValue: string | null,
  inputChanged: boolean,
  triggerOpen: boolean,
): string;
export function comboAriaSelected(value: unknown, search: string): boolean;
// undefined means the original callback did not invoke its backfill setter.
export function comboBackfill(
  backfill: boolean,
  active: unknown,
  source?: "keyboard" | "mouse",
): string | undefined;
export function comboClear(
  displayCount: number,
  search: string,
  allowClear: boolean | ComboClearOptions | undefined,
  disabled: boolean,
): boolean;
export function normalizeSearchFilter(filter?: boolean): boolean;
export function comboSearchGate(
  previous: string,
  next: string,
  fromTyping: boolean,
  isCompositing: boolean,
): ComboSearchGate;
