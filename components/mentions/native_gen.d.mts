// Generated interface for @rc-component/mentions 1.12.0 and antd 6.6.7.
export type MentionOption = {
  key?: unknown;
  value?: string;
  label?: unknown;
  disabled?: boolean;
  [name: string]: unknown;
};
export type PreparedOption = MentionOption & { key: string };
export type Filter = false | ((text: string, option: PreparedOption) => boolean);
export type State = {
  measuring: boolean;
  measureText: string;
  measurePrefix: string;
  measureLocation: number;
  activeIndex: number;
};
export type MeasureConfig = {
  measureLocation: number;
  prefix: string;
  targetText: string;
  selectionStart: number;
  split: string;
};
export type KeyUpInput = {
  value: string;
  selectionStart: number;
  key: string;
  which: number;
  prefixes: string[];
  split: string;
  // Raw records: key generation and filtering happen inside the source helper.
  options: MentionOption[];
  uniqueKey: string;
  validate?: (text: string, split: string) => boolean;
  filter?: Filter;
};
export type SearchEvent = { type: "search"; text: string; prefix: string };
export type KeyUpResult = { state: State; events: SearchEvent[] };
export type KeyDownResult = {
  state: State;
  preventDefault: boolean;
  selectIndex?: number;
  pressEnter: boolean;
};
export type SelectEvent =
  | { type: "change"; value: string }
  // Registers the later caret/blur/focus effect; it does not run it inline.
  | { type: "selectionEffect"; location: number }
  | { type: "select"; option: MentionOption; prefix: string };
export type SelectResult = {
  state: State;
  value?: string;
  selectionLocation?: number;
  events: SelectEvent[];
};
export function lastMeasure(text: string, prefixes: string[]): { location: number; prefix: string };
export function validateSearch(text: string, split: string): boolean;
export function defaultFilter(text: string, option: MentionOption): boolean;
export function replaceWithMeasure(text: string, config: MeasureConfig): { text: string; selectionLocation: number };
export function getMentions(text?: string, config?: { prefix?: string | string[]; split?: string }): { prefix: string; value: string }[];
export function getOptions(options: MentionOption[], uniqueKey: string, text: string, filter?: Filter): PreparedOption[];
export function enabledIndex(options: MentionOption[], index: number, offset?: number): number;
export function reconcileActive(state: State, options: MentionOption[]): State;
export function keyup(state: State, input: KeyUpInput): KeyUpResult;
// options are the current filtered/generated records; selection uses select().
export function keydown(state: State, which: number, options: MentionOption[], silent?: boolean, composing?: boolean): KeyDownResult;
export function select(state: State, value: string, selectionStart: number, option: MentionOption | undefined, split: string): SelectResult;
