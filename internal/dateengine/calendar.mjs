import { calendarLibrary } from "./calendar_gen.mjs";
// Each calendar has a private UTC civil clock and its own plugin registry.
export function createNative(nowEpoch, requestedLocale) {
  const HostDate = globalThis.Date;
  class CalendarDate extends HostDate {
    constructor(...args) {
      if (!args.length) super(nowEpoch);
      else if (args.length === 1) super(args[0]);
      else super(HostDate.UTC(...args));
    }
    static now() {
      return nowEpoch;
    }
    getTimezoneOffset() {
      return 0;
    }
  }
  for (const name of [
    "FullYear",
    "Month",
    "Date",
    "Day",
    "Hours",
    "Minutes",
    "Seconds",
    "Milliseconds",
  ]) {
    CalendarDate.prototype[`get${name}`] = HostDate.prototype[`getUTC${name}`];
    if (name !== "Day") CalendarDate.prototype[`set${name}`] = HostDate.prototype[`setUTC${name}`];
  }
  const {
    base,
    utc,
    weekday,
    localeData,
    weekOfYear,
    weekYear,
    advancedFormat,
    customParseFormat,
    loadLocale,
  } = calendarLibrary(CalendarDate);
  base.extend(utc);
  const factory = (...args) => {
    if (!args.length) return base.utc(nowEpoch);
    if (base.isDayjs(args[0])) return args[0].clone();
    return base.utc(...args);
  };
  Object.setPrototypeOf(factory, base);
  factory.prototype = base.prototype;
  factory.extend = (plugin, options) => {
    if (!plugin.$i) {
      plugin(options, base().constructor, factory);
      plugin.$i = true;
    }
    return factory;
  };
  function createAdapter(dayjs) {
    dayjs.extend(customParseFormat);
    dayjs.extend(advancedFormat);
    dayjs.extend(weekday);
    dayjs.extend(localeData);
    dayjs.extend(weekOfYear);
    dayjs.extend(weekYear);
    dayjs.extend((_o, c) => {
      const proto = c.prototype;
      const oldFormat = proto.format;
      proto.format = function f(formatStr) {
        const str = (formatStr || "").replace("Wo", "wo");
        return oldFormat.bind(this)(str);
      };
    });
    const localeMap = {
      bn_BD: "bn-bd",
      by_BY: "be",

      en_GB: "en-gb",
      en_US: "en",

      fr_BE: "fr",
      // todo: dayjs has no fr_BE locale, use fr at present
      fr_CA: "fr-ca",

      hy_AM: "hy-am",

      kmr_IQ: "ku",

      // ku_IQ: // previous ku in antd

      nl_BE: "nl-be",

      pt_BR: "pt-br",

      zh_CN: "zh-cn",
      zh_HK: "zh-hk",
      zh_TW: "zh-tw",
    };
    var parseLocale = (locale) => {
      const mapLocale = localeMap[locale];
      return mapLocale || locale.split("_")[0];
    };
    var parseNoMatchNotice = () => {};
    var getUDayjs = (value) => {
      if (!dayjs.isDayjs(value) || value instanceof dayjs) {
        return value;
      }
      return dayjs(value.valueOf());
    };
    var generateConfig = {
      // get
      getNow: () => {
        const now = dayjs();
        if (typeof now.tz === "function") {
          return now.tz();
        }
        return now;
      },
      getFixedDate: (string) => dayjs(string, ["YYYY-M-DD", "YYYY-MM-DD"]),
      getEndDate: (date) => getUDayjs(date).endOf("month"),
      getWeekDay: (date) => {
        const clone = getUDayjs(date).locale("en");
        return clone.weekday() + clone.localeData().firstDayOfWeek();
      },
      getYear: (date) => getUDayjs(date).year(),
      getMonth: (date) => getUDayjs(date).month(),
      getDate: (date) => getUDayjs(date).date(),
      getHour: (date) => getUDayjs(date).hour(),
      getMinute: (date) => getUDayjs(date).minute(),
      getSecond: (date) => getUDayjs(date).second(),
      getMillisecond: (date) => getUDayjs(date).millisecond(),
      // set
      addYear: (date, diff) => getUDayjs(date).add(diff, "year"),
      addMonth: (date, diff) => getUDayjs(date).add(diff, "month"),
      addDate: (date, diff) => getUDayjs(date).add(diff, "day"),
      setYear: (date, year) => getUDayjs(date).year(year),
      setMonth: (date, month) => getUDayjs(date).month(month),
      setDate: (date, num) => getUDayjs(date).date(num),
      setHour: (date, hour) => getUDayjs(date).hour(hour),
      setMinute: (date, minute) => getUDayjs(date).minute(minute),
      setSecond: (date, second) => getUDayjs(date).second(second),
      setMillisecond: (date, milliseconds) => getUDayjs(date).millisecond(milliseconds),
      // Compare
      isAfter: (date1, date2) => getUDayjs(date1).isAfter(getUDayjs(date2)),
      isValidate: (date) => getUDayjs(date).isValid(),
      locale: {
        getWeekFirstDay: (locale) =>
          dayjs().locale(parseLocale(locale)).localeData().firstDayOfWeek(),
        getWeekFirstDate: (locale, date) => getUDayjs(date).locale(parseLocale(locale)).weekday(0),
        getWeek: (locale, date) => getUDayjs(date).locale(parseLocale(locale)).week(),
        getShortWeekDays: (locale) =>
          dayjs().locale(parseLocale(locale)).localeData().weekdaysMin(),
        getShortMonths: (locale) => dayjs().locale(parseLocale(locale)).localeData().monthsShort(),
        format: (locale, date, format) =>
          getUDayjs(date).locale(parseLocale(locale)).format(format),
        parse: (locale, text, formats) => {
          const localeStr = dayjs().locale(parseLocale(locale)).locale();
          for (let i = 0; i < formats.length; i += 1) {
            const format = formats[i];
            const formatText = text;
            if (format.includes("wo") || format.includes("Wo")) {
              const year = formatText.split("-")[0];
              const weekStr = formatText.split("-")[1];
              const firstWeek = dayjs(year, "YYYY").startOf("year").locale(localeStr);
              for (let j = 0; j <= 52; j += 1) {
                const nextWeek = firstWeek.add(j, "week");
                if (nextWeek.format("Wo") === weekStr) {
                  return nextWeek;
                }
              }
              parseNoMatchNotice();
              return null;
            }
            const date = dayjs(formatText, format, localeStr, true);
            if (date.isValid()) {
              return date;
            }
          }
          if (text) {
            parseNoMatchNotice();
          }
          return null;
        },
      },
    };

    return { config: generateConfig, parseLocale };
  }
  const { config, parseLocale } = createAdapter(factory);
  const locale = parseLocale(requestedLocale);
  if (locale !== "en") loadLocale(locale);
  return { dayjs: factory, config };
}
