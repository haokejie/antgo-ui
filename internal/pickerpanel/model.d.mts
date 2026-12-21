import type { DateValue } from "../browser/generated/protocol.js";
export type Mode = "date" | "month" | "year" | "decade" | "quarter" | "week";
export type Picker = Exclude<Mode, "decade">;
export type DateMode = Mode;
export interface Locale { locale: string; [name: string]: unknown; }
export interface Input {
  now: DateValue;
  locale: Locale;
  picker: Picker;
  prefixCls?: string;
  mode: Mode;
  pickerValue: DateValue;
  values: DateValue[];
  multiple?:boolean;
  showWeek?: boolean;
  minDate?: DateValue;
  maxDate?: DateValue;
  disabledDate?: (value: DateValue, info: {type: Mode | "week"}) => boolean;
  hoverValue?: DateValue[];
  hoverRangeValue?: [DateValue|null|undefined, DateValue|null|undefined];
  hideHeader?: boolean;
  hidePrev?: boolean;
  hideNext?: boolean;
}
export interface Cell { key: string; value: DateValue; title?: string; text: string; inView: boolean; selected: boolean; today: boolean; disabled: boolean; hover: boolean; inRange: boolean; rangeStart: boolean; rangeEnd: boolean; type: Mode; }
export interface Row { key: string; className?: string; cells: Cell[]; week?: {value: DateValue; text: string; className:string; disabled: boolean}; }
export type HeaderKey = "superPrev" | "prev" | "next" | "superNext";
export interface HeaderAction { key: HeaderKey; label?: string; disabled: boolean; hidden: boolean; value: DateValue; }
export interface HeaderView { key: string; text: string; label?: string; mode?: Mode; value?: DateValue; }
export interface Panel { type: Mode; className:string; headers: string[]; headerCells:{key:string;text:string;labelStyle?:Record<string,string|number>}[]; rows: Row[]; header: {actions: HeaderAction[]; views: HeaderView[]}; }
export interface Event { type: "select" | "change" | "pickerValueChange" | "panelChange"; value?: DateValue; mode?: Mode; }
export interface Transition { values: DateValue[]; pickerValue: DateValue; mode: Mode; events: Event[]; }
export type Action = {type:"select"; value:DateValue} | {type:"pickerValue";value:DateValue;triggerPanelEvent?:boolean} | {type:"mode";mode:Mode;value?:DateValue} | {type:"header";key:HeaderKey};
export declare const weekHeaderLabel: {readonly key:string;readonly style:Readonly<Record<string,number|string>>};
export declare function buildHeaderCells(input: Input): Panel["headerCells"];
export declare function probePanel(input: Input): void;
export declare function buildPanel(input: Input): Panel;
export interface TimeEventInput extends Omit<Input,"picker"|"mode"> {picker:"time";mode:"time";}
export type TimeAction = Extract<Action,{type:"select"|"pickerValue"}>;
export interface TimeEvent extends Omit<Event,"mode"> {mode?:"time";}
export interface TimeTransition extends Omit<Transition,"mode"|"events"> {mode:"time";events:TimeEvent[];}
export interface MultipleInput extends Input {multiple:true;}
export type MultipleEvent = {type:"select"|"pickerValueChange"|"panelChange";value?:DateValue;mode?:Mode}|{type:"change";value:DateValue[]};
export interface MultipleTransition extends Omit<Transition,"events"> {events:MultipleEvent[];}
export declare function eventPlan(input:MultipleInput,action:Action):MultipleTransition;
export declare function eventPlan(input: Input, action: Action): Transition;
export declare function eventPlan(input: TimeEventInput, action: TimeAction): TimeTransition;
export declare function offsetPanelDate(config:Record<string,any>,picker:string,date:DateValue,offset:number):DateValue;
export declare function useToggleDates(config:unknown,locale:Locale,mode:string):(values:DateValue[],target:DateValue)=>DateValue[];
export declare function fillLocale(locale: Locale): Locale;
export declare function fillTime(config: unknown, value: DateValue, time?: DateValue): DateValue;
export declare function isSame(config: unknown, locale: Locale, first: DateValue | null, second: DateValue | null, type: string): boolean;
export declare function isSameTimestamp(config: unknown, first: DateValue | null, second: DateValue | null): boolean;
export declare function formatValue(value: DateValue | null, options: {generateConfig: unknown; locale: Locale; format: string}): string;
/** Moves the existing Calendar getter/operation projection onto one engine. */
export declare function createPanelEnvironment(input: {now:DateValue;locale:Locale}): {
  engine: ReturnType<typeof import("../dateengine/source.js").createDateEngine>;
  generateConfig: Record<string, any>;
};
