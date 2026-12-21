import { epoch, readDateValue } from "../datevalue/native_gen.mjs";
import {
  createPanelEnvironment,
  fillLocale,
  fillTime,
  formatValue,
} from "../pickerpanel/model.mjs";

const viewOps = {
  useState: (value) => [value, () => {}],
  useEffect: () => {},
  useMemo: (fn) => fn(),
  useCallback: (fn) => fn,
  useContext: (value) => value,
  createElement(type, props, ...children) {
    const { key, ...rest } = props || {};
    return {
      type,
      key,
      props: { ...rest, children: children.length === 1 ? children[0] : children },
    };
  },
};
const useEvent = (fn) => fn,
  _warning = () => {},
  isNonNullable = (value) => value !== null && value !== undefined,
  joinClasses = (...values) => values;
const TimeColumn = "__time-column",
  PickerHackContext = {};
// src/utils/miscUtil.ts
function leftPad(str, length, fill = "0") {
  let current = String(str);
  while (current.length < length) {
    current = `${fill}${current}`;
  }
  return current;
}
function toArray(val) {
  if (val === null || val === void 0) {
    return [];
  }
  return Array.isArray(val) ? val : [val];
}
function getRowFormat(picker, locale, format) {
  if (format) {
    return format;
  }
  switch (picker) {
    case "time":
      return locale.fieldTimeFormat;
    case "datetime":
      return locale.fieldDateTimeFormat;
    case "month":
      return locale.fieldMonthFormat;
    case "year":
      return locale.fieldYearFormat;
    case "quarter":
      return locale.fieldQuarterFormat;
    case "week":
      return locale.fieldWeekFormat;
    default:
      return locale.fieldDateFormat;
  }
}
function pickProps(props, keys) {
  const clone = {};
  const mergedKeys = keys || Object.keys(props);
  mergedKeys.forEach((key) => {
    if (props[key] !== void 0) {
      clone[key] = props[key];
    }
  });
  return clone;
}
function emptyDisabled() {
  return [];
}
function generateUnits(
  start,
  end,
  step = 1,
  hideDisabledOptions = false,
  disabledUnits = [],
  pad = 2,
) {
  const units = [];
  const integerStep = step >= 1 ? step | 0 : 1;
  for (let i = start; i <= end; i += integerStep) {
    const disabled = disabledUnits.includes(i);
    if (!disabled || !hideDisabledOptions) {
      units.push({
        label: leftPad(i, pad),
        value: i,
        disabled,
      });
    }
  }
  return units;
}
function useTimeInfo(generateConfig, props = {}, date) {
  const {
    // Show
    use12Hours,
    // Steps
    hourStep = 1,
    minuteStep = 1,
    secondStep = 1,
    millisecondStep = 100,
    // Disabled
    hideDisabledOptions,
    disabledTime,
    disabledHours,
    disabledMinutes,
    disabledSeconds,
  } = props || {};
  const mergedDate = viewOps.useMemo(() => date || generateConfig.getNow(), [date, generateConfig]);

  const getDisabledTimes = viewOps.useCallback(
    (targetDate) => {
      const disabledConfig = (disabledTime == null ? void 0 : disabledTime(targetDate)) || {};
      return [
        disabledConfig.disabledHours || disabledHours || emptyDisabled,
        disabledConfig.disabledMinutes || disabledMinutes || emptyDisabled,
        disabledConfig.disabledSeconds || disabledSeconds || emptyDisabled,
        disabledConfig.disabledMilliseconds || emptyDisabled,
      ];
    },
    [disabledTime, disabledHours, disabledMinutes, disabledSeconds],
  );
  const [
    mergedDisabledHours,
    mergedDisabledMinutes,
    mergedDisabledSeconds,
    mergedDisabledMilliseconds,
  ] = viewOps.useMemo(() => getDisabledTimes(mergedDate), [mergedDate, getDisabledTimes]);
  const getAllUnits = viewOps.useCallback(
    (getDisabledHours, getDisabledMinutes, getDisabledSeconds, getDisabledMilliseconds) => {
      const hours = generateUnits(0, 23, hourStep, hideDisabledOptions, getDisabledHours());
      const rowHourUnits2 = use12Hours
        ? hours.map((unit) => ({
            ...unit,
            label: leftPad(unit.value % 12 || 12, 2),
          }))
        : hours;
      const getMinuteUnits2 = (nextHour) =>
        generateUnits(0, 59, minuteStep, hideDisabledOptions, getDisabledMinutes(nextHour));
      const getSecondUnits2 = (nextHour, nextMinute) =>
        generateUnits(
          0,
          59,
          secondStep,
          hideDisabledOptions,
          getDisabledSeconds(nextHour, nextMinute),
        );
      const getMillisecondUnits2 = (nextHour, nextMinute, nextSecond) =>
        generateUnits(
          0,
          999,
          millisecondStep,
          hideDisabledOptions,
          getDisabledMilliseconds(nextHour, nextMinute, nextSecond),
          3,
        );
      return [rowHourUnits2, getMinuteUnits2, getSecondUnits2, getMillisecondUnits2];
    },
    [hideDisabledOptions, hourStep, use12Hours, millisecondStep, minuteStep, secondStep],
  );
  const [rowHourUnits, getMinuteUnits, getSecondUnits, getMillisecondUnits] = viewOps.useMemo(
    () =>
      getAllUnits(
        mergedDisabledHours,
        mergedDisabledMinutes,
        mergedDisabledSeconds,
        mergedDisabledMilliseconds,
      ),
    [
      getAllUnits,
      mergedDisabledHours,
      mergedDisabledMinutes,
      mergedDisabledSeconds,
      mergedDisabledMilliseconds,
    ],
  );
  const getValidTime = (nextTime, certainDate) => {
    let getCheckHourUnits = () => rowHourUnits;
    let getCheckMinuteUnits = getMinuteUnits;
    let getCheckSecondUnits = getSecondUnits;
    let getCheckMillisecondUnits = getMillisecondUnits;
    if (certainDate) {
      const [
        targetDisabledHours,
        targetDisabledMinutes,
        targetDisabledSeconds,
        targetDisabledMilliseconds,
      ] = getDisabledTimes(certainDate);
      const [
        targetRowHourUnits,
        targetGetMinuteUnits,
        targetGetSecondUnits,
        targetGetMillisecondUnits,
      ] = getAllUnits(
        targetDisabledHours,
        targetDisabledMinutes,
        targetDisabledSeconds,
        targetDisabledMilliseconds,
      );
      getCheckHourUnits = () => targetRowHourUnits;
      getCheckMinuteUnits = targetGetMinuteUnits;
      getCheckSecondUnits = targetGetSecondUnits;
      getCheckMillisecondUnits = targetGetMillisecondUnits;
    }
    const validateDate = findValidateTime(
      nextTime,
      getCheckHourUnits,
      getCheckMinuteUnits,
      getCheckSecondUnits,
      getCheckMillisecondUnits,
      generateConfig,
    );
    return validateDate;
  };
  return [
    // getValidTime
    getValidTime,
    // Units
    rowHourUnits,
    getMinuteUnits,
    getSecondUnits,
    getMillisecondUnits,
  ];
}
// src/PickerPanel/TimePanel/TimePanelBody/util.ts
function findValidateTime(
  date,
  getHourUnits,
  getMinuteUnits,
  getSecondUnits,
  getMillisecondUnits,
  generateConfig,
) {
  let nextDate = date;
  function alignValidate(getUnitValue, setUnitValue, units) {
    let nextValue = generateConfig[getUnitValue](nextDate);
    const nextUnit = units.find((unit) => unit.value === nextValue);
    if (!nextUnit || nextUnit.disabled) {
      const validateUnits = units.filter((unit) => !unit.disabled);
      const reverseEnabledUnits = [...validateUnits].reverse();
      const validateUnit =
        reverseEnabledUnits.find((unit) => unit.value <= nextValue) || validateUnits[0];
      if (validateUnit) {
        nextValue = validateUnit.value;
        nextDate = generateConfig[setUnitValue](nextDate, nextValue);
      }
    }
    return nextValue;
  }
  const nextHour = alignValidate("getHour", "setHour", getHourUnits());
  const nextMinute = alignValidate("getMinute", "setMinute", getMinuteUnits(nextHour));
  const nextSecond = alignValidate("getSecond", "setSecond", getSecondUnits(nextHour, nextMinute));
  alignValidate(
    "getMillisecond",
    "setMillisecond",
    getMillisecondUnits(nextHour, nextMinute, nextSecond),
  );
  return nextDate;
}
function checkShow(format, keywords, show) {
  return show ?? keywords.some((keyword) => format.includes(keyword));
}
const showTimeKeys = [
  // 'format',
  "showNow",
  "showHour",
  "showMinute",
  "showSecond",
  "showMillisecond",
  "use12Hours",
  "hourStep",
  "minuteStep",
  "secondStep",
  "millisecondStep",
  "hideDisabledOptions",
  "defaultValue",
  "disabledHours",
  "disabledMinutes",
  "disabledSeconds",
  "disabledMilliseconds",
  "disabledTime",
  "changeOnScroll",
  "defaultOpenValue",
];
function pickTimeProps(props) {
  const timeProps = pickProps(props, showTimeKeys);
  const { format, picker } = props;
  let propFormat = null;
  if (format) {
    propFormat = format;
    if (Array.isArray(propFormat)) {
      propFormat = propFormat[0];
    }
    propFormat = typeof propFormat === "object" ? propFormat.format : propFormat;
  }
  if (picker === "time") {
    timeProps.format = propFormat;
  }
  return [timeProps, propFormat];
}
function isStringFormat(format) {
  return format && typeof format === "string";
}
function existShowConfig(showHour, showMinute, showSecond, showMillisecond) {
  return [showHour, showMinute, showSecond, showMillisecond].some((show) => show !== void 0);
}
function fillShowConfig(hasShowConfig, showHour, showMinute, showSecond, showMillisecond) {
  let parsedShowHour = showHour;
  let parsedShowMinute = showMinute;
  let parsedShowSecond = showSecond;
  if (
    !hasShowConfig &&
    !parsedShowHour &&
    !parsedShowMinute &&
    !parsedShowSecond &&
    !showMillisecond
  ) {
    parsedShowHour = true;
    parsedShowMinute = true;
    parsedShowSecond = true;
  } else if (hasShowConfig) {
    const existFalse = [parsedShowHour, parsedShowMinute, parsedShowSecond].some(
      (show) => show === false,
    );
    const existTrue = [parsedShowHour, parsedShowMinute, parsedShowSecond].some(
      (show) => show === true,
    );
    const defaultShow = existFalse ? true : !existTrue;
    parsedShowHour = parsedShowHour ?? defaultShow;
    parsedShowMinute = parsedShowMinute ?? defaultShow;
    parsedShowSecond = parsedShowSecond ?? defaultShow;
  }
  return [parsedShowHour, parsedShowMinute, parsedShowSecond, showMillisecond];
}
function getTimeProps(componentProps) {
  const { showTime } = componentProps;
  const [pickedProps, propFormat] = pickTimeProps(componentProps);
  const showTimeConfig = showTime && typeof showTime === "object" ? showTime : {};
  const timeConfig = {
    defaultOpenValue: showTimeConfig.defaultOpenValue || showTimeConfig.defaultValue,
    ...pickedProps,
    ...showTimeConfig,
  };
  const { showMillisecond } = timeConfig;
  let { showHour, showMinute, showSecond } = timeConfig;
  const hasShowConfig = existShowConfig(showHour, showMinute, showSecond, showMillisecond);
  [showHour, showMinute, showSecond] = fillShowConfig(
    hasShowConfig,
    showHour,
    showMinute,
    showSecond,
    showMillisecond,
  );
  return [
    timeConfig,
    {
      ...timeConfig,
      showHour,
      showMinute,
      showSecond,
      showMillisecond,
    },
    timeConfig.format,
    propFormat,
  ];
}
function fillShowTimeConfig(picker, showTimeFormat, propFormat, timeConfig, locale) {
  const isTimePicker = picker === "time";
  if (picker === "datetime" || isTimePicker) {
    const pickedProps = timeConfig;
    const defaultLocaleFormat = getRowFormat(picker, locale, null);
    let baselineFormat = defaultLocaleFormat;
    const formatList = [showTimeFormat, propFormat];
    for (let i = 0; i < formatList.length; i += 1) {
      const format = toArray(formatList[i])[0];
      if (isStringFormat(format)) {
        baselineFormat = format;
        break;
      }
    }
    let { showHour, showMinute, showSecond, showMillisecond } = pickedProps;
    const { use12Hours } = pickedProps;
    const showMeridiem = checkShow(baselineFormat, ["a", "A", "LT", "LLL", "LTS"], use12Hours);
    const hasShowConfig = existShowConfig(showHour, showMinute, showSecond, showMillisecond);
    if (!hasShowConfig) {
      showHour = checkShow(baselineFormat, ["H", "h", "k", "LT", "LLL"]);
      showMinute = checkShow(baselineFormat, ["m", "LT", "LLL"]);
      showSecond = checkShow(baselineFormat, ["s", "LTS"]);
      showMillisecond = checkShow(baselineFormat, ["SSS"]);
    }
    [showHour, showMinute, showSecond] = fillShowConfig(
      hasShowConfig,
      showHour,
      showMinute,
      showSecond,
      showMillisecond,
    );
    const timeFormat =
      showTimeFormat ||
      fillTimeFormat(showHour, showMinute, showSecond, showMillisecond, showMeridiem);
    return {
      ...pickedProps,
      // Format
      format: timeFormat,
      // Show Config
      showHour,
      showMinute,
      showSecond,
      showMillisecond,
      use12Hours: showMeridiem,
    };
  }
  return null;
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
const LIST_LABEL_MAP = {
  hour: (locale) => locale.hourSelect,
  minute: (locale) => locale.minuteSelect,
  second: (locale) => locale.secondSelect,
  millisecond: (locale) => locale.millisecondSelect,
  meridiem: (locale) => locale.meridiemSelect,
};
const toBCP47 = (code) => code.replace(/_/g, "-");
const LIST_ITEM_LABEL_MAP = {
  hour: (value, locale) =>
    value.toLocaleString(toBCP47(locale.locale), {
      style: "unit",
      unit: "hour",
      unitDisplay: "long",
    }),
  minute: (value, locale) =>
    value.toLocaleString(toBCP47(locale.locale), {
      style: "unit",
      unit: "minute",
      unitDisplay: "long",
    }),
  second: (value, locale) =>
    value.toLocaleString(toBCP47(locale.locale), {
      style: "unit",
      unit: "second",
      unitDisplay: "long",
    }),
  millisecond: (value, locale) =>
    value.toLocaleString(toBCP47(locale.locale), {
      style: "unit",
      unit: "millisecond",
      unitDisplay: "long",
    }),
  meridiem: (value) => value.toString(),
};
function sourceTimeBody(props, usePanelContext) {
  const {
    // Show Config
    showHour,
    showMinute,
    showSecond,
    showMillisecond,
    use12Hours: showMeridiem,
    // MISC
    changeOnScroll,
  } = props;
  const {
    prefixCls,
    classNames,
    styles,
    values,
    generateConfig,
    locale,
    onSelect,
    onHover = () => {},
    pickerValue,
  } = usePanelContext();
  const value = (values == null ? void 0 : values[0]) || null;
  const { onCellDblClick } = viewOps.useContext(PickerHackContext);
  const [getValidTime, rowHourUnits, getMinuteUnits, getSecondUnits, getMillisecondUnits] =
    useTimeInfo(generateConfig, props, value);
  const getUnitValue = (func) => {
    const valueUnitVal = value && generateConfig[func](value);
    const pickerUnitValue = pickerValue && generateConfig[func](pickerValue);
    return [valueUnitVal, pickerUnitValue];
  };
  const [hour, pickerHour] = getUnitValue("getHour");
  const [minute, pickerMinute] = getUnitValue("getMinute");
  const [second, pickerSecond] = getUnitValue("getSecond");
  const [millisecond, pickerMillisecond] = getUnitValue("getMillisecond");
  const meridiem = hour === null ? null : isAM(hour) ? "am" : "pm";
  const hourUnits = viewOps.useMemo(() => {
    if (!showMeridiem) {
      return rowHourUnits;
    }
    return isAM(hour)
      ? rowHourUnits.filter((h) => isAM(h.value))
      : rowHourUnits.filter((h) => !isAM(h.value));
  }, [hour, rowHourUnits, showMeridiem]);
  const getEnabled = (units, val) => {
    const enabledUnits = units.filter((unit) => !unit.disabled);
    return (
      val ?? // Fallback to enabled value
      enabledUnits[0]?.value
    );
  };
  const validHour = getEnabled(rowHourUnits, hour);
  const minuteUnits = viewOps.useMemo(() => getMinuteUnits(validHour), [getMinuteUnits, validHour]);
  const validMinute = getEnabled(minuteUnits, minute);
  const secondUnits = viewOps.useMemo(
    () => getSecondUnits(validHour, validMinute),
    [getSecondUnits, validHour, validMinute],
  );
  const validSecond = getEnabled(secondUnits, second);
  const millisecondUnits = viewOps.useMemo(
    () => getMillisecondUnits(validHour, validMinute, validSecond),
    [getMillisecondUnits, validHour, validMinute, validSecond],
  );
  const validMillisecond = getEnabled(millisecondUnits, millisecond);
  const meridiemUnits = viewOps.useMemo(() => {
    if (!showMeridiem) {
      return [];
    }
    const base = generateConfig.getNow();
    const amDate = generateConfig.setHour(base, 9);
    const pmDate = generateConfig.setHour(base, 15);
    const formatMeridiem = (date, defaultLabel) => {
      const { cellMeridiemFormat } = locale;
      return cellMeridiemFormat
        ? formatValue(date, {
            generateConfig,
            locale,
            format: cellMeridiemFormat,
          })
        : defaultLabel;
    };
    return [
      {
        label: formatMeridiem(amDate, "AM"),
        value: "am",
        disabled: rowHourUnits.every((h) => h.disabled || !isAM(h.value)),
      },
      {
        label: formatMeridiem(pmDate, "PM"),
        value: "pm",
        disabled: rowHourUnits.every((h) => h.disabled || isAM(h.value)),
      },
    ];
  }, [rowHourUnits, showMeridiem, generateConfig, locale]);
  const triggerChange = (nextDate) => {
    const validateDate = getValidTime(nextDate);
    onSelect(validateDate);
  };
  const triggerDateTmpl = viewOps.useMemo(() => {
    let tmpl = value || pickerValue || generateConfig.getNow();
    if (isNonNullable(hour)) {
      tmpl = generateConfig.setHour(tmpl, hour);
      tmpl = generateConfig.setMinute(tmpl, minute);
      tmpl = generateConfig.setSecond(tmpl, second);
      tmpl = generateConfig.setMillisecond(tmpl, millisecond);
    } else if (isNonNullable(pickerHour)) {
      tmpl = generateConfig.setHour(tmpl, pickerHour);
      tmpl = generateConfig.setMinute(tmpl, pickerMinute);
      tmpl = generateConfig.setSecond(tmpl, pickerSecond);
      tmpl = generateConfig.setMillisecond(tmpl, pickerMillisecond);
    } else if (isNonNullable(validHour)) {
      tmpl = generateConfig.setHour(tmpl, validHour);
      tmpl = generateConfig.setMinute(tmpl, validMinute);
      tmpl = generateConfig.setSecond(tmpl, validSecond);
      tmpl = generateConfig.setMillisecond(tmpl, validMillisecond);
    }
    return tmpl;
  }, [
    value,
    pickerValue,
    hour,
    minute,
    second,
    millisecond,
    validHour,
    validMinute,
    validSecond,
    validMillisecond,
    pickerHour,
    pickerMinute,
    pickerSecond,
    pickerMillisecond,
    generateConfig,
  ]);
  const fillColumnValue = (val, func) => {
    if (val === null) {
      return null;
    }
    return generateConfig[func](triggerDateTmpl, val);
  };
  const getNextHourTime = (val) => fillColumnValue(val, "setHour");
  const getNextMinuteTime = (val) => fillColumnValue(val, "setMinute");
  const getNextSecondTime = (val) => fillColumnValue(val, "setSecond");
  const getNextMillisecondTime = (val) => fillColumnValue(val, "setMillisecond");
  const getMeridiemTime = (val) => {
    if (val === null) {
      return null;
    }
    if (val === "am" && !isAM(hour)) {
      return generateConfig.setHour(triggerDateTmpl, hour - 12);
    } else if (val === "pm" && isAM(hour)) {
      return generateConfig.setHour(triggerDateTmpl, hour + 12);
    }
    return triggerDateTmpl;
  };
  const onHourChange = (val) => {
    triggerChange(getNextHourTime(val));
  };
  const onMinuteChange = (val) => {
    triggerChange(getNextMinuteTime(val));
  };
  const onSecondChange = (val) => {
    triggerChange(getNextSecondTime(val));
  };
  const onMillisecondChange = (val) => {
    triggerChange(getNextMillisecondTime(val));
  };
  const onMeridiemChange = (val) => {
    triggerChange(getMeridiemTime(val));
  };
  const onHourHover = (val) => {
    onHover(getNextHourTime(val));
  };
  const onMinuteHover = (val) => {
    onHover(getNextMinuteTime(val));
  };
  const onSecondHover = (val) => {
    onHover(getNextSecondTime(val));
  };
  const onMillisecondHover = (val) => {
    onHover(getNextMillisecondTime(val));
  };
  const onMeridiemHover = (val) => {
    onHover(getMeridiemTime(val));
  };
  const sharedColumnProps = {
    onDblClick: onCellDblClick,
    changeOnScroll,
  };
  return viewOps.createElement(
    "div",
    { className: joinClasses(`${prefixCls}-content`, classNames.content), style: styles.content },
    showHour &&
      viewOps.createElement(TimeColumn, {
        units: hourUnits,
        value: hour,
        optionalValue: pickerHour,
        type: "hour",
        onChange: onHourChange,
        onHover: onHourHover,
        ...sharedColumnProps,
      }),
    showMinute &&
      viewOps.createElement(TimeColumn, {
        units: minuteUnits,
        value: minute,
        optionalValue: pickerMinute,
        type: "minute",
        onChange: onMinuteChange,
        onHover: onMinuteHover,
        ...sharedColumnProps,
      }),
    showSecond &&
      viewOps.createElement(TimeColumn, {
        units: secondUnits,
        value: second,
        optionalValue: pickerSecond,
        type: "second",
        onChange: onSecondChange,
        onHover: onSecondHover,
        ...sharedColumnProps,
      }),
    showMillisecond &&
      viewOps.createElement(TimeColumn, {
        units: millisecondUnits,
        value: millisecond,
        optionalValue: pickerMillisecond,
        type: "millisecond",
        onChange: onMillisecondChange,
        onHover: onMillisecondHover,
        ...sharedColumnProps,
      }),
    showMeridiem &&
      viewOps.createElement(TimeColumn, {
        units: meridiemUnits,
        value: meridiem,
        type: "meridiem",
        onChange: onMeridiemChange,
        onHover: onMeridiemHover,
        ...sharedColumnProps,
      }),
  );
}
function isAM(hour) {
  return hour < 12;
}
const SCROLL_DELAY = 300;
function flattenUnits(units) {
  return units.map(({ value, label, disabled }) => [value, label, disabled].join(",")).join(";");
}
const SPEED_PTG = 1 / 3;
function sourceUseScrollTo(ulRef, value, viewOps, raf, isVisible) {
  const scrollingRef = viewOps.useRef(false);
  const scrollRafRef = viewOps.useRef(null);
  const scrollDistRef = viewOps.useRef(null);
  const isScrolling = () => scrollingRef.current;
  const stopScroll = () => {
    raf.cancel(scrollRafRef.current);
    scrollingRef.current = false;
  };
  const scrollRafTimesRef = viewOps.useRef(void 0);
  const startScroll = () => {
    const ul = ulRef.current;
    scrollDistRef.current = null;
    scrollRafTimesRef.current = 0;
    if (ul) {
      const targetLi = ul.querySelector(`[data-value="${value}"]`);
      const firstLi = ul.querySelector(`li`);
      const doScroll = () => {
        stopScroll();
        scrollingRef.current = true;
        scrollRafTimesRef.current += 1;
        const { scrollTop: currentTop } = ul;
        const firstLiTop = firstLi.offsetTop;
        const targetLiTop = targetLi.offsetTop;
        const targetTop = targetLiTop - firstLiTop;
        if ((targetLiTop === 0 && targetLi !== firstLi) || !isVisible(ul)) {
          if (scrollRafTimesRef.current <= 5) {
            scrollRafRef.current = raf(doScroll);
          }
          return;
        }
        const nextTop = currentTop + (targetTop - currentTop) * SPEED_PTG;
        const dist = Math.abs(targetTop - nextTop);
        if (scrollDistRef.current !== null && scrollDistRef.current < dist) {
          stopScroll();
          return;
        }
        scrollDistRef.current = dist;
        if (dist <= 1) {
          ul.scrollTop = targetTop;
          stopScroll();
          return;
        }
        ul.scrollTop = nextTop;
        scrollRafRef.current = raf(doScroll);
      };
      if (targetLi && firstLi) {
        doScroll();
      }
    }
  };
  const syncScroll = useEvent(startScroll);
  return [syncScroll, stopScroll, isScrolling];
}
function sourceTimeColumn(
  props,
  usePanelContext,
  viewOps,
  useScrollTo,
  useLayoutEffect,
  setTimeout,
  clearTimeout,
) {
  const { units, value, optionalValue, type, onChange, onHover, onDblClick, changeOnScroll } =
    props;
  const { prefixCls, cellRender, now, locale, classNames, styles } = usePanelContext();
  const panelPrefixCls = `${prefixCls}-time-panel`;
  const cellPrefixCls = `${prefixCls}-time-panel-cell`;
  const ulRef = viewOps.useRef(null);
  const checkDelayRef = viewOps.useRef(void 0);
  const clearDelayCheck = () => {
    clearTimeout(checkDelayRef.current);
  };
  const [syncScroll, stopScroll, isScrolling] = useScrollTo(ulRef, value ?? optionalValue);
  useLayoutEffect(() => {
    syncScroll();
    clearDelayCheck();
    return () => {
      stopScroll();
      clearDelayCheck();
    };
  }, [value, optionalValue, flattenUnits(units)]);
  const onInternalScroll = (event) => {
    clearDelayCheck();
    const target = event.target;
    if (!isScrolling() && changeOnScroll) {
      checkDelayRef.current = setTimeout(() => {
        const ul = ulRef.current;
        const firstLiTop = ul.querySelector(`li`).offsetTop;
        const liList = Array.from(ul.querySelectorAll(`li`));
        const liTopList = liList.map((li) => li.offsetTop - firstLiTop);
        const liDistList = liTopList.map((top, index) => {
          if (units[index].disabled) {
            return Number.MAX_SAFE_INTEGER;
          }
          return Math.abs(top - target.scrollTop);
        });
        const minDist = Math.min(...liDistList);
        const minDistIndex = liDistList.findIndex((dist) => dist === minDist);
        const targetUnit = units[minDistIndex];
        if (targetUnit && !targetUnit.disabled) {
          onChange(targetUnit.value);
        }
      }, SCROLL_DELAY);
    }
  };
  const activeValue = value ?? optionalValue;
  const [focusedValue, setFocusedValue] = viewOps.useState(null);
  viewOps.useEffect(() => {
    setFocusedValue(null);
  }, [value]);
  const tabFocusValue = focusedValue ?? activeValue;
  const focusedLiNodeRef = viewOps.useRef(null);
  const pendingFocusRef = viewOps.useRef(false);
  const registerFocusedLi = viewOps.useCallback((node) => {
    focusedLiNodeRef.current = node;
  }, []);
  viewOps.useEffect(() => {
    if (pendingFocusRef.current) {
      pendingFocusRef.current = false;
      focusedLiNodeRef.current?.focus();
    }
  }, [focusedValue]);
  const onCellKeyDown = (e) => {
    const enabledUnits = units.filter((u) => !u.disabled);
    const currentIdx = enabledUnits.findIndex((u) => u.value === tabFocusValue);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      pendingFocusRef.current = true;
      const next = currentIdx < enabledUnits.length - 1 ? currentIdx + 1 : 0;
      setFocusedValue(enabledUnits[next]?.value);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      pendingFocusRef.current = true;
      const prev = currentIdx > 0 ? currentIdx - 1 : enabledUnits.length - 1;
      setFocusedValue(enabledUnits[prev]?.value);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const target = enabledUnits.find((u) => u.value === tabFocusValue);
      if (target) {
        onChange(target.value);
      }
    }
  };
  const columnPrefixCls = `${panelPrefixCls}-column`;
  return viewOps.createElement(
    "ul",
    {
      role: "listbox",
      "aria-label": LIST_LABEL_MAP[type](locale),
      className: columnPrefixCls,
      ref: ulRef,
      "data-type": type,
      onScroll: onInternalScroll,
      onBlur: (e) => {
        if (!ulRef.current?.contains(e.relatedTarget)) {
          setFocusedValue(null);
        }
      },
    },
    units.map(({ label, value: unitValue, disabled }) => {
      const inner = viewOps.createElement("div", { className: `${cellPrefixCls}-inner` }, label);
      const isSelected = value === unitValue;
      return viewOps.createElement(
        "li",
        {
          key: unitValue,
          ref: tabFocusValue === unitValue ? registerFocusedLi : void 0,
          "aria-label": () => LIST_ITEM_LABEL_MAP[type](unitValue, locale),
          tabIndex: tabFocusValue === unitValue ? 0 : -1,
          role: "option",
          "aria-selected": isSelected,
          "aria-disabled": disabled,
          style: styles.item,
          className: joinClasses(cellPrefixCls, classNames.item, {
            [`${cellPrefixCls}-selected`]: isSelected,
            [`${cellPrefixCls}-disabled`]: disabled,
          }),
          onClick: () => {
            if (!disabled) {
              onChange(unitValue);
            }
          },
          onDoubleClick: () => {
            if (!disabled && onDblClick) {
              onDblClick();
            }
          },
          onMouseEnter: () => {
            onHover(unitValue);
          },
          onMouseLeave: () => {
            onHover(null);
          },
          onKeyDown: onCellKeyDown,
          "data-value": unitValue,
        },
        cellRender
          ? cellRender(unitValue, {
              prefixCls,
              originNode: inner,
              today: now,
              type: "time",
              subType: type,
              locale,
            })
          : inner,
      );
    }),
  );
}
function sourceDateTime(props) {
  const { prefixCls, generateConfig, showTime, onSelect, value, pickerValue, onHover } = props;
  const _panelPrefixCls = `${prefixCls}-datetime-panel`;
  const [getValidTime] = useTimeInfo(generateConfig, showTime);
  const mergeTime = (date) => {
    if (value) {
      return fillTime(generateConfig, date, value);
    }
    return fillTime(generateConfig, date, pickerValue);
  };
  const onDateHover = (date) => {
    onHover == null ? void 0 : onHover(date ? mergeTime(date) : date);
  };
  const onDateSelect = (date) => {
    const cloneDate = mergeTime(date);
    onSelect(getValidTime(cloneDate, cloneDate));
  };
  return { onDateSelect, onDateHover };
}

export { flattenUnits, useTimeInfo as timeInfo };
export const scrollDelay = SCROLL_DELAY;
export function projectValue(value, representation, environment) {
  const { engine } = createPanelEnvironment(environment),
    civil = engine.fields(readDateValue(value)),
    r = representation;
  if (r.kind === "date-only")
    return readDateValue({
      kind: r.kind,
      civil: { year: civil.year, month: civil.month, day: civil.day },
    });
  if (r.kind === "local-datetime") return readDateValue({ kind: r.kind, civil });
  if (r.kind === "zoned-instant") {
    if (!r.zone) throw Error("picker time: named zone is required");
    if (value.kind === r.kind && value.zone === r.zone) return readDateValue(value);
    return engine.zoned(civil, r.zone, r.preferredOffset);
  }
  if (r.kind === "offset-datetime")
    return readDateValue({
      kind: r.kind,
      civil,
      offsetSeconds: r.offsetSeconds,
      epochMs: epoch(civil, r.offsetSeconds),
    });
  throw Error("picker time: unsupported value representation");
}
export function resolveTimeConfig(spec) {
  const picker = spec.picker || "date",
    showTime = spec.showTime,
    internalPicker = picker === "date" && showTime ? "datetime" : picker;
  const [timeProps, localeTimeProps, showTimeFormat, propFormat] = getTimeProps({
    ...spec.time,
    picker,
    format: spec.format,
    showTime,
  });
  const { showHour, showMinute, showSecond, showMillisecond, use12Hours } = localeTimeProps;
  const locale = fillLocale(
    spec.locale,
    showHour,
    showMinute,
    showSecond,
    showMillisecond,
    use12Hours,
  );
  const resolved = fillShowTimeConfig(
    internalPicker,
    showTimeFormat,
    propFormat,
    timeProps,
    locale,
  );
  const multipleInteractivePicker = internalPicker === "time" || internalPicker === "datetime";
  return {
    picker,
    internalPicker,
    complexPicker: !!spec.multiple || multipleInteractivePicker,
    needConfirm: spec.needConfirm ?? multipleInteractivePicker,
    locale,
    showTime: resolved,
    formatList: toArray(getRowFormat(internalPicker, locale, spec.format)),
  };
}
function context(input, events) {
  const { engine, generateConfig } = createPanelEnvironment(input),
    locale = fillLocale(input.locale),
    _value = input.values?.[0] || null;
  for (const date of [input.pickerValue, ...(input.values || [])]) {
    const dto = readDateValue(date);
    if (dto.kind === "date-only") throw Error("picker time: clock-bearing values are required");
    engine.fields(dto);
  }
  const reference = input.values?.[0] || input.pickerValue;
  generateConfig.getNow = () => projectValue(input.now, reference, input);
  return {
    generateConfig,
    locale,
    prefixCls: "ant-picker",
    classNames: {},
    styles: {},
    values: input.values,
    pickerValue: input.pickerValue,
    now: generateConfig.getNow(),
    onSelect: (value) => events.push({ type: "select", value: readDateValue(value) }),
    onHover: (value) =>
      events.push({ type: "hover", value: value === null ? null : readDateValue(value) }),
  };
}
function timeColumns(input, events) {
  const info = context(input, events),
    tree = sourceTimeBody(input.time, () => info);
  return {
    info,
    columns: (Array.isArray(tree.props.children)
      ? tree.props.children
      : [tree.props.children]
    ).filter((item) => item && item.type === TimeColumn),
  };
}
function classFlags(values, out = {}) {
  if (Array.isArray(values)) for (const value of values) classFlags(value, out);
  else if (typeof values === "string") for (const value of values.split(" ")) out[value] = true;
  else if (values && typeof values === "object") Object.assign(out, values);
  return out;
}
function projectColumn(column, info) {
  const useScrollTo = () => [() => {}, () => {}, () => false],
    tree = sourceTimeColumn(
      column.props,
      () => info,
      { ...viewOps, useRef: (value) => ({ current: value }) },
      useScrollTo,
      () => {},
      () => {},
      () => {},
    );
  return {
    type: column.props.type,
    value: column.props.value,
    ...(column.props.optionalValue === undefined
      ? {}
      : { optionalValue: column.props.optionalValue }),
    units: tree.props.children.map((li) => {
      const flags = classFlags(li.props.className);
      return {
        label: String(li.props.children.props.children),
        value: li.props["data-value"],
        disabled: !!flags["ant-picker-time-panel-cell-disabled"],
        selected: !!flags["ant-picker-time-panel-cell-selected"],
      };
    }),
  };
}
export function buildTimePanel(input) {
  const { info, columns } = timeColumns(input, []),
    value = input.values?.[0] || null,
    { generateConfig, locale } = info,
    format = input.time.format;
  return {
    headerText: value ? formatValue(value, { locale, format, generateConfig }) : " ",
    columns: columns.map((column) => projectColumn(column, info)),
  };
}
export function timeEvent(input, action) {
  const events = [],
    { info, columns } = timeColumns(input, events),
    column = columns.find((column) => column.props.type === action.column);
  if (!column) throw Error("picker time: unavailable column");
  const tree = sourceTimeColumn(
      { ...column.props, onDblClick: () => events.push({ type: "doubleClick" }) },
      () => info,
      { ...viewOps, useRef: (value) => ({ current: value }) },
      () => [() => {}, () => {}, () => false],
      () => {},
      () => {},
      () => {},
    ),
    li = tree.props.children.find((li) => li.props["data-value"] === action.value);
  if (action.type === "leave") column.props.onHover(null);
  else {
    if (!li) throw Error("picker time: unavailable unit");
    if (action.type === "select") li.props.onClick();
    else if (action.type === "hover") li.props.onMouseEnter();
    else if (action.type === "doubleClick") li.props.onDoubleClick();
    else throw Error("picker time: unsupported action");
  }
  return events;
}
export function dateTimeEvent(input, action) {
  const events = [],
    info = context(input, events),
    handlers = sourceDateTime({
      ...info,
      showTime: input.time,
      value: input.values?.[0] || null,
      pickerValue: input.pickerValue,
    });
  if (action.type === "select") handlers.onDateSelect(readDateValue(action.value));
  else if (action.type === "hover")
    handlers.onDateHover(action.value === null ? null : readDateValue(action.value));
  else throw Error("picker time: unsupported datetime action");
  return events;
}
const sourceVisible = (element) => {
  if (!element) {
    return false;
  }
  if (element instanceof Element) {
    if (element.offsetParent) {
      return true;
    }
    if (element.getBBox) {
      const { width, height } = element.getBBox();
      if (width || height) {
        return true;
      }
    }
    if (element.getBoundingClientRect) {
      const { width, height } = element.getBoundingClientRect();
      if (width || height) {
        return true;
      }
    }
  }
  return false;
};
export function mountTimeColumn(element, initial, environment = {}) {
  const refs = [],
    slots = [],
    request = environment.requestFrame || requestAnimationFrame,
    cancel = environment.cancelFrame || cancelAnimationFrame,
    delay = environment.setDelay || setTimeout,
    clear = environment.clearDelay || clearTimeout,
    visible = environment.isVisible || sourceVisible,
    raf = (fn) => request(fn);
  raf.cancel = (id) => {
    if (id !== null && id !== undefined) cancel(id);
  };
  let tree,
    disposed = false,
    scrollUnit,
    isScrolling;
  let focusedValue = null,
    latest;
  function update(props) {
    if (disposed) throw Error("picker time: disposed column");
    latest = props;
    let index = 0,
      rerender = false;
    const queued = [],
      hooks = {
        ...viewOps,
        useState: () => [
          focusedValue,
          (value) => {
            if (value !== focusedValue) {
              focusedValue = value;
              rerender = true;
            }
          },
        ],
        useEffect: (callback, deps) => layout(callback, deps),
        useRef(value) {
          const i = index++;
          refs[i] ??= { current: value };
          return refs[i];
        },
      },
      layout = (callback, deps) => {
        const i = index++,
          signature = JSON.stringify(deps);
        if (slots[i]?.signature !== signature) queued.push({ i, signature, callback });
      },
      scroll = (ref, value) => {
        const api = sourceUseScrollTo(ref, value, hooks, raf, visible);
        scrollUnit = props.units.find((unit) => unit.value === value);
        isScrolling = api[2];
        return api;
      };
    tree = sourceTimeColumn(
      props,
      () => ({ prefixCls: "ant-picker", classNames: {}, styles: {}, locale: props.locale }),
      hooks,
      scroll,
      layout,
      delay,
      clear,
    );
    tree.props.ref.current = element;
    if (environment.render) environment.render(tree.props);
    for (const effect of queued) {
      slots[effect.i]?.cleanup?.();
      slots[effect.i] = { signature: effect.signature, cleanup: effect.callback() };
    }
    if (rerender) update(props);
  }
  function interact(event) {
    if (disposed) return;
    const previous = focusedValue;
    if (event.type === "focusout") tree.props.onBlur(event);
    else if (event.target?.parentElement === element) {
      const cell = tree.props.children.find(
        (li) => String(li.props["data-value"]) === event.target.dataset.value,
      );
      cell?.props.onKeyDown(event);
    }
    if (!disposed && previous !== focusedValue) update(latest);
  }

  const onScroll = (event) => {
    if (!disposed) tree.props.onScroll(event);
  };
  element.addEventListener("scroll", onScroll);
  try {
    update(initial);
  } catch (error) {
    element.removeEventListener("scroll", onScroll);
    for (const slot of slots) slot?.cleanup?.();
    throw error;
  }
  element.addEventListener("keydown", interact);
  element.addEventListener("focusout", interact);
  // Gecko can retain a fractional scroll origin after the popup stops scaling.
  // Rebase before the next paint. An active useScrollTo cancels on increasing
  // distance, so rounding must not move away from its target.
  function settleScroll() {
    if (disposed) return;
    const top = element.scrollTop;
    if (Number.isInteger(top)) return;
    if (!scrollUnit) return;
    const target = element.querySelector(`[data-value="${scrollUnit.value}"]`);
    if (!target) return;
    const offset = target.offsetTop - element.querySelector("li").offsetTop;
    // A user's fractional position can break a tie between two enabled rows.
    // Keep it intact until the native scroll delay resolves the choice.
    if (!isScrolling() && (scrollUnit.disabled || Math.abs(top - offset) > 1)) return;
    let position = offset;
    if (Math.abs(top - offset) > 1) position = top < offset ? Math.ceil(top) : Math.floor(top);
    element.scrollTop = 0;
    element.scrollTop = position;
  }
  return {
    update,
    settleScroll,
    dispose() {
      if (disposed) return;
      disposed = true;
      element.removeEventListener("scroll", onScroll);
      element.removeEventListener("keydown", interact);
      element.removeEventListener("focusout", interact);
      for (const slot of slots) slot?.cleanup?.();
    },
  };
}
