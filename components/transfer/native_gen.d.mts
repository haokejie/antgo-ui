// Generated interface for the locked antd 6.6.7 Transfer mathematics.
export type Key = string | number;
export type Direction = "left" | "right";
export type DataRecord = { key: Key; title?: unknown; disabled?: boolean; [name: string]: unknown };
export type DataSplit<T extends DataRecord = DataRecord> = { merged: T[]; left: T[]; right: T[] };
export type Selection = {
  sourceSelectedKeys: Key[];
  targetSelectedKeys: Key[];
  cleanedSelectedKeys: Key[];
  leftFingerprint: string;
  rightFingerprint: string;
};
export type SelectionState = {
  sourceSelectedKeys: Key[];
  targetSelectedKeys: Key[];
  prevSelectedIndex: Record<Direction, number | null>;
  prevDataKeys: Record<Direction, Key[]>;
  controlled: boolean;
};
export type SelectionEvent =
  | { type: "select"; sourceSelectedKeys: Key[]; targetSelectedKeys: Key[] }
  | { type: "change"; targetKeys: Key[]; direction: Direction; moveKeys: Key[] };
export type OperationResult = {
  selectedKeys: Key[] | null;
  state: SelectionState;
  events: SelectionEvent[];
  targetKeys?: Key[];
};
export type SearchConfig = { placeholder?: string; defaultValue?: string };
export type PaginationConfig = {
  pageSize?: number;
  simple?: boolean;
  showSizeChanger?: boolean;
  showLessItems?: boolean;
};
export const defaultPageSize: number;
export function splitData<T extends DataRecord>(data: T[] | undefined, targetKeys: Key[], rowKey?: (record: T) => Key): DataSplit<T>;
export function selection(left: DataRecord[], right: DataRecord[], rawSelectedKeys: Key[]): Selection;
export function move(data: DataRecord[], targetKeys: Key[], state: SelectionState, direction: Direction): OperationResult;
export function selectAll(state: SelectionState, direction: Direction, keys: Key[], checkAll: boolean | "replace"): OperationResult;
export function remove(targetKeys: Key[], state: SelectionState, keys: Key[]): OperationResult;
export function selectItem(data: DataRecord[], targetKeys: Key[], state: SelectionState, direction: Direction, key: Key, checked: boolean, multiple?: boolean, filteredItems?: DataRecord[]): OperationResult;
export function renderedText(renderResult: unknown, item: DataRecord): string;
export function showSearch(config: boolean | SearchConfig): SearchConfig;
export function filterItems<T extends DataRecord>(data: T[], query: string, texts: string[], direction: Direction, filter?: (query: string, item: T, direction: Direction) => boolean): { items: T[]; indexes: number[] };
export function checkStatus(filtered: DataRecord[], checked: Key[]): { status: "none" | "all" | "part"; selectedCount: number; totalCount: number; enabledKeys: Key[] };
export function pagination(config: boolean | PaginationConfig | undefined, current: number, innerPageSize: number, count: number): { config: PaginationConfig | null; current: number; clampedCurrent: number; pageSize: number; start: number; end: number };
export function invertKeys(checkedKeys: Key[], availablePageItemKeys: Key[]): Key[];
export function sectionDirection(rtl: boolean, side: Direction): Direction;
