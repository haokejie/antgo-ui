import type { DateCivil, DateValue } from "../browser/generated/protocol.js";

export interface Day {
  isValid(): boolean;
  valueOf(): number;
  utcOffset(): number;
  utcOffset(offset: number): Day;
}
export interface Native {
  dayjs: { utc(epoch: number): Day };
  config: {
    getNow(): Day;
    getFixedDate(text: string): Day;
    getEndDate(value: Day): Day;
    getWeekDay(value: Day): number;
    getYear(value: Day): number;
    getMonth(value: Day): number;
    getDate(value: Day): number;
    getHour(value: Day): number;
    getMinute(value: Day): number;
    getSecond(value: Day): number;
    getMillisecond(value: Day): number;
    addYear(value: Day, amount: number): Day;
    addMonth(value: Day, amount: number): Day;
    addDate(value: Day, amount: number): Day;
    setYear(value: Day, amount: number): Day;
    setMonth(value: Day, amount: number): Day;
    setDate(value: Day, amount: number): Day;
    setHour(value: Day, amount: number): Day;
    setMinute(value: Day, amount: number): Day;
    setSecond(value: Day, amount: number): Day;
    setMillisecond(value: Day, amount: number): Day;
    isAfter(a: Day, b: Day): boolean;
    locale: {
      getWeekFirstDay(locale: string): number;
      getWeekFirstDate(locale: string, value: Day): Day;
      getWeek(locale: string, value: Day): number;
      getShortWeekDays(locale: string): string[];
      getShortMonths(locale: string): string[];
      format(locale: string, value: Day, format: string): string;
      parse(locale: string, text: string, formats: string[]): Day | null;
    };
  };
}
export type DateKind = "date-only" | "local-datetime" | "offset-datetime" | "zoned-instant";
export type Unit = "year" | "month" | "date" | "hour" | "minute" | "second" | "millisecond";
export interface Environment {
  now: DateValue;
  locale: string;
}
export interface Request extends Environment {
  operation:
    | "now"
    | "fixedDate"
    | "fields"
    | "format"
    | "parse"
    | "add"
    | "set"
    | "endOfMonth"
    | "week"
    | "weekDay"
    | "weekFirstDate"
    | "weekFirstDay"
    | "shortWeekDays"
    | "shortMonths"
    | "isAfter";
  value?: DateValue;
  other?: DateValue;
  unit?: Unit;
  amount?: number;
  text?: string;
  formats?: string[];
  kind?: DateKind;
  offsetSeconds?: number;
  zone?: string;
}
export interface Result {
  value?: DateValue | null;
  fields?: DateCivil;
  text?: string;
  number?: number;
  boolean?: boolean;
  strings?: string[];
}
