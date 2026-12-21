import { pickAttrs } from "../../internal/browser/shared/attributes.mjs";
import { classes as joinClasses } from "../../internal/browser/shared/classes.mjs";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { conductCheck, convertDataToEntities } from "../tree/model.mjs";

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
const isString = (val) => {
  return typeof val === "string";
};
const isNumber = (val) => {
  return typeof val === "number" && !Number.isNaN(val);
};
const isPlainObject = (val) => {
  return val !== null && typeof val === "object";
};
const SEARCH_MARK = "__rc_cascader_search_mark__";
const defaultFilter = (search, options, { label = "" }) =>
  options.some((opt) => String(opt[label]).toLowerCase().includes(search.toLowerCase()));
const defaultRender = (_inputValue, path, _prefixCls, fieldNames) =>
  path.map((opt) => opt[fieldNames.label]).join(" / ");
const VALUE_SPLIT = "__RC_CASCADER_SPLIT__";
const SHOW_PARENT = "SHOW_PARENT";
const SHOW_CHILD = "SHOW_CHILD";
/**
 * Will convert value to string, and join with `VALUE_SPLIT`
 */
function toPathKey(value) {
  return value.join(VALUE_SPLIT);
}
/**
 * Batch convert value to string, and join with `VALUE_SPLIT`
 */
function toPathKeys(value) {
  return value.map(toPathKey);
}
function toPathValueStr(pathKey) {
  return pathKey.split(VALUE_SPLIT);
}
function fillFieldNames(fieldNames) {
  const { label, value, children } = fieldNames || {};
  const val = value || "value";
  return {
    label: label || "label",
    value: val,
    key: val,
    children: children || "children",
  };
}
function isLeaf(option, fieldNames) {
  return option.isLeaf ?? !option[fieldNames.children]?.length;
}
function scrollIntoParentView(element) {
  const parent = element.parentElement;
  if (!parent) {
    return;
  }
  const elementToParent = element.offsetTop - parent.offsetTop; // offsetParent may not be parent.
  if (elementToParent - parent.scrollTop < 0) {
    parent.scrollTo({
      top: elementToParent,
    });
  } else if (elementToParent + element.offsetHeight - parent.scrollTop > parent.offsetHeight) {
    parent.scrollTo({
      top: elementToParent + element.offsetHeight - parent.offsetHeight,
    });
  }
}
function getFullPathKeys(options, fieldNames) {
  return options.map((item) => item[SEARCH_MARK]?.map((opt) => opt[fieldNames.value]));
}
function isMultipleValue(value) {
  return Array.isArray(value) && Array.isArray(value[0]);
}
function toRawValues(value) {
  if (!value) {
    return [];
  }
  if (isMultipleValue(value)) {
    return value;
  }
  return (value.length === 0 ? [] : [value]).map((val) => (Array.isArray(val) ? val : [val]));
}
function formatStrategyValues(pathKeys, getKeyPathEntities, showCheckedStrategy) {
  const valueSet = new Set(pathKeys);
  const keyPathEntities = getKeyPathEntities();
  return pathKeys.filter((key) => {
    const entity = keyPathEntities[key];
    const parent = entity ? entity.parent : null;
    const children = entity ? entity.children : null;
    if (entity?.node.disabled) {
      return true;
    }
    return showCheckedStrategy === SHOW_CHILD
      ? !children?.some((child) => child.key && valueSet.has(child.key))
      : !(parent && !parent.node.disabled && valueSet.has(parent.key));
  });
}
function toPathOptions(
  valueCells,
  options,
  fieldNames,
  // Used for loadingKeys which saved loaded keys as string
  stringMode = false,
) {
  let currentList = options;
  const valueOptions = [];
  for (let i = 0; i < valueCells.length; i += 1) {
    const valueCell = valueCells[i];
    const foundIndex = currentList?.findIndex((option) => {
      const val = option[fieldNames.value];
      return stringMode ? String(val) === String(valueCell) : val === valueCell;
    });
    const foundOption = foundIndex !== -1 ? currentList?.[foundIndex] : null;
    valueOptions.push({
      value: foundOption?.[fieldNames.value] ?? valueCell,
      index: foundIndex,
      option: foundOption,
    });
    currentList = foundOption?.[fieldNames.children];
  }
  return valueOptions;
}
const highlightKeyword = (str, lowerKeyword, prefixCls) => {
  const cells = str
    .toLowerCase()
    .split(lowerKeyword)
    .reduce(
      (list, cur, index) =>
        index === 0 ? [cur] : [].concat(Array.from(list), [lowerKeyword, cur]),
      [],
    );
  const fillCells = [];
  let start = 0;
  cells.forEach((cell, index) => {
    const end = start + cell.length;
    let originWorld = str.slice(start, end);
    start = end;
    if (index % 2 === 1) {
      originWorld = viewOps.createElement(
        "span",
        {
          className: `${prefixCls}-menu-item-keyword`,
          key: `separator-${index}`,
        },
        originWorld,
      );
    }
    fillCells.push(originWorld);
  });
  return fillCells;
};
const defaultSearchRender = (inputValue, path, prefixCls, fieldNames) => {
  const optionList = [];
  // We do lower here to save perf
  const lower = inputValue.toLowerCase();
  path.forEach((node, index) => {
    if (index !== 0) {
      optionList.push(" / ");
    }
    let label = node[fieldNames.label];
    if (isString(label) || isNumber(label)) {
      label = highlightKeyword(String(label), lower, prefixCls);
    }
    optionList.push(label);
  });
  return optionList;
};
const FIX_LABEL = "__cascader_fix_label__";

export {
  fillFieldNames,
  isLeaf,
  SEARCH_MARK,
  SHOW_CHILD,
  SHOW_PARENT,
  scrollIntoParentView,
  toPathKey,
  toPathKeys,
  toPathOptions,
  toPathValueStr,
  toRawValues,
  VALUE_SPLIT,
};

const _warning = () => {},
  useEvent = (fn) => fn,
  useId = (id) => id,
  noop = () => {},
  CascaderContext = { Provider: "context" },
  BaseSelect = "base-select",
  OptionList = "option-list",
  RawOptionList = "raw-list",
  Column = "column",
  Checkbox = "checkbox",
  KeyCode = { UP: 38, DOWN: 40, LEFT: 37, RIGHT: 39, BACKSPACE: 8, ENTER: 13, ESC: 27 };
const descriptors = {
  Fragment: "fragment",
  createElement(type, props, ...children) {
    return {
      __cascaderNode: true,
      type,
      props: { ...props, children: children.length === 1 ? children[0] : children },
    };
  },
  isValidElement: (value) => !!value?.__cascaderNode,
  cloneElement(node, props) {
    return { ...node, props: { ...node.props, ...props } };
  },
};
const viewOps = descriptors;
function functions(session, context) {
  const viewOps = { ...session.viewOps, useContext: () => context },
    _useState = viewOps.useState,
    _useRef = viewOps.useRef,
    _useEffect = viewOps.useEffect;
  const useControlledState =
    /**
     * Similar to `useState` but will use props value if provided.
     * From React 18, we do not need safe `useState` since it will not throw for unmounted update.
     * This hooks remove the `onChange` & `postState` logic since we only need basic merged state logic.
     */
    function useControlledState(defaultStateValue, value) {
      const [innerValue, setInnerValue] = session.value(
        "useControlledState:458",
        defaultStateValue,
      );
      const mergedValue = value !== undefined ? value : innerValue;
      session.layout(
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
    };
  const useMemo = function useMemo(getValue, condition, shouldUpdate) {
    const cacheRef = session.ref("useMemo:119", {});
    if (!("value" in cacheRef.current) || shouldUpdate(cacheRef.current.condition, condition)) {
      cacheRef.current.value = getValue();
      cacheRef.current.condition = condition;
    }
    return cacheRef.current.value;
  };

  const useOptions = function useOptions(mergedFieldNames, options) {
    const mergedOptions = options || [];
    // Only used in multiple mode, this fn will not call in single mode
    const getPathKeyEntities = session.scope("useOptions:307", () =>
      useEntities(mergedOptions, mergedFieldNames),
    );
    /** Convert path key back to value format */
    const getValueByKeyPath = (pathKeys) => {
      const keyPathEntities = getPathKeyEntities();
      return pathKeys.map((pathKey) => {
        const { nodes } = keyPathEntities[pathKey];
        return nodes.map((node) => node[mergedFieldNames.value]);
      });
    };
    return [mergedOptions, getPathKeyEntities, getValueByKeyPath];
  };

  const useEntities = (options, fieldNames) => {
    const cacheRef = session.ref("useEntities:293", {
      options: [],
      info: {
        keyEntities: {},
        pathKeyEntities: {},
      },
    });
    const getEntities = () => {
      if (cacheRef.current.options !== options) {
        cacheRef.current.options = options;
        cacheRef.current.info = convertDataToEntities(options, {
          fieldNames: fieldNames,
          initWrapper: (wrapper) => ({
            ...wrapper,
            pathKeyEntities: {},
          }),
          processEntity: (entity, wrapper) => {
            const pathKey = entity.nodes.map((node) => node[fieldNames.value]).join(VALUE_SPLIT);
            wrapper.pathKeyEntities[pathKey] = entity;
            // Overwrite origin key.
            // this is very hack but we need let conduct logic work with connect path
            entity.key = pathKey;
          },
        });
      }
      return cacheRef.current.info.pathKeyEntities;
    };
    return getEntities;
  };

  const useValues = function useValues(
    multiple,
    checkStrictly,
    rawValues,
    getPathKeyEntities,
    getValueByKeyPath,
    getMissingValues,
  ) {
    // Fill `rawValues` with checked conduction values
    return (() => {
      const [existValues, missingValues] = getMissingValues(rawValues);
      if (!multiple || !rawValues.length) {
        return [existValues, [], missingValues];
      }
      const keyPathValues = toPathKeys(existValues);
      // When `checkStrictly`, parent and children checked state are not associated.
      // No conduction, no half-checked state.
      if (checkStrictly) {
        return [getValueByKeyPath(keyPathValues), [], missingValues];
      }
      const keyPathEntities = getPathKeyEntities();
      const { checkedKeys, halfCheckedKeys } = conductCheck(keyPathValues, true, keyPathEntities);
      // Convert key back to value cells
      return [getValueByKeyPath(checkedKeys), getValueByKeyPath(halfCheckedKeys), missingValues];
    })();
  };

  const useSelect = function useSelect(
    multiple,
    checkStrictly,
    triggerChange,
    checkedValues,
    halfCheckedValues,
    missingCheckedValues,
    getPathKeyEntities,
    getValueByKeyPath,
    showCheckedStrategy,
  ) {
    return (valuePath) => {
      if (!multiple) {
        triggerChange(valuePath);
      } else {
        // Prepare conduct required info
        const pathKey = toPathKey(valuePath);
        const checkedPathKeys = toPathKeys(checkedValues);
        const halfCheckedPathKeys = toPathKeys(halfCheckedValues);
        const existInChecked = checkedPathKeys.includes(pathKey);
        const existInMissing = missingCheckedValues.some(
          (valueCells) => toPathKey(valueCells) === pathKey,
        );
        // Do update
        let nextCheckedValues = checkedValues;
        let nextMissingValues = missingCheckedValues;
        if (existInMissing && !existInChecked) {
          // Missing value only do filter
          nextMissingValues = missingCheckedValues.filter(
            (valueCells) => toPathKey(valueCells) !== pathKey,
          );
        } else if (checkStrictly) {
          // No conduction, no strategy roll-up: precisely toggle this path only.
          nextCheckedValues = existInChecked
            ? checkedValues.filter((cells) => toPathKey(cells) !== pathKey)
            : [...checkedValues, valuePath];
        } else {
          // Update checked key first
          const nextRawCheckedKeys = existInChecked
            ? checkedPathKeys.filter((key) => key !== pathKey)
            : [...checkedPathKeys, pathKey];
          const pathKeyEntities = getPathKeyEntities();
          // Conduction by selected or not
          let checkedKeys;
          if (existInChecked) {
            ({ checkedKeys } = conductCheck(
              nextRawCheckedKeys,
              {
                checked: false,
                halfCheckedKeys: halfCheckedPathKeys,
              },
              pathKeyEntities,
            ));
          } else {
            ({ checkedKeys } = conductCheck(nextRawCheckedKeys, true, pathKeyEntities));
          }
          // Roll up to parent level keys
          const deDuplicatedKeys = formatStrategyValues(
            checkedKeys,
            getPathKeyEntities,
            showCheckedStrategy,
          );
          nextCheckedValues = getValueByKeyPath(deDuplicatedKeys);
        }
        triggerChange([...nextMissingValues, ...nextCheckedValues]);
      }
    };
  };

  const useMissingValues = function useMissingValues(options, fieldNames) {
    return (rawValues) => {
      const missingValues = [];
      const existsValues = [];
      rawValues.forEach((valueCell) => {
        const pathOptions = toPathOptions(valueCell, options, fieldNames);
        if (pathOptions.every((opt) => opt.option)) {
          existsValues.push(valueCell);
        } else {
          missingValues.push(valueCell);
        }
      });
      return [existsValues, missingValues];
    };
  };

  const useSearchConfig = // Convert `showSearch` to unique config
    function useSearchConfig(showSearch, props) {
      const { autoClearSearchValue, searchValue, onSearch } = props;
      return (() => {
        if (!showSearch) {
          return [false, {}];
        }
        let searchConfig = {
          matchInputWidth: true,
          limit: 50,
          autoClearSearchValue,
          searchValue,
          onSearch,
        };
        if (showSearch && typeof showSearch === "object") {
          searchConfig = {
            ...searchConfig,
            ...showSearch,
          };
        }
        if (searchConfig.limit <= 0) {
          searchConfig.limit = false;
        }
        return [true, searchConfig];
      })();
    };

  const useSearchOptions = (search, options, fieldNames, prefixCls, config, enableHalfPath) => {
    const { filter = defaultFilter, render = defaultRender, limit = 50, sort } = config;
    return (() => {
      const filteredOptions = [];
      if (!search) {
        return [];
      }
      function dig(list, pathOptions, parentDisabled = false) {
        list.forEach((option) => {
          // Perf saving when `sort` is disabled and `limit` is provided
          if (!sort && limit !== false && limit > 0 && filteredOptions.length >= limit) {
            return;
          }
          const connectedPathOptions = [...pathOptions, option];
          const children = option[fieldNames.children];
          const mergedDisabled = parentDisabled || option.disabled;
          // If current option is filterable
          if (
            // If is leaf option
            !children ||
            children.length === 0 ||
            // If is changeOnSelect or multiple
            enableHalfPath
          ) {
            if (
              filter(search, connectedPathOptions, {
                label: fieldNames.label,
              })
            ) {
              filteredOptions.push({
                ...option,
                disabled: mergedDisabled,
                [fieldNames.label]: render(search, connectedPathOptions, prefixCls, fieldNames),
                [SEARCH_MARK]: connectedPathOptions,
                [fieldNames.children]: undefined,
              });
            }
          }
          if (children) {
            dig(option[fieldNames.children], connectedPathOptions, mergedDisabled);
          }
        });
      }
      dig(options, []);
      // Do sort
      if (sort) {
        filteredOptions.sort((a, b) => {
          return sort(a[SEARCH_MARK], b[SEARCH_MARK], search, fieldNames);
        });
      }
      return limit !== false && limit > 0 ? filteredOptions.slice(0, limit) : filteredOptions;
    })();
  };

  const useDisplayValues = (rawValues, options, fieldNames, multiple, displayRender) => {
    return (() => {
      const mergedDisplayRender =
        displayRender ||
        // Default displayRender
        ((labels) => {
          const mergedLabels = multiple ? labels.slice(-1) : labels;
          const SPLIT = " / ";
          if (mergedLabels.every((label) => ["string", "number"].includes(typeof label))) {
            return mergedLabels.join(SPLIT);
          }
          // If exist non-string value, use ReactNode instead
          return mergedLabels.reduce((list, label, index) => {
            const keyedLabel = viewOps.isValidElement(label)
              ? viewOps.cloneElement(label, {
                  key: index,
                })
              : label;
            if (index === 0) {
              return [keyedLabel];
            }
            list.push(SPLIT, keyedLabel);
            return list;
          }, []);
        });
      return rawValues.map((valueCells) => {
        const valueOptions = toPathOptions(valueCells, options, fieldNames);
        const label = mergedDisplayRender(
          valueOptions.map(({ option, value }) => option?.[fieldNames.label] ?? value),
          valueOptions.map(({ option }) => option),
        );
        const value = toPathKey(valueCells);
        return {
          label,
          value,
          key: value,
          valueCells,
          disabled: valueOptions[valueOptions.length - 1]?.option?.disabled,
        };
      });
    })();
  };

  const useActive = (multiple, open) => {
    const { values } = viewOps.useContext(CascaderContext);
    const firstValueCells = values[0];
    // Record current dropdown active options
    // This also control the open status
    const [activeValueCells, setActiveValueCells] = session.value("useActive:395", []);
    session.effect("useActive:415", () => {
      if (!multiple) {
        setActiveValueCells(firstValueCells || []);
      }
    }, [open, firstValueCells]);
    return [activeValueCells, setActiveValueCells];
  };

  const useKeyboard = (
    ref,
    options,
    fieldNames,
    activeValueCells,
    setActiveValueCells,
    onKeyBoardSelect,
    contextProps,
  ) => {
    const { direction, searchValue, toggleOpen, open } = contextProps;
    const rtl = direction === "rtl";
    const [validActiveValueCells, lastActiveIndex, lastActiveOptions, fullPathKeys] = (() => {
      let activeIndex = -1;
      let currentOptions = options;
      const mergedActiveIndexes = [];
      const mergedActiveValueCells = [];
      const len = activeValueCells.length;
      const pathKeys = getFullPathKeys(options, fieldNames);
      // Fill validate active value cells and index
      for (let i = 0; i < len && currentOptions; i += 1) {
        // Mark the active index for current options
        const nextActiveIndex = currentOptions.findIndex(
          (option, index) =>
            (pathKeys[index] ? toPathKey(pathKeys[index]) : option[fieldNames.value]) ===
            activeValueCells[i],
        );
        if (nextActiveIndex === -1) {
          break;
        }
        activeIndex = nextActiveIndex;
        mergedActiveIndexes.push(activeIndex);
        mergedActiveValueCells.push(activeValueCells[i]);
        currentOptions = currentOptions[activeIndex][fieldNames.children];
      }
      // Fill last active options
      let activeOptions = options;
      for (let i = 0; i < mergedActiveIndexes.length - 1; i += 1) {
        activeOptions = activeOptions[mergedActiveIndexes[i]][fieldNames.children];
      }
      return [mergedActiveValueCells, activeIndex, activeOptions, pathKeys];
    })();
    // Update active value cells and scroll to target element
    const internalSetActiveValueCells = (next) => {
      setActiveValueCells(next);
    };
    // Same options offset
    const offsetActiveOption = (offset) => {
      const len = lastActiveOptions.length;
      let currentIndex = lastActiveIndex;
      if (currentIndex === -1 && offset < 0) {
        currentIndex = len;
      }
      for (let i = 0; i < len; i += 1) {
        currentIndex = (currentIndex + offset + len) % len;
        const option = lastActiveOptions[currentIndex];
        if (option && !option.disabled) {
          const nextActiveCells = validActiveValueCells
            .slice(0, -1)
            .concat(
              fullPathKeys[currentIndex]
                ? toPathKey(fullPathKeys[currentIndex])
                : option[fieldNames.value],
            );
          internalSetActiveValueCells(nextActiveCells);
          return;
        }
      }
    };
    // Different options offset
    const prevColumn = () => {
      if (validActiveValueCells.length > 1) {
        const nextActiveCells = validActiveValueCells.slice(0, -1);
        internalSetActiveValueCells(nextActiveCells);
      } else {
        toggleOpen(false);
      }
    };
    const nextColumn = () => {
      const nextOptions = lastActiveOptions[lastActiveIndex]?.[fieldNames.children] || [];
      const nextOption = nextOptions.find((option) => !option.disabled);
      if (nextOption) {
        const nextActiveCells = [...validActiveValueCells, nextOption[fieldNames.value]];
        internalSetActiveValueCells(nextActiveCells);
      }
    };
    viewOps.useImperativeHandle(ref, () => ({
      // scrollTo: treeRef.current?.scrollTo,
      onKeyDown: (event) => {
        const { which } = event;
        switch (which) {
          // >>> Arrow keys
          case KeyCode.UP:
          case KeyCode.DOWN: {
            let offset = 0;
            if (which === KeyCode.UP) {
              offset = -1;
            } else if (which === KeyCode.DOWN) {
              offset = 1;
            }
            if (offset !== 0) {
              offsetActiveOption(offset);
            }
            break;
          }
          case KeyCode.LEFT: {
            if (searchValue) {
              break;
            }
            if (rtl) {
              nextColumn();
            } else {
              prevColumn();
            }
            break;
          }
          case KeyCode.RIGHT: {
            if (searchValue) {
              break;
            }
            if (rtl) {
              prevColumn();
            } else {
              nextColumn();
            }
            break;
          }
          case KeyCode.BACKSPACE: {
            if (!searchValue) {
              prevColumn();
            }
            break;
          }
          // >>> Select
          case KeyCode.ENTER: {
            if (validActiveValueCells.length) {
              const option = lastActiveOptions[lastActiveIndex];
              // Search option should revert back of origin options
              const originOptions = option?.[SEARCH_MARK] || [];
              if (originOptions.length) {
                onKeyBoardSelect(
                  originOptions.map((opt) => opt[fieldNames.value]),
                  originOptions[originOptions.length - 1],
                );
              } else {
                onKeyBoardSelect(validActiveValueCells, lastActiveOptions[lastActiveIndex]);
              }
            }
            break;
          }
          // >>> Close
          case KeyCode.ESC: {
            toggleOpen(false);
            if (open) {
              event.stopPropagation();
            }
          }
        }
      },
      onKeyUp: () => {},
    }));
  };

  function CascaderSource(props, ref) {
    const {
      // MISC
      id,
      prefixCls = "rc-cascader",
      fieldNames,
      // Value
      defaultValue,
      value,
      changeOnSelect,
      onChange,
      displayRender,
      checkable,
      checkStrictly,
      // Search
      showSearch,
      // Trigger
      expandTrigger,
      // Options
      options,
      popupPrefixCls,
      loadData,
      open,
      popupClassName,
      popupMenuColumnStyle,
      popupStyle: customPopupStyle,
      classNames,
      styles,
      placement,
      onPopupVisibleChange,
      // Icon
      expandIcon = ">",
      loadingIcon,
      // Children
      children,
      popupMatchSelectWidth = false,
      showCheckedStrategy = SHOW_PARENT,
      optionRender,
      ...restProps
    } = props;
    const mergedId = useId(id);
    const multiple = !!checkable;
    // =========================== Values ===========================
    const [interanlRawValues, setRawValues] = session.scope("Cascader:2134", () =>
      useControlledState(defaultValue, value),
    );
    const rawValues = toRawValues(interanlRawValues);
    // ========================= FieldNames =========================
    const mergedFieldNames = fillFieldNames(fieldNames);
    // =========================== Option ===========================
    const [mergedOptions, getPathKeyEntities, getValueByKeyPath] = session.scope(
      "Cascader:2637",
      () => useOptions(mergedFieldNames, options),
    );
    // =========================== Search ===========================
    const [mergedShowSearch, searchConfig] = session.scope("Cascader:2788", () =>
      useSearchConfig(showSearch, props),
    );
    const { autoClearSearchValue = true, searchValue, onSearch } = searchConfig;
    const [internalSearchValue, setSearchValue] = session.scope("Cascader:2965", () =>
      useControlledState("", searchValue),
    );
    const mergedSearchValue = internalSearchValue || "";
    const onInternalSearch = (searchText, info) => {
      setSearchValue(searchText);
      if (info.source !== "blur" && onSearch) {
        onSearch(searchText);
      }
    };
    const searchOptions = session.scope("Cascader:3249", () =>
      useSearchOptions(
        mergedSearchValue,
        mergedOptions,
        mergedFieldNames,
        popupPrefixCls || prefixCls,
        searchConfig,
        changeOnSelect || multiple,
      ),
    );
    // =========================== Values ===========================
    const getMissingValues = session.scope("Cascader:3486", () =>
      useMissingValues(mergedOptions, mergedFieldNames),
    );
    // Fill `rawValues` with checked conduction values
    const [checkedValues, halfCheckedValues, missingCheckedValues] = session.scope(
      "Cascader:3658",
      () =>
        useValues(
          multiple,
          !!checkStrictly,
          rawValues,
          getPathKeyEntities,
          getValueByKeyPath,
          getMissingValues,
        ),
    );
    const deDuplicatedValues = (() => {
      const checkedKeys = toPathKeys(checkedValues);
      const deduplicateKeys = checkStrictly
        ? checkedKeys
        : formatStrategyValues(checkedKeys, getPathKeyEntities, showCheckedStrategy);
      return [...missingCheckedValues, ...getValueByKeyPath(deduplicateKeys)];
    })();
    const displayValues = session.scope("Cascader:4221", () =>
      useDisplayValues(
        deDuplicatedValues,
        mergedOptions,
        mergedFieldNames,
        multiple,
        displayRender,
      ),
    );
    // =========================== Change ===========================
    const triggerChange = useEvent((nextValues) => {
      setRawValues(nextValues);
      // Save perf if no need trigger event
      if (onChange) {
        const nextRawValues = toRawValues(nextValues);
        const valueOptions = nextRawValues.map((valueCells) =>
          toPathOptions(valueCells, mergedOptions, mergedFieldNames).map(
            (valueOpt) => valueOpt.option,
          ),
        );
        const triggerValues = multiple ? nextRawValues : nextRawValues[0];
        const triggerOptions = multiple ? valueOptions : valueOptions[0];
        onChange(triggerValues, triggerOptions);
      }
    });
    // =========================== Select ===========================
    const handleSelection = session.scope("Cascader:5033", () =>
      useSelect(
        multiple,
        !!checkStrictly,
        triggerChange,
        checkedValues,
        halfCheckedValues,
        missingCheckedValues,
        getPathKeyEntities,
        getValueByKeyPath,
        showCheckedStrategy,
      ),
    );
    const onInternalSelect = useEvent((valuePath) => {
      if (!multiple || autoClearSearchValue) {
        setSearchValue("");
      }
      handleSelection(valuePath);
    });
    // Display Value change logic
    const onDisplayValuesChange = (_, info) => {
      if (info.type === "clear") {
        triggerChange([]);
        return;
      }
      // Cascader do not support `add` type. Only support `remove`
      const { valueCells } = info.values[0];
      onInternalSelect(valueCells);
    };
    const onInternalPopupVisibleChange = (nextVisible) => {
      onPopupVisibleChange?.(nextVisible);
    };
    // ========================== Warning ===========================

    // ========================== Context ===========================
    const cascaderContext = {
      classNames,
      styles,
      options: mergedOptions,
      fieldNames: mergedFieldNames,
      values: checkedValues,
      halfValues: halfCheckedValues,
      changeOnSelect,
      onSelect: onInternalSelect,
      checkable,
      searchOptions,
      popupPrefixCls,
      loadData,
      expandTrigger,
      expandIcon,
      loadingIcon,
      popupMenuColumnStyle,
      optionRender,
    };
    // ==============================================================
    // ==                          Render                          ==
    // ==============================================================
    const emptyOptions = !(mergedSearchValue ? searchOptions : mergedOptions).length;
    const popupStyle =
      // Search to match width
      (mergedSearchValue && searchConfig.matchInputWidth) ||
      // Empty keep the width
      emptyOptions
        ? {}
        : {
            minWidth: "auto",
          };
    return {
      node: viewOps.createElement(
        CascaderContext.Provider,
        {
          value: cascaderContext,
        },
        viewOps.createElement(
          BaseSelect,
          Object.assign({}, restProps, {
            // MISC
            ref: ref,
            id: mergedId,
            prefixCls: prefixCls,
            autoClearSearchValue: autoClearSearchValue,
            popupMatchSelectWidth: popupMatchSelectWidth,
            classNames: classNames,
            styles: styles,
            popupStyle: {
              ...popupStyle,
              ...customPopupStyle,
            },
            // Value
            displayValues: displayValues,
            onDisplayValuesChange: onDisplayValuesChange,
            mode: multiple ? "multiple" : undefined,
            // Search
            searchValue: mergedSearchValue,
            onSearch: onInternalSearch,
            showSearch: mergedShowSearch,
            // Options
            OptionList: OptionList,
            emptyOptions: emptyOptions,
            // Open
            open: open,
            popupClassName: popupClassName,
            placement: placement,
            onPopupVisibleChange: onInternalPopupVisibleChange,
            // Children
            getRawInputElement: () => children,
          }),
        ),
      ),
      rawValues,
      checkedValues,
      halfCheckedValues,
      missingCheckedValues,
      mergedFieldNames,
      onInternalSelect,
    };
  }

  function PanelSource(props) {
    const {
      prefixCls = "rc-cascader",
      style,
      className,
      options,
      checkable,
      checkStrictly,
      defaultValue,
      value,
      fieldNames,
      changeOnSelect,
      onChange,
      showCheckedStrategy,
      loadData,
      expandTrigger,
      expandIcon = ">",
      loadingIcon,
      direction,
      notFoundContent = "Not Found",
      disabled,
      optionRender,
    } = props;
    // ======================== Multiple ========================
    const multiple = !!checkable;
    // ========================= Values =========================
    const [interanlRawValues, setRawValues] = session.scope("Panel:1167", () =>
      useControlledState(defaultValue, value),
    );
    const rawValues = toRawValues(interanlRawValues);
    // ========================= FieldNames =========================
    const mergedFieldNames = fillFieldNames(fieldNames);
    // =========================== Option ===========================
    const [mergedOptions, getPathKeyEntities, getValueByKeyPath] = session.scope("Panel:1670", () =>
      useOptions(mergedFieldNames, options),
    );
    // ========================= Values =========================
    const getMissingValues = session.scope("Panel:1801", () =>
      useMissingValues(mergedOptions, mergedFieldNames),
    );
    // Fill `rawValues` with checked conduction values
    const [checkedValues, halfCheckedValues, missingCheckedValues] = session.scope(
      "Panel:1973",
      () =>
        useValues(
          multiple,
          !!checkStrictly,
          rawValues,
          getPathKeyEntities,
          getValueByKeyPath,
          getMissingValues,
        ),
    );
    // =========================== Change ===========================
    const triggerChange = useEvent((nextValues) => {
      setRawValues(nextValues);
      // Save perf if no need trigger event
      if (onChange) {
        const nextRawValues = toRawValues(nextValues);
        const valueOptions = nextRawValues.map((valueCells) =>
          toPathOptions(valueCells, mergedOptions, mergedFieldNames).map(
            (valueOpt) => valueOpt.option,
          ),
        );
        const triggerValues = multiple ? nextRawValues : nextRawValues[0];
        const triggerOptions = multiple ? valueOptions : valueOptions[0];
        onChange(triggerValues, triggerOptions);
      }
    });
    // =========================== Select ===========================
    const handleSelection = session.scope("Panel:2795", () =>
      useSelect(
        multiple,
        !!checkStrictly,
        triggerChange,
        checkedValues,
        halfCheckedValues,
        missingCheckedValues,
        getPathKeyEntities,
        getValueByKeyPath,
        showCheckedStrategy,
      ),
    );
    const onInternalSelect = useEvent((valuePath) => {
      handleSelection(valuePath);
    });
    // ======================== Context =========================
    const cascaderContext = {
      options: mergedOptions,
      fieldNames: mergedFieldNames,
      values: checkedValues,
      halfValues: halfCheckedValues,
      changeOnSelect,
      onSelect: onInternalSelect,
      checkable,
      searchOptions: [],
      popupPrefixCls: undefined,
      loadData,
      expandTrigger,
      expandIcon,
      loadingIcon,
      popupMenuColumnStyle: undefined,
      optionRender,
    };
    // ========================= Render =========================
    const panelPrefixCls = `${prefixCls}-panel`;
    const isEmpty = !mergedOptions.length;
    return {
      node: viewOps.createElement(
        CascaderContext.Provider,
        {
          value: cascaderContext,
        },
        viewOps.createElement(
          "div",
          {
            className: joinClasses(
              panelPrefixCls,
              {
                [`${panelPrefixCls}-rtl`]: direction === "rtl",
                [`${panelPrefixCls}-empty`]: isEmpty,
              },
              className,
            ),
            style: style,
          },
          isEmpty
            ? notFoundContent
            : viewOps.createElement(RawOptionList, {
                prefixCls: prefixCls,
                searchValue: "",
                multiple: multiple,
                toggleOpen: noop,
                open: true,
                direction: direction,
                disabled: disabled,
              }),
        ),
      ),
      rawValues,
      checkedValues,
      halfCheckedValues,
      missingCheckedValues,
      mergedFieldNames,
      onInternalSelect,
      isEmpty,
    };
  }

  function ListSource(props, ref) {
    const {
      prefixCls,
      multiple,
      searchValue,
      toggleOpen,
      notFoundContent,
      direction,
      open,
      disabled,
      lockOptions = false,
    } = props;
    const containerRef = session.ref("RawOptionList:1083", null);
    const rtl = direction === "rtl";
    const {
      options,
      values,
      halfValues,
      fieldNames,
      changeOnSelect,
      onSelect,
      searchOptions,
      popupPrefixCls,
      loadData,
      expandTrigger,
    } = viewOps.useContext(CascaderContext);
    const mergedPrefixCls = popupPrefixCls || prefixCls;
    // ========================= loadData =========================
    const [loadingKeys, setLoadingKeys] = session.value("RawOptionList:1513", []);
    const internalLoadData = (valueCells) => {
      // Do not load when search
      if (!loadData || searchValue) {
        return;
      }
      const optionList = toPathOptions(valueCells, options, fieldNames);
      const rawOptions = optionList.map(({ option }) => option);
      const lastOption = rawOptions[rawOptions.length - 1];
      if (lastOption && !isLeaf(lastOption, fieldNames)) {
        const pathKey = toPathKey(valueCells);
        setLoadingKeys((keys) => [...keys, pathKey]);
        loadData(rawOptions);
      }
    };
    // zombieJ: This is bad. We should make this same as `rc-tree` to use Promise instead.
    session.effect("RawOptionList:2056", () => {
      if (loadingKeys.length) {
        loadingKeys.forEach((loadingKey) => {
          const valueStrCells = toPathValueStr(loadingKey);
          const optionList = toPathOptions(valueStrCells, options, fieldNames, true).map(
            ({ option }) => option,
          );
          const lastOption = optionList[optionList.length - 1];
          if (!lastOption || lastOption[fieldNames.children] || isLeaf(lastOption, fieldNames)) {
            setLoadingKeys((keys) => keys.filter((key) => key !== loadingKey));
          }
        });
      }
    }, [options, loadingKeys, fieldNames]);
    // ========================== Values ==========================
    const checkedSet = new Set(toPathKeys(values));
    const halfCheckedSet = new Set(toPathKeys(halfValues));
    // ====================== Accessibility =======================
    const [activeValueCells, setActiveValueCells] = session.scope("RawOptionList:3090", () =>
      useActive(multiple, open),
    );
    // =========================== Path ===========================
    const onPathOpen = (nextValueCells) => {
      setActiveValueCells(nextValueCells);
      // Trigger loadData
      internalLoadData(nextValueCells);
    };
    const isSelectable = (option) => {
      if (disabled) {
        return false;
      }
      const { disabled: optionDisabled } = option;
      const isMergedLeaf = isLeaf(option, fieldNames);
      return !optionDisabled && (isMergedLeaf || changeOnSelect || multiple);
    };
    const onPathSelect = (valuePath, leaf, fromKeyboard = false) => {
      onSelect(valuePath);
      if (!multiple && (leaf || (changeOnSelect && (expandTrigger === "hover" || fromKeyboard)))) {
        toggleOpen(false);
      }
    };
    // ========================== Option ==========================
    const filteredOptions = (() => {
      if (searchValue) {
        return searchOptions;
      }
      return options;
    })();
    // Update only when open or lockOptions
    const mergedOptions = session.scope("RawOptionList:4137", () =>
      useMemo(
        () => filteredOptions,
        [open, lockOptions],
        (_prev, next) => !!next[0] && !next[1],
      ),
    );
    // ========================== Column ==========================
    const optionColumns = (() => {
      const optionList = [
        {
          options: mergedOptions,
        },
      ];
      let currentList = mergedOptions;
      const fullPathKeys = getFullPathKeys(currentList, fieldNames);
      for (let i = 0; i < activeValueCells.length; i += 1) {
        const activeValueCell = activeValueCells[i];
        const currentOption = currentList.find(
          (option, index) =>
            (fullPathKeys[index] ? toPathKey(fullPathKeys[index]) : option[fieldNames.value]) ===
            activeValueCell,
        );
        const subOptions = currentOption?.[fieldNames.children];
        if (!subOptions?.length) {
          break;
        }
        currentList = subOptions;
        optionList.push({
          options: subOptions,
        });
      }
      return optionList;
    })();
    // ========================= Keyboard =========================
    const onKeyboardSelect = (selectValueCells, option) => {
      if (isSelectable(option)) {
        onPathSelect(selectValueCells, isLeaf(option, fieldNames), true);
      }
    };
    session.scope("RawOptionList:5323", () =>
      useKeyboard(ref, mergedOptions, fieldNames, activeValueCells, onPathOpen, onKeyboardSelect, {
        direction,
        searchValue,
        toggleOpen,
        open,
      }),
    );
    // >>>>> Active Scroll
    session.effect("RawOptionList:5482", () => {
      if (searchValue) {
        return;
      }
      for (let i = 0; i < activeValueCells.length; i += 1) {
        const cellPath = activeValueCells.slice(0, i + 1);
        const cellKeyPath = toPathKey(cellPath);
        const ele = containerRef.current?.querySelector(
          `li[data-path-key="${cellKeyPath.replace(/\\{0,2}"/g, '\\"')}"]`, // matches unescaped double quotes
        );
        if (ele) {
          scrollIntoParentView(ele);
        }
      }
    }, [activeValueCells, searchValue]);
    // ========================== Render ==========================
    // >>>>> Empty
    const isEmpty = !optionColumns[0]?.options?.length;
    const emptyList = [
      {
        [fieldNames.value]: "__EMPTY__",
        [FIX_LABEL]: notFoundContent,
        disabled: true,
      },
    ];
    const columnProps = {
      ...props,
      multiple: !isEmpty && multiple,
      onSelect: onPathSelect,
      onActive: onPathOpen,
      onToggleOpen: toggleOpen,
      checkedSet,
      halfCheckedSet,
      loadingKeys,
      isSelectable,
    };
    // >>>>> Columns
    const mergedOptionColumns = isEmpty
      ? [
          {
            options: emptyList,
          },
        ]
      : optionColumns;
    const columnNodes = mergedOptionColumns.map((col, index) => {
      const prevValuePath = activeValueCells.slice(0, index);
      const activeValue = activeValueCells[index];
      return viewOps.createElement(
        Column,
        Object.assign(
          {
            key: index,
          },
          columnProps,
          {
            prefixCls: mergedPrefixCls,
            options: col.options,
            prevValuePath: prevValuePath,
            activeValue: activeValue,
          },
        ),
      );
    });
    return {
      node: viewOps.createElement(
        "div",
        {
          className: joinClasses(`${mergedPrefixCls}-menus`, {
            [`${mergedPrefixCls}-menu-empty`]: isEmpty,
            [`${mergedPrefixCls}-rtl`]: rtl,
          }),
          ref: containerRef,
        },
        columnNodes,
      ),
      activeValueCells,
      loadingKeys,
      isSelectable,
      onPathOpen,
      onPathSelect,
      isEmpty,
    };
  }

  function ColumnSource({
    prefixCls,
    multiple,
    options,
    activeValue,
    prevValuePath,
    onToggleOpen,
    onSelect,
    onActive,
    checkedSet,
    halfCheckedSet,
    loadingKeys,
    isSelectable,
    disabled: propsDisabled,
  }) {
    const menuPrefixCls = `${prefixCls}-menu`;
    const menuItemPrefixCls = `${prefixCls}-menu-item`;
    const menuRef = session.ref("Column:1083", null);
    const {
      fieldNames,
      changeOnSelect,
      expandTrigger,
      expandIcon,
      loadingIcon,
      popupMenuColumnStyle,
      optionRender,
      classNames,
      styles,
    } = viewOps.useContext(CascaderContext);
    const hoverOpen = expandTrigger === "hover";
    const isOptionDisabled = (disabled) => propsDisabled || disabled;
    // ============================ Option ============================
    const optionInfoList = options.map((option) => {
      const { disabled, disableCheckbox } = option;
      const searchOptions = option[SEARCH_MARK];
      const label = option[FIX_LABEL] ?? option[fieldNames.label];
      const value = option[fieldNames.value];
      const isMergedLeaf = isLeaf(option, fieldNames);
      // Get real value of option. Search option is different way.
      const fullPath = searchOptions
        ? searchOptions.map((opt) => opt[fieldNames.value])
        : [...prevValuePath, value];
      const fullPathKey = toPathKey(fullPath);
      const isLoading = loadingKeys.includes(fullPathKey);
      // >>>>> checked
      const checked = checkedSet.has(fullPathKey);
      // >>>>> halfChecked
      const halfChecked = halfCheckedSet.has(fullPathKey);
      return {
        disabled,
        label,
        value,
        isLeaf: isMergedLeaf,
        isLoading,
        checked,
        halfChecked,
        option,
        disableCheckbox,
        fullPath,
        fullPathKey,
      };
    });
    session.effect("Column:2575", () => {
      if (menuRef.current) {
        const selector = `.${menuItemPrefixCls}-active`;
        const activeElement = menuRef.current.querySelector(selector);
        if (activeElement) {
          scrollIntoParentView(activeElement);
        }
      }
    }, [activeValue, menuItemPrefixCls]);
    return {
      node: viewOps.createElement(
        "ul",
        {
          className: joinClasses(menuPrefixCls, classNames?.popup?.list),
          style: styles?.popup?.list,
          ref: menuRef,
          role: "menu",
        },
        optionInfoList.map(
          ({
            disabled,
            label,
            value,
            isLeaf: isMergedLeaf,
            isLoading,
            checked,
            halfChecked,
            option,
            fullPath,
            fullPathKey,
            disableCheckbox,
          }) => {
            const ariaProps = pickAttrs(option, {
              aria: true,
              data: true,
            });
            // >>>>> Open
            const triggerOpenPath = () => {
              if (isOptionDisabled(disabled)) {
                return;
              }
              const nextValueCells = [...fullPath];
              if (hoverOpen && isMergedLeaf) {
                nextValueCells.pop();
              }
              onActive(nextValueCells);
            };
            // >>>>> Selection
            const triggerSelect = () => {
              if (isSelectable(option) && !isOptionDisabled(disabled)) {
                onSelect(fullPath, isMergedLeaf);
              }
            };
            // >>>>> Title
            let title;
            if (typeof option.title === "string") {
              title = option.title;
            } else if (typeof label === "string") {
              title = label;
            }
            // >>>>> Render
            return viewOps.createElement(
              "li",
              Object.assign(
                {
                  key: fullPathKey,
                },
                ariaProps,
                {
                  className: joinClasses(menuItemPrefixCls, classNames?.popup?.listItem, {
                    [`${menuItemPrefixCls}-expand`]: !isMergedLeaf,
                    [`${menuItemPrefixCls}-active`]:
                      activeValue === value || activeValue === fullPathKey,
                    [`${menuItemPrefixCls}-disabled`]: isOptionDisabled(disabled),
                    [`${menuItemPrefixCls}-loading`]: isLoading,
                  }),
                  style: {
                    ...popupMenuColumnStyle,
                    ...styles?.popup?.listItem,
                  },
                  role: "menuitemcheckbox",
                  title: title,
                  "aria-checked": checked,
                  "data-path-key": fullPathKey,
                  onClick: () => {
                    triggerOpenPath();
                    if (disableCheckbox) {
                      return;
                    }
                    if (!multiple || isMergedLeaf) {
                      triggerSelect();
                    }
                  },
                  onDoubleClick: () => {
                    if (changeOnSelect) {
                      onToggleOpen(false);
                    }
                  },
                  onMouseEnter: () => {
                    if (hoverOpen) {
                      triggerOpenPath();
                    }
                  },
                  onMouseDown: (e) => {
                    // Prevent selector from blurring
                    e.preventDefault();
                  },
                },
              ),
              multiple &&
                viewOps.createElement(Checkbox, {
                  prefixCls: `${prefixCls}-checkbox`,
                  checked: checked,
                  halfChecked: halfChecked,
                  disabled: isOptionDisabled(disabled) || disableCheckbox,
                  disableCheckbox: disableCheckbox,
                  onClick: (e) => {
                    if (disableCheckbox) {
                      return;
                    }
                    e.stopPropagation();
                    triggerSelect();
                  },
                }),
              viewOps.createElement(
                "div",
                {
                  className: `${menuItemPrefixCls}-content`,
                },
                optionRender && value !== "__EMPTY__" ? optionRender(option) : label,
              ),
              !isLoading &&
                isReactRenderable(expandIcon) &&
                !isMergedLeaf &&
                viewOps.createElement(
                  "div",
                  {
                    className: `${menuItemPrefixCls}-expand-icon`,
                  },
                  expandIcon,
                ),
              isLoading &&
                isReactRenderable(loadingIcon) &&
                viewOps.createElement(
                  "div",
                  {
                    className: `${menuItemPrefixCls}-loading-icon`,
                  },
                  loadingIcon,
                ),
            );
          },
        ),
      ),
      optionInfoList,
    };
  }

  return { CascaderSource, PanelSource, ListSource, ColumnSource };
}
function searchProps(showSearch) {
  return (() => {
    if (!showSearch) {
      return showSearch;
    }
    let searchConfig = {
      render: defaultSearchRender,
    };
    if (isPlainObject(showSearch)) {
      searchConfig = {
        ...searchConfig,
        ...showSearch,
      };
    }
    return searchConfig;
  })();
}

const slotInfo = {
    "useControlledState:458": {
      kind: "value",
      label: "[innerValue, setInnerValue]",
      source: "useControlledState",
    },
    "useControlledState:551": { kind: "layout", label: "layout", source: "useControlledState" },
    "useMemo:119": { kind: "ref", label: "cacheRef", source: "useMemo" },
    "useEntities:293": { kind: "ref", label: "cacheRef", source: "useEntities" },
    "useActive:395": {
      kind: "value",
      label: "[activeValueCells, setActiveValueCells]",
      source: "useActive",
    },
    "useActive:415": { kind: "effect", label: "useActive", source: "useActive" },
    "RawOptionList:1083": { kind: "ref", label: "containerRef", source: "RawOptionList" },
    "RawOptionList:1513": {
      kind: "value",
      label: "[loadingKeys, setLoadingKeys]",
      source: "RawOptionList",
    },
    "RawOptionList:2056": { kind: "effect", label: "RawOptionList", source: "RawOptionList" },
    "RawOptionList:5482": { kind: "effect", label: "RawOptionList", source: "RawOptionList" },
    "Column:1083": { kind: "ref", label: "menuRef", source: "Column" },
    "Column:2575": { kind: "effect", label: "effect", source: "Column" },
  },
  scopeNames = new Set([
    "useOptions:307",
    "Cascader:2134",
    "Cascader:2637",
    "Cascader:2788",
    "Cascader:2965",
    "Cascader:3249",
    "Cascader:3486",
    "Cascader:3658",
    "Cascader:4221",
    "Cascader:5033",
    "Panel:1167",
    "Panel:1670",
    "Panel:1801",
    "Panel:1973",
    "Panel:2795",
    "RawOptionList:3090",
    "RawOptionList:4137",
    "RawOptionList:5323",
  ]);
const plain = (value) =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
function encode(value, dep = false, depth = 0) {
  if (depth > 64) throw Error("cascader: state depth");
  if (value === undefined) return { t: "u" };
  if (typeof value === "number") return { t: "n", value: computedValue(value) };
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (Array.isArray(value))
    return {
      t: "a",
      value: {
        length: value.length,
        items: Object.fromEntries(
          Object.keys(value).map((key) => [key, encode(value[key], dep, depth + 1)]),
        ),
      },
    };
  if (plain(value))
    return {
      t: "o",
      value: Object.entries(value).map(([key, v]) => [key, encode(v, dep, depth + 1)]),
    };
  if (dep && typeof value === "function") return { t: "fn" };
  throw Error("cascader: unsupported source state");
}
function decode(value, budget = { left: 200000 }, depth = 0) {
  if (--budget.left < 0 || depth > 64) throw Error("cascader: state limit");
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (!plain(value)) throw Error("cascader: invalid state value");
  const keys = Object.keys(value);
  if (value.t === "u" && keys.length === 1) return undefined;
  if (keys.length !== 2 || !Object.hasOwn(value, "value")) throw Error("cascader: invalid marker");
  if (value.t === "n") {
    const result = readComputed(value.value);
    if (typeof result !== "number") throw Error("cascader: invalid number");
    return result;
  }
  if (value.t === "a" && plain(value.value)) {
    const array = value.value;
    if (
      Object.keys(array).length !== 2 ||
      !Number.isInteger(array.length) ||
      array.length < 0 ||
      array.length > 200000 ||
      !plain(array.items)
    )
      throw Error("cascader: invalid array");
    const result = [];
    result.length = array.length;
    for (const [key, item] of Object.entries(array.items)) {
      const index = Number(key);
      if (!Number.isInteger(index) || index < 0 || index >= array.length || String(index) !== key)
        throw Error("cascader: invalid array index");
      result[index] = decode(item, budget, depth + 1);
    }
    return result;
  }
  if (value.t === "o" && Array.isArray(value.value)) {
    const seen = new Set();
    return Object.fromEntries(
      value.value.map((pair) => {
        if (
          !Array.isArray(pair) ||
          pair.length !== 2 ||
          typeof pair[0] !== "string" ||
          seen.has(pair[0])
        )
          throw Error("cascader: invalid object");
        seen.add(pair[0]);
        return [pair[0], decode(pair[1], budget, depth + 1)];
      }),
    );
  }
  throw Error("cascader: invalid marker");
}
const signature = (value) => JSON.stringify(encode(value, true));
function host(memory) {
  let prefix = "",
    dirty = false,
    pending = [];
  const used = new Set(),
    transient = new Map(),
    meta = memory.__effects ?? {};
  memory.__effects = meta;
  const h = {
    used,
    get dirty() {
      return dirty;
    },
    reset() {
      dirty = false;
      pending = [];
      used.clear();
    },
    scope(name, fn) {
      const old = prefix;
      prefix += `${name}/`;
      try {
        return fn();
      } finally {
        prefix = old;
      }
    },
    value(name, initial) {
      const key = prefix + name;
      used.add(key);
      if (!Object.hasOwn(memory, key))
        memory[key] = typeof initial === "function" ? initial() : initial;
      return [
        memory[key],
        (next) => {
          const value = typeof next === "function" ? next(memory[key]) : next;
          if (signature(value) !== signature(memory[key])) {
            memory[key] = value;
            dirty = true;
          }
        },
      ];
    },
    ref(name, initial) {
      const key = prefix + name,
        info = slotInfo[name];
      if (info.source === "useEntities" || ["containerRef", "menuRef"].includes(info.label)) {
        if (!transient.has(key)) transient.set(key, initial);
        return {
          get current() {
            return transient.get(key);
          },
          set current(value) {
            transient.set(key, value);
          },
        };
      }
      used.add(key);
      if (!Object.hasOwn(memory, key)) memory[key] = initial;
      return {
        get current() {
          return memory[key];
        },
        set current(value) {
          memory[key] = value;
        },
      };
    },
    effect(name, fn, deps) {
      h.queue(name, fn, deps, false);
    },
    layout(name, fn, deps) {
      h.queue(name, fn, deps, true);
    },
    queue(name, fn, deps, layout) {
      const key = prefix + name,
        sig = signature(deps);
      used.add(key);
      if (deps === undefined || meta[key]?.signature !== sig)
        pending.push({ key, fn, sig, layout, mount: meta[key] === undefined });
    },
    drain() {
      for (const item of pending.sort((a, b) => Number(b.layout) - Number(a.layout))) {
        meta[item.key] = { signature: item.sig };
        item.fn(item.mount);
      }
    },
    prune() {
      for (const key of Object.keys(memory))
        if (!key.startsWith("__") && !used.has(key)) delete memory[key];
      for (const key of Object.keys(meta)) if (!used.has(key)) delete meta[key];
    },
  };
  h.viewOps = {
    ...descriptors,
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useImperativeHandle(ref, fn) {
      ref.current = fn();
    },
  };
  return h;
}
const nodes = (node, type, result = []) => {
  if (Array.isArray(node)) for (const child of node) nodes(child, type, result);
  else if (node && typeof node === "object") {
    if (node.type === type) result.push(node);
    nodes(node.props?.children, type, result);
  }
  return result;
};
function validate(spec) {
  if (
    !plain(spec) ||
    typeof spec.id !== "string" ||
    typeof spec.open !== "boolean" ||
    (spec.options !== undefined && !Array.isArray(spec.options))
  )
    throw Error("cascader: invalid spec");
  for (const name of ["value", "defaultValue"])
    if (spec[name] != null && !Array.isArray(spec[name]))
      throw Error("cascader: invalid path value");
  return spec;
}
function render(memory, spec, h, effects = [], force = false) {
  const callbacks = spec.callbacks || {},
    props = {
      ...spec,
      checkable: !!spec.multiple,
      showSearch: searchProps(spec.showSearch),
      onChange: callbacks.change
        ? (value, options) => effects.push({ type: "change", value, options })
        : undefined,
      onSearch: callbacks.search ? (text) => effects.push({ type: "search", text }) : undefined,
      onPopupVisibleChange: callbacks.open
        ? (open) => effects.push({ type: "open", open })
        : undefined,
      loadData: callbacks.loadData
        ? (options) => effects.push({ type: "loadData", options })
        : undefined,
    };
  let api = functions(h, {}),
    root = h.scope("root", () =>
      spec.panel ? api.PanelSource(props) : api.CascaderSource(props, {}),
    ),
    context = root.node.props.value,
    base = spec.panel ? null : nodes(root.node, "base-select")[0]?.props;
  if (spec.open || spec.panel) memory.__listMounted = true;
  if (memory.__listMounted === undefined) memory.__listMounted = false;
  const view = { root, base, columns: [], keyboard: { current: null }, context };
  if (!memory.__listMounted && !force) return view;
  api = functions(h, context);
  const rawProps = spec.panel
    ? nodes(root.node, "raw-list")[0]?.props
    : {
        prefixCls: spec.prefixCls || "rc-cascader",
        multiple: !!spec.multiple,
        searchValue: base.searchValue,
        open: spec.open,
        disabled: !!spec.disabled,
        direction: spec.direction,
        lockOptions: !!spec.lockOptions,
        notFoundContent: spec.notFoundContent,
        toggleOpen: (open) => effects.push({ type: "toggleOpen", open }),
      };
  if (!rawProps) return view;
  const list = h.scope("list", () => api.ListSource(rawProps, view.keyboard));
  view.list = list;
  for (const [index, column] of nodes(list.node, "column").entries()) {
    const result = h.scope(`column:${index}`, () => api.ColumnSource(column.props));
    view.columns.push({
      node: column,
      rendered: result.node,
      optionInfoList: result.optionInfoList,
    });
  }
  return view;
}
function execute(memory, spec, effects = [], force = false) {
  const h = host(memory);
  for (let pass = 0; pass < 20; pass++) {
    h.reset();
    const api = render(memory, spec, h, effects, force);
    h.prune();
    h.drain();
    if (!h.dirty) return api;
  }
  throw Error("cascader: source effects did not settle");
}
const output = (memory, panel) => ({
  version: 1,
  panel: !!panel,
  memory: Object.fromEntries(Object.entries(memory).map(([key, value]) => [key, encode(value)])),
});
export function initial(spec) {
  validate(spec);
  const memory = {};
  execute(memory, spec);
  return output(memory, spec.panel);
}
function slotKey(key, effect = false) {
  const parts = key.split("/"),
    name = parts.pop(),
    info = slotInfo[name];
  if (!info || (!["root", "list"].includes(parts[0]) && !/^column:\d+$/.test(parts[0])))
    throw Error("cascader: unknown source scope");
  if (parts.slice(1).some((name) => !scopeNames.has(name)))
    throw Error("cascader: unknown nested source scope");
  if (effect !== ["effect", "layout"].includes(info.kind))
    throw Error("cascader: invalid slot kind");
  return info;
}
export function readState(raw, spec) {
  validate(spec);
  if (
    !plain(raw) ||
    Object.keys(raw).length !== 3 ||
    raw.version !== 1 ||
    raw.panel !== !!spec.panel ||
    !plain(raw.memory)
  )
    throw Error("cascader: invalid state envelope");
  const memory = {},
    budget = { left: 200000 };
  for (const [key, value] of Object.entries(raw.memory)) {
    const item = decode(value, budget);
    if (key === "__listMounted") {
      if (typeof item !== "boolean") throw Error("cascader: invalid mount frontier");
    } else if (key === "__effects") {
      if (!plain(item)) throw Error("cascader: invalid effects");
      for (const [key, value] of Object.entries(item)) {
        slotKey(key, true);
        if (!plain(value) || Object.keys(value).length !== 1 || typeof value.signature !== "string")
          throw Error("cascader: invalid effect marker");
      }
    } else {
      const info = slotKey(key);
      if (
        info.kind === "value" &&
        info.label.includes("loadingKeys") &&
        (!Array.isArray(item) || item.some((key) => typeof key !== "string"))
      )
        throw Error("cascader: invalid loading keys");
      if (info.kind === "value" && info.label.includes("activeValueCells") && !Array.isArray(item))
        throw Error("cascader: invalid active path");
    }
    memory[key] = item;
  }
  if (!Object.hasOwn(memory, "__listMounted") || !Object.hasOwn(memory, "__effects"))
    throw Error("cascader: missing source frontier");
  const before = new Set(Object.keys(memory));
  execute(memory, spec);
  if (Object.keys(memory).some((key) => key.startsWith("root/") && !before.has(key)))
    throw Error("cascader: incomplete root state");
  return output(memory, spec.panel);
}
function memoryFor(state, spec) {
  return Object.fromEntries(
    Object.entries(readState(state, spec).memory).map(([key, value]) => [key, decode(value)]),
  );
}
function present(api, _memory, spec) {
  const root = api.root,
    base = api.base;
  const mapped = api.columns.map((column) => {
    if (column.rendered.type !== "ul" || !Array.isArray(column.rendered.props.children))
      throw Error("cascader: expected source column ul");
    const lis = column.rendered.props.children;
    if (lis.length !== column.optionInfoList.length) throw Error("cascader: source row count");
    return {
      className: column.rendered.props.className,
      previousPath: column.node.props.prevValuePath,
      activeValue: column.node.props.activeValue,
      rows: column.optionInfoList.map((info, index) => {
        const li = lis[index];
        if (li?.type !== "li") throw Error("cascader: expected source row li");
        const props = li.props,
          content = props.children.filter(
            (child) =>
              child?.type === "div" &&
              child.props.className === `${column.node.props.prefixCls}-menu-item-content`,
          );
        if (content.length !== 1) throw Error("cascader: expected source content div");
        return {
          option: info.option,
          label: info.label,
          content: content[0].props.children,
          value: info.value,
          path: info.fullPath,
          pathKey: info.fullPathKey,
          leaf: info.isLeaf,
          loading: info.isLoading,
          checked: info.checked,
          halfChecked: info.halfChecked,
          disabled: !!(spec.disabled || info.disabled),
          disableCheckbox: info.disableCheckbox,
          selectable: api.list.isSelectable(info.option),
          active: props.className.split(/\s+/).some((name) => name.endsWith("-menu-item-active")),
          title: props.title,
          className: props.className,
          aria: Object.fromEntries(
            Object.entries(props).filter(
              ([key]) => key.startsWith("aria-") || key.startsWith("data-"),
            ),
          ),
        };
      }),
    };
  });
  const rawBaseSelect = base
    ? {
        displayValues: base.displayValues,
        mode: base.mode,
        searchValue: base.searchValue,
        showSearch: base.showSearch,
        autoClearSearchValue: base.autoClearSearchValue,
        popupMatchSelectWidth: base.popupMatchSelectWidth,
        popupStyle: base.popupStyle,
        notFoundContent: base.notFoundContent,
        emptyOptions: base.emptyOptions,
        open: spec.open,
      }
    : null;
  return {
    baseSelect: rawBaseSelect,
    encodedBaseSelect: computedValue(rawBaseSelect),
    encodedDisplayValues: base ? base.displayValues.map((value) => computedValue(value)) : [],
    rawValues: root.rawValues,
    checkedValues: root.checkedValues,
    halfCheckedValues: root.halfCheckedValues,
    missingValues: root.missingCheckedValues,
    activePath: api.list?.activeValueCells || [],
    loadingKeys: api.list?.loadingKeys || [],
    columns: mapped,
    empty: api.list ? api.list.isEmpty : spec.panel ? root.isEmpty : base.emptyOptions,
    menusClassName: api.list?.node.props.className || "",
  };
}
export function presentation(state, spec) {
  const memory = memoryFor(state, spec),
    api = execute(memory, spec, [], true);
  return present(api, memory, spec);
}
export function transition(state, actions, spec) {
  const memory = memoryFor(state, spec),
    effects = [],
    h = host(memory),
    flags = { preventDefault: false, stopPropagation: false };
  h.reset();
  const api = render(memory, spec, h, effects),
    event = {
      preventDefault() {
        flags.preventDefault = true;
      },
      stopPropagation() {
        flags.stopPropagation = true;
      },
    };
  for (const action of Array.isArray(actions) ? actions : [actions]) {
    if (action.type === "sync") continue;
    if (action.type === "loadSettled") {
      for (const key of Object.keys(memory)) {
        const info = slotInfo[key.split("/").at(-1)];
        if (info?.kind === "value" && info.label.includes("loadingKeys"))
          memory[key] = memory[key].filter((value) => value !== action.key);
      }
    } else if (action.type === "search") {
      if (!api.base) throw Error("cascader: Panel has no search");
      api.base.onSearch(action.text, { source: action.source });
    } else if (action.type === "clear") {
      if (!api.base) throw Error("cascader: Panel has no clear selector");
      api.base.onDisplayValuesChange([], { type: "clear" });
    } else if (action.type === "remove") {
      if (!api.base) throw Error("cascader: Panel has no tags");
      api.base.onDisplayValuesChange([], { type: "remove", values: [{ valueCells: action.path }] });
    } else if (action.type === "popupVisible") api.base?.onPopupVisibleChange(action.open);
    else if (action.type === "listDestroyed") {
      if (!spec.panel && !spec.open) memory.__listMounted = false;
    } else if (action.type === "active") {
      if (!api.list) throw Error("cascader: list is not mounted");
      api.list.onPathOpen(action.path);
    } else if (action.type === "keyDown" || action.type === "keyUp") {
      if (api.keyboard.current)
        api.keyboard.current[action.type === "keyDown" ? "onKeyDown" : "onKeyUp"]({
          ...event,
          which: action.which,
        });
    } else if (action.type === "row") {
      const column = api.columns[action.column],
        li = column && nodes(column.rendered, "li")[action.index];
      if (!li) throw Error("cascader: unavailable row");
      if (action.event === "checkbox") {
        const checkbox = nodes(li, "checkbox")[0];
        if (!checkbox) throw Error("cascader: unavailable checkbox");
        checkbox.props.onClick(event);
      } else {
        const method = {
          click: "onClick",
          hover: "onMouseEnter",
          doubleclick: "onDoubleClick",
          mousedown: "onMouseDown",
        }[action.event];
        if (!method) throw Error("cascader: invalid row event");
        li.props[method](event);
      }
    } else throw Error("cascader: invalid action");
  }
  // BaseSelect applies toggleOpen after the action. Keep the original
  // filtered options until the parent has published the new visibility.
  const closing = effects.some((effect) => effect.type === "toggleOpen" && !effect.open);
  execute(memory, closing ? { ...spec, lockOptions: true } : spec, effects);
  const next = output(memory, spec.panel);
  return { state: next, presentation: presentation(next, spec), effects, ...flags };
}
