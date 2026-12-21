import { readDateValue } from "../../internal/datevalue/native_gen.mjs";
import {
  createPanelEnvironment,
  fillLocale,
  probePanel as probeSharedPanel,
  buildPanel as sharedPanel,
} from "../../internal/pickerpanel/model.mjs";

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
};
const joinClasses = (...values) => values;
const _isNonNullable = (value) => value !== null && value !== undefined;
const isFunction = (value) => typeof value === "function";

const YEAR_SELECT_OFFSET = 10;
const YEAR_SELECT_TOTAL = 20;
function projectYearSelect(props) {
  const { validRange, generateConfig, locale, value, onChange } = props;
  const year = generateConfig.getYear(value || generateConfig.getNow());
  let start = year - YEAR_SELECT_OFFSET;
  let end = start + YEAR_SELECT_TOTAL;
  if (validRange) {
    start = generateConfig.getYear(validRange[0]);
    end = generateConfig.getYear(validRange[1]) + 1;
  }
  const suffix = locale && locale.year === "年" ? "年" : "";
  const options = [];
  for (let index = start; index < end; index++) {
    options.push({
      label: `${index}${suffix}`,
      value: index,
    });
  }
  return {
    options,
    selected: year,
    onChange: (numYear) => {
      let newDate = generateConfig.setYear(value, numYear);
      if (validRange) {
        const [startDate, endDate] = validRange;
        const newYear = generateConfig.getYear(newDate);
        const newMonth = generateConfig.getMonth(newDate);
        if (
          newYear === generateConfig.getYear(endDate) &&
          newMonth > generateConfig.getMonth(endDate)
        ) {
          newDate = generateConfig.setMonth(newDate, generateConfig.getMonth(endDate));
        }
        if (
          newYear === generateConfig.getYear(startDate) &&
          newMonth < generateConfig.getMonth(startDate)
        ) {
          newDate = generateConfig.setMonth(newDate, generateConfig.getMonth(startDate));
        }
      }
      onChange(newDate);
    },
  };
}
function projectMonthSelect(props) {
  const { validRange, value, generateConfig, locale, onChange } = props;
  const month = generateConfig.getMonth(value || generateConfig.getNow());
  let start = 0;
  let end = 11;
  if (validRange) {
    const [rangeStart, rangeEnd] = validRange;
    const currentYear = generateConfig.getYear(value);
    if (generateConfig.getYear(rangeEnd) === currentYear) {
      end = generateConfig.getMonth(rangeEnd);
    }
    if (generateConfig.getYear(rangeStart) === currentYear) {
      start = generateConfig.getMonth(rangeStart);
    }
  }
  const months = locale.shortMonths || generateConfig.locale.getShortMonths(locale.locale);
  const options = [];
  for (let index = start; index <= end; index += 1) {
    options.push({
      label: months[index],
      value: index,
    });
  }
  return {
    options,
    selected: month,
    onChange: (newMonth) => {
      onChange(generateConfig.setMonth(value, newMonth));
    },
  };
}
const calendarisSameYear = (date1, date2, config) => {
  const { getYear } = config;
  return date1 && date2 && getYear(date1) === getYear(date2);
};
const calendarisSameMonth = (date1, date2, config) => {
  const { getMonth } = config;
  return calendarisSameYear(date1, date2, config) && getMonth(date1) === getMonth(date2);
};
const calendarisSameDate = (date1, date2, config) => {
  const { getDate } = config;
  return calendarisSameMonth(date1, date2, config) && getDate(date1) === getDate(date2);
};

function checkMode(mode) {
  if (mode !== "month" && mode !== "year") throw Error("Calendar: invalid mode");
  return mode;
}
function environment(input) {
  checkMode(input.mode);
  const value = readDateValue(input.value),
    now = readDateValue(input.now);
  const { engine, generateConfig } = createPanelEnvironment({ now, locale: input.locale });
  engine.fields(value);
  if (input.validRange) {
    if (input.validRange.length !== 2) throw Error("Calendar: validRange must have two dates");
    for (const date of input.validRange) {
      if (date.kind !== value.kind) throw Error("Calendar: validRange requires the value domain");
      engine.fields(date);
    }
  }
  return { engine, generateConfig, value, now };
}
function flags(values, result = {}) {
  if (Array.isArray(values)) {
    for (const item of values) flags(item, result);
  } else if (typeof values === "string") {
    for (const item of values.split(" ")) result[item] = true;
  } else if (values && typeof values === "object") {
    Object.assign(result, values);
  }
  return result;
}
function nodes(value, predicate, result = []) {
  if (Array.isArray(value)) {
    for (const child of value) nodes(child, predicate, result);
  } else if (value && typeof value === "object") {
    if (predicate(value)) result.push(value);
    nodes(value.props?.children, predicate, result);
  }
  return result;
}
function textOf(value) {
  if (Array.isArray(value)) return value.map(textOf).join("");
  if (value === null || value === undefined || typeof value === "boolean") return "";
  if (typeof value === "object") return textOf(value.props?.children);
  return String(value);
}
function disabledRule(input, generateConfig, panelMode) {
  const validRange = input.validRange,
    disabledDate = input.disabledDate
      ? (date) => input.disabledDate(readDateValue(date), { type: panelMode })
      : undefined;
  return (date) => {
    const notInRange = validRange
      ? (generateConfig.isAfter(validRange[0], date) &&
          !calendarisSameDate(date, validRange[0], generateConfig)) ||
        (generateConfig.isAfter(date, validRange[1]) &&
          !calendarisSameDate(date, validRange[1], generateConfig))
      : false;
    return notInRange || !!disabledDate?.(date);
  };
}
function defaultContent(date, info, generateConfig, today, prefixCls, calendarPrefixCls, mode) {
  const fullCellRender = undefined,
    dateFullCellRender = undefined,
    monthFullCellRender = undefined,
    cellRender = undefined,
    dateCellRender = undefined,
    monthCellRender = undefined,
    mergedItemContentClassName = undefined,
    mergedItemContentStyle = undefined;
  const dateRender = (date, info) => {
    if (isFunction(fullCellRender)) {
      return fullCellRender(date, info);
    }
    if (isFunction(dateFullCellRender)) {
      return dateFullCellRender(date);
    }
    return viewOps.createElement(
      "div",
      {
        className: joinClasses(`${prefixCls}-cell-inner`, `${calendarPrefixCls}-date`, {
          [`${calendarPrefixCls}-date-today`]: calendarisSameDate(today, date, generateConfig),
        }),
      },
      viewOps.createElement(
        "div",
        {
          className: `${calendarPrefixCls}-date-value`,
        },
        String(generateConfig.getDate(date)).padStart(2, "0"),
      ),
      viewOps.createElement(
        "div",
        {
          className: joinClasses(`${calendarPrefixCls}-date-content`, mergedItemContentClassName),
          style: mergedItemContentStyle,
        },
        isFunction(cellRender) ? cellRender(date, info) : dateCellRender?.(date),
      ),
    );
  };
  const monthRender = (date, info) => {
    if (fullCellRender) {
      return fullCellRender(date, info);
    }
    if (monthFullCellRender) {
      return monthFullCellRender(date);
    }
    const months =
      info.locale.shortMonths || generateConfig.locale.getShortMonths(info.locale.locale);
    return viewOps.createElement(
      "div",
      {
        className: joinClasses(`${prefixCls}-cell-inner`, `${calendarPrefixCls}-date`, {
          [`${calendarPrefixCls}-date-today`]: calendarisSameMonth(today, date, generateConfig),
        }),
      },
      viewOps.createElement(
        "div",
        {
          className: `${calendarPrefixCls}-date-value`,
        },
        months[generateConfig.getMonth(date)],
      ),
      viewOps.createElement(
        "div",
        {
          className: joinClasses(`${calendarPrefixCls}-date-content`, mergedItemContentClassName),
          style: mergedItemContentStyle,
        },
        isFunction(cellRender) ? cellRender(date, info) : monthCellRender?.(date),
      ),
    );
  };
  return (mode === "month" ? dateRender : monthRender)(date, info);
}
function panelInput(input, { generateConfig, value, now }) {
  const type = input.mode === "year" ? "month" : "date",
    locale = fillLocale(input.locale);
  return {
    now,
    locale,
    picker: type,
    mode: type,
    pickerValue: value,
    values: [value],
    showWeek: input.showWeek,
    hideHeader: true,
    disabledDate: disabledRule(input, generateConfig, type),
  };
}
export function probePanel(input) {
  probeSharedPanel(panelInput(input, environment(input)));
}
export function buildPanel(input) {
  const env = environment(input),
    { generateConfig, now } = env,
    prefixCls = "ant-picker",
    calendarPrefixCls = `${prefixCls}-calendar`,
    props = panelInput(input, env),
    { mode: type, locale } = props,
    panel = sharedPanel(props);
  return {
    type,
    headers: panel.headers,
    rows: panel.rows.map((row) => {
      const result = {
        key: row.key,
        cells: row.cells.map((cell) => {
          const content = defaultContent(
              cell.value,
              { locale },
              generateConfig,
              now,
              prefixCls,
              calendarPrefixCls,
              input.mode,
            ),
            label = nodes(
              content,
              (node) => !!flags(node.props?.className)[`${calendarPrefixCls}-date-value`],
            )[0],
            item = {
              key: cell.key,
              value: cell.value,
              text: textOf(label),
              originText: cell.text,
              inView: cell.inView,
              selected: cell.selected,
              today: cell.today,
              contentToday: !!flags(content.props.className)[`${calendarPrefixCls}-date-today`],
              disabled: cell.disabled,
              type: cell.type,
            };
          if (cell.title !== undefined) item.title = cell.title;
          return item;
        }),
      };
      if (row.week) result.week = row.week;
      return result;
    }),
  };
}
function headerParts(input, onChange = () => {}) {
  const { generateConfig, value } = environment(input),
    props = { ...input, value, generateConfig, onChange };
  return { year: projectYearSelect(props), month: projectMonthSelect(props) };
}
export function header(input) {
  const parts = headerParts(input);
  return {
    year: parts.year.selected,
    month: parts.month.selected,
    yearOptions: parts.year.options,
    monthOptions: parts.month.options,
  };
}
export function initial(input) {
  const value = input.value,
    defaultValue = input.defaultValue,
    mode = input.mode,
    generateConfig = { getNow: () => readDateValue(input.now) },
    useControlledState = (initialValue, controlled) => [
      controlled === undefined
        ? typeof initialValue === "function"
          ? initialValue()
          : initialValue
        : controlled,
    ];
  const [mergedValue] = useControlledState(() => defaultValue || generateConfig.getNow(), value),
    [mergedMode] = useControlledState("month", mode);
  return { value: readDateValue(mergedValue), mode: checkMode(mergedMode) };
}
function transition(input, run) {
  const { generateConfig, value: mergedValue } = environment(input),
    mergedMode = input.mode,
    panelMode = mergedMode === "year" ? "month" : "date";
  let nextValue = mergedValue,
    nextMode = mergedMode;
  const events = [],
    setMergedValue = (date) => {
      nextValue = date;
    },
    setMergedMode = (mode) => {
      nextMode = mode;
    },
    onPanelChange = (date, mode) =>
      events.push({ type: "panelChange", value: readDateValue(date), mode }),
    onChange = (date) => events.push({ type: "change", value: readDateValue(date) }),
    onSelect = (date, info) =>
      events.push({ type: "select", value: readDateValue(date), source: info.source });
  const triggerPanelChange = (date, newMode) => {
    onPanelChange?.(date, newMode);
  };

  const triggerChange = (date) => {
    setMergedValue(date);
    if (!calendarisSameDate(date, mergedValue, generateConfig)) {
      // Trigger when month panel switch month
      if (
        (panelMode === "date" && !calendarisSameMonth(date, mergedValue, generateConfig)) ||
        (panelMode === "month" && !calendarisSameYear(date, mergedValue, generateConfig))
      ) {
        triggerPanelChange(date, mergedMode);
      }
      onChange?.(date);
    }
  };

  const triggerModeChange = (newMode) => {
    setMergedMode(newMode);
    triggerPanelChange(mergedValue, newMode);
  };

  const onInternalSelect = (date, source) => {
    triggerChange(date);
    onSelect?.(date, {
      source,
    });
  };

  run({ onInternalSelect, triggerModeChange });
  return { value: readDateValue(nextValue), mode: nextMode, events };
}
export function select(input, value, source) {
  const next = readDateValue(value);
  if (!["year", "month", "date", "customize"].includes(source))
    throw Error("Calendar: invalid select source");
  const { engine } = environment(input);
  engine.fields(next);
  if (next.kind !== input.value.kind) throw Error("Calendar: selection requires the value domain");
  return transition(input, (api) => api.onInternalSelect(next, source));
}
export function changeMode(input, mode) {
  checkMode(mode);
  return transition(input, (api) => api.triggerModeChange(mode));
}
export function headerChange(input, unit, value) {
  if (unit !== "year" && unit !== "month") throw Error("Calendar: invalid header unit");
  if (!Number.isSafeInteger(value)) throw Error("Calendar: header value must be integer");
  let next;
  const parts = headerParts(input, (date) => {
    next = date;
  });
  parts[unit].onChange(value);
  return select(input, next, unit);
}
