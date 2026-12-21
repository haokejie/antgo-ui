const mode = "combobox";
/** combo mode no value judgment function */
function isComboNoValue(value) {
  return !value && value !== 0;
}
function isValidCount(value) {
  return typeof value !== "undefined" && !Number.isNaN(value);
}

/** Normalize clear configuration. Components should apply their defaults first. */
function useClearConfig(allowClear) {
  return allowClear && typeof allowClear === "object"
    ? {
        ...allowClear,
        disabled: allowClear.disabled ?? false,
      }
    : {
        disabled: !allowClear,
      };
}
/**
 * Check if a value is neither `null` nor `undefined`.
 */
function isNonNullable(value) {
  return value !== undefined && value !== null;
}
/**
 * Check whether a value should be treated as renderable content.
 *
 * Returns `false` only for `null`, `undefined`, `false`, and `''`; all other
 * values, including `0` and `true`, are treated as renderable.
 *
 * This is a compatibility-oriented presence check, not a complete React node
 * validator.
 */
function isReactRenderable(value) {
  return isNonNullable(value) && value !== false && value !== "";
}
const useAllowClear = (
  _prefixCls,
  displayValues,
  allowClear,
  clearIcon,
  disabled = false,
  mergedSearchValue,
  mode,
) => {
  const allowClearConfig = useClearConfig(allowClear);
  return (() => {
    const mergedAllowClear =
      !disabled &&
      !allowClearConfig.disabled &&
      (displayValues.length || mergedSearchValue) &&
      !(mode === "combobox" && mergedSearchValue === "");
    return {
      ...allowClearConfig,
      allowClear: mergedAllowClear,
      clearIcon: mergedAllowClear
        ? isReactRenderable(allowClearConfig.clearIcon)
          ? allowClearConfig.clearIcon
          : isReactRenderable(clearIcon)
            ? clearIcon
            : "×"
        : null,
      label: mergedAllowClear ? (allowClearConfig.label ?? "Clear") : "",
    };
  })();
};
export function comboNoValue(value) {
  return isComboNoValue(value);
}
export function comboSearch(value) {
  const displayValues = [{ value }],
    searchValue = "";
  return (() => {
    if (mode !== "combobox") {
      return searchValue;
    }
    const val = displayValues[0]?.value;
    return typeof val === "string" || typeof val === "number" ? String(val) : "";
  })();
}
export function comboInput(searchValue, activeValue, inputChanged, triggerOpen) {
  const combobox = true,
    showSearch = true;
  return (() => {
    if (combobox && activeValue && !inputChanged && triggerOpen) {
      return activeValue;
    }
    return showSearch ? searchValue : "";
  })();
}
export function comboAriaSelected(value, searchValue) {
  return ((value) => {
    if (mode === "combobox") {
      return String(value).toLowerCase() === searchValue.toLowerCase();
    }
    return rawValues.has(value);
  })(value);
}
export function comboBackfill(backfill, active, source = "keyboard") {
  let result;
  const setActiveValue = (value) => {
    result = value;
  };
  if (backfill && mode === "combobox" && active !== null && source === "keyboard") {
    setActiveValue(String(active));
  }
  return result;
}
export function comboClear(displayCount, mergedSearchValue, allowClear, disabled) {
  return Boolean(
    useAllowClear(
      "",
      { length: displayCount },
      allowClear,
      undefined,
      disabled,
      mergedSearchValue,
      mode,
    ).allowClear,
  );
}
export function normalizeSearchFilter(filterOption) {
  return (() => {
    if (filterOption === undefined && mode === "combobox") {
      return false;
    }
    return filterOption;
  })();
}
export function comboSearchGate(mergedSearchValue, next, fromTyping, isCompositing) {
  const result = { search: null, open: false },
    multiple = false,
    maxCount = undefined,
    displayValues = { length: 0 };
  const splitByTokenSeparators = () => null,
    onActiveValueChange = () => {},
    onSearchSplit = () => {};
  const onSearch = (value, { source }) => {
    result.search = { value, source };
  };
  const triggerOpen = (open) => {
    result.open = open;
  };
  const onInternalSearch = (searchText, fromTyping, isCompositing) => {
    if (multiple && isValidCount(maxCount) && displayValues.length >= maxCount) {
      return;
    }
    let ret = true;
    let newSearchText = searchText;
    onActiveValueChange?.(null);
    const cap = isValidCount(maxCount) ? maxCount - displayValues.length : undefined;
    const patchLabels = isCompositing ? null : splitByTokenSeparators(searchText, cap);
    // Ignore combobox since it's not split-able
    if (mode !== "combobox" && patchLabels) {
      newSearchText = "";
      onSearchSplit?.(patchLabels);
      // Should close when paste finish
      triggerOpen(false);
      // Tell Selector that break next actions
      ret = false;
    }
    if (onSearch && mergedSearchValue !== newSearchText) {
      onSearch(newSearchText, {
        source: fromTyping ? "typing" : "effect",
      });
    }
    // Open if from typing
    if (searchText && fromTyping && ret) {
      triggerOpen(true);
    }
    return ret;
  };
  onInternalSearch(next, fromTyping, isCompositing);
  return result;
}
const rawValues = new Set();
