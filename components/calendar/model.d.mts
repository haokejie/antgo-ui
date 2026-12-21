import type { DateValue } from "../../internal/browser/generated/protocol.js";
export type Mode = "month" | "year";
export type Source = "year" | "month" | "date" | "customize";
export interface Locale {
  locale: string;
  shortWeekDays?: string[];
  shortMonths?: string[];
  year?: string;
  month?: string;
  week?: string;
  monthFormat?: string;
  [name: string]: unknown;
}
export interface State { value: DateValue; mode: Mode; }
export interface Input extends State {
  now: DateValue;
  locale: Locale;
  showWeek?: boolean;
  validRange?: readonly [DateValue, DateValue];
  disabledDate?: (value: DateValue, info: {type: "date" | "month" | "week"}) => boolean;
}
export interface Cell {
  key: string;
  value: DateValue;
  title?: string;
  text: string;
  originText: string;
  inView: boolean;
  selected: boolean;
  today: boolean;
  contentToday: boolean;
  disabled: boolean;
  type: "date" | "month";
}
export interface Row {
  key: string;
  cells: Cell[];
  week?: {value: DateValue; text: string; disabled: boolean};
}
export interface Panel { type: "date" | "month"; headers: string[]; rows: Row[]; }
export interface Header {
  year: number;
  month: number;
  yearOptions: {value: number; label: string}[];
  monthOptions: {value: number; label: string}[];
}
export interface Event { type: "panelChange" | "change" | "select"; value: DateValue; mode?: Mode; source?: Source; }
export interface Transition extends State { events: Event[]; }
export declare function probePanel(input: Input): void;
export declare function buildPanel(input: Input): Panel;
export declare function header(input: Input): Header;
export declare function initial(input: {now: DateValue; value?: DateValue; defaultValue?: DateValue; mode?: Mode}): State;
export declare function select(input: Input, value: DateValue, source: Source): Transition;
export declare function changeMode(input: Input, mode: Mode): Transition;
/** Month values match the native Select: zero based. */
export declare function headerChange(input: Input, unit: "year" | "month", value: number): Transition;
