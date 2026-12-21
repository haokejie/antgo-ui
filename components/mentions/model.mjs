/**
 * Cut input selection into 2 part and return text before selection start
 */
function getBeforeSelectionText(input) {
  const { selectionStart } = input;
  return input.value.slice(0, selectionStart);
}
/**
 * Find the last match prefix index
 */
function getLastMeasureIndex(text, prefix) {
  return prefix.reduce(
    (lastMatch, prefixStr) => {
      const lastIndex = text.lastIndexOf(prefixStr);
      if (lastIndex > lastMatch.location) {
        return {
          location: lastIndex,
          prefix: prefixStr,
        };
      }
      return lastMatch;
    },
    {
      location: -1,
      prefix: "",
    },
  );
}
function lower(char) {
  return (char || "").toLowerCase();
}
function reduceText(text, targetText, split) {
  const firstChar = text[0];
  if (!firstChar || firstChar === split) {
    return text;
  }
  // Reuse rest text as it can
  let restText = text;
  const targetTextLen = targetText.length;
  for (let i = 0; i < targetTextLen; i += 1) {
    if (lower(restText[i]) !== lower(targetText[i])) {
      restText = restText.slice(i);
      break;
    } else if (i === targetTextLen - 1) {
      restText = restText.slice(targetTextLen);
    }
  }
  return restText;
}
/**
 * Paint targetText into current text:
 *  text: little@litest
 *  targetText: light
 *  => little @light test
 */
function replaceWithMeasure(text, measureConfig) {
  const { measureLocation, prefix, targetText, selectionStart, split } = measureConfig;
  // Before text will append one space if have other text
  let beforeMeasureText = text.slice(0, measureLocation);
  if (beforeMeasureText[beforeMeasureText.length - split.length] === split) {
    beforeMeasureText = beforeMeasureText.slice(0, beforeMeasureText.length - split.length);
  }
  if (beforeMeasureText) {
    beforeMeasureText = `${beforeMeasureText}${split}`;
  }
  // Cut duplicate string with current targetText
  let restText = reduceText(
    text.slice(selectionStart),
    targetText.slice(selectionStart - measureLocation - prefix.length),
    split,
  );
  if (restText.slice(0, split.length) === split) {
    restText = restText.slice(split.length);
  }
  const connectedStartText = `${beforeMeasureText}${prefix}${targetText}${split}`;
  return {
    text: `${connectedStartText}${restText}`,
    selectionLocation: connectedStartText.length,
  };
}
function validateSearch(text, split) {
  return !split || text.indexOf(split) === -1;
}
function filterOption(input, { value = "" }) {
  const lowerCase = input.toLowerCase();
  return value.toLowerCase().indexOf(lowerCase) !== -1;
}
const defaultFilter = filterOption;

export { defaultFilter, getLastMeasureIndex as lastMeasure, replaceWithMeasure, validateSearch };

/**
 * Check if a value is neither `null` nor `undefined`.
 */
function isNonNullable(value) {
  return value !== undefined && value !== null;
}
const toList = (val, config = {}) => {
  if (!isNonNullable(val) && config?.skipEmpty) {
    return [];
  }
  return Array.isArray(val) ? val : [val];
};
export const getMentions = (value = "", config = {}) => {
  const { prefix = "@", split = " " } = config;
  const prefixList = toList(prefix);
  const separator = split === " " ? /[ \r\n]+/ : split;
  return value.split(separator).reduce((list, str = "") => {
    let hitPrefix = null;
    prefixList.some((prefixStr) => {
      const startStr = str.slice(0, prefixStr.length);
      if (startStr === prefixStr) {
        hitPrefix = prefixStr;
        return true;
      }
      return false;
    });
    if (hitPrefix !== null) {
      const entity = {
        prefix: hitPrefix,
        value: str.slice(hitPrefix.length),
      };
      if (entity.value) {
        list.push(entity);
      }
    }
    return list;
  }, []);
};
const KeyCode = {
  // NUMLOCK on FF/Safari Mac
  /**
   * ENTER
   */
  ENTER: 13,
  /**
   * ALT
   */
  ALT: 18,
  /**
   * ESC
   */
  ESC: 27,
  // also NUM_WEST
  /**
   * UP
   */
  UP: 38,
  // also NUM_EAST
  /**
   * DOWN
   */
  DOWN: 40,
};
export function getOptions(options, uniqueKey, targetMeasureText, filterOption = defaultFilter) {
  const children = [],
    toArray = (children) => children;
  const getOptions = (targetMeasureText) => {
    let list;
    if (options && options.length > 0) {
      list = options.map((item) => ({
        ...item,
        key: `${item?.key ?? item.value}-${uniqueKey}`,
      }));
    } else {
      list = toArray(children).map(({ props: optionProps, key }) => ({
        ...optionProps,
        label: optionProps.children,
        key: `${key || optionProps.value}-${uniqueKey}`,
      }));
    }
    return list.filter((option) => {
      /** Return all result if `filterOption` is false. */
      if (filterOption === false) {
        return true;
      }
      return filterOption(targetMeasureText, option);
    });
  };
  return getOptions(targetMeasureText);
}
function controls(state, mergedOptions, onSelectionEffect = () => {}) {
  const next = { ...state };
  const setMeasuring = (value) => {
      next.measuring = value;
    },
    setMeasureText = (value) => {
      next.measureText = value;
    },
    setMeasurePrefix = (value) => {
      next.measurePrefix = value;
    },
    setMeasureLocation = (value) => {
      next.measureLocation = value;
    },
    setActiveIndex = (value) => {
      next.activeIndex = value;
    };
  const getEnabledActiveIndex = (index, offset = 1) => {
    const len = mergedOptions.length;
    if (!len) {
      return -1;
    }
    for (let i = 0; i < len; i += 1) {
      const current = (index + i * offset + len) % len;
      const option = mergedOptions[current];
      if (!option?.disabled) {
        return current;
      }
    }
    return -1;
  };
  const startMeasure = (nextMeasureText, nextMeasurePrefix, nextMeasureLocation) => {
    setMeasuring(true);
    setMeasureText(nextMeasureText);
    setMeasurePrefix(nextMeasurePrefix);
    setMeasureLocation(nextMeasureLocation);
    setActiveIndex(getEnabledActiveIndex(0));
  };
  const stopMeasure = (callback) => {
    setMeasuring(false);
    setMeasureLocation(0);
    setMeasureText("");
    onSelectionEffect(callback);
  };
  return { state: next, startMeasure, stopMeasure, setActiveIndex, getEnabledActiveIndex };
}
export function enabledIndex(options, index, offset = 1) {
  return controls({}, options).getEnabledActiveIndex(index, offset);
}
export function reconcileActive(state, mergedOptions) {
  const mergedMeasuring = state.measuring,
    activeIndex = state.activeIndex;
  const { state: next, setActiveIndex, getEnabledActiveIndex } = controls(state, mergedOptions);
  (() => {
    if (!mergedMeasuring) {
      return;
    }
    const currentOption = mergedOptions[activeIndex];
    if (!currentOption || currentOption.disabled) {
      setActiveIndex(getEnabledActiveIndex(0));
    }
  })();
  return next;
}
export function keyup(state, input) {
  const getOptions = (target) =>
    prepareOptions(input.options, input.uniqueKey, target, input.filter);
  const mergedOptions = getOptions(state.measureText),
    mergedMeasuring = state.measuring,
    mergedMeasureText = state.measureText,
    mergedPrefix = input.prefixes,
    split = input.split;
  const { state: next, startMeasure, stopMeasure } = controls(state, mergedOptions);
  const result = { state: next, events: [] },
    onKeyUp = undefined;
  const { validate: validateSearch = defaultValidate } = input;
  const onSearch = (text, prefix) => result.events.push({ type: "search", text, prefix });
  const onInternalKeyUp = (event) => {
    const { key, which } = event;
    const target = event.target;
    const selectionStartText = getBeforeSelectionText(target);
    const { location: measureIndex, prefix: nextMeasurePrefix } = getLastMeasureIndex(
      selectionStartText,
      mergedPrefix,
    );
    // If the client implements an onKeyUp handler, call it
    onKeyUp?.(event);
    // Skip if match the white key list
    if ([KeyCode.ESC, KeyCode.UP, KeyCode.DOWN, KeyCode.ENTER].indexOf(which) !== -1) {
      return;
    }
    if (measureIndex !== -1) {
      const nextMeasureText = selectionStartText.slice(measureIndex + nextMeasurePrefix.length);
      const validateMeasure = validateSearch(nextMeasureText, split);
      const matchOption = !!getOptions(nextMeasureText).length;
      if (validateMeasure) {
        // adding AltGraph also fort azert keyboard
        if (
          key === nextMeasurePrefix ||
          key === "Shift" ||
          which === KeyCode.ALT ||
          key === "AltGraph" ||
          mergedMeasuring ||
          (nextMeasureText !== mergedMeasureText && matchOption)
        ) {
          startMeasure(nextMeasureText, nextMeasurePrefix, measureIndex);
        }
      } else if (mergedMeasuring) {
        // Stop if measureText is invalidate
        stopMeasure();
      }
      /**
       * We will trigger `onSearch` to developer since they may use for async update.
       * If met `space` means user finished searching.
       */
      if (onSearch && validateMeasure) {
        onSearch(nextMeasureText, nextMeasurePrefix);
      }
    } else if (mergedMeasuring) {
      stopMeasure();
    }
  };
  onInternalKeyUp({
    target: { value: input.value, selectionStart: input.selectionStart },
    key: input.key,
    which: input.which,
  });
  return result;
}
const prepareOptions = getOptions,
  defaultValidate = validateSearch;
export function keydown(state, which, mergedOptions, silent = false, composing = false) {
  const mergedMeasuring = state.measuring,
    activeIndex = state.activeIndex;
  const {
    state: next,
    stopMeasure,
    setActiveIndex,
    getEnabledActiveIndex,
  } = controls(state, mergedOptions);
  const result = { state: next, preventDefault: false, pressEnter: false },
    onKeyDown = undefined;
  const selectOption = (option) => {
    result.selectIndex = mergedOptions.indexOf(option);
  };
  const onPressEnter = () => {
    result.pressEnter = true;
  };
  const onInternalKeyDown = (event) => {
    const { which } = event;
    onKeyDown?.(event);
    // Skip if not measuring
    if (!mergedMeasuring) {
      return;
    }
    if (which === KeyCode.UP || which === KeyCode.DOWN) {
      // Control arrow function
      const optionLen = mergedOptions.length;
      if (!optionLen) {
        return;
      }
      const offset = which === KeyCode.UP ? -1 : 1;
      const newActiveIndex = getEnabledActiveIndex(activeIndex + offset, offset);
      if (newActiveIndex !== -1) {
        setActiveIndex(newActiveIndex);
      }
      event.preventDefault();
    } else if (which === KeyCode.ESC) {
      stopMeasure();
    } else if (which === KeyCode.ENTER) {
      // Measure hit
      event.preventDefault();
      // loading skip
      if (silent) {
        return;
      }
      if (!mergedOptions.length) {
        stopMeasure();
        return;
      }
      let targetIndex = activeIndex;
      if (!mergedOptions[targetIndex] || mergedOptions[targetIndex].disabled) {
        targetIndex = getEnabledActiveIndex(0);
      }
      if (targetIndex === -1) {
        stopMeasure();
        return;
      }
      setActiveIndex(targetIndex);
      selectOption(mergedOptions[targetIndex]);
    }
  };
  const onInternalPressEnter = (event) => {
    if (!mergedMeasuring && onPressEnter) {
      onPressEnter(event);
    }
  };
  const handleKeyDown = ((onPressEnter, onKeyDown) => (e) => {
    if (e.key === "Enter" && onPressEnter && !e.nativeEvent.isComposing) {
      onPressEnter(e);
    }
    onKeyDown?.(e);
  })(onInternalPressEnter, onInternalKeyDown);
  handleKeyDown({
    which,
    key: which === KeyCode.ENTER ? "Enter" : "",
    nativeEvent: { isComposing: composing },
    preventDefault() {
      result.preventDefault = true;
    },
  });
  return result;
}
export function select(state, mergedValue, selectionStart, option, split) {
  const result = { state: undefined, events: [] };
  let effect, effectEvent;
  const onSelectionEffect = (callback) => {
    if (callback) {
      effect = callback;
      effectEvent = { type: "selectionEffect", location: undefined };
      result.events.push(effectEvent);
    }
  };
  const { state: next, stopMeasure } = controls(state, [], onSelectionEffect);
  result.state = next;
  const mergedMeasureLocation = state.measureLocation,
    mergedMeasurePrefix = state.measurePrefix,
    getTextArea = () => ({ selectionStart });
  const setMergedValue = (value) => {
      result.value = value;
    },
    onChange = (value) => result.events.push({ type: "change", value });
  const onSelect = (option, prefix) => result.events.push({ type: "select", option, prefix });
  const triggerChange = (nextValue) => {
    setMergedValue(nextValue);
    onChange?.(nextValue);
  };
  const setInputSelection = (_input, location) => {
    result.selectionLocation = location;
    effectEvent.location = location;
  };
  const selectOption = (option) => {
    if (!option || option.disabled) {
      return;
    }
    const { value: mentionValue = "" } = option;
    const { text, selectionLocation } = replaceWithMeasure(mergedValue, {
      measureLocation: mergedMeasureLocation,
      targetText: mentionValue,
      prefix: mergedMeasurePrefix,
      selectionStart: getTextArea()?.selectionStart,
      split,
    });
    triggerChange(text);
    stopMeasure(() => {
      // We need restore the selection position
      setInputSelection(getTextArea(), selectionLocation);
    });
    onSelect?.(option, mergedMeasurePrefix);
  };
  selectOption(option);
  effect?.();
  return result;
}
