import { readDateValue } from "../../internal/datevalue/native_gen.mjs";
import {
  createPanelEnvironment,
  fillTime,
  formatValue,
  isSame,
  isSameTimestamp,
  offsetPanelDate,
  eventPlan as panelEventPlan,
  useToggleDates,
} from "../../internal/pickerpanel/model.mjs";
import {
  projectValue,
  resolveTimeConfig,
  timeInfo as useTimeInfo,
} from "../../internal/pickertime/model.mjs";

const TagReact = {
    createElement(type, props, ...children) {
      return {
        type,
        props: { ...props, children: children.length === 1 ? children[0] : children },
      };
    },
  },
  Overflow = "__overflow",
  joinClasses = (...values) => values;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b),
  clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
const _warning = () => {},
  useEvent = (fn) => fn,
  pickAttrs = () => ({}),
  isNonNullable = (value) => value !== null && value !== undefined;
export const placements = {
  bottomLeft: {
    points: ["tl", "bl"],
    offset: [0, 4],
    overflow: {
      adjustX: 1,
      adjustY: 1,
    },
  },
  bottomRight: {
    points: ["tr", "br"],
    offset: [0, 4],
    overflow: {
      adjustX: 1,
      adjustY: 1,
    },
  },
  topLeft: {
    points: ["bl", "tl"],
    offset: [0, -4],
    overflow: {
      adjustX: 0,
      adjustY: 1,
    },
  },
  topRight: {
    points: ["br", "tr"],
    offset: [0, -4],
    overflow: {
      adjustX: 0,
      adjustY: 1,
    },
  },
};
function isTargetInContainers(target, containers) {
  return containers.some(
    (container) => !!container && (container === target || container.contains(target)),
  );
}

export const getPlaceholder = (locale, picker, customizePlaceholder) => {
  if (isNonNullable(customizePlaceholder)) {
    return customizePlaceholder;
  }
  if (picker === "year" && locale.lang.yearPlaceholder) {
    return locale.lang.yearPlaceholder;
  }
  if (picker === "quarter" && locale.lang.quarterPlaceholder) {
    return locale.lang.quarterPlaceholder;
  }
  if (picker === "month" && locale.lang.monthPlaceholder) {
    return locale.lang.monthPlaceholder;
  }
  if (picker === "week" && locale.lang.weekPlaceholder) {
    return locale.lang.weekPlaceholder;
  }
  if (picker === "time" && locale.timePickerLocale.placeholder) {
    return locale.timePickerLocale.placeholder;
  }
  return locale.lang.placeholder;
};
export const getRangePlaceholder = (locale, picker, customizePlaceholder) => {
  if (isNonNullable(customizePlaceholder)) {
    return customizePlaceholder;
  }
  if (picker === "year" && locale.lang.rangeYearPlaceholder) {
    return locale.lang.rangeYearPlaceholder;
  }
  if (picker === "quarter" && locale.lang.rangeQuarterPlaceholder) {
    return locale.lang.rangeQuarterPlaceholder;
  }
  if (picker === "month" && locale.lang.rangeMonthPlaceholder) {
    return locale.lang.rangeMonthPlaceholder;
  }
  if (picker === "week" && locale.lang.rangeWeekPlaceholder) {
    return locale.lang.rangeWeekPlaceholder;
  }
  if (picker === "time" && locale.timePickerLocale.rangePlaceholder) {
    return locale.timePickerLocale.rangePlaceholder;
  }
  return locale.lang.rangePlaceholder;
};
function toArray(val) {
  if (val === null || val === void 0) {
    return [];
  }
  return Array.isArray(val) ? val : [val];
}
function fillIndex(ori, index, value) {
  const clone = [...ori];
  clone[index] = value;
  return clone;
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
function getFromDate(calendarValues, triggeredFields, activeIndex) {
  const firstValuedIndex = triggeredFields.find((index) => calendarValues[index]);
  return activeIndex !== firstValuedIndex ? calendarValues[firstValuedIndex] : void 0;
}
// src/utils/miscUtil.ts
function leftPad(str, length, fill = "0") {
  let current = String(str);
  while (current.length < length) {
    current = `${fill}${current}`;
  }
  return current;
}
const FORMAT_KEYS = ["YYYY", "MM", "DD", "HH", "mm", "ss", "SSS"];
const REPLACE_KEY = "顧";
const MaskFormat = class {
  constructor(format) {
    this.format = format;
    const replaceKeys = FORMAT_KEYS.map((key) => `(${key})`).join("|");
    const replaceReg = new RegExp(replaceKeys, "g");
    this.maskFormat = format.replace(
      replaceReg,
      // Use Chinese character to avoid user use it in format
      (key) => REPLACE_KEY.repeat(key.length),
    );
    const cellReg = new RegExp(`(${FORMAT_KEYS.join("|")})`);
    const strCells = (format.split(cellReg) || []).filter((str) => str);
    let offset = 0;
    this.cells = strCells.map((text) => {
      const mask = FORMAT_KEYS.includes(text);
      const start = offset;
      const end = offset + text.length;
      offset = end;
      return {
        text,
        mask,
        start,
        end,
      };
    });
    this.maskCells = this.cells.filter((cell) => cell.mask);
  }
  getSelection(maskCellIndex) {
    const { start, end } = this.maskCells[maskCellIndex] || {};
    return [start || 0, end || 0];
  }
  /** Check given text match format */
  match(text) {
    for (let i = 0; i < this.maskFormat.length; i += 1) {
      const maskChar = this.maskFormat[i];
      const textChar = text[i];
      if (!textChar || (maskChar !== REPLACE_KEY && maskChar !== textChar)) {
        return false;
      }
    }
    return true;
  }
  /** Get mask cell count */
  size() {
    return this.maskCells.length;
  }
  getMaskCellIndex(anchorIndex) {
    let closetDist = Number.MAX_SAFE_INTEGER;
    let closetIndex = 0;
    for (let i = 0; i < this.maskCells.length; i += 1) {
      const { start, end } = this.maskCells[i];
      if (anchorIndex >= start && anchorIndex <= end) {
        return i;
      }
      const dist = Math.min(Math.abs(anchorIndex - start), Math.abs(anchorIndex - end));
      if (dist < closetDist) {
        closetDist = dist;
        closetIndex = i;
      }
    }
    return closetIndex;
  }
};
// src/PickerInput/Selector/util.ts
function sourceMaskRange(key, _year) {
  const PresetRange = {
    YYYY: [0, 9999, new Date().getFullYear()],
    MM: [1, 12],
    DD: [1, 31],
    HH: [0, 23],
    mm: [0, 59],
    ss: [0, 59],
    SSS: [0, 999],
  };
  return PresetRange[key];
}
function separateConfig(config, defaultConfig) {
  const singleConfig = config ?? defaultConfig;
  if (Array.isArray(singleConfig)) {
    return singleConfig;
  }
  return [singleConfig, singleConfig];
}
function getActiveRange(activeIndex) {
  return activeIndex === 1 ? "end" : "start";
}
function sourceMultipleDates(props, viewOps) {
  const {
    prefixCls,
    value,
    onRemove,
    removeIcon = "×",
    formatDate,
    disabled,
    maxTagCount,
    tagRender,
    placeholder,
  } = props;
  const selectorCls = `${prefixCls}-selector`;
  const selectionCls = `${prefixCls}-selection`;
  const overflowCls = `${selectionCls}-overflow`;
  function renderSelector(content, onClose) {
    return viewOps.createElement(
      "span",
      {
        className: joinClasses(`${selectionCls}-item`),
        title: typeof content === "string" ? content : null,
      },
      viewOps.createElement("span", { className: `${selectionCls}-item-content` }, content),
      !disabled &&
        onClose &&
        viewOps.createElement(
          "span",
          {
            onMouseDown: (e) => {
              e.preventDefault();
            },
            onClick: onClose,
            className: `${selectionCls}-item-remove`,
          },
          removeIcon,
        ),
    );
  }
  function renderItem(date) {
    const displayLabel = formatDate(date);
    const closable = !disabled;
    const onClose = (event) => {
      if (event) event.stopPropagation();
      if (!disabled) {
        onRemove(date);
      }
    };
    if (tagRender) {
      return tagRender({
        label: displayLabel,
        value: date,
        disabled: !!disabled,
        closable,
        onClose,
      });
    }
    return renderSelector(displayLabel, onClose);
  }
  function renderRest(omittedValues) {
    const content = `+ ${omittedValues.length} ...`;
    return renderSelector(content);
  }
  return viewOps.createElement(
    "div",
    { className: selectorCls },
    viewOps.createElement(Overflow, {
      prefixCls: overflowCls,
      data: value,
      renderItem,
      renderRest,
      itemKey: (date) => formatDate(date),
      maxCount: maxTagCount,
    }),
    !value.length &&
      viewOps.createElement(
        "span",
        { className: `${prefixCls}-selection-placeholder` },
        placeholder,
      ),
  );
}
function mountSources(lifecycle) {
  const viewOps = { useMemo: (fn) => fn(), useCallback: (fn) => fn };
  const raf = (callback) => lifecycle.frame(callback);
  raf.cancel = (id) => lifecycle.cancelFrame(id);
  /**
   * Similar to `useState` but will use props value if provided.
   * From React 18, we do not need safe `useState` since it will not throw for unmounted update.
   * This hooks remove the `onChange` & `postState` logic since we only need basic merged state logic.
   */
  function useControlledState(defaultStateValue, value) {
    const [innerValue, setInnerValue] = lifecycle.value(
      "useControlledState:458",
      defaultStateValue,
    );
    const mergedValue = value !== undefined ? value : innerValue;
    lifecycle.layout(
      "useControlledState:551",
      (mount) => {
        if (!mount) {
          setInnerValue(value);
        }
      },
      [value],
    );
    return [
      // Value
      mergedValue,
      // Update function
      setInnerValue,
    ];
  }
  function useSyncState(defaultValue, controlledValue) {
    const valueRef = lifecycle.ref("useSyncState:134", defaultValue);
    const [, forceUpdate] = lifecycle.value("useSyncState:188", {});
    const getter = (useControlledValueFirst) =>
      useControlledValueFirst && controlledValue !== void 0 ? controlledValue : valueRef.current;
    const setter = (nextValue) => {
      valueRef.current = nextValue;
      forceUpdate({});
    };
    return [getter, setter, getter(true)];
  }
  /**
   * Same as React.useState but will always get latest state.
   * This is useful when React merge multiple state updates into one.
   * e.g. onTransitionEnd trigger multiple event at once will be merged state update in React.
   */
  function useUtilSyncState(defaultValue) {
    const [, forceUpdate] = lifecycle.reducer("useSyncState:359", (x) => x + 1, 0);
    const currentValueRef = lifecycle.ref("useSyncState:418", defaultValue);
    const getValue = useEvent(() => {
      return currentValueRef.current;
    });
    const setValue = useEvent((updater) => {
      currentValueRef.current =
        typeof updater === "function" ? updater(currentValueRef.current) : updater;
      forceUpdate();
    });
    return [getValue, setValue];
  }
  const EMPTY_VALUE = [];
  function useUtil(generateConfig, locale, formatList) {
    const getDateTexts = (dates) => {
      return dates.map((date) =>
        formatValue(date, { generateConfig, locale, format: formatList[0] }),
      );
    };
    const isSameDates = (source, target) => {
      const maxLen = Math.max(source.length, target.length);
      let diffIndex = -1;
      for (let i = 0; i < maxLen; i += 1) {
        const prev = source[i] || null;
        const next = target[i] || null;
        if (prev !== next && !isSameTimestamp(generateConfig, prev, next)) {
          diffIndex = i;
          break;
        }
      }
      return [diffIndex < 0, diffIndex !== 0];
    };
    return [getDateTexts, isSameDates];
  }
  function orderDates(dates, generateConfig) {
    return [...dates].sort((a, b) => (generateConfig.isAfter(a, b) ? 1 : -1));
  }
  function useCalendarValue(mergedValue) {
    const [calendarValue, setCalendarValue] = lifecycle.scope("useCalendarValue:1233", () =>
      useSyncState(mergedValue),
    );
    const syncWithValue = useEvent(() => {
      setCalendarValue(mergedValue);
    });
    lifecycle.effect("useCalendarValue:1342", () => {
      syncWithValue();
    }, [mergedValue]);
    return [calendarValue, setCalendarValue];
  }
  function useInnerValue(
    generateConfig,
    locale,
    formatList,
    rangeValue,
    order,
    defaultValue,
    value,
    onCalendarChange,
    onOk,
  ) {
    const [innerValue, setInnerValue] = lifecycle.scope("useInnerValue:1619", () =>
      useControlledState(defaultValue, value),
    );
    const mergedValue = innerValue || EMPTY_VALUE;
    const [calendarValue, setCalendarValue] = useCalendarValue(mergedValue);
    const [getDateTexts, isSameDates] = useUtil(generateConfig, locale, formatList);
    const triggerCalendarChange = useEvent((nextCalendarValues) => {
      let clone = [...nextCalendarValues];
      if (rangeValue) {
        for (let i = 0; i < 2; i += 1) {
          clone[i] = clone[i] || null;
        }
      } else if (order) {
        clone = orderDates(
          clone.filter((date) => date),
          generateConfig,
        );
      }
      const [isSameMergedDates, isSameStart] = isSameDates(calendarValue(), clone);
      if (!isSameMergedDates) {
        setCalendarValue(clone);
        if (onCalendarChange) {
          const cellTexts = getDateTexts(clone);
          onCalendarChange(clone, cellTexts, { range: isSameStart ? "end" : "start" });
        }
      }
    });
    const triggerOk = () => {
      if (onOk) {
        onOk(calendarValue());
      }
    };
    return [mergedValue, setInnerValue, calendarValue, triggerCalendarChange, triggerOk];
  }
  function useRangeValue(
    info,
    mergedValue,
    setInnerValue,
    getCalendarValue,
    triggerCalendarChange,
    disabled,
    formatList,
    isInvalidateDate,
  ) {
    const {
      // MISC
      generateConfig,
      locale,
      picker,
      onChange,
      // Checker
      allowEmpty,
      order,
    } = info;
    const orderOnChange = disabled.some((d) => d) ? false : order;
    const [getDateTexts, isSameDates] = useUtil(generateConfig, locale, formatList);
    const [submitValue, setSubmitValue] = lifecycle.scope("useRangeValue:3186", () =>
      useSyncState(mergedValue),
    );
    const syncWithValue = useEvent(() => {
      setSubmitValue(mergedValue);
    });
    lifecycle.effect("useRangeValue:3293", () => {
      syncWithValue();
    }, [mergedValue]);
    const triggerSubmit = useEvent((nextValue) => {
      const isNullValue = nextValue === null;
      let clone = [...(nextValue || submitValue())];
      if (isNullValue) {
        const maxLen = Math.max(disabled.length, clone.length);
        for (let i = 0; i < maxLen; i += 1) {
          if (!disabled[i]) {
            clone[i] = null;
          }
        }
      }
      if (orderOnChange && clone[0] && clone[1]) {
        clone = orderDates(clone, generateConfig);
      }
      triggerCalendarChange(clone);
      const [start, end] = clone;
      const startEmpty = !start;
      const endEmpty = !end;
      const validateEmptyDateRange = allowEmpty
        ? // Validate empty start
          (!startEmpty || allowEmpty[0]) && // Validate empty end
          (!endEmpty || allowEmpty[1])
        : true;
      const validateOrder =
        !order ||
        startEmpty ||
        endEmpty ||
        isSame(generateConfig, locale, start, end, picker) ||
        generateConfig.isAfter(end, start);
      const validateDates =
        // Validate start
        (disabled[0] || !start || !isInvalidateDate(start, { activeIndex: 0 })) && // Validate end
        (disabled[1] || !end || !isInvalidateDate(end, { from: start, activeIndex: 1 }));
      const allPassed =
        // Null value is from clear button
        isNullValue || // Normal check
        (validateEmptyDateRange && validateOrder && validateDates);
      if (allPassed) {
        setInnerValue(clone);
        const [isSameMergedDates] = isSameDates(clone, mergedValue);
        if (onChange && !isSameMergedDates) {
          const everyEmpty = clone.every((val) => !val);
          onChange(
            // Return null directly if all date are empty
            isNullValue && everyEmpty ? null : clone,
            everyEmpty ? null : getDateTexts(clone),
          );
        }
      }
      return allPassed;
    });
    const flushSubmit = useEvent((index, needTriggerChange) => {
      const nextSubmitValue = fillIndex(submitValue(), index, getCalendarValue()[index]);
      setSubmitValue(nextSubmitValue);
      if (needTriggerChange) {
        triggerSubmit();
      }
    });
    const resetValue = useEvent((index) => {
      if (index === void 0) {
        triggerCalendarChange(mergedValue);
        syncWithValue();
        return;
      }
      triggerCalendarChange(fillIndex(getCalendarValue(), index, mergedValue[index]));
      setSubmitValue(fillIndex(submitValue(), index, mergedValue[index]));
    });
    lifecycle.submitValue = submitValue;
    return [flushSubmit, triggerSubmit, resetValue];
  }
  function useRangeValueChange(
    fieldCount,
    needConfirm,
    allowEmpty,
    getCalendarValue,
    triggerCalendarChange,
    flushSubmit,
    resetValue,
  ) {
    const triggeredFieldsRef = lifecycle.ref("useRangeValueChange:303", []);
    const confirmedIndexRef = lifecycle.ref("useRangeValueChange:349", null);
    const isLastInputRef = lifecycle.ref("useRangeValueChange:394", false);
    const [getCurrentIndex, setCurrentIndex] = lifecycle.scope("useRangeValueChange:460", () =>
      useUtilSyncState(null),
    );
    const [getForceFocus, setForceFocus] = lifecycle.scope("useRangeValueChange:521", () =>
      useUtilSyncState(false),
    );
    const lastValidIndexRef = lifecycle.ref("useRangeValueChange:570", void 0);
    const reset = useEvent(() => {
      triggeredFieldsRef.current = [];
      confirmedIndexRef.current = null;
      isLastInputRef.current = false;
      setCurrentIndex(null);
      setForceFocus(false);
    });
    const recordTriggeredField = (index, modified) => {
      const field = triggeredFieldsRef.current.find((item) => item.index === index);
      if (field) {
        if (modified !== void 0) {
          field.modified = modified;
        }
      } else {
        triggeredFieldsRef.current = [
          ...triggeredFieldsRef.current,
          { index, modified: modified ?? false },
        ];
      }
    };
    const submitField = (index) => {
      recordTriggeredField(index);
      const allFieldsTriggered = triggeredFieldsRef.current.length >= fieldCount;
      flushSubmit(index, allFieldsTriggered);
      if (allFieldsTriggered) {
        reset();
      }
      return allFieldsTriggered;
    };
    const resolveAction = (currentIndex2, index, source, value) => {
      if (source === "esc") {
        return "resetAll";
      }
      if (currentIndex2 === null) {
        return source === "popupClose" ? "resetAll" : "abort";
      }
      const currentValue = value === void 0 ? getCalendarValue()[currentIndex2] : value;
      const currentEmpty = currentValue === null || currentValue === void 0;
      const canSwitch = !currentEmpty || allowEmpty[currentIndex2];
      const canSubmit = source === "remove" || canSwitch;
      if (source === "field-switch") {
        if (index === currentIndex2) {
          return "abort";
        }
        const nextIndex = (currentIndex2 + 1) % fieldCount;
        if (index !== nextIndex) {
          return "abort";
        }
        const nextFieldTriggered = triggeredFieldsRef.current.some(
          (field) => field.index === nextIndex,
        );
        if (needConfirm) {
          if (confirmedIndexRef.current === currentIndex2) {
            return "switchNext";
          }
          return allowEmpty[currentIndex2] ? "resetCurrentAndSwitchNext" : "abort";
        }
        if (canSwitch) {
          return "switchNext";
        }
        return nextFieldTriggered ? "resetCurrentAndSwitchNext" : "resetCurrent";
      }
      if (index !== currentIndex2) {
        return "abort";
      }
      if (source === "popupClose") {
        const interactionModified = triggeredFieldsRef.current.some((field) => field.modified);
        if (!interactionModified) {
          return "finish";
        }
        if (needConfirm) {
          const currentModified = triggeredFieldsRef.current.some(
            (field) => field.index === currentIndex2 && field.modified,
          );
          const allFieldsTriggered = triggeredFieldsRef.current.length >= fieldCount;
          if (!allFieldsTriggered || !canSwitch) {
            return "resetAll";
          }
          if (currentModified) {
            return allowEmpty[currentIndex2] ? "resetCurrentAndSwitchNext" : "resetAll";
          }
          return "switchNext";
        }
        if (!canSubmit) {
          return "resetAll";
        }
        return "switchNext";
      }
      if (source === "input" || source === "panel-intermediate") {
        return "modify";
      }
      if (source === "panel-final") {
        return needConfirm ? "modify" : "switchNext";
      }
      if (source === "keyboard-submit-weak") {
        return canSubmit ? "submitCurrent" : "abort";
      }
      if (source === "keyboard-submit" || source === "confirm" || source === "remove") {
        return canSubmit ? "switchNext" : "abort";
      }
      return "abort";
    };
    const triggerChange = useEvent((index, source, value) => {
      let currentIndex2 = getCurrentIndex();
      if (source !== "popupClose") {
        isLastInputRef.current = source === "input";
      }
      if (currentIndex2 === null && source !== "popupClose" && source !== "esc") {
        currentIndex2 = index;
        setCurrentIndex(index);
        setForceFocus(false);
        recordTriggeredField(index, false);
      }
      const action = resolveAction(currentIndex2, index, source, value);
      const actionIndex = currentIndex2 ?? index;
      switch (action) {
        case "modify":
          recordTriggeredField(actionIndex, true);
          if (confirmedIndexRef.current === actionIndex) {
            confirmedIndexRef.current = null;
          }
          if (value !== void 0) {
            triggerCalendarChange(actionIndex, value);
          }
          break;
        case "submitCurrent":
          if (needConfirm) {
            confirmedIndexRef.current = actionIndex;
          }
          submitField(actionIndex);
          break;
        case "switchNext": {
          if (source === "panel-final" || value !== void 0) {
            recordTriggeredField(actionIndex, true);
          }
          if (value !== void 0) {
            triggerCalendarChange(actionIndex, value);
          }
          if (needConfirm && (source === "keyboard-submit" || source === "confirm")) {
            confirmedIndexRef.current = actionIndex;
          }
          const forceFocus =
            source === "confirm" ||
            source === "keyboard-submit" ||
            source === "panel-final" ||
            (source === "popupClose" && !isLastInputRef.current);
          const allFieldsTriggered = submitField(actionIndex);
          if (allFieldsTriggered && source === "field-switch") {
            setCurrentIndex(index);
            setForceFocus(false);
          } else if (!allFieldsTriggered) {
            const nextIndex = (actionIndex + 1) % fieldCount;
            setCurrentIndex(nextIndex);
            setForceFocus(forceFocus);
          }
          if (source === "field-switch") {
            recordTriggeredField(index, false);
          }
          break;
        }
        case "finish":
          reset();
          break;
        case "resetCurrent":
          resetValue(actionIndex);
          if (confirmedIndexRef.current === actionIndex) {
            confirmedIndexRef.current = null;
          }
          triggeredFieldsRef.current = triggeredFieldsRef.current.filter(
            (field) => field.index !== actionIndex,
          );
          break;
        case "resetCurrentAndSwitchNext": {
          resetValue(actionIndex);
          if (confirmedIndexRef.current === actionIndex) {
            confirmedIndexRef.current = null;
          }
          if (source === "field-switch") {
            const nextFieldTriggered = triggeredFieldsRef.current.some(
              (field) => field.index === index,
            );
            if (nextFieldTriggered) {
              triggeredFieldsRef.current = [];
            }
            setCurrentIndex(index);
            setForceFocus(false);
            recordTriggeredField(index, false);
          } else {
            reset();
          }
          break;
        }
        case "resetAll":
          resetValue();
          reset();
          break;
        case "abort":
          if (source === "field-switch" && index === actionIndex) {
            recordTriggeredField(index);
          }
          break;
      }
    });
    const currentIndex = getCurrentIndex();
    lastValidIndexRef.current = currentIndex ?? lastValidIndexRef.current ?? 0;
    const triggeredFields = triggeredFieldsRef.current.map((field) => field.index);
    return [
      currentIndex,
      lastValidIndexRef.current,
      getForceFocus(),
      triggeredFields,
      triggerChange,
      reset,
    ];
  }
  const EMPTY_LIST = [];
  function useRangePickerValue(
    generateConfig,
    locale,
    calendarValue,
    modes,
    open,
    preserveOnFieldChange,
    activeIndex,
    pickerMode,
    multiplePanel,
    defaultPickerValue = EMPTY_LIST,
    pickerValue = EMPTY_LIST,
    timeDefaultValue = EMPTY_LIST,
    onPickerValueChange,
    minDate,
    maxDate,
  ) {
    const isTimePicker = pickerMode === "time";
    const mergedActiveIndex = activeIndex || 0;
    const [startCalendarValue, endCalendarValue] = calendarValue;
    const activeCalendarValue = mergedActiveIndex === 0 ? startCalendarValue : endCalendarValue;
    const inactiveCalendarValue = mergedActiveIndex === 0 ? endCalendarValue : startCalendarValue;
    const getDefaultPickerValue = (index) => {
      const calendarDate = index === 0 ? startCalendarValue : endCalendarValue;
      const selected = defaultPickerValue[index] || calendarDate;
      if (selected) return selected;
      const now = generateConfig.getNow();
      return isTimePicker ? fillTime(generateConfig, now) : now;
    };
    const [startPickerValue, endPickerValue] = pickerValue;
    const [mergedStartPickerValue, setStartPickerValue] = lifecycle.scope(
      "useRangePickerValue:1720",
      () => useControlledState(() => getDefaultPickerValue(0), startPickerValue),
    );
    const [mergedEndPickerValue, setEndPickerValue] = lifecycle.scope(
      "useRangePickerValue:1854",
      () => useControlledState(() => getDefaultPickerValue(1), endPickerValue),
    );
    const currentPickerValue = viewOps.useMemo(() => {
      const current = [mergedStartPickerValue, mergedEndPickerValue][mergedActiveIndex];
      return isTimePicker
        ? current
        : fillTime(generateConfig, current, timeDefaultValue[mergedActiveIndex]);
    }, [
      isTimePicker,
      mergedStartPickerValue,
      mergedEndPickerValue,
      mergedActiveIndex,
      generateConfig,
      timeDefaultValue,
    ]);
    const setCurrentPickerValue = (nextPickerValue, source = "panel") => {
      const updater = [setStartPickerValue, setEndPickerValue][mergedActiveIndex];
      updater(nextPickerValue);
      const clone = [mergedStartPickerValue, mergedEndPickerValue];
      clone[mergedActiveIndex] = nextPickerValue;
      if (
        onPickerValueChange &&
        (!isSame(generateConfig, locale, mergedStartPickerValue, clone[0], pickerMode) ||
          !isSame(generateConfig, locale, mergedEndPickerValue, clone[1], pickerMode))
      ) {
        onPickerValueChange(clone, {
          source,
          range: mergedActiveIndex === 1 ? "end" : "start",
          mode: modes,
        });
      }
    };
    const isSamePanel = (date1, date2) => {
      if (pickerMode === "year") {
        return (
          Math.floor(generateConfig.getYear(date1) / 10) ===
          Math.floor(generateConfig.getYear(date2) / 10)
        );
      }
      const panelMode = pickerMode === "month" || pickerMode === "quarter" ? "year" : "month";
      return isSame(generateConfig, locale, date1, date2, panelMode);
    };
    const getEndDatePickerValue = (startDate, endDate) => {
      if (!multiplePanel || !startDate) {
        return endDate;
      }
      const nextPanelDate = offsetPanelDate(generateConfig, pickerMode, startDate, 1);
      const endInPanels = isSamePanel(startDate, endDate) || isSamePanel(nextPanelDate, endDate);
      return endInPanels ? startDate : offsetPanelDate(generateConfig, pickerMode, endDate, -1);
    };
    const prevActiveIndexRef = lifecycle.ref("useRangePickerValue:3765", null);
    lifecycle.layout("useRangePickerValue:3785", () => {
      if (open) {
        if (!defaultPickerValue[mergedActiveIndex]) {
          let nextPickerValue = isTimePicker ? null : generateConfig.getNow();
          if (
            preserveOnFieldChange &&
            prevActiveIndexRef.current !== null &&
            prevActiveIndexRef.current !== mergedActiveIndex
          ) {
            nextPickerValue = [mergedStartPickerValue, mergedEndPickerValue][mergedActiveIndex ^ 1];
          } else if (activeCalendarValue) {
            nextPickerValue =
              mergedActiveIndex === 0
                ? startCalendarValue
                : getEndDatePickerValue(startCalendarValue, endCalendarValue);
          } else if (inactiveCalendarValue) {
            nextPickerValue = inactiveCalendarValue;
          }
          if (nextPickerValue) {
            if (minDate && generateConfig.isAfter(minDate, nextPickerValue)) {
              nextPickerValue = minDate;
            }
            const offsetPickerValue = multiplePanel
              ? offsetPanelDate(generateConfig, pickerMode, nextPickerValue, 1)
              : nextPickerValue;
            if (maxDate && generateConfig.isAfter(offsetPickerValue, maxDate)) {
              nextPickerValue = multiplePanel
                ? offsetPanelDate(generateConfig, pickerMode, maxDate, -1)
                : maxDate;
            }
            setCurrentPickerValue(nextPickerValue, "reset");
          }
        }
      }
    }, [open, preserveOnFieldChange, mergedActiveIndex, calendarValue[mergedActiveIndex]]);
    lifecycle.effect("useRangePickerValue:5138", () => {
      if (open && preserveOnFieldChange) {
        prevActiveIndexRef.current = mergedActiveIndex;
      } else {
        prevActiveIndexRef.current = null;
      }
    }, [open, preserveOnFieldChange, mergedActiveIndex]);
    lifecycle.layout("useRangePickerValue:5375", () => {
      if (open && defaultPickerValue) {
        if (defaultPickerValue[mergedActiveIndex]) {
          setCurrentPickerValue(defaultPickerValue[mergedActiveIndex], "reset");
        }
      }
    }, [open, mergedActiveIndex]);
    lifecycle.pickerValues = () => [mergedStartPickerValue, mergedEndPickerValue];
    return [currentPickerValue, setCurrentPickerValue];
  }
  function useFieldsInvalidate(calendarValue, isInvalidateDate, allowEmpty = []) {
    const [fieldsInvalidates, setFieldsInvalidates] = lifecycle.value("useFieldsInvalidate:266", [
      false,
      false,
    ]);
    const onSelectorInvalid = (invalid, index) => {
      setFieldsInvalidates((ori) => fillIndex(ori, index, invalid));
    };
    const submitInvalidates = viewOps.useMemo(() => {
      return fieldsInvalidates.map((invalid, index) => {
        if (invalid) {
          return true;
        }
        const current = calendarValue[index];
        if (!current) {
          return false;
        }
        if (!allowEmpty[index] && !current) {
          return true;
        }
        if (current && isInvalidateDate(current, { activeIndex: index })) {
          return true;
        }
        return false;
      });
    }, [calendarValue, fieldsInvalidates, isInvalidateDate, allowEmpty]);
    return [submitInvalidates, onSelectorInvalid];
  }
  function useInputProps(props, postProps) {
    const {
      format,
      maskFormat,
      generateConfig,
      locale,
      preserveInvalidOnBlur,
      inputReadOnly,
      required,
      "aria-required": ariaRequired,
      onSubmit,
      onFocus,
      onBlur,
      onInputChange,
      onInvalid,
      open,
      onOpenChange,
      onKeyDown,
      onChange,
      activeHelp,
      name,
      autoComplete,
      id,
      value,
      invalid,
      placeholder,
      disabled,
      activeIndex,
      allHelp,
      picker,
    } = props;
    const parseDate = (str, formatStr) => {
      const parsed = generateConfig.locale.parse(locale.locale, str, [formatStr]);
      return parsed && generateConfig.isValidate(parsed) ? parsed : null;
    };
    const firstFormat = format[0];
    const getText = viewOps.useCallback(
      (date) => formatValue(date, { locale, format: firstFormat, generateConfig }),
      [locale, generateConfig, firstFormat],
    );
    const valueTexts = viewOps.useMemo(() => value.map(getText), [value, getText]);
    const size = viewOps.useMemo(() => {
      const defaultSize = picker === "time" ? 8 : 10;
      const length =
        typeof firstFormat === "function"
          ? firstFormat(generateConfig.getNow()).length
          : firstFormat.length;
      return Math.max(defaultSize, length) + 2;
    }, [firstFormat, picker, generateConfig]);
    const validateFormat = (text) => {
      for (let i = 0; i < format.length; i += 1) {
        const singleFormat = format[i];
        if (typeof singleFormat === "string") {
          const parsed = parseDate(text, singleFormat);
          if (parsed) {
            return parsed;
          }
        }
      }
      return false;
    };
    const getInputProps = (index) => {
      function getProp(propValue) {
        return index !== void 0 ? propValue[index] : propValue;
      }
      const pickedAttrs = pickAttrs(props, { aria: true, data: true });
      const inputProps = {
        ...pickedAttrs,
        // ============== Shared ==============
        format: maskFormat,
        validateFormat: (text) => !!validateFormat(text),
        preserveInvalidOnBlur,
        readOnly: inputReadOnly,
        required,
        "aria-required": ariaRequired,
        name,
        autoComplete,
        size,
        // ============= By Index =============
        id: getProp(id),
        value: getProp(valueTexts) || "",
        invalid: getProp(invalid),
        placeholder: getProp(placeholder),
        active: activeIndex === index,
        helped: allHelp || (activeHelp && activeIndex === index),
        disabled: getProp(disabled),
        onFocus: (event) => {
          onFocus(event, index);
        },
        onBlur: (event) => {
          onBlur(event, index);
        },
        onSubmit,
        // Get validate text value
        onChange: (text) => {
          onInputChange();
          const parsed = validateFormat(text);
          if (parsed) {
            onInvalid(false, index);
            onChange(parsed, index);
            return;
          }
          onInvalid(!!text, index);
        },
        onHelp: () => {
          onOpenChange(true, { index });
        },
        onKeyDown: (event) => {
          let prevented = false;
          onKeyDown == null
            ? void 0
            : onKeyDown(event, () => {
                prevented = true;
              });
          if (!event.defaultPrevented && !prevented) {
            switch (event.key) {
              case "Escape":
                onOpenChange(false, { index });
                break;
              case "Enter":
                if (!open) {
                  onOpenChange(true);
                }
                break;
            }
          }
        },
        // ============ Post Props ============
        ...(postProps == null ? void 0 : postProps({ valueTexts })),
      };
      Object.keys(inputProps).forEach((key) => {
        if (inputProps[key] === void 0) {
          delete inputProps[key];
        }
      });
      return inputProps;
    };
    return [getInputProps, getText];
  }
  function useOpen(open, defaultOpen, disabledList = [], onOpenChange) {
    const mergedOpen = disabledList.every((disabled) => disabled) ? false : open;
    const [rafOpen, setRafOpen] = useDelayState(mergedOpen, defaultOpen || false, onOpenChange);
    function setOpen(next, config = {}) {
      if (!config.inherit || rafOpen) {
        setRafOpen(next, config.force);
      }
    }
    return [rafOpen, setOpen];
  }
  function useDelayState(value, defaultValue, onChange) {
    const [state, setState] = lifecycle.scope("useDelayState:224", () =>
      useControlledState(defaultValue, value),
    );
    const [, forceUpdate] = lifecycle.value("useDelayState:291", {});
    const triggerUpdate = useEvent((nextState) => {
      setState(nextState);
      forceUpdate({});
    });
    const nextValueRef = lifecycle.ref("useDelayState:436", value);
    const rafRef = lifecycle.ref("useDelayState:474", void 0);
    const cancelRaf = () => {
      raf.cancel(rafRef.current);
    };
    const doUpdate = useEvent(() => {
      triggerUpdate(nextValueRef.current);
      if (onChange && state !== nextValueRef.current) {
        onChange(nextValueRef.current);
      }
    });
    const updateValue = useEvent((next, immediately) => {
      cancelRaf();
      nextValueRef.current = next;
      if (next || immediately) {
        doUpdate();
      } else {
        rafRef.current = raf(doUpdate);
      }
    });
    lifecycle.effect("useDelayState:960", () => cancelRaf, []);
    lifecycle.openCommit = doUpdate;
    return [state, updateValue];
  }
  function useFocusEvents(isInternalElement, onFocus, onBlur, onConfirmedBlur) {
    const [focusedIndex, setFocusedIndex] = lifecycle.value("useFocusEvents:414", null);
    const onFieldFocus = useEvent((index, _source, event) => {
      setFocusedIndex(index);
      onFocus == null ? void 0 : onFocus(index, event);
    });
    const onFieldBlur = useEvent((index, source, event) => {
      const isDisabledTarget = source === "panel" && event.target.hasAttribute("disabled");
      if (isDisabledTarget) {
        event.currentTarget.focus({ preventScroll: true });
      } else if (!isInternalElement(event.relatedTarget)) {
        setFocusedIndex(null);
        onConfirmedBlur == null ? void 0 : onConfirmedBlur(index, event);
      }
      onBlur == null ? void 0 : onBlur(index, event);
    });
    return [focusedIndex !== null, onFieldFocus, onFieldBlur];
  }
  function useFieldFormat(picker, locale, format) {
    return viewOps.useMemo(() => {
      const rawFormat = getRowFormat(picker, locale, format);
      const formatList = toArray(rawFormat);
      const firstFormat = formatList[0];
      const maskFormat =
        typeof firstFormat === "object" && firstFormat.type === "mask" ? firstFormat.format : null;
      return [
        // Format list
        formatList.map((config) =>
          typeof config === "string" || typeof config === "function" ? config : config.format,
        ),
        // Mask Format
        maskFormat,
      ];
    }, [picker, locale, format]);
  }
  function useLockEffect(condition, callback, delayFrames = 1) {
    const callbackRef = lifecycle.ref("useLockEffect:223", callback);
    callbackRef.current = callback;
    lifecycle.updateLayout("useLockEffect:281", () => {
      if (condition) {
        callbackRef.current(condition);
      } else {
        const id = raf(() => {
          callbackRef.current(condition);
        }, delayFrames);
        return () => {
          raf.cancel(id);
        };
      }
    }, [condition]);
    lifecycle.recordInputCommit(() => callbackRef.current(condition));
  }
  function useDisabledBoundary(generateConfig, locale, disabledDate, minDate, maxDate) {
    const mergedDisabledDate = useEvent((date, info) => {
      if (disabledDate?.(date, info)) {
        return true;
      }
      if (
        minDate &&
        generateConfig.isAfter(minDate, date) &&
        !isSame(generateConfig, locale, minDate, date, info.type)
      ) {
        return true;
      }
      if (
        maxDate &&
        generateConfig.isAfter(date, maxDate) &&
        !isSame(generateConfig, locale, maxDate, date, info.type)
      ) {
        return true;
      }
      return false;
    });
    return mergedDisabledDate;
  }
  function useInvalidate(generateConfig, picker, disabledDate, showTime) {
    const isInvalidate = useEvent((date, info) => {
      const outsideInfo = { type: picker, ...info };
      delete outsideInfo.activeIndex;
      if (
        // Date object is invalid
        !generateConfig.isValidate(date) || // Date is disabled by `disabledDate`
        disabledDate?.(date, outsideInfo)
      ) {
        return true;
      }
      if ((picker === "date" || picker === "time") && showTime) {
        const range = info && info.activeIndex === 1 ? "end" : "start";
        const { disabledHours, disabledMinutes, disabledSeconds, disabledMilliseconds } =
          showTime.disabledTime?.(date, range, { from: outsideInfo.from }) || {};
        const {
          disabledHours: legacyDisabledHours,
          disabledMinutes: legacyDisabledMinutes,
          disabledSeconds: legacyDisabledSeconds,
        } = showTime;
        const mergedDisabledHours = disabledHours || legacyDisabledHours;
        const mergedDisabledMinutes = disabledMinutes || legacyDisabledMinutes;
        const mergedDisabledSeconds = disabledSeconds || legacyDisabledSeconds;
        const hour = generateConfig.getHour(date);
        const minute = generateConfig.getMinute(date);
        const second = generateConfig.getSecond(date);
        const millisecond = generateConfig.getMillisecond(date);
        if (mergedDisabledHours?.().includes(hour)) {
          return true;
        }
        if (mergedDisabledMinutes?.(hour).includes(minute)) {
          return true;
        }
        if (mergedDisabledSeconds?.(hour, minute).includes(second)) {
          return true;
        }
        if (disabledMilliseconds?.(hour, minute, second).includes(millisecond)) {
          return true;
        }
      }
      return false;
    });
    return isInvalidate;
  }
  function useRangeDisabledDate(
    values,
    disabled,
    activeIndex,
    triggeredFields,
    generateConfig,
    locale,
    disabledDate,
  ) {
    const rangeDisabledDate = (date, info) => {
      const [start, end] = values;
      const mergedInfo = {
        ...info,
        from: getFromDate(values, triggeredFields, activeIndex),
      };
      if (
        activeIndex === 1 &&
        disabled[0] &&
        start && // Same date isOK
        !isSame(generateConfig, locale, start, date, mergedInfo.type) && // Before start date
        generateConfig.isAfter(start, date)
      ) {
        return true;
      }
      if (
        activeIndex === 0 &&
        disabled[1] &&
        end && // Same date isOK
        !isSame(generateConfig, locale, end, date, mergedInfo.type) && // After end date
        generateConfig.isAfter(date, end)
      ) {
        return true;
      }
      return disabledDate == null ? void 0 : disabledDate(date, mergedInfo);
    };
    return rangeDisabledDate;
  }
  function useFocusLock(index, forceFocus, selectorRef, popupRef, triggerOpen) {
    const openPicker = useEvent(() => {
      triggerOpen(true);
    });
    lifecycle.effect("useFocusLock:343", () => {
      if (index !== null && forceFocus) {
        openPicker();
        selectorRef.current?.focus(index);
      }
    }, [index, forceFocus, openPicker]);
    lifecycle.layout("useFocusLock:555", () => {
      if (index === null) {
        return;
      }
      const inputFields = [selectorRef.current?.startInput, selectorRef.current?.endInput];
      const inputRoot = inputFields[index]?.getRootNode();
      const activeElement =
        (inputRoot == null ? void 0 : inputRoot.activeElement) ?? document.activeElement;
      if (isTargetInContainers(activeElement, [popupRef.current])) {
        return;
      }
      const focusInOtherField = inputFields.some(
        (field, fieldIndex) => fieldIndex !== index && isTargetInContainers(activeElement, [field]),
      );
      if (focusInOtherField) {
        inputFields[index]?.focus();
      }
    });
  }
  return {
    useControlledState,
    useInnerValue,
    useRangeValue,
    useRangeValueChange,
    useRangePickerValue,
    useFieldsInvalidate,
    useInputProps,
    useOpen,
    useFocusEvents,
    useFieldFormat,
    useLockEffect,
    useDisabledBoundary,
    useInvalidate,
    useRangeDisabledDate,
    useFocusLock,
  };
}

function inputFormats(useFieldFormat, picker, locale, spec) {
  let format = spec.displayFormats ?? spec.format;
  if (spec.formatMask) {
    const formats = toArray(format);
    if (formats.length !== 1 || typeof formats[0] !== "string")
      throw Error("datepicker: mask requires one format string");
    format = { format: formats[0], type: "mask" };
  }
  const [formatList, mask] = useFieldFormat(picker, locale, format);
  if (
    !formatList.length ||
    formatList.some(
      (format) => typeof format !== "function" && (typeof format !== "string" || !format),
    )
  )
    throw Error("datepicker: nonempty formats required");
  const maskFormat = spec.formatMask ? new MaskFormat(mask) : undefined;
  if (maskFormat && !maskFormat.size())
    throw Error("datepicker: mask requires an editable date or time segment");
  return [formatList, maskFormat];
}
function sourceInput(h, inputProps, useLockEffect, generateConfig, maskFormat, openOnInput) {
  const {
    value,
    format,
    onChange,
    onSubmit,
    onKeyDown,
    onFocus,
    onBlur,
    validateFormat,
    active,
    preserveInvalidOnBlur,
    helped,
  } = inputProps;
  const [inputValue, setInputValue] = h.value("Input/value", value);
  const onHelp = format ? inputProps.onHelp : openOnInput;
  h.effect("Input/valueSync", () => setInputValue(value), [value]);
  useLockEffect(active, () => {
    if (!active && !preserveInvalidOnBlur) setInputValue(value);
  });
  const onModify = (text) => {
    if (text && text !== format && text !== value) {
      onHelp();
    }
  };
  const onInternalChange = (event) => {
    if (!format) {
      const text = event.target.value;
      onModify(text);
      setInputValue(text);
      onChange(text);
    }
  };
  const onSharedKeyDown = (event) => {
    if (event.key === "Enter" && validateFormat(inputValue)) {
      onSubmit();
    }
    onKeyDown == null ? void 0 : onKeyDown(event);
  };
  const raw = { inputValue, onInternalChange, onKeyDown: onSharedKeyDown, onFocus, onBlur };
  if (!maskFormat || inputProps.readOnly || inputProps.disabled) return raw;

  const [focused, setFocused] = h.value("Input/maskFocused", false);
  const [focusCellIndex, setFocusCellIndex] = h.value("Input/maskCell", null);
  const [focusCellText, setFocusCellText] = h.value("Input/maskCellText", "");
  const mouseDownRef = h.ref("Input/maskMouseDown", false);
  const [selectionStart, selectionEnd] = helped ? [0, 0] : maskFormat.getSelection(focusCellIndex);
  const getMaskRange = (key) =>
    sourceMaskRange(key, generateConfig.getYear(generateConfig.getNow()));
  const triggerInputChange = useEvent((text) => {
    if (validateFormat(text)) {
      onChange(text);
    }
    setInputValue(text);
    onModify(text);
  });
  const onFormatFocus = (event) => {
    setFocused(true);
    setFocusCellIndex(0);
    setFocusCellText("");
    onFocus(event);
  };
  const onSharedBlur = onBlur;
  const onFormatBlur = (event) => {
    setFocused(false);
    onSharedBlur(event);
  };
  const onFormatKeyDown = (event) => {
    if (mouseDownRef.current) {
      event.preventDefault();
      return;
    }
    onSharedKeyDown(event);
    const { key } = event;
    let nextCellText = null;
    let nextFillText = null;
    const maskCellLen = selectionEnd - selectionStart;
    const cellFormat = format.slice(selectionStart, selectionEnd);
    const offsetCellIndex = (offset) => {
      setFocusCellIndex((idx) => {
        let nextIndex = idx + offset;
        nextIndex = Math.max(nextIndex, 0);
        nextIndex = Math.min(nextIndex, maskFormat.size() - 1);
        return nextIndex;
      });
    };
    const offsetCellValue = (offset) => {
      const [rangeStart, rangeEnd, rangeDefault] = getMaskRange(cellFormat);
      const currentText = inputValue.slice(selectionStart, selectionEnd);
      const currentTextNum = Number(currentText);
      if (Number.isNaN(currentTextNum)) {
        return String(rangeDefault ? rangeDefault : offset > 0 ? rangeStart : rangeEnd);
      }
      const num = currentTextNum + offset;
      const range = rangeEnd - rangeStart + 1;
      return String(rangeStart + ((range + num - rangeStart) % range));
    };
    switch (key) {
      case "Backspace":
      case "Delete":
        nextCellText = "";
        nextFillText = cellFormat;
        break;
      case "ArrowLeft":
        nextCellText = "";
        offsetCellIndex(-1);
        break;
      case "ArrowRight":
        nextCellText = "";
        offsetCellIndex(1);
        break;
      case "ArrowUp":
        nextCellText = "";
        nextFillText = offsetCellValue(1);
        break;
      case "ArrowDown":
        nextCellText = "";
        nextFillText = offsetCellValue(-1);
        break;
      default:
        if (!Number.isNaN(Number(key))) {
          nextCellText = focusCellText + key;
          nextFillText = nextCellText;
        }
        break;
    }
    if (nextCellText !== null) {
      setFocusCellText(nextCellText);
      if (nextCellText.length >= maskCellLen) {
        offsetCellIndex(1);
        setFocusCellText("");
      }
    }
    if (nextFillText !== null) {
      const nextFocusValue =
        // before
        inputValue.slice(0, selectionStart) + // replace
        leftPad(nextFillText, maskCellLen) + // after
        inputValue.slice(selectionEnd);
      triggerInputChange(nextFocusValue.slice(0, format.length));
    }
  };
  h.layout("Input/maskTemplate", () => {
    if (focused && !mouseDownRef.current && !maskFormat.match(inputValue))
      triggerInputChange(format);
  }, [format, focused, mouseDownRef.current, inputValue]);
  return {
    ...raw,
    onFocus: onFormatFocus,
    onBlur: (event) => {
      mouseDownRef.current = false;
      onFormatBlur(event);
    },
    onKeyDown:
      mouseDownRef.current || selectionStart !== selectionEnd ? onFormatKeyDown : onSharedKeyDown,
    onMaskPointer: (caret) => {
      mouseDownRef.current = caret === undefined;
      if (caret !== undefined) setFocusCellIndex(maskFormat.getMaskCellIndex(caret));
    },
    onMaskPaste: (text) => {
      if (!mouseDownRef.current && validateFormat(text)) triggerInputChange(text);
    },
    maskSelection: focused && !mouseDownRef.current ? [selectionStart, selectionEnd] : undefined,
  };
}

function empty(value) {
  if (value === null || value === undefined) return null;
  const v = readDateValue(value);
  return v.kind === "null" || v.kind === "undefined" ? null : v;
}
function admittedValues(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw Error("datepicker: multiple values must be an array or null");
  return value.map((item) => {
    const date = empty(item);
    if (
      !date ||
      !["date-only", "local-datetime", "offset-datetime", "zoned-instant"].includes(date.kind)
    )
      throw Error("datepicker: multiple items must be valid dates");
    return date;
  });
}
function policyFor(value) {
  if (value.kind === "zoned-instant")
    return { kind: value.kind, zone: value.zone, preferredOffset: value.offsetSeconds };
  if (value.kind === "offset-datetime")
    return { kind: value.kind, offsetSeconds: value.offsetSeconds };
  return { kind: value.kind };
}
function validateRepresentation(spec, value) {
  if (spec.valueKindExplicit && value.kind !== spec.valueKind)
    throw Error("datepicker: explicit value kind mismatch");
  if (spec.valueOffsetExplicit && value.offsetSeconds !== spec.valueOffsetSeconds)
    throw Error("datepicker: explicit offset mismatch");
  if (spec.valueZone !== undefined && value.zone !== spec.valueZone)
    throw Error("datepicker: explicit zone mismatch");
}
function representation(spec, previous) {
  if (spec.valueZone !== undefined && (spec.valueKind !== "zoned-instant" || !spec.valueZone))
    throw Error("datepicker: explicit zone requires a zoned-instant");
  const items = spec.multiple
    ? admittedValues(spec.values ?? (previous ? undefined : spec.defaultValues))
    : [];
  const value = spec.multiple
    ? items[0] || null
    : (empty(spec.value) ?? (previous ? null : empty(spec.defaultValue)));
  for (const item of items) {
    if (item.kind !== items[0].kind)
      throw Error("datepicker: multiple values require the same kind");
    validateRepresentation(spec, item);
  }
  if (value) {
    validateRepresentation(spec, value);
    return policyFor(value);
  }
  if (previous && (!spec.valueZone || previous.zone === spec.valueZone)) return clone(previous);
  if (!["date-only", "local-datetime", "offset-datetime", "zoned-instant"].includes(spec.valueKind))
    throw Error("datepicker: unsupported value kind");
  if (spec.valueKind === "zoned-instant") {
    if (!spec.valueZone) throw Error("datepicker: empty zoned value requires a zone");
    return { kind: spec.valueKind, zone: spec.valueZone };
  }
  if (
    spec.valueKind === "offset-datetime" &&
    (!Number.isSafeInteger(spec.valueOffsetSeconds) || spec.valueOffsetSeconds % 60 !== 0)
  )
    throw Error("datepicker: empty offset value requires an explicit whole-minute offset");
  return {
    kind: spec.valueKind,
    ...(spec.valueKind === "offset-datetime" ? { offsetSeconds: spec.valueOffsetSeconds } : {}),
  };
}
export function projectSelection(value, state, spec) {
  if (spec.multiple && value.kind === state.representation.kind) {
    const date = readDateValue(value);
    validateRepresentation(spec, date);
    return date;
  }
  return projectValue(value, state.representation, spec);
}
function rangeCopy(value) {
  if (Array.isArray(value)) return value.map(rangeCopy);
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, rangeCopy(item)]));
  return value;
}
function rangeMemory(value, decode = false) {
  if (decode && value && value.__antgoPickerUndefined === true && Object.keys(value).length === 1)
    return undefined;
  if (!decode && value === undefined) return { __antgoPickerUndefined: true };
  if (Array.isArray(value)) return value.map((item) => rangeMemory(item, decode));
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, rangeMemory(item, decode)]),
    );
  return value;
}
function host(state, effects) {
  state.memory.__effects ??= {};
  const data = state.memory,
    meta = data.__effects,
    volatile = new Map(),
    inputCommits = new Map(),
    pending = [],
    copy = state.range ? rangeCopy : clone,
    equal = state.range ? (a, b) => same(rangeMemory(a), rangeMemory(b)) : same;
  let prefix = "",
    dirty = false,
    runningEffect,
    runningScope = "";
  const full = (key) => prefix + key;
  const h = {
    data,
    get dirty() {
      return dirty;
    },
    reset() {
      dirty = false;
      pending.length = 0;
    },
    scope(key, fn) {
      const old = prefix;
      prefix += `${key}/`;
      try {
        return fn();
      } finally {
        prefix = old;
      }
    },
    ref(key, initial) {
      key = full(key);
      if (typeof initial === "function") {
        volatile.set(key, initial);
        return {
          get current() {
            return volatile.get(key);
          },
          set current(value) {
            volatile.set(key, value);
          },
        };
      }
      if (!Object.hasOwn(data, key)) data[key] = copy(initial);
      return {
        get current() {
          return data[key];
        },
        set current(value) {
          if (typeof value === "function") volatile.set(key, value);
          else data[key] = value;
        },
      };
    },
    reducer(key, reducer, initial) {
      const [value, set] = h.value(key, initial);
      return [value, (action) => set((previous) => reducer(previous, action))];
    },
    value(key, initial) {
      key = full(key);
      if (!Object.hasOwn(data, key))
        data[key] = typeof initial === "function" ? initial() : copy(initial);
      const set = (next) => {
        const value = typeof next === "function" ? next(data[key]) : next;
        if (!equal(data[key], value)) {
          data[key] = value;
          dirty = true;
        }
      };
      return [data[key], set];
    },
    effect(key, fn, deps) {
      h.queue(key, fn, deps, false, false);
    },
    layout(key, fn, deps) {
      h.queue(key, fn, deps, true, false);
    },
    updateLayout(key, fn, deps) {
      h.queue(key, fn, deps, true, true);
    },
    queue(key, fn, deps, layout, updateOnly) {
      key = full(key);
      const signature = JSON.stringify(deps, (_, v) =>
        typeof v === "function"
          ? "[function]"
          : state.range && v === undefined
            ? { __antgoPickerUndefined: true }
            : v,
      );
      if (deps === undefined || meta[key]?.signature !== signature)
        pending.push({
          key,
          fn,
          signature,
          layout,
          updateOnly,
          mount: meta[key] === undefined,
          scope: prefix,
        });
    },
    drain(layoutOnly = false) {
      for (const item of [...pending]
        .filter((item) => !layoutOnly || item.layout)
        .sort((a, b) => Number(b.layout) - Number(a.layout))) {
        if (meta[item.key]?.frame) h.cancelFrame(meta[item.key].frame);
        meta[item.key] = { signature: item.signature };
        if (item.updateOnly && item.mount) continue;
        runningEffect = item.key;
        runningScope = item.scope;
        try {
          item.fn(item.mount);
        } finally {
          runningEffect = undefined;
          runningScope = "";
        }
      }
    },
    recordInputCommit(callback) {
      h.inputCommit = callback;
      inputCommits.set(prefix, callback);
    },
    commitInput(id) {
      const scope = data.__pendingInputs?.[id];
      if (scope === undefined) return;
      delete data.__pendingInputs[id];
      inputCommits.get(scope)?.();
    },
    frame() {
      const kind = (runningEffect || prefix).includes("useLockEffect") ? "Input" : "Open",
        id = (data.__frameCounter || 0) + 1;
      data.__frameCounter = id;
      if (state.range && kind === "Input") {
        data.__pendingInputs ??= {};
        data.__pendingInputs[id] = runningScope;
      } else data[`__pending${kind}`] = id;
      if (runningEffect) meta[runningEffect].frame = id;
      effects.push({ type: `schedule${kind}`, id });
      return id;
    },
    cancelFrame(id) {
      if (id !== undefined && Object.hasOwn(data.__pendingInputs || {}, id)) {
        delete data.__pendingInputs[id];
        effects.push({ type: "cancelInput", id });
      }
      for (const kind of ["Open", "Input"])
        if (id !== undefined && data[`__pending${kind}`] === id) {
          delete data[`__pending${kind}`];
          effects.push({ type: `cancel${kind}`, id });
        }
    },
  };
  return h;
}
function render(state, spec, h, effects) {
  const lifecycle = h,
    viewOps = { useMemo: (fn) => fn(), useCallback: (fn) => fn };
  const functions = mountSources(h),
    {
      useControlledState,
      useInnerValue,
      useRangeValue,
      useRangeValueChange,
      useRangePickerValue,
      useFieldsInvalidate,
      useInputProps,
      useOpen,
      useFocusEvents,
      useFieldFormat,
      useLockEffect,
      useDisabledBoundary,
      useInvalidate,
    } = functions;
  if (spec.multiple && spec.showTime) throw Error("datepicker: multiple does not support showTime");
  const resolved = resolveTimeConfig(spec),
    clocked = resolved.internalPicker === "time" || resolved.internalPicker === "datetime";
  if (clocked && state.representation.kind === "date-only")
    throw Error("datepicker: time requires a clock-bearing value kind");
  const { engine, generateConfig } = createPanelEnvironment(spec),
    locale = resolved.locale,
    picker = spec.picker || "date",
    internalPicker = resolved.internalPicker,
    multiple = !!spec.multiple,
    order = spec.order ?? true,
    complexPicker = resolved.complexPicker,
    needConfirm = resolved.needConfirm,
    disabled = !!spec.disabled,
    inputReadOnly = multiple || !!spec.inputReadOnly,
    preserveInvalidOnBlur = !!spec.preserveInvalidOnBlur,
    previewValue = spec.previewValue === false ? false : "hover",
    showTime = resolved.showTime;
  if (clocked) generateConfig.getNow = () => projectSelection(spec.now, state, spec);
  generateConfig.locale.parse = (_, input, formats) =>
    engine.parse(
      input,
      formats,
      state.representation.kind,
      state.representation.offsetSeconds ?? state.representation.preferredOffset,
      state.representation.zone,
    );
  generateConfig.isAfter = (a, b) =>
    a.kind === b.kind
      ? engine.isAfter(a, b)
      : engine.isAfter(projectSelection(a, state, spec), projectSelection(b, state, spec));
  const [formatList, maskFormat] = inputFormats(useFieldFormat, internalPicker, locale, spec);
  const value = spec.controlled
      ? multiple
        ? admittedValues(spec.values)
        : toArray(empty(spec.value))
      : undefined,
    defaultValue = multiple
      ? admittedValues(spec.defaultValues)
      : toArray(empty(spec.defaultValue)),
    open = spec.openControlled ? spec.open : undefined,
    defaultOpen = !!spec.defaultOpen,
    pickerValue = spec.pickerValueControlled
      ? toArray(spec.pickerValue).map((value) =>
          resolved.complexPicker ? projectSelection(value, state, spec) : value,
        )
      : [],
    defaultPickerValue = toArray(spec.defaultPickerValue).map((value) =>
      resolved.complexPicker ? projectSelection(value, state, spec) : value,
    ),
    minDate = spec.minDate ? projectSelection(spec.minDate, state, spec) : undefined,
    maxDate = spec.maxDate ? projectSelection(spec.maxDate, state, spec) : undefined;
  const disabledDate = useDisabledBoundary(
      generateConfig,
      locale,
      spec.disabledDate,
      minDate,
      maxDate,
    ),
    isInvalidateDate = useInvalidate(generateConfig, picker, disabledDate, showTime);
  const logical = (value) => (Array.isArray(value) ? value.map(empty) : empty(value)),
    emit = (type, value, extra = {}) =>
      effects.push({ type, ...(value === undefined ? {} : { value: logical(value) }), ...extra }),
    onCalendarChange = (value, dateString) =>
      emit("calendarChange", value, { ...(dateString === undefined ? {} : { dateString }) }),
    onOk = (value) => emit("ok", value),
    onChange = (value, dateString) =>
      emit("change", value, { ...(dateString === undefined ? {} : { dateString }) }),
    onOpenChange = (open) => effects.push({ type: "openChange", open }),
    onPickerValueChange = (value, info) =>
      effects.push({
        type: "pickerValueChange",
        value: readDateValue(value),
        source: info.source,
        mode: info.mode,
      }),
    onPanelChange = (value, mode) => emit("panelChange", value, { mode }),
    onFocus = () => effects.push({ type: "focusEvent" }),
    onBlur = () => effects.push({ type: "blurEvent" }),
    onClear = () => effects.push({ type: "clear" }),
    onKeyDown = undefined,
    onClick = undefined;
  const selectorRef = {
      current: {
        focus: (options) =>
          effects.push({
            type: "focus",
            ...(options?.preventScroll ? { preventScroll: true } : {}),
          }),
        nativeElement: { contains: (element) => !!element },
      },
    },
    document = {
      get activeElement() {
        return state.focused;
      },
    };
  function pickerParam(values) {
    if (values === null) {
      return null;
    }
    return multiple ? values : values[0];
  }

  const onInternalCalendarChange = (dates, dateStrings, info) => {
    if (onCalendarChange) {
      const filteredInfo = {
        ...info,
      };
      delete filteredInfo.range;
      onCalendarChange(pickerParam(dates), pickerParam(dateStrings), filteredInfo);
    }
  };

  const onInternalOk = (dates) => {
    onOk == null ? void 0 : onOk(pickerParam(dates));
  };

  const [mergedOpen, triggerOpen] = useOpen(open, defaultOpen, [disabled], onOpenChange);
  const [mergedValue, setInnerValue, getCalendarValue, triggerCalendarChange, triggerOk] =
      useInnerValue(
        generateConfig,
        locale,
        formatList,
        false,
        order,
        defaultValue,
        value,
        onInternalCalendarChange,
        onInternalOk,
      ),
    calendarValue = getCalendarValue();
  const isInternalPickerElement = (target) => !!target;
  const [focused, onFieldFocus, onFieldBlur] = useFocusEvents(
    isInternalPickerElement,
    (_index, event) => onFocus(event, {}),
    (_index, event) => onBlur(event, {}),
    () => triggerOpen(false),
  );
  const [mergedMode, setMode] = h.scope("SingleMode", () =>
      useControlledState(picker, spec.modeControlled ? spec.mode : undefined),
    ),
    internalMode = mergedMode === "date" && showTime ? "datetime" : mergedMode;
  const mergedShowNow = sourceShowNow(picker, mergedMode, spec.showNow, undefined);
  const onInternalChange =
    onChange &&
    ((dates, dateStrings) => {
      onChange(pickerParam(dates), pickerParam(dateStrings));
    });

  const [, triggerSubmitChange, resetValue] = useRangeValue(
    { generateConfig, locale, picker, onChange: onInternalChange, order },
    mergedValue,
    setInnerValue,
    getCalendarValue,
    triggerCalendarChange,
    [],
    formatList,
    isInvalidateDate,
  );
  const getFieldCalendarValue = useEvent(() => {
    const values = getCalendarValue();
    return [values.length ? values : null];
  });

  const triggerFieldCalendarChange = useEvent((_index, nextValues) => {
    triggerCalendarChange(nextValues);
  });

  const flushFieldSubmit = useEvent((_index, needTriggerChange) => {
    if (needTriggerChange) {
      triggerSubmitChange(getCalendarValue());
      triggerOpen(false, { force: true });
    }
  });

  const resetFieldValue = useEvent(() => {
    resetValue();
  });

  const [fieldIndex, activeIndex, , , triggerSingleValueChange, resetSingleValueChange] =
    useRangeValueChange(
      1,
      needConfirm,
      [false],
      getFieldCalendarValue,
      triggerFieldCalendarChange,
      flushFieldSubmit,
      resetFieldValue,
    );
  const [submitInvalidates, onSelectorInvalid] = useFieldsInvalidate(
      calendarValue,
      isInvalidateDate,
    ),
    submitInvalidate = submitInvalidates.some(Boolean);
  const onInternalPickerValueChange = (dates, info) => {
    if (onPickerValueChange) {
      const cleanInfo = { ...info, mode: info.mode[0] };
      delete cleanInfo.range;
      onPickerValueChange(dates[0], cleanInfo);
    }
  };

  const [currentPickerValue, setCurrentPickerValue] = useRangePickerValue(
    generateConfig,
    locale,
    calendarValue,
    [mergedMode],
    mergedOpen,
    false,
    activeIndex,
    internalPicker,
    false,
    defaultPickerValue,
    pickerValue,
    toArray(showTime?.defaultOpenValue),
    onInternalPickerValueChange,
    minDate,
    maxDate,
  );
  const triggerModeChange = useEvent((nextPickerValue, nextMode, triggerEvent) => {
    setMode(nextMode);
    if (onPanelChange && triggerEvent !== false) {
      const lastPickerValue = nextPickerValue || calendarValue[calendarValue.length - 1];
      onPanelChange(lastPickerValue, nextMode);
    }
  });

  const triggerConfirm = (source = "confirm") => {
    triggerSingleValueChange(0, source);
  };

  const onSelectorClick = (event) => {
    if (!disabled && !selectorRef.current.nativeElement.contains(document.activeElement)) {
      selectorRef.current.focus();
    }
    triggerOpen(true);
    onClick == null ? void 0 : onClick(event);
  };

  const onSelectorClear = () => {
    resetSingleValueChange();
    triggerSubmitChange(null);
    triggerOpen(false, { force: true });
    selectorRef.current.focus();
    onClear == null ? void 0 : onClear();
  };

  const [hoverSource, setHoverSource] = h.value("Single/hoverSource", null),
    [internalHoverValue, setInternalHoverValue] = h.value("Single/internalHoverValue", null);
  const hoverValues = viewOps.useMemo(() => {
    const values = [internalHoverValue, ...calendarValue].filter((date) => date);
    return multiple ? values : values.slice(0, 1);
  }, [calendarValue, internalHoverValue, multiple]);

  const selectorValues = viewOps.useMemo(() => {
    if (!multiple && internalHoverValue) {
      return [internalHoverValue];
    }
    return calendarValue.filter((date) => date);
  }, [calendarValue, internalHoverValue, multiple]);

  lifecycle.effect("SinglePicker:8028", () => {
    if (!mergedOpen) {
      setInternalHoverValue(null);
    }
  }, [mergedOpen]);

  const onSetHover = (date, source) => {
    if (previewValue !== "hover") {
      return;
    }
    setInternalHoverValue(date);
    setHoverSource(source);
  };

  const toggleDates = useToggleDates(generateConfig, locale, internalPicker);
  const onPresetSubmit = (nextValue) => {
    const nextCalendarValues = multiple ? toggleDates(getCalendarValue(), nextValue) : [nextValue];
    const passed = triggerSubmitChange(nextCalendarValues);
    if (passed && !multiple) {
      triggerOpen(false, { force: true });
    }
  };

  const onNow = (now) => {
    onPresetSubmit(now);
  };

  const _onPanelHover = (date) => {
    onSetHover(date, "cell");
  };

  const onPanelFocus = (event) => {
    triggerOpen(true);
    onFieldFocus(0, "panel", event);
  };

  const onPanelSelect = (date) => {
    if (multiple && internalMode !== picker) {
      return;
    }
    const nextValues = multiple ? toggleDates(getCalendarValue(), date) : [date];
    const panelFinished = !complexPicker && internalPicker === internalMode;
    triggerSingleValueChange(0, panelFinished ? "panel-final" : "panel-intermediate", nextValues);
  };

  const _onPopupClose = () => {
    triggerOpen(false);
  };

  const onSelectorChange = (date, source = "input") => {
    triggerSingleValueChange(0, source, date);
  };

  const onSelectorInputChange = () => {
    triggerSingleValueChange(0, "input");
  };

  const onSelectorFocus = (event) => {
    triggerSingleValueChange(0, "field-switch");
    triggerOpen(true, {
      inherit: true,
    });
    onFieldFocus(0, "input", event);
  };

  const onSelectorBlur = (event) => {
    onFieldBlur(0, "input", event);
  };

  const onSelectorKeyDown = (event, preventDefault) => {
    if (event.key === "Tab") {
      triggerConfirm("keyboard-submit-weak");
    } else if (event.key === "Escape") {
      triggerSingleValueChange(0, "esc");
      triggerOpen(false);
    }
    onKeyDown == null ? void 0 : onKeyDown(event, preventDefault);
  };

  lifecycle.layout("SinglePicker:12216", () => {
    if (mergedOpen && activeIndex !== void 0) {
      triggerModeChange(null, picker, false);
    }
  }, [mergedOpen, activeIndex, picker]);

  const onSingleChange = (() => {
    const onChange = onSelectorChange;
    return (date) => {
      onChange([date], "input");
    };
  })();
  const [getInputProps, getText] = useInputProps(
    {
      format: formatList,
      maskFormat: maskFormat?.format,
      generateConfig,
      locale,
      preserveInvalidOnBlur,
      inputReadOnly,
      onSubmit: () => triggerConfirm("keyboard-submit"),
      onFocus: onSelectorFocus,
      onBlur: onSelectorBlur,
      onInputChange: onSelectorInputChange,
      onInvalid: (invalid) => onSelectorInvalid(invalid, 0),
      open: mergedOpen,
      onOpenChange: triggerOpen,
      onKeyDown: onSelectorKeyDown,
      onChange: onSingleChange,
      value: selectorValues,
      invalid: submitInvalidate,
      disabled,
      activeHelp: !!internalHoverValue,
      allHelp: !!internalHoverValue && hoverSource === "preset",
      picker,
    },
    ({ valueTexts }) => ({ value: valueTexts[0] || "", active: focused }),
  );
  const inputProps = multiple ? undefined : getInputProps();
  const onMultipleRemove = (() => {
    const value = selectorValues,
      open = mergedOpen,
      onChange = onSelectorChange;
    return (date) => {
      const nextValues = value.filter(
        (oriDate) => oriDate && !isSame(generateConfig, locale, oriDate, date, internalPicker),
      );
      onChange(nextValues, open ? "input" : "remove");
    };
  })();
  const raw = multiple
    ? {
        inputValue: selectorValues.map(getText).join(","),
        onFocus: onSelectorFocus,
        onBlur: onSelectorBlur,
      }
    : sourceInput(h, inputProps, useLockEffect, generateConfig, maskFormat, () =>
        triggerOpen(true),
      );
  const [getValidTime] = useTimeInfo(generateConfig, showTime, generateConfig.getNow());
  const valueList = calendarValue.filter(Boolean),
    filterEmpty = (list) => list.filter((item) => item),
    defaultOpenValue = showTime?.defaultOpenValue,
    onSelect = onPanelSelect,
    onSubmit = () => triggerConfirm("confirm");
  const isTimePickerEmptyValue = picker === "time" && !valueList.length;
  const footerSubmitValue = viewOps.useMemo(() => {
    if (isTimePickerEmptyValue) {
      return filterEmpty([defaultOpenValue]);
    }
    return valueList;
  }, [isTimePickerEmptyValue, valueList, defaultOpenValue]);
  const popupPanelValue = isTimePickerEmptyValue ? defaultOpenValue : valueList;
  function footerSubmit() {
    const onOk = triggerOk;
    return (() => {
      if (isTimePickerEmptyValue) {
        onSelect(defaultOpenValue);
      }
      onOk();
      onSubmit();
    })();
  }

  state.value = logical(multiple ? mergedValue : mergedValue[0]);
  state.calendar = logical(multiple ? getCalendarValue() : getCalendarValue()[0]);
  state.submit = logical(multiple ? h.submitValue() : h.submitValue()[0]);
  state.open = !!mergedOpen;
  state.focused = focused;
  state.active = fieldIndex;
  state.mode = mergedMode;
  state.pickerValue = readDateValue(currentPickerValue);
  state.text = raw.inputValue;
  state.invalid = submitInvalidate;
  state.hover = logical(internalHoverValue);
  return {
    mergedShowNow,
    raw,
    onPanelFocus,
    onPanelSelect,
    onFieldBlur,
    onSelectorClear,
    triggerConfirm,
    triggerOpen,
    setCurrentPickerValue,
    triggerModeChange,
    onSelectorClick,
    onSetHover,
    onPresetSubmit,
    onNow,
    getValidTime,
    disabledDate,
    triggerSingleValueChange,
    mergedOpen,
    footerSubmit,
    selectorValues,
    hoverValues,
    calendarValue: getCalendarValue(),
    isInvalidateDate,
    helped: !!internalHoverValue,
    footerSubmitValue,
    popupPanelValue,
    showTime,
    now: generateConfig.getNow(),
    inputSize: inputProps?.size,
    getText,
    onMultipleRemove,
  };
}
export function pendingFrames(state) {
  return [
    ...["Open", "Input"].flatMap((kind) => {
      const id = state.memory[`__pending${kind}`];
      return Number.isInteger(id) ? [{ type: `schedule${kind}`, id }] : [];
    }),
    ...Object.keys(state.memory.__pendingInputs || {}).map((id) => ({
      type: "scheduleInput",
      id: Number(id),
    })),
  ].sort((a, b) => a.id - b.id);
}
// All views of a single snapshot can read the same hook result. Do not
// retain this projection across transitions or use it for live input events.
export function projectView(previous, spec) {
  const state = clone(previous),
    h = host(state, []);
  h.reset();
  const api = render(state, spec, h, []);
  return {
    presentation: () => describe(state, spec, api),
    panelInput: () => describePanel(previous, spec, api),
    timeInput: () => describeTime(previous, spec, api),
  };
}
export function presentation(previous, spec) {
  return projectView(previous, spec).presentation();
}
function describe(state, spec, api) {
  const value = api.selectorValues,
    disabled = !!spec.disabled,
    isReactRenderable = Boolean,
    clearConfig = { disabled: spec.allowClear === false, clearIcon: true },
    mode = state.mode,
    now = api.now,
    disabledDate = api.disabledDate;
  const showClear =
    !clearConfig.disabled &&
    isReactRenderable(clearConfig.clearIcon) &&
    Boolean(value.length) &&
    !disabled;
  const nowDisabled = disabledDate(now, {
    type: mode,
  });
  const footerSubmitValue = api.footerSubmitValue,
    isInvalid = api.isInvalidateDate;
  const okDisabled = (() => {
    if (!footerSubmitValue.length) {
      return true;
    }
    return footerSubmitValue.some((val) => isInvalid(val));
  })();
  const multiple = spec.multiple,
    showNow = api.mergedShowNow;
  const common = {
    showClear,
    nowDisabled,
    okDisabled,
    showNow: api.mergedShowNow,
    popupShowNow: multiple ? false : showNow,
    helped: api.helped,
  };
  if (spec.multiple) {
    const tags = tagProjection(api.selectorValues, api.getText, disabled, spec.maxTagCount);
    return {
      ...common,
      multiple: true,
      tags,
      inputValue: state.text,
      ...(spec.maxTagCount === undefined ? {} : { maxTagCount: spec.maxTagCount }),
    };
  }
  return {
    ...common,
    inputSize: api.inputSize,
    ...(api.raw.maskSelection ? { maskSelection: api.raw.maskSelection } : {}),
  };
}
function tagProjection(value, formatDate, disabled, maxTagCount) {
  const tree = sourceMultipleDates(
      {
        prefixCls: "ant-picker",
        value,
        onRemove: () => {},
        formatDate,
        disabled,
        maxTagCount,
        tagRender: (props) => props,
      },
      TagReact,
    ),
    overflow = tree.props.children[0];
  return value.map((date) => {
    const tag = overflow.props.renderItem(date);
    return {
      key: overflow.props.itemKey(date),
      label: tag.label,
      value: readDateValue(tag.value),
      disabled: tag.disabled,
      closable: tag.closable,
    };
  });
}
export function multipleRestLabel(count) {
  const tree = sourceMultipleDates(
      {
        prefixCls: "ant-picker",
        value: [],
        onRemove: () => {},
        formatDate: () => "",
        disabled: false,
      },
      TagReact,
    ),
    node = tree.props.children[0].props.renderRest({ length: count });
  return node.props.children[0].props.children;
}
export function initial(spec) {
  const state = {
    version: 1,
    ...(spec.multiple ? { multiple: true } : {}),
    value: spec.multiple ? [] : null,
    calendar: spec.multiple ? [] : null,
    submit: spec.multiple ? [] : null,
    text: "",
    invalid: false,
    open: false,
    focused: false,
    active: null,
    mode: spec.mode || spec.picker || "date",
    pickerValue: clone(spec.pickerValue || spec.defaultPickerValue || spec.now),
    hover: null,
    representation: representation(spec),
    memory: {},
  };
  const h = host(state, []);
  h.reset();
  render(state, spec, h, []);
  return clone(state);
}
export function transition(previous, actions, spec) {
  if (previous?.version !== 1) throw Error("datepicker: invalid state version");
  if (!!previous.multiple !== !!spec.multiple) throw Error("datepicker: snapshot mode mismatch");
  const state = clone(previous),
    effects = [],
    h = host(state, effects);
  state.representation = representation(spec, state.representation);
  const previousOpen = !!previous.open;
  let api,
    closeAcknowledged = false;
  function settle() {
    for (let count = 0; count < 16; count++) {
      h.reset();
      api = render(state, spec, h, effects);
      if (state.open) delete h.data.__awaitingPopupClosed;
      else if (previousOpen && !closeAcknowledged) h.data.__awaitingPopupClosed = true;
      h.drain(!!h.data.__awaitingPopupClosed);
      if (!h.dirty) return;
    }
    throw Error("datepicker: source effects did not settle");
  }
  settle();
  for (const action of Array.isArray(actions) ? actions : [actions]) {
    const event = {
      key: action.key,
      defaultPrevented: !!action.defaultPrevented,
      preventDefault() {
        this.defaultPrevented = true;
      },
      relatedTarget: !!action.relatedInternal,
      target: { hasAttribute: () => !!action.disabledTarget },
      currentTarget: { focus: (options) => effects.push({ type: "focus", ...options }) },
    };
    if (action.type === "input") {
      if (spec.multiple) throw Error("datepicker: multiple input is readonly");
      api.raw.onInternalChange({ target: { value: action.text } });
    } else if (action.type === "focus") {
      if (action.source === "panel") api.onPanelFocus(event);
      else api.raw.onFocus(event);
    } else if (action.type === "blur") {
      if (action.source === "panel") api.onFieldBlur(0, "panel", event);
      else api.raw.onBlur(event);
    } else if (action.type === "key") {
      if (spec.multiple) throw Error("datepicker: multiple hidden input has no key handler");
      api.raw.onKeyDown(event);
    } else if (action.type === "maskPointer") api.raw.onMaskPointer?.(action.caret);
    else if (action.type === "maskPaste") api.raw.onMaskPaste?.(action.text);
    else if (action.type === "select")
      api.onPanelSelect(projectSelection(action.value, state, spec));
    else if (action.type === "tagRemove") {
      if (!spec.multiple) throw Error("datepicker: tag removal requires multiple");
      if (!spec.disabled) api.onMultipleRemove(readDateValue(action.value));
    } else if (action.type === "clear") api.onSelectorClear();
    else if (action.type === "confirm") api.footerSubmit();
    else if (action.type === "open")
      api.triggerOpen(!!action.open, { force: action.force, inherit: action.inherit });
    else if (action.type === "openFrame") {
      if (h.data.__pendingOpen === action.id) {
        delete h.data.__pendingOpen;
        h.openCommit();
      }
    } else if (action.type === "inputFrame") {
      if (h.data.__pendingInput === action.id) {
        delete h.data.__pendingInput;
        h.inputCommit();
      }
    } else if (action.type === "popupClosed") {
      if (!api.mergedOpen) api.triggerSingleValueChange(0, "popupClose");
      closeAcknowledged = true;
      delete h.data.__awaitingPopupClosed;
    } else if (action.type === "pickerValue")
      api.setCurrentPickerValue(readDateValue(action.value), action.source || "panel");
    else if (action.type === "mode")
      api.triggerModeChange(action.value ? readDateValue(action.value) : null, action.mode);
    else if (action.type === "click") {
      state.focused = !!action.focusedWithin;
      api.onSelectorClick(event);
    } else if (action.type === "hover")
      api.onSetHover(
        action.value ? projectSelection(action.value, state, spec) : null,
        action.source || "cell",
      );
    else if (action.type === "preset")
      api.onPresetSubmit(projectSelection(action.value, state, spec));
    else if (action.type === "now") {
      const now = projectSelection(api.getValidTime(api.now), state, spec);
      if (!api.disabledDate(now, { type: state.mode })) api.onNow(now);
    } else if (action.type !== "sync") throw Error("datepicker: unsupported action");
  }
  settle();
  if (previousOpen && !state.open && !closeAcknowledged) effects.push({ type: "popupClosed" });
  return { state: clone(state), effects: clone(effects) };
}
export function panelInput(state, spec) {
  return projectView(state, spec).panelInput();
}
function describePanel(state, spec, api) {
  const value =
    !spec.multiple && state.calendar ? projectSelection(state.calendar, state, spec) : null;
  return {
    now: spec.now,
    locale: spec.locale,
    ...(spec.prefixCls === undefined ? {} : { prefixCls: spec.prefixCls }),
    ...(spec.showWeek === undefined ? {} : { showWeek: spec.showWeek }),
    picker: spec.picker || "date",
    mode: state.mode,
    pickerValue: projectSelection(state.pickerValue, state, spec),
    values: spec.multiple ? api.popupPanelValue.map(readDateValue) : value ? [value] : [],
    ...(spec.multiple ? { multiple: true } : {}),
    ...(spec.minDate ? { minDate: projectSelection(spec.minDate, state, spec) } : {}),
    ...(spec.maxDate ? { maxDate: projectSelection(spec.maxDate, state, spec) } : {}),
    disabledDate: api.disabledDate,
    hoverValue: api.hoverValues.map((date) => projectSelection(date, state, spec)),
  };
}
export function renderValues(state, spec) {
  const snapshot = clone(state),
    h = host(snapshot, []);
  h.reset();
  return render(snapshot, spec, h, []).selectorValues.map(readDateValue);
}
export function timeInput(state, spec) {
  return projectView(state, spec).timeInput();
}
function describeTime(state, spec, api) {
  if (!api.showTime) throw Error("datepicker: no time panel");
  return {
    now: projectSelection(spec.now, state, spec),
    locale: resolveTimeConfig(spec).locale,
    values: toArray(api.popupPanelValue).filter(Boolean).map(readDateValue),
    pickerValue: readDateValue(state.pickerValue),
    time: api.showTime,
  };
}

function admitRange(value) {
  if (value === null || value === undefined) return value;
  if (!Array.isArray(value) || value.length !== 2)
    throw Error("datepicker range: values require exactly two slots");
  return value.map((item) => {
    if (item === null || item === undefined) return item;
    const dto = readDateValue(item);
    if (dto.kind === "undefined") return undefined;
    if (dto.kind === "null") return null;
    if (!["date-only", "local-datetime", "offset-datetime", "zoned-instant"].includes(dto.kind))
      throw Error("datepicker range: valid dates or empty slots required");
    return dto;
  });
}
const rangeLogical = (value) =>
  value === undefined
    ? { kind: "undefined" }
    : value === null
      ? null
      : Array.isArray(value)
        ? value.map(rangeLogical)
        : readDateValue(value);
function rangeRepresentation(spec, previous) {
  const raw = admitRange(spec.values ?? (previous ? undefined : spec.defaultValues)),
    items = (raw || []).filter(Boolean),
    first = items[0];
  for (const item of items) {
    if (item.kind !== first.kind) throw Error("datepicker range: values require the same kind");
    if (spec.valueKindExplicit && item.kind !== spec.valueKind)
      throw Error("datepicker range: explicit value kind mismatch");
    if (spec.valueOffsetExplicit && item.offsetSeconds !== spec.valueOffsetSeconds)
      throw Error("datepicker range: explicit offset mismatch");
    if (spec.valueZone && item.zone !== spec.valueZone)
      throw Error("datepicker range: explicit zone mismatch");
  }
  return representation(
    { ...spec, multiple: false, value: first, defaultValue: undefined },
    previous,
  );
}
function rangeRepresentationAt(state, index = state.activeIndex) {
  const reference = [state.calendar[index], state.value[index]].find(
    (value) => value && value.kind === state.representation.kind,
  );
  return reference ? policyFor(reference) : state.representation;
}
export function rangeProjectSelection(value, state, spec, index = state.activeIndex) {
  const dto = readDateValue(value);
  if (dto.kind === state.representation.kind) {
    if (spec.valueOffsetExplicit && dto.offsetSeconds !== spec.valueOffsetSeconds)
      throw Error("datepicker range: explicit offset mismatch");
    if (spec.valueZone && dto.zone !== spec.valueZone)
      throw Error("datepicker range: explicit zone mismatch");
    return dto;
  }
  return projectValue(dto, rangeRepresentationAt(state, index), spec);
}
function restoreRange(previous) {
  const state = rangeCopy(previous);
  state.memory = rangeMemory(state.memory, true);
  return state;
}
function snapshotRange(state) {
  const result = rangeCopy(state);
  result.memory = rangeMemory(result.memory);
  return result;
}
function renderRange(state, spec, h, effects) {
  const lifecycle = h,
    viewOps = { useMemo: (fn) => fn(), useCallback: (fn) => fn() };
  const {
    useControlledState,
    useInnerValue,
    useRangeValue,
    useRangeValueChange,
    useRangePickerValue,
    useFieldsInvalidate,
    useInputProps,
    useOpen,
    useFocusEvents,
    useFieldFormat,
    useLockEffect,
    useDisabledBoundary,
    useInvalidate,
    useRangeDisabledDate,
    useFocusLock,
  } = mountSources(h);
  const resolved = resolveTimeConfig(spec),
    { engine, generateConfig } = createPanelEnvironment(spec),
    locale = resolved.locale,
    picker = spec.picker || "date",
    internalPicker = resolved.internalPicker,
    complexPicker = resolved.complexPicker,
    needConfirm = resolved.needConfirm,
    order = spec.order ?? true,
    disabled = separateConfig(spec.disabled, false),
    allowEmpty = separateConfig(spec.allowEmpty, false),
    inputReadOnly = !!spec.inputReadOnly,
    preserveInvalidOnBlur = !!spec.preserveInvalidOnBlur,
    previewValue = spec.previewValue === false ? false : "hover",
    showTime = resolved.showTime,
    showNow = spec.showNow,
    showToday = undefined;
  if (
    (internalPicker === "time" || internalPicker === "datetime") &&
    state.representation.kind === "date-only"
  )
    throw Error("datepicker range: time requires a clock-bearing value kind");
  generateConfig.getNow = () => rangeProjectSelection(spec.now, state, spec);
  generateConfig.locale.parse = (_, input, formats) => {
    const policy = rangeRepresentationAt(state);
    return engine.parse(
      input,
      formats,
      policy.kind,
      policy.offsetSeconds ?? policy.preferredOffset,
      policy.zone,
    );
  };
  // The date engine validates and caches matching immutable panel dates.
  // Projection is needed for mixed clocks and explicit offset constraints.
  generateConfig.isAfter = (a, b) => {
    if (
      !spec.valueOffsetExplicit &&
      a.kind === state.representation.kind &&
      b.kind === state.representation.kind
    )
      return engine.isAfter(a, b);
    return engine.isAfter(
      rangeProjectSelection(a, state, spec),
      rangeProjectSelection(b, state, spec),
    );
  };
  const [formatList, maskFormat] = inputFormats(useFieldFormat, internalPicker, locale, spec);
  const value = spec.controlled ? admitRange(spec.values) : undefined,
    defaultValue = admitRange(spec.defaultValues),
    open = spec.openControlled ? spec.open : undefined,
    defaultOpen = !!spec.defaultOpen,
    pickerValue = spec.pickerValueControlled
      ? toArray(spec.pickerValue).map((value) =>
          value ? rangeProjectSelection(value, state, spec) : value,
        )
      : [],
    defaultPickerValue = toArray(spec.defaultPickerValue).map((value) =>
      value ? rangeProjectSelection(value, state, spec) : value,
    ),
    minDate = spec.minDate ? rangeProjectSelection(spec.minDate, state, spec) : undefined,
    maxDate = spec.maxDate ? rangeProjectSelection(spec.maxDate, state, spec) : undefined;
  const disabledDate = useDisabledBoundary(
      generateConfig,
      locale,
      spec.disabledDate,
      minDate,
      maxDate,
    ),
    isInvalidateDate = useInvalidate(generateConfig, picker, disabledDate, showTime);
  const emit = (type, value, extra = {}) =>
      effects.push({
        type,
        ...(value === undefined ? {} : { value: rangeLogical(value) }),
        ...extra,
      }),
    onCalendarChange = (value, dateString, info) =>
      emit("calendarChange", value, { dateString, ...info }),
    onOk = (value) => emit("ok", value),
    onChange = (value, dateString) => emit("change", value, { dateString }),
    onOpenChange = (open) => effects.push({ type: "openChange", open }),
    onPickerValueChange = (value, info) => emit("pickerValueChange", value, info),
    onPanelChange = (value, mode) => emit("panelChange", value, { mode }),
    onFocus = (_event, info) => effects.push({ type: "focusEvent", ...info }),
    onBlur = (_event, info) => effects.push({ type: "blurEvent", ...info }),
    onClear = () => effects.push({ type: "clear" }),
    onKeyDown = undefined,
    onClick = undefined;
  const markers = [{ index: 0 }, { index: 1 }],
    outside = {},
    popupMarker = { popup: true },
    activeElement = () =>
      h.data.__domFocus === 0
        ? markers[0]
        : h.data.__domFocus === 1
          ? markers[1]
          : h.data.__domFocus === "panel"
            ? popupMarker
            : outside;
  const fields = markers.map((marker, index) => ({
    contains: (target) => target === marker,
    focus: () => effects.push({ type: "focus", index }),
    getRootNode: () => ({ activeElement: activeElement() }),
  }));
  const selectorRef = {
      current: {
        nativeElement: { contains: (target) => markers.includes(target) },
        startInput: fields[0],
        endInput: fields[1],
        focus: (options) =>
          effects.push({
            type: "focus",
            index: typeof options === "number" ? options : (options?.index ?? 0),
            ...(options?.preventScroll ? { preventScroll: true } : {}),
          }),
      },
    },
    popupRef = { current: { contains: (target) => target === popupMarker } },
    document = {
      get activeElement() {
        return activeElement();
      },
    };
  const [mergedOpen, setMergeOpen] = useOpen(open, defaultOpen, disabled, onOpenChange);
  const triggerOpen = (nextOpen, config) => {
    if (disabled.some((fieldDisabled) => !fieldDisabled) || !nextOpen) {
      setMergeOpen(nextOpen, config);
    }
  };

  const [mergedValue, setInnerValue, getCalendarValue, triggerCalendarChange, triggerOk] =
      useInnerValue(
        generateConfig,
        locale,
        formatList,
        true,
        false,
        defaultValue,
        value,
        onCalendarChange,
        onOk,
      ),
    calendarValue = getCalendarValue();
  const isInternalPickerElement = (target) => !!target;
  const [focused, onFieldFocus, onFieldBlur] = useFocusEvents(
    isInternalPickerElement,
    (index, event) => onFocus(event, { range: getActiveRange(index) }),
    (index, event) => onBlur(event, { range: getActiveRange(index) }),
    () => triggerOpen(false),
  );
  const filledProps = { generateConfig, locale, picker, onChange, allowEmpty, order };
  const [flushSubmit, triggerSubmitChange, resetValue] = useRangeValue(
    filledProps,
    mergedValue,
    setInnerValue,
    getCalendarValue,
    triggerCalendarChange,
    disabled,
    formatList,
    isInvalidateDate,
  );
  const triggerFieldCalendarChange = useEvent((index, date) => {
    triggerCalendarChange(fillIndex(getCalendarValue(), index, date));
  });

  const flushFieldSubmit = useEvent((index, needTriggerChange) => {
    flushSubmit(index, needTriggerChange);
    if (needTriggerChange) {
      triggerOpen(false, { force: true });
    }
  });

  const enabledFieldCount = disabled.filter((fieldDisabled) => !fieldDisabled).length;

  const [
    rangeValueIndex,
    activeIndex,
    forceFocus,
    triggeredFields,
    triggerRangeValueChange,
    resetRangeValueChange,
  ] = useRangeValueChange(
    enabledFieldCount,
    needConfirm,
    allowEmpty,
    getCalendarValue,
    triggerFieldCalendarChange,
    flushFieldSubmit,
    resetValue,
  );
  useFocusLock(rangeValueIndex, forceFocus, selectorRef, popupRef, triggerOpen);
  const mergedShowTime = viewOps.useMemo(() => {
    if (!showTime) {
      return null;
    }
    const { disabledTime } = showTime;
    const proxyDisabledTime = disabledTime
      ? (date) => {
          const range = getActiveRange(activeIndex);
          const fromDate = getFromDate(calendarValue, triggeredFields, activeIndex);
          return disabledTime(date, range, {
            from: fromDate,
          });
        }
      : void 0;
    return { ...showTime, disabledTime: proxyDisabledTime };
  }, [showTime, activeIndex, calendarValue, triggeredFields]);

  const [modes, setModes] = h.scope("RangeMode", () =>
    useControlledState([picker, picker], spec.modeControlled ? spec.mode : undefined),
  );
  const mergedMode = modes[activeIndex] || picker;

  const internalMode = mergedMode === "date" && mergedShowTime ? "datetime" : mergedMode;

  const multiplePanel = internalMode === picker && internalMode !== "time";

  const mergedShowNow = sourceShowNow(picker, mergedMode, showNow, showToday, true);
  const mergedDisabledDate = useRangeDisabledDate(
    calendarValue,
    disabled,
    activeIndex,
    triggeredFields,
    generateConfig,
    locale,
    disabledDate,
  );
  const [submitInvalidates, onSelectorInvalid] = useFieldsInvalidate(
    calendarValue,
    isInvalidateDate,
    allowEmpty,
  );
  const [currentPickerValue, setCurrentPickerValue] = useRangePickerValue(
    generateConfig,
    locale,
    calendarValue,
    modes,
    mergedOpen,
    focused,
    activeIndex,
    internalPicker,
    multiplePanel,
    defaultPickerValue,
    pickerValue,
    mergedShowTime?.defaultOpenValue,
    onPickerValueChange,
    minDate,
    maxDate,
  );
  const triggerModeChange = useEvent((nextPickerValue, nextMode, triggerEvent) => {
    const clone = fillIndex(modes, activeIndex, nextMode);
    if (clone[0] !== modes[0] || clone[1] !== modes[1]) {
      setModes(clone);
    }
    if (onPanelChange && triggerEvent !== false) {
      const clonePickerValue = [...calendarValue];
      if (nextPickerValue) {
        clonePickerValue[activeIndex] = nextPickerValue;
      }
      onPanelChange(clonePickerValue, clone);
    }
  });

  const fillCalendarValue = (date, index) =>
    // Trigger change only when date changed
    fillIndex(calendarValue, index, date);

  const triggerPartConfirm = (date, source = "confirm") => {
    triggerRangeValueChange(activeIndex, source, date ?? void 0);
  };

  const onSelectorClick = (event) => {
    const rootNode = event.target.getRootNode();
    if (
      !selectorRef.current.nativeElement.contains(rootNode.activeElement ?? document.activeElement)
    ) {
      const enabledIndex = disabled.findIndex((d) => !d);
      if (enabledIndex >= 0) {
        selectorRef.current.focus({ index: enabledIndex });
      }
    }
    triggerOpen(true);
    onClick == null ? void 0 : onClick(event);
  };

  const onSelectorClear = () => {
    resetRangeValueChange();
    triggerSubmitChange(null);
    triggerOpen(false, { force: true });
    onClear == null ? void 0 : onClear();
  };

  const [hoverSource, setHoverSource] = h.value("Range/hoverSource", null),
    [internalHoverValues, setInternalHoverValues] = h.value("Range/internalHoverValues", null);
  const hoverValues = viewOps.useMemo(() => {
    return internalHoverValues || calendarValue;
  }, [calendarValue, internalHoverValues]);

  const showWeakHover =
    // Preset hover always previews the whole range.
    hoverSource === "cell" && // Once the other field has a value, range hover takes precedence.
    !calendarValue[(activeIndex + 1) % 2] && // Only a changed active value needs weak hover.
    !isSameTimestamp(generateConfig, calendarValue[activeIndex], mergedValue[activeIndex]);

  const activeHoverValue = internalHoverValues == null ? void 0 : internalHoverValues[activeIndex];

  lifecycle.effect("RangePicker:9489", () => {
    if (!mergedOpen) {
      setInternalHoverValues(null);
    }
  }, [mergedOpen]);

  const onSetHover = (date, source) => {
    if (previewValue !== "hover") {
      return;
    }
    setInternalHoverValues(date);
    setHoverSource(source);
  };

  const _onPresetHover = (nextValues) => {
    onSetHover(nextValues, "preset");
  };

  const onPresetSubmit = (nextValues) => {
    const passed = triggerSubmitChange(nextValues);
    if (passed) {
      triggerOpen(false, { force: true });
    }
  };

  const onNow = (now) => {
    triggerPartConfirm(now);
  };

  const onPanelHover = (date) => {
    onSetHover(date ? fillCalendarValue(date, activeIndex) : null, "cell");
  };

  const onPanelFocus = (event) => {
    triggerOpen(true);
    onFieldFocus(activeIndex, "panel", event);
  };

  const onPanelSelect = (date) => {
    const panelFinished = !complexPicker && internalPicker === internalMode;
    triggerRangeValueChange(
      activeIndex,
      panelFinished ? "panel-final" : "panel-intermediate",
      date,
    );
  };

  const _onPopupClose = () => {
    triggerOpen(false);
  };

  const panelValue = calendarValue[activeIndex] || null;

  const isPopupInvalidateDate = useEvent((date) => {
    return isInvalidateDate(date, {
      activeIndex,
    });
  });

  const onSelectorChange = (date, index) => {
    triggerRangeValueChange(index, "input", date);
  };

  const onSelectorInputChange = () => {
    triggerRangeValueChange(activeIndex, "input");
  };

  const onSelectorFocus = (event, index) => {
    triggerRangeValueChange(index, "field-switch");
    triggerOpen(true, {
      inherit: true,
    });
    onFieldFocus(index, "input", event);
  };

  const onSelectorBlur = (event, index) => {
    onFieldBlur(index, "input", event);
  };

  const onSelectorKeyDown = (event, preventDefault) => {
    if (event.key === "Tab") {
      triggerPartConfirm(null, "keyboard-submit-weak");
    } else if (event.key === "Escape") {
      triggerRangeValueChange(activeIndex, "esc");
      triggerOpen(false);
    }
    onKeyDown == null ? void 0 : onKeyDown(event, preventDefault);
  };

  lifecycle.layout("RangePicker:14063", () => {
    if (mergedOpen && activeIndex !== void 0) {
      triggerModeChange(null, picker, false);
    }
  }, [mergedOpen, activeIndex, picker]);

  const [getInputProps] = useInputProps({
    id: [undefined, undefined],
    placeholder: [undefined, undefined],
    format: formatList,
    maskFormat: maskFormat?.format,
    generateConfig,
    locale,
    preserveInvalidOnBlur,
    inputReadOnly,
    onSubmit: () => triggerPartConfirm(null, "keyboard-submit"),
    onFocus: onSelectorFocus,
    onBlur: onSelectorBlur,
    onInputChange: onSelectorInputChange,
    onInvalid: onSelectorInvalid,
    open: mergedOpen,
    onOpenChange: triggerOpen,
    onKeyDown: onSelectorKeyDown,
    onChange: onSelectorChange,
    value: hoverValues,
    invalid: submitInvalidates,
    disabled,
    activeIndex: focused || mergedOpen ? activeIndex : null,
    activeHelp: !!internalHoverValues,
    allHelp: !!internalHoverValues && hoverSource === "preset",
    picker,
  });
  const inputs = [getInputProps(0), getInputProps(1)];
  const rawInputs = inputs.map((props, index) =>
      h.scope(`RangeInput${index}`, () =>
        sourceInput(h, props, useLockEffect, generateConfig, maskFormat, () => triggerOpen(true)),
      ),
    ),
    valueList = panelValue ? [panelValue] : [],
    filterEmpty = (list) => list.filter(Boolean),
    defaultOpenValue = toArray(showTime?.defaultOpenValue)[activeIndex],
    onSelect = onPanelSelect,
    onSubmit = () => triggerPartConfirm(undefined, "confirm");
  const isTimePickerEmptyValue = picker === "time" && !valueList.length;
  const footerSubmitValue = viewOps.useMemo(() => {
    if (isTimePickerEmptyValue) {
      return filterEmpty([defaultOpenValue]);
    }
    return valueList;
  }, [isTimePickerEmptyValue, valueList, defaultOpenValue]);
  const popupPanelValue = isTimePickerEmptyValue ? defaultOpenValue : valueList;
  function footerSubmit() {
    const onOk = triggerOk;
    return (() => {
      if (isTimePickerEmptyValue) {
        onSelect(defaultOpenValue);
      }
      onOk();
      onSubmit();
    })();
  }
  const [getValidTime] = useTimeInfo(generateConfig, mergedShowTime, generateConfig.getNow());
  state.value = rangeLogical(mergedValue);
  state.calendar = rangeLogical(getCalendarValue());
  state.submit = rangeLogical(h.submitValue());
  state.open = !!mergedOpen;
  state.focused = focused;
  state.active = rangeValueIndex;
  state.activeIndex = activeIndex;
  state.mode = rangeCopy(modes);
  state.pickerValue = h.pickerValues().map(readDateValue);
  state.text = rawInputs.map((input) => input.inputValue);
  state.invalid = [!!submitInvalidates[0], !!submitInvalidates[1]];
  state.hover = internalHoverValues ? rangeLogical(internalHoverValues) : null;
  return {
    generateConfig,
    locale,
    picker,
    mergedMode,
    internalMode,
    multiplePanel,
    mergedShowNow,
    inputs,
    rawInputs,
    onSelectorFocus,
    onSelectorBlur,
    onPanelFocus,
    onPanelSelect,
    onFieldBlur,
    onSelectorClear,
    triggerOpen,
    setCurrentPickerValue,
    triggerModeChange,
    onSelectorClick,
    onPanelHover,
    onSetHover,
    onPresetSubmit,
    onNow,
    getValidTime,
    disabledDate: mergedDisabledDate,
    triggerRangeValueChange,
    rangeValueIndex,
    activeIndex,
    mergedOpen,
    footerSubmit,
    selectorValues: hoverValues,
    calendarValue,
    footerSubmitValue,
    popupPanelValue,
    isInvalidateDate: isPopupInvalidateDate,
    showTime: mergedShowTime,
    showWeakHover,
    activeHoverValue,
    hoverValues,
    helped: !!internalHoverValues,
    now: generateConfig.getNow(),
    currentPickerValue,
    document,
    activeElement,
  };
}
// src/PickerInput/hooks/useShowNow.ts
function sourceShowNow(picker, mode, showNow, showToday, rangePicker) {
  if (mode !== "date" && mode !== "time") {
    return false;
  }
  if (showNow !== void 0) {
    return showNow;
  }
  if (showToday !== void 0) {
    return showToday;
  }
  return !rangePicker && (picker === "date" || picker === "time");
}

const rangeContextKey = "useRangeValueChange:303";
function readRangeRenderContext(value) {
  const record = (item) =>
    item !== null &&
    typeof item === "object" &&
    !Array.isArray(item) &&
    (Object.getPrototypeOf(item) === Object.prototype || Object.getPrototypeOf(item) === null);
  if (
    !record(value) ||
    Object.keys(value).length !== 1 ||
    !Object.hasOwn(value, "triggeredFields") ||
    !Array.isArray(value.triggeredFields) ||
    value.triggeredFields.length > 2
  )
    throw Error("datepicker range: invalid render context");
  const indices = new Set(),
    triggeredFields = [];
  for (const field of value.triggeredFields) {
    if (
      !record(field) ||
      Object.keys(field).length !== 2 ||
      !Object.hasOwn(field, "index") ||
      !Object.hasOwn(field, "modified") ||
      (field.index !== 0 && field.index !== 1) ||
      typeof field.modified !== "boolean" ||
      indices.has(field.index)
    )
      throw Error("datepicker range: invalid triggered field");
    indices.add(field.index);
    triggeredFields.push({ index: field.index, modified: field.modified });
  }
  return { triggeredFields };
}
export function rangeRenderContext(state) {
  if (
    state?.range !== true ||
    state.version !== 1 ||
    !state.memory ||
    typeof state.memory !== "object"
  )
    throw Error("datepicker range: invalid state for render context");
  return readRangeRenderContext({ triggeredFields: state.memory[rangeContextKey] });
}
export function initialRange(spec) {
  if (spec.range !== true) throw Error("datepicker range: range spec required");
  const state = {
    range: true,
    version: 1,
    value: [],
    calendar: [],
    submit: [],
    text: ["", ""],
    invalid: [false, false],
    open: false,
    focused: false,
    active: null,
    activeIndex: 0,
    mode: [spec.picker || "date", spec.picker || "date"],
    pickerValue: [clone(spec.now), clone(spec.now)],
    hover: null,
    representation: rangeRepresentation(spec),
    memory: {},
  };
  if (spec.renderContext !== undefined)
    state.memory[rangeContextKey] = readRangeRenderContext(spec.renderContext).triggeredFields;
  if (spec.activeIndex !== undefined) {
    if (spec.activeIndex !== 0 && spec.activeIndex !== 1)
      throw Error("datepicker range: invalid initial field index");
    state.memory["useRangeValueChange:570"] = spec.activeIndex;
  }
  const h = host(state, []);
  h.reset();
  renderRange(state, spec, h, []);
  return snapshotRange(state);
}
export function transitionRange(previous, actions, spec) {
  if (previous?.version !== 1 || previous.range !== true || spec.range !== true)
    throw Error("datepicker range: snapshot mode mismatch");
  const state = restoreRange(previous),
    effects = [],
    h = host(state, effects);
  state.representation = rangeRepresentation(spec, state.representation);
  const previousOpen = state.open;
  let api,
    closeAcknowledged = false;
  function settle() {
    for (let count = 0; count < 20; count++) {
      h.reset();
      api = renderRange(state, spec, h, effects);
      if (state.open) delete h.data.__awaitingPopupClosed;
      else if (previousOpen && !closeAcknowledged) h.data.__awaitingPopupClosed = true;
      h.drain(!!h.data.__awaitingPopupClosed);
      if (!h.dirty) return;
    }
    throw Error("datepicker range: source effects did not settle");
  }
  settle();
  for (const action of Array.isArray(actions) ? actions : [actions]) {
    const index = action.index ?? state.activeIndex;
    if (index !== 0 && index !== 1) throw Error("datepicker range: invalid field index");
    const event = {
      key: action.key,
      defaultPrevented: !!action.defaultPrevented,
      preventDefault() {
        this.defaultPrevented = true;
      },
      relatedTarget: action.relatedInternal ? {} : null,
      target: {
        hasAttribute: () => !!action.disabledTarget,
        getRootNode: () => ({ activeElement: api.activeElement() }),
      },
      currentTarget: { focus: (options) => effects.push({ type: "focus", index, ...options }) },
    };
    if (action.type === "input")
      api.rawInputs[index].onInternalChange({ target: { value: action.text } });
    else if (action.type === "focus") {
      h.data.__domFocus = action.source === "panel" ? "panel" : index;
      if (action.source === "panel") api.onPanelFocus(event);
      else api.rawInputs[index].onFocus(event);
    } else if (action.type === "blur") {
      h.data.__domFocus = action.relatedInternal ? "panel" : null;
      if (action.source === "panel") api.onFieldBlur(index, "panel", event);
      else api.rawInputs[index].onBlur(event);
    } else if (action.type === "key") api.rawInputs[index].onKeyDown(event);
    else if (action.type === "maskPointer") api.rawInputs[index].onMaskPointer?.(action.caret);
    else if (action.type === "maskPaste") api.rawInputs[index].onMaskPaste?.(action.text);
    else if (action.type === "select")
      api.onPanelSelect(rangeProjectSelection(action.value, state, spec));
    else if (action.type === "clear") api.onSelectorClear();
    else if (action.type === "confirm") api.footerSubmit();
    else if (action.type === "open")
      api.triggerOpen(!!action.open, { force: action.force, inherit: action.inherit });
    else if (action.type === "openFrame") {
      if (h.data.__pendingOpen === action.id) {
        delete h.data.__pendingOpen;
        h.openCommit();
      }
    } else if (action.type === "inputFrame") h.commitInput(action.id);
    else if (action.type === "popupClosed") {
      if (!api.mergedOpen)
        api.triggerRangeValueChange(api.rangeValueIndex ?? api.activeIndex, "popupClose");
      closeAcknowledged = true;
      delete h.data.__awaitingPopupClosed;
    } else if (action.type === "pickerValue")
      api.setCurrentPickerValue(
        rangeProjectSelection(action.value, state, spec),
        action.source || "panel",
      );
    else if (action.type === "mode")
      api.triggerModeChange(
        action.value ? rangeProjectSelection(action.value, state, spec) : null,
        action.mode,
      );
    else if (action.type === "click") {
      if (!action.focusedWithin) h.data.__domFocus = null;
      api.onSelectorClick(event);
    } else if (action.type === "hover")
      api.onPanelHover(action.value ? rangeProjectSelection(action.value, state, spec) : null);
    else if (action.type === "hoverRange" || action.type === "preset") {
      const admitted = admitRange(action.values),
        values =
          admitted?.map((value) => (value ? rangeProjectSelection(value, state, spec) : value)) ??
          admitted;
      if (action.type === "hoverRange") api.onSetHover(values, action.source);
      else api.onPresetSubmit(values);
    } else if (action.type === "now") {
      const now = rangeProjectSelection(api.getValidTime(api.now), state, spec);
      if (!api.disabledDate(now, { type: api.mergedMode })) api.onNow(now);
    } else if (action.type !== "sync") throw Error("datepicker range: unsupported action");
  }
  settle();
  if (previousOpen && !state.open && !closeAcknowledged) effects.push({ type: "popupClosed" });
  return { state: snapshotRange(state), effects: rangeCopy(effects) };
}
function rangeAPI(previous, spec) {
  const state = restoreRange(previous),
    h = host(state, []);
  h.reset();
  return { state, api: renderRange(state, spec, h, []) };
}
export function rangeRenderValues(state, spec) {
  return rangeLogical(rangeAPI(state, spec).api.calendarValue);
}
export function projectRangeView(previous, spec) {
  const { state, api } = rangeAPI(previous, spec);
  return {
    presentation: () => describeRange(state, spec, api),
    panelInputs: () => describeRangePanels(previous, spec, api),
    timeInput: () => describeRangeTime(previous, spec, api),
  };
}
export function rangePresentation(previous, spec) {
  return projectRangeView(previous, spec).presentation();
}
function describeRange(state, spec, api) {
  const value = api.selectorValues,
    disabled = separateConfig(spec.disabled, false),
    isReactRenderable = Boolean,
    clearConfig = { disabled: spec.allowClear === false, clearIcon: true },
    mode = api.mergedMode,
    now = api.now,
    disabledDate = api.disabledDate;
  const showClear =
    !clearConfig.disabled &&
    isReactRenderable(clearConfig.clearIcon) &&
    ((value[0] && !disabled[0]) || (value[1] && !disabled[1]));
  const nowDisabled = disabledDate(now, {
    type: mode,
  });
  const footerSubmitValue = api.footerSubmitValue,
    isInvalid = api.isInvalidateDate,
    okDisabled = (() => {
      if (!footerSubmitValue.length) {
        return true;
      }
      return footerSubmitValue.some((val) => isInvalid(val));
    })();
  return {
    showClear: !!showClear,
    nowDisabled,
    okDisabled,
    helped: api.helped,
    showNow: api.mergedShowNow,
    multiplePanel: api.multiplePanel,
    activeIndex: api.activeIndex,
    mode,
    inputs: api.inputs.map((input, index) => {
      const maskSelection = api.rawInputs[index].maskSelection;
      return {
        text: state.text[index],
        size: input.size,
        active: input.active,
        helped: !!input.helped,
        disabled: !!input.disabled,
        invalid: !!input.invalid,
        readOnly: !!input.readOnly,
        ...(maskSelection ? { maskSelection } : {}),
      };
    }),
  };
}
function panelProjection(state, spec, api) {
  const currentPickerValue = api.currentPickerValue,
    base = {
      now: spec.now,
      locale: api.locale,
      ...(spec.prefixCls === undefined ? {} : { prefixCls: spec.prefixCls }),
      ...(spec.showWeek === undefined ? {} : { showWeek: spec.showWeek }),
      picker: api.picker,
      mode: api.mergedMode,
      pickerValue: currentPickerValue,
      values: toArray(api.popupPanelValue).filter(Boolean).map(readDateValue),
      disabledDate: api.disabledDate,
      ...(api.showWeakHover && api.activeHoverValue
        ? { hoverValue: [api.activeHoverValue] }
        : { hoverRangeValue: api.hoverValues }),
      ...(spec.minDate ? { minDate: rangeProjectSelection(spec.minDate, state, spec) } : {}),
      ...(spec.maxDate ? { maxDate: rangeProjectSelection(spec.maxDate, state, spec) } : {}),
    };
  return base;
}
export function rangePanelInputs(state, spec) {
  return projectRangeView(state, spec).panelInputs();
}
function describeRangePanels(state, spec, api) {
  const base = panelProjection(state, spec, api);
  if (api.mergedMode === "time") return [];
  if (!api.multiplePanel) return [{ side: "left", input: base }];
  return [
    { side: "left", input: { ...base, hideNext: true } },
    {
      side: "right",
      input: {
        ...base,
        pickerValue: offsetPanelDate(api.generateConfig, api.picker, base.pickerValue, 1),
        hidePrev: true,
      },
    },
  ];
}
export function rangePanelPlan(state, action, spec, side = "left") {
  const { api } = rangeAPI(state, spec),
    input =
      api.mergedMode === "time"
        ? { ...panelProjection(state, spec, api), picker: "time", mode: "time" }
        : describeRangePanels(state, spec, api).find((panel) => panel.side === side)?.input;
  if (!input) throw Error("datepicker range: unavailable panel side");
  const source = panelEventPlan(input, action),
    actions = [],
    onPickerValueChange = (value) => actions.push({ type: "pickerValue", value, source: "panel" }),
    internalOffsetDate = (date, offset) =>
      offsetPanelDate(api.generateConfig, api.picker, date, offset);
  const onSecondPickerValueChange = (nextDate) => {
    onPickerValueChange(internalOffsetDate(nextDate, -1));
  };
  for (const event of source.events) {
    if (event.type === "select") actions.push({ type: "select", value: event.value });
    else if (event.type === "pickerValueChange") {
      if (side === "right") onSecondPickerValueChange(event.value);
      else onPickerValueChange(event.value);
    } else if (event.type === "panelChange")
      actions.push({
        type: "mode",
        mode: event.mode,
        ...(event.value === undefined ? {} : { value: event.value }),
      });
  }
  return actions;
}
export function rangeTimeInput(state, spec) {
  return projectRangeView(state, spec).timeInput();
}
function describeRangeTime(state, spec, api) {
  if (!api.showTime) throw Error("datepicker range: no time panel");
  return {
    now: rangeProjectSelection(spec.now, state, spec),
    locale: api.locale,
    values: toArray(api.popupPanelValue).filter(Boolean).map(readDateValue),
    pickerValue: readDateValue(api.currentPickerValue),
    time: api.showTime,
  };
}
export const rangePopupRetries = 10;
export function rangePopupLayout(input) {
  let { retryTimes } = input,
    arrowOffset,
    containerOffset;
  const range = true,
    rtl = input.rtl,
    containerWidth = input.containerWidth,
    [activeInputLeft, activeInputRight, selectorWidth] = input.activeInfo,
    wrapperRef = {
      current: input.wrapperRect ? { getBoundingClientRect: () => input.wrapperRect } : null,
    },
    arrowRef = { current: { offsetWidth: input.arrowWidth } },
    setRetryTimes = (next) => {
      retryTimes = next(retryTimes);
    },
    setArrowOffset = (next) => {
      arrowOffset = next;
    },
    setContainerOffset = (next) => {
      containerOffset = next;
    };
  (() => {
    if (range && wrapperRef.current) {
      const arrowWidth = arrowRef.current?.offsetWidth || 0;
      const wrapperRect = wrapperRef.current.getBoundingClientRect();
      if (!wrapperRect.height || wrapperRect.right < 0) {
        setRetryTimes((times) => Math.max(0, times - 1));
        return;
      }
      const nextArrowOffset =
        (rtl ? activeInputRight - arrowWidth : activeInputLeft) - wrapperRect.left;
      setArrowOffset(nextArrowOffset);
      if (containerWidth && containerWidth < selectorWidth) {
        const offset = rtl
          ? wrapperRect.right - (activeInputRight - arrowWidth + containerWidth)
          : activeInputLeft + arrowWidth - wrapperRect.left - containerWidth;
        const safeOffset = Math.max(0, offset);
        setContainerOffset(safeOffset);
      } else {
        setContainerOffset(0);
      }
    }
  })();
  return {
    retryTimes,
    ...(arrowOffset === undefined ? {} : { arrowOffset }),
    ...(containerOffset === undefined ? {} : { containerOffset }),
  };
}
export function rangeActiveBar(
  inputRect,
  parentRect,
  previous = { position: "absolute", width: 0 },
) {
  let style = previous,
    activeInfo;
  const activeIndex = 0,
    getInput = () =>
      inputRect ? { nativeElement: { getBoundingClientRect: () => inputRect } } : null,
    rootRef = { current: { getBoundingClientRect: () => parentRect } },
    setActiveBarStyle = (next) => {
      style = next(style);
    },
    onActiveInfo = (next) => {
      activeInfo = next;
    };
  (() => {
    const input = getInput(activeIndex);
    if (input) {
      const inputRect = input.nativeElement.getBoundingClientRect();
      const parentRect = rootRef.current.getBoundingClientRect();
      const rectOffset = inputRect.left - parentRect.left;
      setActiveBarStyle((ori) => ({
        ...ori,
        width: inputRect.width,
        left: rectOffset,
      }));
      onActiveInfo([inputRect.left, inputRect.right, parentRect.width]);
    }
  })();
  return { style, ...(activeInfo === undefined ? {} : { activeInfo }) };
}
