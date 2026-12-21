import type { DateCivil, DateValue } from "../browser/generated/protocol.js";
import { epoch, readDateValue } from "../datevalue/native_gen.mjs";
import { createNative } from "./calendar.mjs";
import type { DateKind, Day, Environment, Request, Result, Unit } from "./types.js";

function fail(message: string): never {
  throw new Error(`date engine: ${message}`);
}
function amount(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value))
    fail("amount must be a safe integer");
  return value;
}
function text(value: unknown): string {
  if (typeof value !== "string") fail("text must be a string");
  return value;
}
function fullCivil(c: DateCivil): DateCivil {
  return { hour: 0, minute: 0, second: 0, millisecond: 0, ...c };
}
export function zoneFormatter(zone: string): Intl.DateTimeFormat {
  if (!zone || zone === "Local" || /^[+-]/.test(zone))
    throw Error("date clock: explicit IANA zone required");
  return new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    calendar: "gregory",
    numberingSystem: "latn",
    era: "short",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    hourCycle: "h23",
    minute: "numeric",
    second: "numeric",
  });
}

export function zoneFields(format: Intl.DateTimeFormat, instant: Date): DateCivil {
  const parts = new Map(format.formatToParts(instant).map(({ type, value }) => [type, value]));
  const year = Number(parts.get("year"));
  return {
    year: parts.get("era") === "BC" ? 1 - year : year,
    month: Number(parts.get("month")),
    day: Number(parts.get("day")),
    hour: Number(parts.get("hour")),
    minute: Number(parts.get("minute")),
    second: Number(parts.get("second")),
    millisecond: instant.getUTCMilliseconds(),
  };
}

declare const __antgoZoneOffset: (zone: string, epochMs: number) => number;

// Both runtimes resolve the same wall time. Goja supplies time.LoadLocation,
// while the browser reads its own IANA data without changing the host zone.
function createZoneResolver() {
  const formats = new Map<string, Intl.DateTimeFormat>();
  const offset = (zone: string, instant: number): number => {
    if (!zone || zone === "Local" || /^[+-]/.test(zone))
      throw Error("date engine: explicit IANA zone required");
    if (typeof Intl === "undefined") {
      if (typeof __antgoZoneOffset !== "function")
        throw Error("date engine: missing zone resolver");
      return __antgoZoneOffset(zone, instant);
    }
    let format = formats.get(zone);
    if (!format) {
      format = zoneFormatter(zone);
      formats.set(zone, format);
    }
    return (epoch(zoneFields(format, new Date(instant)), 0) - instant) / 1000;
  };
  const check = (value: DateValue) => {
    if (
      !value.zone ||
      value.epochMs === undefined ||
      offset(value.zone, value.epochMs) !== value.offsetSeconds
    )
      throw Error("date engine: zone rules disagree with the stored instant");
  };
  function resolve(civil: DateCivil, zone: string, preferred?: number): DateValue {
    const wall = epoch(civil, 0);
    const day = 86400000;
    const options = new Set([
      offset(zone, wall - day),
      offset(zone, wall),
      offset(zone, wall + day),
    ]);
    const candidates = [...options]
      .map((seconds) => {
        const epochMs = wall - seconds * 1000;
        const actual = offset(zone, epochMs);
        return { epochMs, offsetSeconds: actual, delta: actual - seconds };
      })
      .sort((a, b) => a.epochMs - b.epochMs);
    // Preserve the side of a repeated hour when editing an existing instant.
    // Otherwise use the earlier fold and move forward across a skipped hour.
    const selected =
      candidates.find((entry) => entry.delta === 0 && entry.offsetSeconds === preferred) ??
      candidates.find((entry) => entry.delta === 0) ??
      candidates.find((entry) => entry.delta > 0);
    if (!selected) throw Error("date engine: cannot resolve wall time in zone");
    const { epochMs, offsetSeconds, delta } = selected;
    if (offsetSeconds % 60 !== 0)
      throw Error("date engine: zone operations require whole-minute offsets");
    const adjusted = new Date(wall + delta * 1000);
    return readDateValue({
      kind: "zoned-instant",
      zone,
      epochMs,
      offsetSeconds,
      civil: {
        year: adjusted.getUTCFullYear(),
        month: adjusted.getUTCMonth() + 1,
        day: adjusted.getUTCDate(),
        hour: adjusted.getUTCHours(),
        minute: adjusted.getUTCMinutes(),
        second: adjusted.getUTCSeconds(),
        millisecond: adjusted.getUTCMilliseconds(),
      },
    });
  }
  return { check, resolve };
}

function readUsable(value: unknown): DateValue {
  const v = readDateValue(value);
  if (v.kind === "undefined" || v.kind === "null") fail("an empty value is not an engine date");
  if (
    (v.kind === "offset-datetime" || v.kind === "zoned-instant") &&
    v.offsetSeconds !== undefined &&
    v.offsetSeconds % 60 !== 0
  ) {
    fail("fixed-offset operations require whole-minute offsets");
  }
  return v;
}

// Several projections of a single picker use the same clock and locale.
// Reuse only the private Dayjs factory and its installed plugins. Dates,
// validation and zone caches remain local to each engine.
let lastAdapter:
  | { epoch: number; locale: string; native: ReturnType<typeof createNative> }
  | undefined;
function adapter(nowEpoch: number, locale: string) {
  if (lastAdapter?.epoch === nowEpoch && lastAdapter.locale === locale) return lastAdapter.native;
  const native = createNative(nowEpoch, locale);
  lastAdapter = { epoch: nowEpoch, locale, native };
  return native;
}

// UTC here defines a private civil calendar carrier. Its epoch is never emitted
// as a business instant for date-only/local-datetime values.
export function createDateEngine(
  environment: Environment,
  options?: { immutableInputs?: boolean },
) {
  // A picker panel repeatedly reads the same immutable dates. Never share
  // their validation or Dayjs values between renders, locales or clocks.
  function project<T>(read: (input: DateValue) => T) {
    if (!options?.immutableInputs) return read;
    const cache = new WeakMap<DateValue, T>();
    return (input: DateValue) => {
      const cached = cache.get(input);
      if (cached !== undefined) return cached;
      const result = read(input);
      cache.set(input, result);
      return result;
    };
  }
  const zones = createZoneResolver();
  const usable = project((input: DateValue) => {
    const value = readUsable(input);
    if (value.kind === "zoned-instant") zones.check(value);
    return value;
  });
  const now = usable(environment.now);
  if (!now.civil) fail("now must be a valid civil snapshot");
  const locale = text(environment.locale);
  const native = adapter(epoch(fullCivil(now.civil), 0), locale);
  const config = native.config;

  function fields(value: Day): DateCivil {
    if (!value.isValid()) fail("invalid calendar carrier");
    return {
      year: config.getYear(value),
      month: config.getMonth(value) + 1,
      day: config.getDate(value),
      hour: config.getHour(value),
      minute: config.getMinute(value),
      second: config.getSecond(value),
      millisecond: config.getMillisecond(value),
    };
  }
  const carrier = project((value: DateValue): Day => {
    if (value.kind === "invalid") return native.dayjs.utc(Number.NaN);
    if (!value.civil) fail("civil fields are missing");
    return native.dayjs.utc(epoch(fullCivil(value.civil), 0));
  });
  function projected(value: DateValue): Day {
    if (value.kind !== "offset-datetime" && value.kind !== "zoned-instant") return carrier(value);
    const offset = value.offsetSeconds;
    if (offset === undefined || value.epochMs === undefined || !value.civil) {
      fail("offset date fields are missing");
    }
    // Original utcOffset interprets absolute numeric values <=16 as hours.
    const minutes = offset / 60;
    const argument = Math.abs(minutes) <= 16 ? offset / 3600 : minutes;
    const result = native.dayjs.utc(value.epochMs).utcOffset(argument);
    const actual = fields(result);
    if (
      result.valueOf() !== value.epochMs ||
      Object.keys(actual).some(
        (key) => actual[key as keyof DateCivil] !== value.civil?.[key as keyof DateCivil],
      )
    ) {
      fail("fixed offset cannot be represented exactly by the adapter");
    }
    return result;
  }
  function encode(value: Day, kind: DateKind, offsetSeconds?: number, zone?: string): DateValue {
    if (!value.isValid()) return { kind: "invalid" };
    const c = fields(value);
    if (kind === "date-only") {
      return readDateValue({ kind, civil: { year: c.year, month: c.month, day: c.day } });
    }
    if (kind === "local-datetime") return readDateValue({ kind, civil: c });
    if (kind === "zoned-instant") {
      if (!zone) fail("zoned-instant requires a zone");
      return zones.resolve(c, zone, offsetSeconds);
    }
    if (kind !== "offset-datetime" || offsetSeconds === undefined) fail("output kind is required");
    return readDateValue({ kind, civil: c, offsetSeconds, epochMs: epoch(c, offsetSeconds) });
  }
  function restore(value: Day, original: DateValue): DateValue {
    if (original.kind === "invalid") return { kind: "invalid" };
    return encode(value, original.kind as DateKind, original.offsetSeconds, original.zone);
  }
  function transform(input: DateValue, unit: Unit, n: number, add: boolean): DateValue {
    const value = usable(input);
    const d = carrier(value);
    let next: Day;
    if (add) {
      switch (unit) {
        case "year":
          next = config.addYear(d, amount(n));
          break;
        case "month":
          next = config.addMonth(d, amount(n));
          break;
        case "date":
          next = config.addDate(d, amount(n));
          break;
        default:
          fail("add supports year, month or date");
      }
    } else {
      switch (unit) {
        case "year":
          next = config.setYear(d, amount(n));
          break;
        case "month":
          next = config.setMonth(d, amount(n) - 1);
          break;
        case "date":
          next = config.setDate(d, amount(n));
          break;
        case "hour":
          next = config.setHour(d, amount(n));
          break;
        case "minute":
          next = config.setMinute(d, amount(n));
          break;
        case "second":
          next = config.setSecond(d, amount(n));
          break;
        case "millisecond":
          next = config.setMillisecond(d, amount(n));
          break;
        default:
          fail("unknown unit");
      }
    }
    return restore(next, value);
  }
  const civilFields = project((input: DateValue) => {
    const value = usable(input);
    // Civil inputs were range-checked during admission. They need no Dayjs round trip.
    if ((value.kind === "date-only" || value.kind === "local-datetime") && value.civil)
      return fullCivil(value.civil);
    return fields(carrier(value));
  });
  function withTime(input: DateValue, time?: DateValue): DateValue {
    const { hour = 0, minute = 0, second = 0, millisecond = 0 } = time ? civilFields(time) : {};
    const value = usable(input);
    // Offset transitions, DST gaps and the upper TimeClip boundary must still
    // see each intermediate setter, in order.
    if (value.civil && value.civil.year < 275760) {
      if (value.kind === "date-only") return { kind: value.kind, civil: { ...value.civil } };
      if (value.kind === "local-datetime")
        return { kind: value.kind, civil: { ...value.civil, hour, minute, second, millisecond } };
    }
    let result = transform(input, "hour", hour, false);
    result = transform(result, "minute", minute, false);
    result = transform(result, "second", second, false);
    return transform(result, "millisecond", millisecond, false);
  }
  return {
    now: () => readDateValue(now),
    zoned: zones.resolve,
    fields: civilFields,
    withTime,
    format: (input: DateValue, format: string) =>
      config.locale.format(locale, projected(usable(input)), text(format)),
    parse: (
      input: string,
      formats: string[],
      kind: DateKind,
      offsetSeconds?: number,
      zone?: string,
    ) => {
      if (
        kind !== "date-only" &&
        kind !== "local-datetime" &&
        kind !== "offset-datetime" &&
        kind !== "zoned-instant"
      ) {
        fail("unknown output kind");
      }
      if (kind === "offset-datetime" && (offsetSeconds === undefined || offsetSeconds % 60 !== 0)) {
        fail("fixed-offset operations require whole-minute offsets");
      }
      if (!Array.isArray(formats) || formats.some((format) => typeof format !== "string")) {
        fail("formats must be strings");
      }
      const parsed = config.locale.parse(locale, text(input), formats);
      return parsed ? encode(parsed, kind, offsetSeconds, zone) : null;
    },
    fixedDate: (input: string) => encode(config.getFixedDate(text(input)), "date-only"),
    add: (input: DateValue, unit: Unit, n: number) => transform(input, unit, n, true),
    set: (input: DateValue, unit: Unit, n: number) => transform(input, unit, n, false),
    endOfMonth: (input: DateValue) => {
      const value = usable(input);
      return restore(config.getEndDate(carrier(value)), value);
    },
    week: project((input: DateValue) => config.locale.getWeek(locale, carrier(usable(input)))),
    weekDay: (input: DateValue) => config.getWeekDay(carrier(usable(input))),
    weekFirstDate: project((input: DateValue) => {
      const value = usable(input);
      return restore(config.locale.getWeekFirstDate(locale, carrier(value)), value);
    }),
    weekFirstDay: () => config.locale.getWeekFirstDay(locale),
    shortWeekDays: () => [...config.locale.getShortWeekDays(locale)],
    shortMonths: () => [...config.locale.getShortMonths(locale)],
    isAfter: (a: DateValue, b: DateValue) => {
      const first = usable(a),
        second = usable(b);
      if (first.kind !== second.kind) fail("comparison requires the same date kind");
      const instant = first.kind === "offset-datetime" || first.kind === "zoned-instant";
      return config.isAfter(
        instant ? projected(first) : carrier(first),
        instant ? projected(second) : carrier(second),
      );
    },
  };
}

export function evaluate(request: Request): Result {
  const engine = createDateEngine(request);
  const value = () => readDateValue(request.value);
  switch (request.operation) {
    case "now":
      return { value: engine.now() };
    case "fixedDate":
      return { value: engine.fixedDate(text(request.text)) };
    case "fields":
      return { fields: engine.fields(value()) };
    case "format":
      return { text: engine.format(value(), text(request.text)) };
    case "parse": {
      if (!request.formats || !request.kind) fail("parse requires formats and kind");
      return {
        value: engine.parse(
          text(request.text),
          request.formats,
          request.kind,
          request.offsetSeconds,
          request.zone,
        ),
      };
    }
    case "add":
    case "set": {
      if (!request.unit) fail("unit is required");
      return { value: engine[request.operation](value(), request.unit, amount(request.amount)) };
    }
    case "endOfMonth":
      return { value: engine.endOfMonth(value()) };
    case "week":
      return { number: engine.week(value()) };
    case "weekDay":
      return { number: engine.weekDay(value()) };
    case "weekFirstDate":
      return { value: engine.weekFirstDate(value()) };
    case "weekFirstDay":
      return { number: engine.weekFirstDay() };
    case "shortWeekDays":
      return { strings: engine.shortWeekDays() };
    case "shortMonths":
      return { strings: engine.shortMonths() };
    case "isAfter":
      return { boolean: engine.isAfter(value(), readDateValue(request.other)) };
    default:
      fail("unknown operation");
  }
}
