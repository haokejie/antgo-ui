import { createDateEngine } from "../dateengine/source.ts";
import { readDateValue } from "../datevalue/native_gen.mjs";

const viewOps = {
  createElement(type, props, ...children) {
    const { key, ...rest } = props || {};
    return {
      type,
      key,
      props: { ...rest, children: children.length === 1 ? children[0] : children },
    };
  },
  useContext: (context) => context,
  useMemo: (fn) => fn(),
};
const joinClasses = (...values) => values,
  isNonNullable = (value) => value !== null && value !== undefined;
const SharedPanelContext = { classNames: {}, styles: {} },
  PickerHackContext = {};
const WEEK_DAY_COUNT = 7;
function nullableCompare(value1, value2, oriCompareFn) {
  if ((!value1 && !value2) || value1 === value2) {
    return true;
  }
  if (!value1 || !value2) {
    return false;
  }
  return oriCompareFn();
}
function isSameDecade(generateConfig, decade1, decade2) {
  return nullableCompare(decade1, decade2, () => {
    const num1 = Math.floor(generateConfig.getYear(decade1) / 10);
    const num2 = Math.floor(generateConfig.getYear(decade2) / 10);
    return num1 === num2;
  });
}
function isSameYear(generateConfig, year1, year2) {
  return nullableCompare(
    year1,
    year2,
    () => generateConfig.getYear(year1) === generateConfig.getYear(year2),
  );
}
function getQuarter(generateConfig, date) {
  const quota = Math.floor(generateConfig.getMonth(date) / 3);
  return quota + 1;
}
function isSameQuarter(generateConfig, quarter1, quarter2) {
  return nullableCompare(
    quarter1,
    quarter2,
    () =>
      isSameYear(generateConfig, quarter1, quarter2) &&
      getQuarter(generateConfig, quarter1) === getQuarter(generateConfig, quarter2),
  );
}
function isSameMonth(generateConfig, month1, month2) {
  return nullableCompare(
    month1,
    month2,
    () =>
      isSameYear(generateConfig, month1, month2) &&
      generateConfig.getMonth(month1) === generateConfig.getMonth(month2),
  );
}
function isSameDate(generateConfig, date1, date2) {
  return nullableCompare(
    date1,
    date2,
    () =>
      isSameYear(generateConfig, date1, date2) &&
      isSameMonth(generateConfig, date1, date2) &&
      generateConfig.getDate(date1) === generateConfig.getDate(date2),
  );
}
function isSameTime(generateConfig, time1, time2) {
  return nullableCompare(
    time1,
    time2,
    () =>
      generateConfig.getHour(time1) === generateConfig.getHour(time2) &&
      generateConfig.getMinute(time1) === generateConfig.getMinute(time2) &&
      generateConfig.getSecond(time1) === generateConfig.getSecond(time2),
  );
}
function isSameTimestamp(generateConfig, time1, time2) {
  return nullableCompare(
    time1,
    time2,
    () =>
      isSameDate(generateConfig, time1, time2) &&
      isSameTime(generateConfig, time1, time2) &&
      generateConfig.getMillisecond(time1) === generateConfig.getMillisecond(time2),
  );
}
function isSameWeek(generateConfig, locale, date1, date2) {
  return nullableCompare(date1, date2, () => {
    const weekStartDate1 = generateConfig.locale.getWeekFirstDate(locale, date1);
    const weekStartDate2 = generateConfig.locale.getWeekFirstDate(locale, date2);
    return (
      isSameYear(generateConfig, weekStartDate1, weekStartDate2) &&
      generateConfig.locale.getWeek(locale, date1) === generateConfig.locale.getWeek(locale, date2)
    );
  });
}
function isSame(generateConfig, locale, source, target, type) {
  switch (type) {
    case "date":
      return isSameDate(generateConfig, source, target);
    case "week":
      return isSameWeek(generateConfig, locale.locale, source, target);
    case "month":
      return isSameMonth(generateConfig, source, target);
    case "quarter":
      return isSameQuarter(generateConfig, source, target);
    case "year":
      return isSameYear(generateConfig, source, target);
    case "decade":
      return isSameDecade(generateConfig, source, target);
    case "time":
      return isSameTime(generateConfig, source, target);
    default:
      return isSameTimestamp(generateConfig, source, target);
  }
}
function isInRange(generateConfig, startDate, endDate, current) {
  if (!startDate || !endDate || !current) {
    return false;
  }
  return generateConfig.isAfter(current, startDate) && generateConfig.isAfter(endDate, current);
}
function isSameOrAfter(generateConfig, locale, date1, date2, type) {
  if (isSame(generateConfig, locale, date1, date2, type)) {
    return true;
  }
  return generateConfig.isAfter(date1, date2);
}
function getWeekStartDate(locale, generateConfig, value) {
  const weekFirstDay = generateConfig.locale.getWeekFirstDay(locale);
  const monthStartDate = generateConfig.setDate(value, 1);
  const startDateWeekDay = generateConfig.getWeekDay(monthStartDate);
  let alignStartDate = generateConfig.addDate(monthStartDate, weekFirstDay - startDateWeekDay);
  if (
    generateConfig.getMonth(alignStartDate) === generateConfig.getMonth(value) &&
    generateConfig.getDate(alignStartDate) > 1
  ) {
    alignStartDate = generateConfig.addDate(alignStartDate, -7);
  }
  return alignStartDate;
}
function formatValue(value, { generateConfig, locale, format }) {
  if (!value) {
    return "";
  }
  return typeof format === "function"
    ? format(value)
    : generateConfig.locale.format(locale.locale, value, format);
}
function fillTime(generateConfig, date, time) {
  return generateConfig.withTime(date, time);
}
function fillTimeFormat(showHour, showMinute, showSecond, showMillisecond, showMeridiem) {
  const cells = [];
  if (showHour) {
    cells.push(showMeridiem ? "hh" : "HH");
  }
  if (showMinute) {
    cells.push("mm");
  }
  if (showSecond) {
    cells.push("ss");
  }
  let timeFormat = cells.join(":");
  if (showMillisecond) {
    timeFormat += ".SSS";
  }
  if (showMeridiem) {
    timeFormat += " A";
  }
  return timeFormat;
}
export function fillLocale(locale, showHour, showMinute, showSecond, showMillisecond, use12Hours) {
  const {
    // Input Field
    fieldDateTimeFormat,
    fieldDateFormat,
    fieldTimeFormat,
    fieldMonthFormat,
    fieldYearFormat,
    fieldWeekFormat,
    fieldQuarterFormat,
    // Header Format
    yearFormat,
    // monthFormat,
    // Cell format
    cellYearFormat,
    cellQuarterFormat,
    dayFormat,
    cellDateFormat,
    // cellMeridiemFormat,
  } = locale;
  const timeFormat = fillTimeFormat(showHour, showMinute, showSecond, showMillisecond, use12Hours);
  return {
    ...locale,
    fieldDateTimeFormat: fieldDateTimeFormat || `YYYY-MM-DD ${timeFormat}`,
    fieldDateFormat: fieldDateFormat || "YYYY-MM-DD",
    fieldTimeFormat: fieldTimeFormat || timeFormat,
    fieldMonthFormat: fieldMonthFormat || "YYYY-MM",
    fieldYearFormat: fieldYearFormat || "YYYY",
    fieldWeekFormat: fieldWeekFormat || "gggg-wo",
    fieldQuarterFormat: fieldQuarterFormat || "YYYY-[Q]Q",
    yearFormat: yearFormat || "YYYY",
    cellYearFormat: cellYearFormat || "YYYY",
    cellQuarterFormat: cellQuarterFormat || "[Q]Q",
    cellDateFormat: cellDateFormat || dayFormat || "D",
  };
}
export function useToggleDates(generateConfig, locale, panelMode) {
  function toggleDates(list, target) {
    const index = list.findIndex((date) => isSame(generateConfig, locale, date, target, panelMode));
    if (index === -1) {
      return [...list, target];
    }
    const sliceList = [...list];
    sliceList.splice(index, 1);
    return sliceList;
  }
  return toggleDates;
}
export function offsetPanelDate(generateConfig, picker, date, offset) {
  switch (picker) {
    case "date":
    case "week":
      return generateConfig.addMonth(date, offset);
    case "month":
    case "quarter":
      return generateConfig.addYear(date, offset);
    case "year":
      return generateConfig.addYear(date, offset * 10);
    case "decade":
      return generateConfig.addYear(date, offset * 100);
    default:
      return date;
  }
}
function useInfo(props, panelType) {
  const {
    prefixCls,
    generateConfig,
    locale,
    disabledDate,
    minDate,
    maxDate,
    cellRender,
    hoverValue,
    hoverRangeValue,
    onHover,
    values,
    pickerValue,
    onSelect,
    // Icons
    prevIcon,
    nextIcon,
    superPrevIcon,
    superNextIcon,
  } = props;
  const { classNames, styles } = viewOps.useContext(SharedPanelContext);
  const now = generateConfig.getNow();
  const info = {
    now,
    values,
    pickerValue,
    prefixCls,
    classNames,
    styles,
    disabledDate,
    minDate,
    maxDate,
    cellRender,
    hoverValue,
    hoverRangeValue,
    onHover,
    locale,
    generateConfig,
    onSelect,
    panelType,
    // Icons
    prevIcon,
    nextIcon,
    superPrevIcon,
    superNextIcon,
  };
  return [info, now];
}
// The accessible week-number label is the only header with inline layout.
// Expose its static rule without constructing a throwaway week panel.
export const weekHeaderLabel = Object.freeze({
  key: "empty",
  style: Object.freeze({
    width: 0,
    height: 0,
    position: "absolute",
    overflow: "hidden",
    opacity: 0,
  }),
});

function projectDatePanel(props) {
  const {
    prefixCls,
    panelName = "date",
    locale,
    generateConfig,
    pickerValue,
    onPickerValueChange,
    onModeChange,
    mode = "date",
    disabledDate,
    onSelect,
    onHover,
    showWeek,
  } = props;
  const panelPrefixCls = `${prefixCls}-${panelName}-panel`;
  const cellPrefixCls = `${prefixCls}-cell`;
  const isWeek = mode === "week";
  const [info, now] = useInfo(props, mode);
  const weekFirstDay = generateConfig.locale.getWeekFirstDay(locale.locale);
  const monthStartDate = generateConfig.setDate(pickerValue, 1);
  const baseDate = getWeekStartDate(locale.locale, generateConfig, monthStartDate);
  const month = generateConfig.getMonth(pickerValue);
  const showPrefixColumn = showWeek === void 0 ? isWeek : showWeek;
  const prefixColumn = showPrefixColumn
    ? (date) => {
        const disabled = disabledDate == null ? void 0 : disabledDate(date, { type: "week" });
        return viewOps.createElement(
          "td",
          {
            key: "week",
            className: joinClasses(cellPrefixCls, `${cellPrefixCls}-week`, {
              [`${cellPrefixCls}-disabled`]: disabled,
            }),
            onClick: () => {
              if (!disabled) {
                onSelect(date);
              }
            },
            onMouseEnter: () => {
              if (!disabled) {
                onHover == null ? void 0 : onHover(date);
              }
            },
            onMouseLeave: () => {
              if (!disabled) {
                onHover == null ? void 0 : onHover(null);
              }
            },
          },
          viewOps.createElement(
            "div",
            { className: `${cellPrefixCls}-inner` },
            generateConfig.locale.getWeek(locale.locale, date),
          ),
        );
      }
    : null;
  const headerCells = [];
  const weekDaysLocale =
    locale.shortWeekDays ||
    (generateConfig.locale.getShortWeekDays
      ? generateConfig.locale.getShortWeekDays(locale.locale)
      : []);
  if (prefixColumn) {
    headerCells.push(
      viewOps.createElement(
        "th",
        { key: weekHeaderLabel.key },
        viewOps.createElement("span", { style: weekHeaderLabel.style }, locale.week),
      ),
    );
  }
  for (let i = 0; i < WEEK_DAY_COUNT; i += 1) {
    headerCells.push(
      viewOps.createElement("th", { key: i }, weekDaysLocale[(i + weekFirstDay) % WEEK_DAY_COUNT]),
    );
  }
  const getCellDate = (date, offset) => {
    return generateConfig.addDate(date, offset);
  };
  const getCellText = (date) => {
    return formatValue(date, {
      locale,
      format: locale.cellDateFormat,
      generateConfig,
    });
  };
  const getCellClassName = (date) => {
    const classObj = {
      [`${prefixCls}-cell-in-view`]: isSameMonth(generateConfig, date, pickerValue),
      [`${prefixCls}-cell-today`]: isSameDate(generateConfig, date, now),
    };
    return classObj;
  };
  const monthsLocale =
    locale.shortMonths ||
    (generateConfig.locale.getShortMonths
      ? generateConfig.locale.getShortMonths(locale.locale)
      : []);
  const yearNode = viewOps.createElement(
    "button",
    {
      type: "button",
      "aria-label": locale.yearSelect,
      key: "year",
      onClick: () => {
        onModeChange("year", pickerValue);
      },
      tabIndex: -1,
      className: `${prefixCls}-year-btn`,
    },
    formatValue(pickerValue, {
      locale,
      format: locale.yearFormat,
      generateConfig,
    }),
  );
  const monthNode = viewOps.createElement(
    "button",
    {
      type: "button",
      "aria-label": locale.monthSelect,
      key: "month",
      onClick: () => {
        onModeChange("month", pickerValue);
      },
      tabIndex: -1,
      className: `${prefixCls}-month-btn`,
    },
    locale.monthFormat
      ? formatValue(pickerValue, {
          locale,
          format: locale.monthFormat,
          generateConfig,
        })
      : monthsLocale[month],
  );
  const monthYearNodes = locale.monthBeforeYear ? [monthNode, yearNode] : [yearNode, monthNode];
  return {
    info,
    className: joinClasses(panelPrefixCls, showWeek && `${panelPrefixCls}-show-week`),
    bodyProps: {
      titleFormat: locale.fieldDateFormat,
      ...props,
      colNum: WEEK_DAY_COUNT,
      rowNum: 6,
      baseDate,
      headerCells,
      getCellDate,
      getCellText,
      getCellClassName,
      prefixColumn,
      cellSelection: !isWeek,
    },
    headerProps: {
      ...{
        offset: (distance) => generateConfig.addMonth(pickerValue, distance),
        superOffset: (distance) => generateConfig.addYear(pickerValue, distance),
        onChange: onPickerValueChange,
        getStart: (date) => generateConfig.setDate(date, 1),
        getEnd: (date) => {
          let clone = generateConfig.setDate(date, 1);
          clone = generateConfig.addMonth(clone, 1);
          return generateConfig.addDate(clone, -1);
        },
      },
      children: monthYearNodes,
    },
  };
}
function projectMonthPanel(props) {
  const {
    prefixCls,
    locale,
    generateConfig,
    pickerValue,
    disabledDate,
    onPickerValueChange,
    onModeChange,
  } = props;
  const panelPrefixCls = `${prefixCls}-month-panel`;
  const [info] = useInfo(props, "month");
  const baseDate = generateConfig.setMonth(pickerValue, 0);
  const monthsLocale =
    locale.shortMonths ||
    (generateConfig.locale.getShortMonths
      ? generateConfig.locale.getShortMonths(locale.locale)
      : []);
  const getCellDate = (date, offset) => {
    return generateConfig.addMonth(date, offset);
  };
  const getCellText = (date) => {
    const month = generateConfig.getMonth(date);
    return locale.monthFormat
      ? formatValue(date, {
          locale,
          format: locale.monthFormat,
          generateConfig,
        })
      : monthsLocale[month];
  };
  const getCellClassName = () => ({
    [`${prefixCls}-cell-in-view`]: true,
  });
  const mergedDisabledDate = disabledDate
    ? (currentDate, disabledInfo) => {
        const startDate = generateConfig.setDate(currentDate, 1);
        const nextMonthStartDate = generateConfig.setMonth(
          startDate,
          generateConfig.getMonth(startDate) + 1,
        );
        const endDate = generateConfig.addDate(nextMonthStartDate, -1);
        return disabledDate(startDate, disabledInfo) && disabledDate(endDate, disabledInfo);
      }
    : null;
  const yearNode = viewOps.createElement(
    "button",
    {
      type: "button",
      key: "year",
      "aria-label": locale.yearSelect,
      onClick: () => {
        onModeChange("year");
      },
      tabIndex: -1,
      className: `${prefixCls}-year-btn`,
    },
    formatValue(pickerValue, {
      locale,
      format: locale.yearFormat,
      generateConfig,
    }),
  );
  return {
    info,
    className: panelPrefixCls,
    bodyProps: {
      ...props,
      disabledDate: mergedDisabledDate,
      titleFormat: locale.fieldMonthFormat,
      colNum: 3,
      rowNum: 4,
      baseDate,
      getCellDate,
      getCellText,
      getCellClassName,
    },
    headerProps: {
      ...{
        superOffset: (distance) => generateConfig.addYear(pickerValue, distance),
        onChange: onPickerValueChange,
        getStart: (date) => generateConfig.setMonth(date, 0),
        getEnd: (date) => generateConfig.setMonth(date, 11),
      },
      children: yearNode,
    },
  };
}
function projectYearPanel(props) {
  const {
    prefixCls,
    locale,
    generateConfig,
    pickerValue,
    disabledDate,
    onPickerValueChange,
    onModeChange,
  } = props;
  const panelPrefixCls = `${prefixCls}-year-panel`;
  const [info] = useInfo(props, "year");
  const getStartYear = (date) => {
    const startYear = Math.floor(generateConfig.getYear(date) / 10) * 10;
    return generateConfig.setYear(date, startYear);
  };
  const getEndYear = (date) => {
    const startYear = getStartYear(date);
    return generateConfig.addYear(startYear, 9);
  };
  const startYearDate = getStartYear(pickerValue);
  const endYearDate = getEndYear(pickerValue);
  const baseDate = generateConfig.addYear(startYearDate, -1);
  const getCellDate = (date, offset) => {
    return generateConfig.addYear(date, offset);
  };
  const getCellText = (date) => {
    return formatValue(date, {
      locale,
      format: locale.cellYearFormat,
      generateConfig,
    });
  };
  const getCellClassName = (date) => {
    return {
      [`${prefixCls}-cell-in-view`]:
        isSameYear(generateConfig, date, startYearDate) ||
        isSameYear(generateConfig, date, endYearDate) ||
        isInRange(generateConfig, startYearDate, endYearDate, date),
    };
  };
  const mergedDisabledDate = disabledDate
    ? (currentDate, disabledInfo) => {
        const startMonth = generateConfig.setMonth(currentDate, 0);
        const startDate = generateConfig.setDate(startMonth, 1);
        const endMonth = generateConfig.addYear(startDate, 1);
        const endDate = generateConfig.addDate(endMonth, -1);
        return disabledDate(startDate, disabledInfo) && disabledDate(endDate, disabledInfo);
      }
    : null;
  const yearNode = viewOps.createElement(
    "button",
    {
      type: "button",
      key: "decade",
      "aria-label": locale.decadeSelect,
      onClick: () => {
        onModeChange("decade");
      },
      tabIndex: -1,
      className: `${prefixCls}-decade-btn`,
    },
    formatValue(startYearDate, {
      locale,
      format: locale.yearFormat,
      generateConfig,
    }),
    "-",
    formatValue(endYearDate, {
      locale,
      format: locale.yearFormat,
      generateConfig,
    }),
  );
  return {
    info,
    className: panelPrefixCls,
    bodyProps: {
      ...props,
      disabledDate: mergedDisabledDate,
      titleFormat: locale.fieldYearFormat,
      colNum: 3,
      rowNum: 4,
      baseDate,
      getCellDate,
      getCellText,
      getCellClassName,
    },
    headerProps: {
      ...{
        superOffset: (distance) => generateConfig.addYear(pickerValue, distance * 10),
        onChange: onPickerValueChange,
        getStart: getStartYear,
        getEnd: getEndYear,
      },
      children: yearNode,
    },
  };
}
function projectDecadePanel(props) {
  const { prefixCls, locale, generateConfig, pickerValue, disabledDate, onPickerValueChange } =
    props;
  const panelPrefixCls = `${prefixCls}-decade-panel`;
  const [info] = useInfo(props, "decade");
  const getStartYear = (date) => {
    const startYear = Math.floor(generateConfig.getYear(date) / 100) * 100;
    return generateConfig.setYear(date, startYear);
  };
  const getEndYear = (date) => {
    const startYear = getStartYear(date);
    return generateConfig.addYear(startYear, 99);
  };
  const startYearDate = getStartYear(pickerValue);
  const endYearDate = getEndYear(pickerValue);
  const baseDate = generateConfig.addYear(startYearDate, -10);
  const getCellDate = (date, offset) => {
    return generateConfig.addYear(date, offset * 10);
  };
  const getCellText = (date) => {
    const cellYearFormat = locale.cellYearFormat;
    const startYearStr = formatValue(date, {
      locale,
      format: cellYearFormat,
      generateConfig,
    });
    const endYearStr = formatValue(generateConfig.addYear(date, 9), {
      locale,
      format: cellYearFormat,
      generateConfig,
    });
    return `${startYearStr}-${endYearStr}`;
  };
  const getCellClassName = (date) => {
    return {
      [`${prefixCls}-cell-in-view`]:
        isSameDecade(generateConfig, date, startYearDate) ||
        isSameDecade(generateConfig, date, endYearDate) ||
        isInRange(generateConfig, startYearDate, endYearDate, date),
    };
  };
  const mergedDisabledDate = disabledDate
    ? (currentDate, disabledInfo) => {
        const baseStartDate = generateConfig.setDate(currentDate, 1);
        const baseStartMonth = generateConfig.setMonth(baseStartDate, 0);
        const baseStartYear = generateConfig.setYear(
          baseStartMonth,
          Math.floor(generateConfig.getYear(baseStartMonth) / 10) * 10,
        );
        const baseEndYear = generateConfig.addYear(baseStartYear, 10);
        const baseEndDate = generateConfig.addDate(baseEndYear, -1);
        return disabledDate(baseStartYear, disabledInfo) && disabledDate(baseEndDate, disabledInfo);
      }
    : null;
  const yearNode = `${formatValue(startYearDate, {
    locale,
    format: locale.yearFormat,
    generateConfig,
  })}-${formatValue(endYearDate, {
    locale,
    format: locale.yearFormat,
    generateConfig,
  })}`;
  return {
    info,
    className: panelPrefixCls,
    bodyProps: {
      ...props,
      disabledDate: mergedDisabledDate,
      colNum: 3,
      rowNum: 4,
      baseDate,
      getCellDate,
      getCellText,
      getCellClassName,
    },
    headerProps: {
      ...{
        superOffset: (distance) => generateConfig.addYear(pickerValue, distance * 100),
        onChange: onPickerValueChange,
        getStart: getStartYear,
        getEnd: getEndYear,
      },
      children: yearNode,
    },
  };
}
function projectQuarterPanel(props) {
  const { prefixCls, locale, generateConfig, pickerValue, onPickerValueChange, onModeChange } =
    props;
  const panelPrefixCls = `${prefixCls}-quarter-panel`;
  const [info] = useInfo(props, "quarter");
  const baseDate = generateConfig.setMonth(pickerValue, 0);
  const getCellDate = (date, offset) => {
    return generateConfig.addMonth(date, offset * 3);
  };
  const getCellText = (date) => {
    return formatValue(date, {
      locale,
      format: locale.cellQuarterFormat,
      generateConfig,
    });
  };
  const getCellClassName = () => ({
    [`${prefixCls}-cell-in-view`]: true,
  });
  const yearNode = viewOps.createElement(
    "button",
    {
      type: "button",
      key: "year",
      "aria-label": locale.yearSelect,
      onClick: () => {
        onModeChange("year");
      },
      tabIndex: -1,
      className: `${prefixCls}-year-btn`,
    },
    formatValue(pickerValue, {
      locale,
      format: locale.yearFormat,
      generateConfig,
    }),
  );
  return {
    info,
    className: panelPrefixCls,
    bodyProps: {
      ...props,
      titleFormat: locale.fieldQuarterFormat,
      colNum: 4,
      rowNum: 1,
      baseDate,
      getCellDate,
      getCellText,
      getCellClassName,
    },
    headerProps: {
      ...{
        superOffset: (distance) => generateConfig.addYear(pickerValue, distance),
        onChange: onPickerValueChange,
        getStart: (date) => generateConfig.setMonth(date, 0),
        getEnd: (date) => generateConfig.setMonth(date, 11),
      },
      children: yearNode,
    },
  };
}
function projectWeekPanel(props) {
  const { prefixCls, generateConfig, locale, value, hoverValue, hoverRangeValue } = props;
  const localeName = locale.locale;
  const rowPrefixCls = `${prefixCls}-week-panel-row`;
  const rowClassName = (currentDate) => {
    const rangeCls = {};
    if (hoverRangeValue) {
      const [rangeStart, rangeEnd] = hoverRangeValue;
      const isRangeStart = isSameWeek(generateConfig, localeName, rangeStart, currentDate);
      const isRangeEnd = isSameWeek(generateConfig, localeName, rangeEnd, currentDate);
      rangeCls[`${rowPrefixCls}-range-start`] = isRangeStart;
      rangeCls[`${rowPrefixCls}-range-end`] = isRangeEnd;
      rangeCls[`${rowPrefixCls}-range-hover`] =
        !isRangeStart &&
        !isRangeEnd &&
        isInRange(generateConfig, rangeStart, rangeEnd, currentDate);
    }
    if (hoverValue) {
      rangeCls[`${rowPrefixCls}-hover`] = hoverValue.some((date) =>
        isSameWeek(generateConfig, localeName, currentDate, date),
      );
    }
    return joinClasses(
      rowPrefixCls,
      {
        [`${rowPrefixCls}-selected`]:
          !hoverRangeValue && isSameWeek(generateConfig, localeName, value, currentDate),
      },
      // Patch for hover range
      rangeCls,
    );
  };
  return projectDatePanel({ ...props, mode: "week", panelName: "week", rowClassName });
}
function sourcePanelBody(props, usePanelContext, probeOnly) {
  const {
    rowNum,
    colNum,
    baseDate,
    getCellDate,
    prefixColumn,
    rowClassName,
    titleFormat,
    getCellText,
    getCellClassName,
    headerCells,
    cellSelection = true,
    disabledDate,
  } = props;
  const {
    prefixCls,
    classNames,
    styles,
    panelType: type,
    now,
    disabledDate: contextDisabledDate,
    cellRender,
    onHover,
    hoverValue,
    hoverRangeValue,
    generateConfig,
    values,
    locale,
    onSelect,
  } = usePanelContext();
  const mergedDisabledDate = disabledDate || contextDisabledDate;
  const cellPrefixCls = `${prefixCls}-cell`;
  const { onCellDblClick } = viewOps.useContext(PickerHackContext);
  const matchValues = (date) =>
    values.some(
      (singleValue) => singleValue && isSame(generateConfig, locale, date, singleValue, type),
    );
  const rows = [];
  for (let row = 0; row < rowNum; row += 1) {
    const rowNode = [];
    let rowStartDate;
    for (let col = 0; col < colNum; col += 1) {
      const offset = row * colNum + col;
      const currentDate = getCellDate(baseDate, offset);
      const disabled =
        mergedDisabledDate == null
          ? void 0
          : mergedDisabledDate(currentDate, {
              type,
            });
      if (col === 0) {
        rowStartDate = currentDate;
        if (prefixColumn) {
          rowNode.push(prefixColumn(rowStartDate));
        }
      }
      // Probe the identical cells (including week numbers) in source order,
      // without building titles, class names, event handlers or render nodes.
      if (probeOnly) continue;
      let inRange = false;
      let rangeStart = false;
      let rangeEnd = false;
      if (cellSelection && hoverRangeValue) {
        const [hoverStart, hoverEnd] = hoverRangeValue;
        inRange = isInRange(generateConfig, hoverStart, hoverEnd, currentDate);
        rangeStart = isSame(generateConfig, locale, currentDate, hoverStart, type);
        rangeEnd = isSame(generateConfig, locale, currentDate, hoverEnd, type);
      }
      const title = titleFormat
        ? formatValue(currentDate, {
            locale,
            format: titleFormat,
            generateConfig,
          })
        : void 0;
      const inner = viewOps.createElement(
        "div",
        { className: `${cellPrefixCls}-inner` },
        getCellText(currentDate),
      );
      rowNode.push(
        viewOps.createElement(
          "td",
          {
            key: col,
            title,
            className: joinClasses(cellPrefixCls, classNames.item, {
              [`${cellPrefixCls}-disabled`]: disabled,
              [`${cellPrefixCls}-hover`]: (hoverValue || []).some((date) =>
                isSame(generateConfig, locale, currentDate, date, type),
              ),
              [`${cellPrefixCls}-in-range`]: inRange && !rangeStart && !rangeEnd,
              [`${cellPrefixCls}-range-start`]: rangeStart,
              [`${cellPrefixCls}-range-end`]: rangeEnd,
              [`${prefixCls}-cell-selected`]:
                !hoverRangeValue && // WeekPicker use row instead
                type !== "week" &&
                matchValues(currentDate),
              ...getCellClassName(currentDate),
            }),
            style: styles.item,
            onClick: () => {
              if (!disabled) {
                onSelect(currentDate);
              }
            },
            onDoubleClick: () => {
              if (!disabled && onCellDblClick) {
                onCellDblClick();
              }
            },
            onMouseEnter: () => {
              if (!disabled) {
                onHover == null ? void 0 : onHover(currentDate);
              }
            },
            onMouseLeave: () => {
              if (!disabled) {
                onHover == null ? void 0 : onHover(null);
              }
            },
          },
          cellRender
            ? cellRender(currentDate, {
                prefixCls,
                originNode: inner,
                today: now,
                type,
                locale,
              })
            : inner,
        ),
      );
    }
    if (probeOnly) continue;
    rows.push(
      viewOps.createElement(
        "tr",
        { key: row, className: rowClassName == null ? void 0 : rowClassName(rowStartDate) },
        rowNode,
      ),
    );
  }
  if (probeOnly) return;
  return viewOps.createElement(
    "div",
    { className: joinClasses(`${prefixCls}-body`, classNames.body), style: styles.body },
    viewOps.createElement(
      "table",
      { className: joinClasses(`${prefixCls}-content`, classNames.content), style: styles.content },
      isNonNullable(headerCells) &&
        viewOps.createElement("thead", null, viewOps.createElement("tr", null, headerCells)),
      viewOps.createElement("tbody", null, rows),
    ),
  );
}
const HIDDEN_STYLE = {
  visibility: "hidden",
};
function sourcePanelHeader(props, usePanelContext, PickerHackContext) {
  const { offset, superOffset, onChange, getStart, getEnd, children } = props;
  const {
    prefixCls,
    classNames,
    styles,
    // Icons
    prevIcon = "‹",
    nextIcon = "›",
    superPrevIcon = "«",
    superNextIcon = "»",
    // Limitation
    minDate,
    maxDate,
    generateConfig,
    locale,
    pickerValue,
    panelType: type,
  } = usePanelContext();
  const headerPrefixCls = `${prefixCls}-header`;
  const { hidePrev, hideNext, hideHeader } = viewOps.useContext(PickerHackContext);
  const disabledOffsetPrev = (() => {
    if (!minDate || !offset || !getEnd) {
      return false;
    }
    const prevPanelLimitDate = getEnd(offset(-1, pickerValue));
    return !isSameOrAfter(generateConfig, locale, prevPanelLimitDate, minDate, type);
  })();
  const disabledSuperOffsetPrev = (() => {
    if (!minDate || !superOffset || !getEnd) {
      return false;
    }
    const prevPanelLimitDate = getEnd(superOffset(-1, pickerValue));
    return !isSameOrAfter(generateConfig, locale, prevPanelLimitDate, minDate, type);
  })();
  const disabledOffsetNext = (() => {
    if (!maxDate || !offset || !getStart) {
      return false;
    }
    const nextPanelLimitDate = getStart(offset(1, pickerValue));
    return !isSameOrAfter(generateConfig, locale, maxDate, nextPanelLimitDate, type);
  })();
  const disabledSuperOffsetNext = (() => {
    if (!maxDate || !superOffset || !getStart) {
      return false;
    }
    const nextPanelLimitDate = getStart(superOffset(1, pickerValue));
    return !isSameOrAfter(generateConfig, locale, maxDate, nextPanelLimitDate, type);
  })();
  const onOffset = (distance) => {
    if (offset) {
      onChange(offset(distance, pickerValue));
    }
  };
  const onSuperOffset = (distance) => {
    if (superOffset) {
      onChange(superOffset(distance, pickerValue));
    }
  };
  if (hideHeader) {
    return null;
  }
  const prevBtnCls = `${headerPrefixCls}-prev-btn`;
  const nextBtnCls = `${headerPrefixCls}-next-btn`;
  const superPrevBtnCls = `${headerPrefixCls}-super-prev-btn`;
  const superNextBtnCls = `${headerPrefixCls}-super-next-btn`;
  return viewOps.createElement(
    "div",
    { className: joinClasses(headerPrefixCls, classNames.header), style: styles.header },
    superOffset &&
      viewOps.createElement(
        "button",
        {
          type: "button",
          "aria-label": locale.previousYear,
          onClick: () => onSuperOffset(-1),
          tabIndex: -1,
          className: joinClasses(
            superPrevBtnCls,
            disabledSuperOffsetPrev && `${superPrevBtnCls}-disabled`,
          ),
          disabled: disabledSuperOffsetPrev,
          style: hidePrev ? HIDDEN_STYLE : {},
        },
        superPrevIcon,
      ),
    offset &&
      viewOps.createElement(
        "button",
        {
          type: "button",
          "aria-label": locale.previousMonth,
          onClick: () => onOffset(-1),
          tabIndex: -1,
          className: joinClasses(prevBtnCls, disabledOffsetPrev && `${prevBtnCls}-disabled`),
          disabled: disabledOffsetPrev,
          style: hidePrev ? HIDDEN_STYLE : {},
        },
        prevIcon,
      ),
    viewOps.createElement("div", { className: `${headerPrefixCls}-view` }, children),
    offset &&
      viewOps.createElement(
        "button",
        {
          type: "button",
          "aria-label": locale.nextMonth,
          onClick: () => onOffset(1),
          tabIndex: -1,
          className: joinClasses(nextBtnCls, disabledOffsetNext && `${nextBtnCls}-disabled`),
          disabled: disabledOffsetNext,
          style: hideNext ? HIDDEN_STYLE : {},
        },
        nextIcon,
      ),
    superOffset &&
      viewOps.createElement(
        "button",
        {
          type: "button",
          "aria-label": locale.nextYear,
          onClick: () => onSuperOffset(1),
          tabIndex: -1,
          className: joinClasses(
            superNextBtnCls,
            disabledSuperOffsetNext && `${superNextBtnCls}-disabled`,
          ),
          disabled: disabledSuperOffsetNext,
          style: hideNext ? HIDDEN_STYLE : {},
        },
        superNextIcon,
      ),
  );
}

const modes = ["date", "month", "year", "decade", "quarter", "week"];
function checkMode(mode) {
  if (!modes.includes(mode)) throw Error("picker panel: unsupported mode");
  return mode;
}
export function createPanelEnvironment(input) {
  const engine = createDateEngine(
    { now: input.now, locale: input.locale.locale },
    { immutableInputs: true },
  );
  const get = (name) => (date) => engine.fields(date)[name];
  const generateConfig = {
    getNow: () => engine.now(),
    withTime: engine.withTime,
    getYear: get("year"),
    getMonth: (date) => engine.fields(date).month - 1,
    getDate: get("day"),
    getHour: get("hour"),
    getMinute: get("minute"),
    getSecond: get("second"),
    getMillisecond: get("millisecond"),
    addYear: (date, n) => engine.add(date, "year", n),
    addMonth: (date, n) => engine.add(date, "month", n),
    addDate: (date, n) => engine.add(date, "date", n),
    setYear: (date, n) => engine.set(date, "year", n),
    setMonth: (date, n) => engine.set(date, "month", n + 1),
    setDate: (date, n) => engine.set(date, "date", n),
    setHour: (date, n) => engine.set(date, "hour", n),
    setMinute: (date, n) => engine.set(date, "minute", n),
    setSecond: (date, n) => engine.set(date, "second", n),
    setMillisecond: (date, n) => engine.set(date, "millisecond", n),
    isValidate: (date) => {
      const value = readDateValue(date);
      if (value.kind === "invalid") return false;
      engine.fields(value);
      return true;
    },
    getWeekDay: (date) => engine.weekDay(date),
    isAfter: (a, b) => engine.isAfter(a, b),
    locale: {
      getWeekFirstDay: () => engine.weekFirstDay(),
      getWeekFirstDate: (_, date) => engine.weekFirstDate(date),
      getWeek: (_, date) => engine.week(date),
      getShortWeekDays: () => engine.shortWeekDays(),
      getShortMonths: () => engine.shortMonths(),
      format: (_, date, format) => engine.format(date, format),
    },
  };
  return { engine, generateConfig };
}
function environment(input, allowTime = false) {
  if (!(allowTime && input.picker === "time" && input.mode === "time")) {
    checkMode(input.mode);
    checkMode(input.picker);
  }
  if (input.picker === "decade") throw Error("picker panel: decade is a view mode");
  const environment = createPanelEnvironment(input),
    pickerValue = readDateValue(input.pickerValue);
  environment.engine.fields(pickerValue);
  if (!Array.isArray(input.values)) throw Error("picker panel: values must be an array");
  for (const value of [
    ...input.values,
    ...(input.hoverValue || []),
    ...(input.hoverRangeValue || []).filter(Boolean),
    ...[input.minDate, input.maxDate].filter(Boolean),
  ]) {
    if (value.kind !== pickerValue.kind) throw Error("picker panel: value domain mismatch");
    environment.engine.fields(value);
  }
  return { ...environment, pickerValue };
}
function flags(values, result = {}) {
  if (Array.isArray(values)) {
    for (const item of values) flags(item, result);
  } else if (typeof values === "string") {
    for (const item of values.split(" ")) result[item] = true;
  } else if (values && typeof values === "object") Object.assign(result, values);
  return result;
}
function nodes(value, predicate, result = []) {
  if (Array.isArray(value)) {
    for (const child of value) nodes(child, predicate, result);
  } else if (value && typeof value === "object") {
    if (predicate(value)) result.push(value);
    else nodes(value.props?.children, predicate, result);
  }
  return result;
}
function textOf(value) {
  if (Array.isArray(value)) return value.map(textOf).join("");
  if (value === null || value === undefined || typeof value === "boolean") return "";
  if (typeof value === "object") return textOf(value.props?.children);
  return String(value);
}
function project(input, projection) {
  const { generateConfig, pickerValue } = environment(input),
    prefixCls = input.prefixCls ?? "ant-picker",
    locale = fillLocale(input.locale),
    calls = [];
  const props = {
    ...input,
    value: input.values[0],
    pickerValue,
    locale,
    generateConfig,
    prefixCls,
    classNames: {},
    styles: {},
    onSelect: () => {},
    onPickerValueChange: (value) => calls.push({ value }),
    onModeChange: (mode, value) => calls.push({ mode, value }),
    cellRender: (value, info) => ({ type: "__picker-cell", props: { value, info } }),
  };
  const creators = {
    date: projectDatePanel,
    month: projectMonthPanel,
    year: projectYearPanel,
    decade: projectDecadePanel,
    quarter: projectQuarterPanel,
    week: projectWeekPanel,
  };
  const projected = creators[input.mode](props);
  if (projection === "probes")
    return sourcePanelBody(projected.bodyProps, () => projected.info, true);
  const headerCells = (projected.bodyProps.headerCells || []).map((cell) => ({
    key: String(cell.key),
    text: textOf(cell.props.children),
    ...(cell.props.children?.props?.style ? { labelStyle: cell.props.children.props.style } : {}),
  }));
  if (projection === "headers") return headerCells;
  if (projected.bodyProps.prefixColumn) {
    const prefix = projected.bodyProps.prefixColumn;
    projected.bodyProps.prefixColumn = (value) => ({ ...prefix(value), cellValue: value });
  }
  const tree = sourcePanelBody(projected.bodyProps, () => projected.info),
    rows = [];
  for (const row of nodes(tree, (node) => node.type === "tr")) {
    const cells = [],
      result = {
        key: String(row.key),
        ...(row.props.className === undefined
          ? {}
          : {
              className: Object.entries(flags(row.props.className))
                .filter(([, enabled]) => enabled)
                .map(([name]) => name)
                .join(" "),
            }),
        cells,
      };
    for (const cell of nodes(row.props.children, (node) => node.type === "td")) {
      const classes = flags(cell.props.className);
      if (classes[`${prefixCls}-cell-week`]) {
        result.week = {
          value: readDateValue(cell.cellValue),
          text: textOf(cell.props.children),
          className: Object.entries(classes)
            .filter(([, enabled]) => enabled)
            .map(([name]) => name)
            .join(" "),
          disabled: !!classes[`${prefixCls}-cell-disabled`],
        };
        continue;
      }
      const marker = nodes(cell, (node) => node.type === "__picker-cell")[0],
        info = marker.props.info,
        item = {
          key: String(cell.key),
          value: readDateValue(marker.props.value),
          text: textOf(info.originNode),
          type: input.mode,
        };
      for (const [key, suffix] of Object.entries({
        inView: "in-view",
        selected: "selected",
        today: "today",
        disabled: "disabled",
        hover: "hover",
        inRange: "in-range",
        rangeStart: "range-start",
        rangeEnd: "range-end",
      }))
        item[key] = !!classes[`${prefixCls}-cell-${suffix}`];
      if (cell.props.title !== undefined) item.title = cell.props.title;
      cells.push(item);
    }
    if (cells.length) rows.push(result);
  }
  const headerTree = sourcePanelHeader(projected.headerProps, () => projected.info, {
      hideHeader: input.hideHeader,
      hidePrev: input.hidePrev,
      hideNext: input.hideNext,
    }),
    actions = [],
    views = [];
  if (headerTree) {
    for (const button of nodes(headerTree, (node) => node.type === "button")) {
      const classes = flags(button.props.className),
        keys = { superPrev: "super-prev", prev: "prev", next: "next", superNext: "super-next" },
        key = Object.keys(keys).find((key) => classes[`${prefixCls}-header-${keys[key]}-btn`]);
      if (!key) continue;
      calls.length = 0;
      button.props.onClick();
      actions.push({
        key,
        ...(button.props["aria-label"] === undefined ? {} : { label: button.props["aria-label"] }),
        disabled: !!button.props.disabled,
        hidden: button.props.style?.visibility === "hidden",
        value: readDateValue(calls[0].value),
      });
    }
    const view = nodes(
      headerTree,
      (node) => flags(node.props?.className)[`${prefixCls}-header-view`],
    )[0];
    for (const child of (Array.isArray(view?.props.children)
      ? view.props.children
      : [view?.props.children]
    ).flat()) {
      if (child === undefined || child === null) continue;
      const entry = { key: String(child.key ?? views.length), text: textOf(child) };
      if (child.props?.["aria-label"] !== undefined) entry.label = child.props["aria-label"];
      if (child.props?.onClick) {
        calls.length = 0;
        child.props.onClick();
        if (calls[0]?.mode !== undefined) entry.mode = calls[0].mode;
        if (calls[0]?.value !== undefined) entry.value = readDateValue(calls[0].value);
      }
      views.push(entry);
    }
  }
  return {
    type: input.mode,
    className: Object.entries(flags(projected.className))
      .filter(([, enabled]) => enabled)
      .map(([name]) => name)
      .join(" "),
    headers: headerCells.map((cell) => cell.text),
    headerCells,
    rows,
    header: { actions, views },
  };
}

export { fillTime, formatValue, isSame, isSameTimestamp };
export function buildHeaderCells(input) {
  return project(input, "headers");
}
export function probePanel(input) {
  project(input, "probes");
}
export function buildPanel(input) {
  return project(input);
}
export function eventPlan(input, action) {
  const { generateConfig, pickerValue } = environment(input, true),
    locale = fillLocale(input.locale),
    picker = input.picker,
    mergedMode = input.mode,
    mergedValue = input.values,
    multiple = !!input.multiple,
    toggleDates = useToggleDates(generateConfig, locale, picker);
  let values = [...mergedValue],
    nextPickerValue = pickerValue,
    nextMode = mergedMode;
  const events = [],
    useEvent = (fn) => fn,
    setMergedValue = (value) => {
      values = value;
    },
    setInternalPickerValue = (value) => {
      nextPickerValue = value;
    },
    setMergedMode = (value) => {
      nextMode = value;
    },
    onChange = (value) =>
      events.push({
        type: "change",
        value: Array.isArray(value) ? value.map(readDateValue) : readDateValue(value),
      }),
    onSelect = (value) => events.push({ type: "select", value: readDateValue(value) }),
    onPickerValueChange = (value) =>
      events.push({ type: "pickerValueChange", value: readDateValue(value) }),
    onPanelChange = (value, mode) =>
      events.push({
        type: "panelChange",
        ...(value === undefined ? {} : { value: readDateValue(value) }),
        mode,
      }),
    internalPicker = picker;
  const triggerChange = useEvent((nextValue) => {
    setMergedValue(nextValue);
    if (
      onChange &&
      (nextValue === null ||
        mergedValue.length !== nextValue.length ||
        mergedValue.some(
          (ori, index) => !isSame(generateConfig, locale, ori, nextValue[index], internalPicker),
        ))
    ) {
      onChange == null ? void 0 : onChange(multiple ? nextValue : nextValue[0]);
    }
  });
  const onInternalSelect = useEvent((newDate) => {
    onSelect == null ? void 0 : onSelect(newDate);
    if (mergedMode === picker) {
      const nextValues = multiple ? toggleDates(mergedValue, newDate) : [newDate];
      triggerChange(nextValues);
    }
  });
  const triggerPanelChange = (viewDate, nextMode) => {
    onPanelChange == null ? void 0 : onPanelChange(viewDate || pickerValue, nextMode || mergedMode);
  };
  const setPickerValue = (nextPickerValue, triggerPanelEvent = false) => {
    setInternalPickerValue(nextPickerValue);
    onPickerValueChange == null ? void 0 : onPickerValueChange(nextPickerValue);
    if (triggerPanelEvent) {
      triggerPanelChange(nextPickerValue);
    }
  };
  const triggerModeChange = (nextMode, viewDate) => {
    setMergedMode(nextMode);
    if (viewDate) {
      setPickerValue(viewDate);
    }
    triggerPanelChange(viewDate, nextMode);
  };
  const onPanelValueSelect = (nextValue) => {
    onInternalSelect(nextValue);
    setPickerValue(nextValue);
    if (mergedMode !== picker) {
      const decadeYearQueue = ["decade", "year"];
      const decadeYearMonthQueue = [...decadeYearQueue, "month"];
      const pickerQueue = {
        quarter: [...decadeYearQueue, "quarter"],
        week: [...decadeYearMonthQueue, "week"],
        date: [...decadeYearMonthQueue, "date"],
      };
      const queue = pickerQueue[picker] || decadeYearMonthQueue;
      const index = queue.indexOf(mergedMode);
      const nextMode = queue[index + 1];
      if (nextMode) {
        triggerModeChange(nextMode, nextValue);
      }
    }
  };

  if (action.type === "select") onPanelValueSelect(readDateValue(action.value));
  else if (action.type === "pickerValue")
    setPickerValue(readDateValue(action.value), !!action.triggerPanelEvent);
  else if (action.type === "mode")
    triggerModeChange(
      checkMode(action.mode),
      action.value === undefined ? undefined : readDateValue(action.value),
    );
  else if (action.type === "header") {
    const button = buildPanel(input).header.actions.find((button) => button.key === action.key);
    if (!button) throw Error("picker panel: unavailable header action");
    if (!button.disabled && !button.hidden) setPickerValue(button.value, true);
  } else throw Error("picker panel: unsupported action");
  return {
    values: values.map(readDateValue),
    pickerValue: readDateValue(nextPickerValue),
    mode: nextMode,
    events,
  };
}
