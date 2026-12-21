import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { conductCheck, convertDataToEntities } from "../tree/model.mjs";

const HIDDEN_STYLE = {
  width: 0,
  height: 0,
  display: "flex",
  overflow: "hidden",
  opacity: 0,
  border: 0,
  padding: 0,
  margin: 0,
};
const toArray = (value) => (Array.isArray(value) ? value : value !== undefined ? [value] : []);
const fillFieldNames = (fieldNames) => {
  const { label, value, children } = fieldNames || {};
  return {
    _title: label ? [label] : ["title", "label"],
    value: value || "value",
    key: value || "value",
    children: children || "children",
  };
};
const isCheckDisabled = (node) =>
  !node || node.disabled || node.disableCheckbox || node.checkable === false;
const getAllKeys = (treeData, fieldNames) => {
  const keys = [];
  const dig = (list) => {
    list.forEach((item) => {
      const children = item[fieldNames.children];
      if (children) {
        keys.push(item[fieldNames.value]);
        dig(children);
      }
    });
  };
  dig(treeData);
  return keys;
};
const isNil = (val) => val === null || val === undefined;
const SHOW_ALL = "SHOW_ALL";
const SHOW_PARENT = "SHOW_PARENT";
const SHOW_CHILD = "SHOW_CHILD";
function formatStrategyValues(values, strategy, keyEntities, fieldNames) {
  const valueSet = new Set(values);
  if (strategy === SHOW_CHILD) {
    return values.filter((key) => {
      const entity = keyEntities[key];
      return (
        !entity?.children?.some(({ node }) => valueSet.has(node[fieldNames.value])) ||
        !entity.children.every(
          ({ node }) => isCheckDisabled(node) || valueSet.has(node[fieldNames.value]),
        )
      );
    });
  }
  if (strategy === SHOW_PARENT) {
    return values.filter((key) => {
      const entity = keyEntities[key];
      const parent = entity ? entity.parent : null;
      return (
        !parent ||
        isCheckDisabled(entity.node) ||
        isCheckDisabled(parent.node) ||
        !valueSet.has(parent.key)
      );
    });
  }
  return values;
}
function fillLegacyProps(dataNode) {
  if (!dataNode) {
    return dataNode;
  }
  const cloneNode = {
    ...dataNode,
  };
  if (!("props" in cloneNode)) {
    Object.defineProperty(cloneNode, "props", {
      get() {
        warning(
          false,
          "New `rc-tree-select` not support return node instance as argument anymore. Please consider to remove `props` access.",
        );
        return cloneNode;
      },
    });
  }
  return cloneNode;
}
function fillAdditionalInfo(
  extra,
  triggerValue,
  checkedValues,
  treeData,
  showPosition,
  fieldNames,
) {
  let triggerNode = null;
  let nodeList = null;
  function generateMap() {
    function dig(list, level = "0", parentIncluded = false) {
      return list
        .map((option, index) => {
          const pos = `${level}-${index}`;
          const value = option[fieldNames.value];
          const included = checkedValues.includes(value);
          const children = dig(option[fieldNames.children] || [], pos, included);
          const node = viewOps.createElement(
            TreeNode,
            option,
            children.map((child) => child.node),
          );
          // Link with trigger node
          if (triggerValue === value) {
            triggerNode = node;
          }
          if (included) {
            const checkedNode = {
              pos,
              node,
              children,
            };
            if (!parentIncluded) {
              nodeList.push(checkedNode);
            }
            return checkedNode;
          }
          return null;
        })
        .filter((node) => node);
    }
    if (!nodeList) {
      nodeList = [];
      dig(treeData);
      // Sort to keep the checked node length
      nodeList.sort(
        (
          {
            node: {
              props: { value: val1 },
            },
          },
          {
            node: {
              props: { value: val2 },
            },
          },
        ) => {
          const index1 = checkedValues.indexOf(val1);
          const index2 = checkedValues.indexOf(val2);
          return index1 - index2;
        },
      );
    }
  }
  Object.defineProperty(extra, "triggerNode", {
    get() {
      warning(false, "`triggerNode` is deprecated. Please consider decoupling data with node.");
      generateMap();
      return triggerNode;
    },
  });
  Object.defineProperty(extra, "allCheckedNodes", {
    get() {
      warning(false, "`allCheckedNodes` is deprecated. Please consider decoupling data with node.");
      generateMap();
      if (showPosition) {
        return nodeList;
      }
      return nodeList.map(({ node }) => node);
    },
  });
}
function isRawValue(value) {
  return !value || typeof value !== "object";
}
function buildTreeStructure(nodes, config) {
  const { id, pId, rootPId } = config;
  const nodeMap = new Map();
  const rootNodes = [];
  nodes.forEach((node) => {
    const nodeKey = node[id];
    const clonedNode = {
      ...node,
      key: node.key || nodeKey,
    };
    nodeMap.set(nodeKey, clonedNode);
  });
  nodeMap.forEach((node) => {
    const parentKey = node[pId];
    const parent = nodeMap.get(parentKey);
    if (parent) {
      parent.children = parent.children || [];
      parent.children.push(node);
    } else if (parentKey === rootPId || rootPId === null) {
      rootNodes.push(node);
    }
  });
  return rootNodes;
}

export {
  fillFieldNames,
  formatStrategyValues,
  getAllKeys,
  HIDDEN_STYLE as ARIA_LIVE_STYLE,
  isCheckDisabled,
  SHOW_ALL,
  SHOW_CHILD,
  SHOW_PARENT,
  toArray,
};

const warning = () => {},
  useId = (id) => id,
  useEvent = (fn) => fn,
  convertChildrenToData = () => {
    throw Error("treeselect: supply prepared treeData");
  },
  TreeNode = "tree-node",
  BaseSelect = "base-select",
  OptionList = "option-list",
  Tree = "actual-tree",
  TreeSelectContext = { Provider: "tree-context" },
  LegacyContext = { Provider: "legacy-context" },
  UnstableContext = { Provider: "tree-unstable" },
  KeyCode = { UP: 38, DOWN: 40, LEFT: 37, RIGHT: 39, ENTER: 13, ESC: 27 };
const descriptors = {
  createElement(type, props, ...children) {
    const out = { ...props };
    delete out.key;
    if (children.length) out.children = children.length === 1 ? children[0] : children;
    return {
      __treeselectNode: true,
      type,
      key: props?.key === undefined ? null : String(props.key),
      props: out,
    };
  },
  isValidElement: (value) => !!value?.__treeselectNode,
};
const viewOps = descriptors;
function functions(session, contexts, base) {
  const viewOps = {
      ...session.viewOps,
      useContext: (context) => (context === TreeSelectContext ? contexts.tree : contexts.legacy),
    },
    _useState = viewOps.useState,
    _useLayoutEffect = viewOps.useLayoutEffect,
    useBaseProps = () => base;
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

  const useTreeData =
    /**
     * 将 `treeData` 或 `children` 转换为格式化的 `treeData`。
     * 如果 `treeData` 或 `children` 没有变化，则不会重新计算。
     */
    function useTreeData(treeData, children, simpleMode) {
      return (() => {
        if (treeData) {
          if (simpleMode) {
            const config = {
              id: "id",
              pId: "pId",
              rootPId: null,
              ...(typeof simpleMode === "object" ? simpleMode : {}),
            };
            return buildTreeStructure(treeData, config);
          }
          return treeData;
        }
        return convertChildrenToData(children);
      })();
    };

  const useDataEntities = (treeData, fieldNames) =>
    (() => {
      const collection = convertDataToEntities(treeData, {
        fieldNames,
        initWrapper: (wrapper) => ({
          ...wrapper,
          valueEntities: new Map(),
        }),
        processEntity: (entity, wrapper) => {
          const val = entity.node[fieldNames.value];
          // Check if exist same value

          wrapper.valueEntities.set(val, entity);
        },
      });
      return collection;
    })();

  const useFilterTreeData = (treeData, searchValue, options) => {
    const { fieldNames, treeNodeFilterProp, filterTreeNode } = options;
    const { children: fieldChildren } = fieldNames;
    return (() => {
      if (!searchValue || filterTreeNode === false) {
        return treeData;
      }
      const filterOptionFunc =
        typeof filterTreeNode === "function"
          ? filterTreeNode
          : (_, dataNode) =>
              String(dataNode[treeNodeFilterProp])
                .toUpperCase()
                .includes(searchValue.toUpperCase());
      const filterTreeNodes = (nodes, keepAll = false) =>
        nodes.reduce((filtered, node) => {
          const children = node[fieldChildren];
          const isMatch = keepAll || filterOptionFunc(searchValue, fillLegacyProps(node));
          const filteredChildren = filterTreeNodes(children || [], isMatch);
          if (isMatch || filteredChildren.length) {
            filtered.push({
              ...node,
              isLeaf: undefined,
              [fieldChildren]: filteredChildren,
            });
          }
          return filtered;
        }, []);
      return filterTreeNodes(treeData);
    })();
  };

  const useCheckedKeys = (rawLabeledValues, rawHalfCheckedValues, treeConduction, keyEntities) => {
    return (() => {
      const extractValues = (values) => values.map(({ value }) => value);
      const checkedKeys = extractValues(rawLabeledValues);
      const halfCheckedKeys = extractValues(rawHalfCheckedValues);
      const missingValues = checkedKeys.filter((key) => !keyEntities[key]);
      let finalCheckedKeys = checkedKeys;
      let finalHalfCheckedKeys = halfCheckedKeys;
      if (treeConduction) {
        const conductResult = conductCheck(checkedKeys, true, keyEntities);
        finalCheckedKeys = conductResult.checkedKeys;
        finalHalfCheckedKeys = conductResult.halfCheckedKeys;
      }
      return [Array.from(new Set([...missingValues, ...finalCheckedKeys])), finalHalfCheckedKeys];
    })();
  };

  const useCache = (values) => {
    const cacheRef = session.ref("useCache:243", {
      valueLabels: new Map(),
    });
    return (() => {
      const { valueLabels } = cacheRef.current;
      const valueLabelsCache = new Map();
      const filledValues = values.map((item) => {
        const { value, label } = item;
        const mergedLabel = label ?? valueLabels.get(value);
        // Save in cache
        valueLabelsCache.set(value, mergedLabel);
        return {
          ...item,
          label: mergedLabel,
        };
      });
      cacheRef.current.valueLabels = valueLabelsCache;
      return [filledValues];
    })();
  };

  const useRefFunc =
    /**
     * Same as `React.useCallback` but always return a memoized function
     * but redirect to real function.
     */
    function useRefFunc(callback) {
      const funcRef = session.ref("useRefFunc:208", callback);
      funcRef.current = callback;
      const cacheFn = (...args) => {
        return funcRef.current(...args);
      };
      return cacheFn;
    };

  const useSearchConfig = // Convert `showSearch` to unique config
    function useSearchConfig(showSearch, props) {
      const {
        searchValue,
        inputValue,
        onSearch,
        autoClearSearchValue,
        filterTreeNode,
        treeNodeFilterProp,
      } = props;
      return (() => {
        const isObject = typeof showSearch === "object";
        const searchConfig = {
          searchValue: searchValue ?? inputValue,
          onSearch,
          autoClearSearchValue,
          filterTreeNode,
          treeNodeFilterProp,
          ...(isObject ? showSearch : {}),
        };
        return [isObject ? true : showSearch, searchConfig];
      })();
    };

  function RootSource(props, ref) {
    const {
      id,
      prefixCls = "rc-tree-select",
      // Value
      value,
      defaultValue,
      onChange,
      onSelect,
      onDeselect,
      // Search
      showSearch,
      searchValue: legacySearchValue,
      inputValue: legacyinputValue,
      onSearch: legacyOnSearch,
      autoClearSearchValue: legacyAutoClearSearchValue,
      filterTreeNode: legacyFilterTreeNode,
      treeNodeFilterProp: legacytreeNodeFilterProp,
      // Selector
      showCheckedStrategy,
      treeNodeLabelProp,
      //  Mode
      multiple,
      treeCheckable,
      treeCheckStrictly,
      labelInValue,
      maxCount,
      // FieldNames
      fieldNames,
      // Data
      treeDataSimpleMode,
      treeData,
      children,
      loadData,
      treeLoadedKeys,
      onTreeLoad,
      // Expanded
      treeDefaultExpandAll,
      treeExpandedKeys,
      treeDefaultExpandedKeys,
      onTreeExpand,
      treeExpandAction,
      // Options
      virtual,
      listHeight = 200,
      listItemHeight = 20,
      listItemScrollOffset = 0,
      onPopupVisibleChange,
      popupMatchSelectWidth = true,
      // Tree
      treeLine,
      treeIcon,
      showTreeIcon,
      switcherIcon,
      treeMotion,
      treeTitleRender,
      onPopupScroll,
      classNames: treeSelectClassNames,
      styles,
      ...restProps
    } = props;
    const mergedId = useId(id);
    const treeConduction = treeCheckable && !treeCheckStrictly;
    const mergedCheckable = treeCheckable || treeCheckStrictly;
    const mergedLabelInValue = treeCheckStrictly || labelInValue;
    const mergedMultiple = mergedCheckable || multiple;
    const searchProps = {
      searchValue: legacySearchValue,
      inputValue: legacyinputValue,
      onSearch: legacyOnSearch,
      autoClearSearchValue: legacyAutoClearSearchValue,
      filterTreeNode: legacyFilterTreeNode,
      treeNodeFilterProp: legacytreeNodeFilterProp,
    };
    const [mergedShowSearch, searchConfig] = session.scope("TreeSelect:3325", () =>
      useSearchConfig(showSearch, searchProps),
    );
    const {
      searchValue,
      onSearch,
      autoClearSearchValue = true,
      filterTreeNode,
      treeNodeFilterProp = "value",
    } = searchConfig;
    const [internalValue, setInternalValue] = session.scope("TreeSelect:3558", () =>
      useControlledState(defaultValue, value),
    );
    // `multiple` && `!treeCheckable` should be show all
    const mergedShowCheckedStrategy = (() => {
      if (!treeCheckable) {
        return SHOW_ALL;
      }
      return showCheckedStrategy || SHOW_CHILD;
    })();
    // ========================== Warning ===========================

    // ========================= FieldNames =========================
    const mergedFieldNames = fillFieldNames(fieldNames);
    // =========================== Search ===========================
    const [internalSearchValue, setSearchValue] = session.scope("TreeSelect:4396", () =>
      useControlledState("", searchValue),
    );
    const mergedSearchValue = internalSearchValue || "";
    const onInternalSearch = (searchText) => {
      setSearchValue(searchText);
      onSearch?.(searchText);
    };
    // ============================ Data ============================
    // `useTreeData` only do convert of `children` or `simpleMode`.
    // Else will return origin `treeData` for perf consideration.
    // Do not do anything to loop the data.
    const mergedTreeData = session.scope("TreeSelect:4862", () =>
      useTreeData(treeData, children, treeDataSimpleMode),
    );
    const { keyEntities, valueEntities } = session.scope("TreeSelect:4966", () =>
      useDataEntities(mergedTreeData, mergedFieldNames),
    );
    /** Get `missingRawValues` which not exist in the tree yet */
    const splitRawValues = (newRawValues) => {
      const missingRawValues = [];
      const existRawValues = [];
      // Keep missing value in the cache
      newRawValues.forEach((val) => {
        if (valueEntities.has(val)) {
          existRawValues.push(val);
        } else {
          missingRawValues.push(val);
        }
      });
      return {
        missingRawValues,
        existRawValues,
      };
    };
    // Filtered Tree
    const filteredTreeData = session.scope("TreeSelect:5553", () =>
      useFilterTreeData(mergedTreeData, mergedSearchValue, {
        fieldNames: mergedFieldNames,
        treeNodeFilterProp,
        filterTreeNode,
      }),
    );
    // =========================== Label ============================
    const getLabel = (item) => {
      if (item) {
        if (treeNodeLabelProp) {
          return item[treeNodeLabelProp];
        }
        // Loop from fieldNames
        const { _title: titleList } = mergedFieldNames;
        for (let i = 0; i < titleList.length; i += 1) {
          const title = item[titleList[i]];
          if (title !== undefined) {
            return title;
          }
        }
      }
    };
    // ========================= Wrap Value =========================
    const toLabeledValues = (draftValues) => {
      const values = toArray(draftValues);
      return values.map((val) => {
        if (isRawValue(val)) {
          return {
            value: val,
          };
        }
        return val;
      });
    };
    const convert2LabelValues = (draftValues) => {
      const values = toLabeledValues(draftValues);
      return values.map((item) => {
        let { label: rawLabel } = item;
        const { value: rawValue, halfChecked: rawHalfChecked } = item;
        let rawDisabled;
        const entity = valueEntities.get(rawValue);
        // Fill missing label & status
        if (entity) {
          rawLabel = treeTitleRender
            ? treeTitleRender(entity.node)
            : (rawLabel ?? getLabel(entity.node));
          rawDisabled = entity.node.disabled;
        } else if (rawLabel === undefined) {
          // We try to find in current `labelInValue` value
          const labelInValueItem = toLabeledValues(internalValue).find(
            (labeledItem) => labeledItem.value === rawValue,
          );
          rawLabel = labelInValueItem.label;
        }
        return {
          label: rawLabel,
          value: rawValue,
          halfChecked: rawHalfChecked,
          disabled: rawDisabled,
        };
      });
    };
    // =========================== Values ===========================
    const rawMixedLabeledValues = toLabeledValues(internalValue === null ? [] : internalValue);
    // Split value into full check and half check
    const [rawLabeledValues, rawHalfLabeledValues] = (() => {
      const fullCheckValues = [];
      const halfCheckValues = [];
      rawMixedLabeledValues.forEach((item) => {
        if (item.halfChecked) {
          halfCheckValues.push(item);
        } else {
          fullCheckValues.push(item);
        }
      });
      return [fullCheckValues, halfCheckValues];
    })();
    // const [mergedValues] = useCache(rawLabeledValues);
    const rawValues = rawLabeledValues.map((item) => item.value);
    // Convert value to key. Will fill missed keys for conduct check.
    const [rawCheckedValues, rawHalfCheckedValues] = session.scope("TreeSelect:8538", () =>
      useCheckedKeys(rawLabeledValues, rawHalfLabeledValues, treeConduction, keyEntities),
    );
    // Convert rawCheckedKeys to check strategy related values
    const displayValues = (() => {
      // Collect keys which need to show
      const displayKeys = formatStrategyValues(
        rawCheckedValues,
        mergedShowCheckedStrategy,
        keyEntities,
        mergedFieldNames,
      );
      // Convert to value and filled with label
      const values = displayKeys.map(
        (key) => keyEntities[key]?.node?.[mergedFieldNames.value] ?? key,
      );
      // Back fill with origin label
      const labeledValues = values.map((val) => {
        const targetItem = rawLabeledValues.find((item) => item.value === val);
        const label = labelInValue ? targetItem?.label : treeTitleRender?.(targetItem);
        return {
          value: val,
          label,
        };
      });
      const rawDisplayValues = convert2LabelValues(labeledValues);
      const firstVal = rawDisplayValues[0];
      if (!mergedMultiple && firstVal && isNil(firstVal.value) && isNil(firstVal.label)) {
        return [];
      }
      return rawDisplayValues.map((item) => ({
        ...item,
        label: item.label ?? item.value,
      }));
    })();
    const [cachedDisplayValues] = session.scope("TreeSelect:9904", () => useCache(displayValues));
    // ========================== MaxCount ==========================
    const mergedMaxCount = (() => {
      if (
        mergedMultiple &&
        (mergedShowCheckedStrategy === "SHOW_CHILD" || treeCheckStrictly || !treeCheckable)
      ) {
        return maxCount;
      }
      return null;
    })();
    // =========================== Change ===========================
    const triggerChange = session.scope("TreeSelect:10392", () =>
      useRefFunc((newRawValues, extra, source) => {
        const formattedKeyList = formatStrategyValues(
          newRawValues,
          mergedShowCheckedStrategy,
          keyEntities,
          mergedFieldNames,
        );
        // Not allow pass with `maxCount`
        if (mergedMaxCount && formattedKeyList.length > mergedMaxCount) {
          return;
        }
        const labeledValues = convert2LabelValues(newRawValues);
        setInternalValue(labeledValues);
        // Clean up if needed
        if (autoClearSearchValue) {
          setSearchValue("");
        }
        // Generate rest parameters is costly, so only do it when necessary
        if (onChange) {
          let eventValues = newRawValues;
          if (treeConduction) {
            eventValues = formattedKeyList.map((key) => {
              const entity = valueEntities.get(key);
              return entity ? entity.node[mergedFieldNames.value] : key;
            });
          }
          const { triggerValue, selected } = extra || {
            triggerValue: undefined,
            selected: undefined,
          };
          let returnRawValues = eventValues;
          // We need fill half check back
          if (treeCheckStrictly) {
            const halfValues = rawHalfLabeledValues.filter(
              (item) => !eventValues.includes(item.value),
            );
            returnRawValues = [...returnRawValues, ...halfValues];
          }
          const returnLabeledValues = convert2LabelValues(returnRawValues);
          const additionalInfo = {
            // [Legacy] Always return as array contains label & value
            preValue: rawLabeledValues,
            triggerValue,
          };
          // [Legacy] Fill legacy data if user query.
          // This is expansive that we only fill when user query
          // https://github.com/react-component/tree-select/blob/fe33eb7c27830c9ac70cd1fdb1ebbe7bc679c16a/src/Select.jsx
          let showPosition = true;
          if (treeCheckStrictly || (source === "selection" && !selected)) {
            showPosition = false;
          }
          fillAdditionalInfo(
            additionalInfo,
            triggerValue,
            newRawValues,
            mergedTreeData,
            showPosition,
            mergedFieldNames,
          );
          if (mergedCheckable) {
            additionalInfo.checked = selected;
          } else {
            additionalInfo.selected = selected;
          }
          const returnValues = mergedLabelInValue
            ? returnLabeledValues
            : returnLabeledValues.map((item) => item.value);
          onChange(
            mergedMultiple ? returnValues : returnValues[0],
            mergedLabelInValue ? null : returnLabeledValues.map((item) => item.label),
            additionalInfo,
          );
        }
      }),
    );
    // ========================== Options ===========================
    /** Trigger by option list */
    const onOptionSelect = (selectedKey, { selected, source }) => {
      const entity = keyEntities[selectedKey];
      const node = entity?.node;
      const selectedValue = node?.[mergedFieldNames.value] ?? selectedKey;
      // Never be falsy but keep it safe
      if (!mergedMultiple) {
        // Single mode always set value
        triggerChange(
          [selectedValue],
          {
            selected: true,
            triggerValue: selectedValue,
          },
          "option",
        );
      } else {
        let newRawValues = selected
          ? [...rawValues, selectedValue]
          : rawCheckedValues.filter((v) => v !== selectedValue);
        // Add keys if tree conduction
        if (treeConduction) {
          // Should keep missing values
          const { missingRawValues, existRawValues } = splitRawValues(newRawValues);
          const keyList = existRawValues.map((val) => valueEntities.get(val).key);
          // Conduction by selected or not
          let checkedKeys;
          if (selected) {
            ({ checkedKeys } = conductCheck(keyList, true, keyEntities));
          } else {
            ({ checkedKeys } = conductCheck(
              keyList,
              {
                checked: false,
                halfCheckedKeys: rawHalfCheckedValues,
              },
              keyEntities,
            ));
          }
          // Fill back of keys
          newRawValues = [
            ...missingRawValues,
            ...checkedKeys.map((key) => keyEntities[key].node[mergedFieldNames.value]),
          ];
        }
        triggerChange(
          newRawValues,
          {
            selected,
            triggerValue: selectedValue,
          },
          source || "option",
        );
      }
      // Trigger select event
      if (selected || !mergedMultiple) {
        onSelect?.(selectedValue, fillLegacyProps(node));
      } else {
        onDeselect?.(selectedValue, fillLegacyProps(node));
      }
    };
    // ========================== Dropdown ==========================
    const onInternalPopupVisibleChange = (open) => {
      if (onPopupVisibleChange) {
        onPopupVisibleChange(open);
      }
    };
    // ====================== Display Change ========================
    const onDisplayValuesChange = session.scope("TreeSelect:15205", () =>
      useRefFunc((newValues, info) => {
        const newRawValues = newValues.map((item) => item.value);
        if (info.type === "clear") {
          triggerChange(newRawValues, {}, "selection");
          return;
        }
        // TreeSelect only have multiple mode which means display change only has remove
        if (info.values.length) {
          onOptionSelect(info.values[0].value, {
            selected: false,
            source: "selection",
          });
        }
      }),
    );
    // ========================== Context ===========================
    const treeSelectContext = (() => {
      return {
        virtual,
        popupMatchSelectWidth,
        listHeight,
        listItemHeight,
        listItemScrollOffset,
        treeData: filteredTreeData,
        fieldNames: mergedFieldNames,
        onSelect: onOptionSelect,
        treeExpandAction,
        treeTitleRender,
        onPopupScroll,
        leftMaxCount: maxCount === undefined ? null : maxCount - cachedDisplayValues.length,
        leafCountOnly:
          mergedShowCheckedStrategy === "SHOW_CHILD" && !treeCheckStrictly && !!treeCheckable,
        valueEntities,
        classNames: treeSelectClassNames,
        styles,
      };
    })();
    // ======================= Legacy Context =======================
    const legacyContext = {
      checkable: mergedCheckable,
      loadData,
      treeLoadedKeys,
      onTreeLoad,
      checkedKeys: rawCheckedValues,
      halfCheckedKeys: rawHalfCheckedValues,
      treeDefaultExpandAll,
      treeExpandedKeys,
      treeDefaultExpandedKeys,
      onTreeExpand,
      treeIcon,
      treeMotion,
      showTreeIcon,
      switcherIcon,
      treeLine,
      treeNodeFilterProp,
      keyEntities,
    };
    return {
      node: viewOps.createElement(
        TreeSelectContext.Provider,
        {
          value: treeSelectContext,
        },
        viewOps.createElement(
          LegacyContext.Provider,
          {
            value: legacyContext,
          },
          viewOps.createElement(
            BaseSelect,
            Object.assign(
              {
                ref: ref,
              },
              restProps,
              {
                classNames: treeSelectClassNames,
                styles: styles,
                // >>> MISC
                id: mergedId,
                prefixCls: prefixCls,
                mode: mergedMultiple ? "multiple" : undefined,
                // >>> Display Value
                displayValues: cachedDisplayValues,
                onDisplayValuesChange: onDisplayValuesChange,
                // >>> Search
                autoClearSearchValue: autoClearSearchValue,
                showSearch: mergedShowSearch,
                searchValue: mergedSearchValue,
                onSearch: onInternalSearch,
                // >>> Options
                OptionList: OptionList,
                emptyOptions: !mergedTreeData.length,
                onPopupVisibleChange: onInternalPopupVisibleChange,
                popupMatchSelectWidth: popupMatchSelectWidth,
              },
            ),
          ),
        ),
      ),
      rawValues,
      rawCheckedValues,
      rawHalfCheckedValues,
      rawLabeledValues,
      rawHalfLabeledValues,
      mergedFieldNames,
      mergedTreeData,
      filteredTreeData,
      mergedMaxCount,
      internalValue,
      mergedSearchValue,
    };
  }

  function ListSource(_, ref) {
    const { prefixCls, multiple, searchValue, toggleOpen, open, notFoundContent } = useBaseProps();
    const {
      virtual,
      listHeight,
      listItemHeight,
      listItemScrollOffset,
      treeData,
      fieldNames,
      onSelect,
      popupMatchSelectWidth,
      treeExpandAction,
      treeTitleRender,
      onPopupScroll,
      leftMaxCount,
      leafCountOnly,
      valueEntities,
      classNames: treeClassNames,
      styles,
    } = viewOps.useContext(TreeSelectContext);
    const {
      checkable,
      checkedKeys,
      halfCheckedKeys,
      treeExpandedKeys,
      treeDefaultExpandAll,
      treeDefaultExpandedKeys,
      onTreeExpand,
      treeIcon,
      showTreeIcon,
      switcherIcon,
      treeLine,
      treeNodeFilterProp,
      loadData,
      treeLoadedKeys,
      treeMotion,
      onTreeLoad,
      keyEntities,
    } = viewOps.useContext(LegacyContext);
    const treeRef = session.ref("OptionList:1792", null);
    const memoTreeData = session.scope("OptionList:1835", () =>
      useMemo(
        () => treeData,

        [open, treeData],
        (prev, next) => next[0] && prev[1] !== next[1],
      ),
    );
    // ========================== Values ==========================
    const mergedCheckedKeys = (() => {
      if (!checkable) {
        return null;
      }
      return {
        checked: checkedKeys,
        halfChecked: halfCheckedKeys,
      };
    })();
    // ========================== Scroll ==========================
    session.effect("OptionList:2282", () => {
      // Single mode should scroll to current key
      if (open && !multiple && checkedKeys.length) {
        treeRef.current?.scrollTo({
          key: checkedKeys[0],
        });
      }
    }, [open]);
    // ========================== Events ==========================
    const onListMouseDown = (event) => {
      event.preventDefault();
    };
    const onInternalSelect = (__, info) => {
      const { node } = info;
      if (checkable && isCheckDisabled(node)) {
        return;
      }
      onSelect(node.key, {
        selected: !checkedKeys.includes(node.key),
      });
      if (!multiple) {
        toggleOpen(false);
      }
    };
    // =========================== Keys ===========================
    const [expandedKeys, setExpandedKeys] = session.value(
      "OptionList:3156",
      treeDefaultExpandedKeys,
    );
    const [searchExpandedKeys, setSearchExpandedKeys] = session.value("OptionList:3251", null);
    const mergedExpandedKeys = (() => {
      if (treeExpandedKeys) {
        return [...treeExpandedKeys];
      }
      return searchValue ? searchExpandedKeys : expandedKeys;
    })();
    const onInternalExpand = (keys) => {
      setExpandedKeys(keys);
      setSearchExpandedKeys(keys);
      if (onTreeExpand) {
        onTreeExpand(keys);
      }
    };
    // ========================== Search ==========================
    const lowerSearchValue = String(searchValue).toLowerCase();
    const filterTreeNode = (treeNode) => {
      if (!lowerSearchValue) {
        return false;
      }
      return String(treeNode[treeNodeFilterProp]).toLowerCase().includes(lowerSearchValue);
    };
    session.effect("OptionList:4003", () => {
      if (searchValue) {
        setSearchExpandedKeys(getAllKeys(treeData, fieldNames));
      }
    }, [searchValue]);
    // ========================= Disabled =========================
    // Cache disabled states in React state to ensure re-render when cache updates
    const [disabledCache, setDisabledCache] = session.value("OptionList:4394", () => new Map());
    session.effect("OptionList:4427", () => {
      if (leftMaxCount) {
        setDisabledCache(new Map());
      }
    }, [leftMaxCount]);
    function getDisabledWithCache(node) {
      const value = node[fieldNames.value];
      if (!disabledCache.has(value)) {
        const entity = valueEntities.get(value);
        const isLeaf = (entity.children || []).length === 0;
        if (!isLeaf) {
          const checkableChildren = entity.children.filter(
            (childTreeNode) =>
              !childTreeNode.node.disabled &&
              !childTreeNode.node.disableCheckbox &&
              !checkedKeys.includes(childTreeNode.node[fieldNames.value]),
          );
          const checkableChildrenCount = checkableChildren.length;
          disabledCache.set(value, checkableChildrenCount > leftMaxCount);
        } else {
          disabledCache.set(value, false);
        }
      }
      return disabledCache.get(value);
    }
    const nodeDisabled = useEvent((node) => {
      const nodeValue = node[fieldNames.value];
      if (checkedKeys.includes(nodeValue)) {
        return false;
      }
      if (leftMaxCount === null) {
        return false;
      }
      if (leftMaxCount <= 0) {
        return true;
      }
      // This is a low performance calculation
      if (leafCountOnly && leftMaxCount) {
        return getDisabledWithCache(node);
      }
      return false;
    });
    // ========================== Get First Selectable Node ==========================
    const getFirstMatchingNode = (nodes) => {
      for (const node of nodes) {
        if (node.disabled || node.selectable === false) {
          continue;
        }
        if (searchValue) {
          if (filterTreeNode(node)) {
            return node;
          }
        } else {
          return node;
        }
        if (node[fieldNames.children]) {
          const matchInChildren = getFirstMatchingNode(node[fieldNames.children]);
          if (matchInChildren) {
            return matchInChildren;
          }
        }
      }
      return null;
    };
    // ========================== Active ==========================
    const [activeKey, setActiveKey] = session.value("OptionList:6384", null);
    const activeEntity = keyEntities[activeKey];
    session.effect("OptionList:6453", () => {
      if (!open) {
        return;
      }
      const getFirstNode = () => {
        const firstNode = getFirstMatchingNode(memoTreeData);
        return firstNode ? firstNode[fieldNames.value] : null;
      };
      // single mode active first checked node
      const nextActiveKey =
        !multiple && checkedKeys.length && !searchValue ? checkedKeys[0] : getFirstNode();
      setActiveKey(nextActiveKey);
    }, [open, searchValue]);
    // ========================= Keyboard =========================
    viewOps.useImperativeHandle(ref, () => ({
      scrollTo: treeRef.current?.scrollTo,
      onKeyDown: (event) => {
        const { which } = event;
        switch (which) {
          // >>> Arrow keys
          case KeyCode.UP:
          case KeyCode.DOWN:
          case KeyCode.LEFT:
          case KeyCode.RIGHT:
            treeRef.current?.onKeyDown(event);
            break;
          // >>> Select item
          case KeyCode.ENTER: {
            if (activeEntity) {
              const isNodeDisabled = nodeDisabled(activeEntity.node);
              const { selectable, value, disabled } = activeEntity?.node || {};
              if (selectable !== false && !disabled && !isNodeDisabled) {
                onInternalSelect(null, {
                  node: {
                    key: activeKey,
                  },
                  selected: !checkedKeys.includes(value),
                });
              }
            }
            break;
          }
          // >>> Close
          case KeyCode.ESC: {
            toggleOpen(false);
          }
        }
      },
      onKeyUp: () => {},
    }));
    const hasLoadDataFn = session.scope("OptionList:8209", () =>
      useMemo(
        () => (searchValue ? false : true),

        [searchValue, treeExpandedKeys || expandedKeys],
        ([preSearchValue], [nextSearchValue, nextExcludeSearchExpandedKeys]) =>
          preSearchValue !== nextSearchValue &&
          !!(nextSearchValue || nextExcludeSearchExpandedKeys),
      ),
    );
    const syncLoadData = hasLoadDataFn ? loadData : null;
    // ========================== Render ==========================
    if (memoTreeData.length === 0) {
      return {
        node: viewOps.createElement(
          "div",
          {
            role: "listbox",
            className: `${prefixCls}-empty`,
            onMouseDown: onListMouseDown,
          },
          notFoundContent,
        ),
        activeKey,
        disabledCache,
        memoTreeData,
        nodeDisabled,
        filterTreeNode,
        treeRef,
      };
    }
    const treeProps = {
      fieldNames,
    };
    if (treeLoadedKeys) {
      treeProps.loadedKeys = treeLoadedKeys;
    }
    if (mergedExpandedKeys) {
      treeProps.expandedKeys = mergedExpandedKeys;
    }
    return {
      node: viewOps.createElement(
        "div",
        {
          onMouseDown: onListMouseDown,
        },
        activeEntity &&
          open &&
          viewOps.createElement(
            "span",
            {
              style: HIDDEN_STYLE,
              "aria-live": "assertive",
            },
            activeEntity.node.value,
          ),
        viewOps.createElement(
          UnstableContext.Provider,
          {
            value: {
              nodeDisabled,
            },
          },
          viewOps.createElement(
            Tree,
            Object.assign(
              {
                classNames: treeClassNames?.popup,
                styles: styles?.popup,
                ref: treeRef,
                focusable: false,
                prefixCls: `${prefixCls}-tree`,
                treeData: memoTreeData,
                height: listHeight,
                itemHeight: listItemHeight,
                itemScrollOffset: listItemScrollOffset,
                virtual: virtual !== false && popupMatchSelectWidth !== false,
                multiple: multiple,
                icon: treeIcon,
                showIcon: showTreeIcon,
                switcherIcon: switcherIcon,
                showLine: treeLine,
                loadData: syncLoadData,
                motion: treeMotion,
                activeKey: activeKey,
                // We handle keys by out instead tree self
                checkable: checkable,
                checkStrictly: true,
                checkedKeys: mergedCheckedKeys,
                selectedKeys: !checkable ? checkedKeys : [],
                defaultExpandAll: treeDefaultExpandAll,
                titleRender: treeTitleRender,
              },
              treeProps,
              {
                // Proxy event out
                onActiveChange: setActiveKey,
                onSelect: onInternalSelect,
                onCheck: onInternalSelect,
                onExpand: onInternalExpand,
                onLoad: onTreeLoad,
                filterTreeNode: filterTreeNode,
                expandAction: treeExpandAction,
                onScroll: onPopupScroll,
              },
            ),
          ),
        ),
      ),
      activeKey,
      disabledCache,
      memoTreeData,
      nodeDisabled,
      filterTreeNode,
      treeRef,
    };
  }

  return { RootSource, ListSource };
}

const slotInfo = {
    "useControlledState:458": {
      kind: "value",
      label: "[innerValue, setInnerValue]",
      source: "useControlledState",
    },
    "useControlledState:551": { kind: "layout", label: "layout", source: "useControlledState" },
    "useMemo:119": { kind: "ref", label: "cacheRef", source: "useMemo" },
    "useCache:243": { kind: "ref", label: "cacheRef", source: "useCache" },
    "useRefFunc:208": { kind: "ref", label: "funcRef", source: "useRefFunc" },
    "OptionList:1792": { kind: "ref", label: "treeRef", source: "OptionList" },
    "OptionList:2282": { kind: "effect", label: "OptionList", source: "OptionList" },
    "OptionList:3156": {
      kind: "value",
      label: "[expandedKeys, setExpandedKeys]",
      source: "OptionList",
    },
    "OptionList:3251": {
      kind: "value",
      label: "[searchExpandedKeys, setSearchExpandedKeys]",
      source: "OptionList",
    },
    "OptionList:4003": { kind: "effect", label: "OptionList", source: "OptionList" },
    "OptionList:4394": {
      kind: "value",
      label: "[disabledCache, setDisabledCache]",
      source: "OptionList",
    },
    "OptionList:4427": { kind: "effect", label: "OptionList", source: "OptionList" },
    "OptionList:6384": { kind: "value", label: "[activeKey, setActiveKey]", source: "OptionList" },
    "OptionList:6453": { kind: "effect", label: "OptionList", source: "OptionList" },
  },
  scopeNames = new Set([
    "TreeSelect:3325",
    "TreeSelect:3558",
    "TreeSelect:4396",
    "TreeSelect:4862",
    "TreeSelect:4966",
    "TreeSelect:5553",
    "TreeSelect:8538",
    "TreeSelect:9904",
    "TreeSelect:10392",
    "TreeSelect:15205",
    "OptionList:1835",
    "OptionList:8209",
  ]);
const plain = (value) =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
function encode(value, dep = false, depth = 0) {
  if (depth > 64) throw Error("treeselect: state depth");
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
  if (value instanceof Map)
    return {
      t: "m",
      value: [...value].map(([key, item]) => [
        encode(key, dep, depth + 1),
        encode(item, dep, depth + 1),
      ]),
    };
  if (plain(value))
    return {
      t: "o",
      value: Object.entries(value).map(([key, v]) => [key, encode(v, dep, depth + 1)]),
    };
  if (dep && typeof value === "function") return { t: "fn" };
  throw Error("treeselect: unsupported source state");
}
function decode(value, budget = { left: 200000 }, depth = 0) {
  if (--budget.left < 0 || depth > 64) throw Error("treeselect: state limit");
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (!plain(value)) throw Error("treeselect: invalid state value");
  const keys = Object.keys(value);
  if (value.t === "u" && keys.length === 1) return undefined;
  if (keys.length !== 2 || !Object.hasOwn(value, "value"))
    throw Error("treeselect: invalid marker");
  if (value.t === "n") {
    const result = readComputed(value.value);
    if (typeof result !== "number") throw Error("treeselect: invalid number");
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
      throw Error("treeselect: invalid array");
    const result = [];
    result.length = array.length;
    for (const [key, item] of Object.entries(array.items)) {
      const index = Number(key);
      if (!Number.isInteger(index) || index < 0 || index >= array.length || String(index) !== key)
        throw Error("treeselect: invalid array index");
      result[index] = decode(item, budget, depth + 1);
    }
    return result;
  }
  if (value.t === "m" && Array.isArray(value.value)) {
    const result = new Map();
    for (const pair of value.value) {
      if (!Array.isArray(pair) || pair.length !== 2) throw Error("treeselect: invalid Map");
      const key = decode(pair[0], budget, depth + 1);
      if (result.has(key)) throw Error("treeselect: duplicate Map key");
      result.set(key, decode(pair[1], budget, depth + 1));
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
          throw Error("treeselect: invalid object");
        seen.add(pair[0]);
        return [pair[0], decode(pair[1], budget, depth + 1)];
      }),
    );
  }
  throw Error("treeselect: invalid marker");
}
const signature = (value) => JSON.stringify(encode(value, true));
function host(memory, effects) {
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
      if (info.source === "useRefFunc" || info.label === "treeRef") {
        if (!transient.has(key))
          transient.set(
            key,
            info.label === "treeRef"
              ? {
                  onKeyDown: (event) =>
                    effects.push({
                      type: "forwardTreeKeyDown",
                      which: event.which,
                      ...Object.fromEntries(
                        ["key", "shiftKey", "ctrlKey", "metaKey", "altKey"]
                          .filter((key) => Object.hasOwn(event, key))
                          .map((key) => [key, event[key]]),
                      ),
                    }),
                  scrollTo: (config) => effects.push({ type: "scrollTo", config }),
                }
              : initial,
          );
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

const nodes = (node, type, out = []) => {
  if (Array.isArray(node)) for (const child of node) nodes(child, type, out);
  else if (node && typeof node === "object") {
    if (node.type === type) out.push(node);
    nodes(node.props?.children, type, out);
  }
  return out;
};
function validate(spec) {
  if (
    !plain(spec) ||
    typeof spec.id !== "string" ||
    !Array.isArray(spec.treeData) ||
    typeof spec.open !== "boolean" ||
    (spec.optionListMounted !== undefined && typeof spec.optionListMounted !== "boolean")
  )
    throw Error("treeselect: invalid spec");
}
function callback(type, effects) {
  return (...args) => effects.push({ type, args });
}
function render(memory, spec, h, effects) {
  const flags = spec.callbacks || {},
    props = { ...spec };
  for (const [name, type] of [
    ["onChange", "change"],
    ["onSelect", "select"],
    ["onDeselect", "deselect"],
    ["onSearch", "search"],
    ["onPopupVisibleChange", "open"],
    ["onTreeExpand", "treeExpand"],
    ["onTreeLoad", "treeLoad"],
    ["onPopupScroll", "popupScroll"],
    ["loadData", "loadData"],
  ])
    props[name] = flags[type] ? callback(type, effects) : undefined;
  const api = functions(h, {}, {}),
    root = h.scope("root", () => api.RootSource(props, {}));
  if (root.node.type !== "tree-context") throw Error("treeselect: expected Root context");
  const legacy = nodes(root.node, "legacy-context")[0],
    baseNode = nodes(root.node, "base-select")[0];
  if (!legacy || !baseNode) throw Error("treeselect: expected legacy context and BaseSelect");
  const base = baseNode.props,
    contexts = { tree: root.node.props.value, legacy: legacy.props.value };
  if (spec.optionListMounted !== undefined) memory.__listMounted = spec.optionListMounted;
  else if (spec.open) memory.__listMounted = true;
  if (memory.__listMounted === undefined) memory.__listMounted = false;
  const view = { root, base, contexts, ref: { current: null }, list: null, tree: null };
  if (memory.__listMounted) {
    const listAPI = functions(h, contexts, {
      ...base,
      multiple: base.mode === "multiple",
      open: spec.open,
      toggleOpen: (open) => effects.push({ type: "toggleOpen", open }),
    });
    view.list = h.scope("list", () => listAPI.ListSource({}, view.ref));
    const trees = nodes(view.list.node, "actual-tree");
    if (trees.length > 1) throw Error("treeselect: duplicate source Tree");
    view.tree = trees[0]?.props || null;
  }
  return view;
}
function execute(memory, spec, effects = []) {
  const h = host(memory, effects);
  for (let pass = 0; pass < 24; pass++) {
    h.reset();
    const api = render(memory, spec, h, effects);
    h.prune();
    h.drain();
    if (!h.dirty) return api;
  }
  throw Error("treeselect: source effects did not settle");
}
const output = (memory) => ({
  version: 1,
  memory: Object.fromEntries(Object.entries(memory).map(([key, value]) => [key, encode(value)])),
});
export function initial(spec) {
  validate(spec);
  const memory = {},
    effects = [];
  execute(memory, spec, effects);
  memory.__pendingEffects = effects;
  return output(memory);
}
function validateSlot(key, effect = false) {
  const parts = key.split("/"),
    name = parts.pop(),
    info = slotInfo[name];
  if (
    !info ||
    !["root", "list"].includes(parts[0]) ||
    parts.slice(1).some((part) => !scopeNames.has(part)) ||
    effect !== ["effect", "layout"].includes(info.kind)
  )
    throw Error("treeselect: invalid hook slot");
}
export function readState(raw, spec) {
  validate(spec);
  if (!plain(raw) || Object.keys(raw).length !== 2 || raw.version !== 1 || !plain(raw.memory))
    throw Error("treeselect: invalid state envelope");
  const memory = {},
    budget = { left: 200000 };
  for (const [key, value] of Object.entries(raw.memory)) {
    const item = decode(value, budget);
    if (key === "__listMounted") {
      if (typeof item !== "boolean") throw Error("treeselect: invalid list frontier");
    } else if (key === "__pendingEffects") {
      if (!Array.isArray(item)) throw Error("treeselect: invalid pending effects");
    } else if (key === "__effects") {
      if (!plain(item)) throw Error("treeselect: invalid effect frontier");
      for (const [key, value] of Object.entries(item)) {
        validateSlot(key, true);
        if (!plain(value) || Object.keys(value).length !== 1 || typeof value.signature !== "string")
          throw Error("treeselect: invalid effect marker");
      }
    } else validateSlot(key);
    memory[key] = item;
  }
  if (
    !Object.hasOwn(memory, "__effects") ||
    !Object.hasOwn(memory, "__listMounted") ||
    !Object.hasOwn(memory, "__pendingEffects")
  )
    throw Error("treeselect: missing source frontier");
  return output(memory);
}
const memoryFor = (state, spec) =>
  Object.fromEntries(
    Object.entries(readState(state, spec).memory).map(([key, value]) => [key, decode(value)]),
  );
function present(api, memory, spec) {
  const base = api.base,
    rawBaseSelect = {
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
      maxCount: base.maxCount,
    };
  let tree = null;
  if (api.tree) {
    const props = Object.fromEntries(
      Object.entries(api.tree).filter(
        ([key, value]) => key !== "ref" && typeof value !== "function",
      ),
    );
    const filterMatches = [];
    function walk(data) {
      for (const node of data) {
        if (api.list.filterTreeNode(node))
          filterMatches.push(node[api.root.mergedFieldNames.value]);
        const children = node[api.root.mergedFieldNames.children];
        if (Array.isArray(children)) walk(children);
      }
    }
    walk(api.tree.treeData);
    tree = {
      props,
      handlers: Object.keys(api.tree).filter((key) => typeof api.tree[key] === "function"),
      loadDataEnabled: typeof api.tree.loadData === "function",
      filterMatches,
      nodeDisabledCache: [...api.list.disabledCache],
    };
  }
  const renderContext = {
    value: api.root.internalValue,
    searchValue: api.root.mergedSearchValue,
    open: spec.open,
    optionListMounted: memory.__listMounted,
  };
  for (const [name, prop] of [
    ["expanded", "expandedKeys"],
    ["loaded", "loadedKeys"],
  ])
    if (api.tree && Object.hasOwn(api.tree, prop)) renderContext[name] = api.tree[prop];
  const live = nodes(api.list?.node, "span").find(
      (node) => node.props["aria-live"] === "assertive",
    ),
    ariaLive = live ? { style: live.props.style, content: live.props.children } : null;
  return {
    renderContext,
    ariaLive,
    encodedAriaLive: computedValue(ariaLive),
    baseSelect: rawBaseSelect,
    encodedBaseSelect: computedValue(rawBaseSelect),
    encodedDisplayValues: base.displayValues.map((item) => computedValue(item)),
    tree,
    encodedTree: computedValue(tree),
    rawValues: api.root.rawValues,
    checkedKeys: api.root.rawCheckedValues,
    halfCheckedKeys: api.root.rawHalfCheckedValues,
    rawLabeledValues: api.root.rawLabeledValues,
    halfLabeledValues: api.root.rawHalfLabeledValues,
    mergedTreeData: api.root.mergedTreeData,
    filteredTreeData: api.root.filteredTreeData,
    mergedMaxCount: api.root.mergedMaxCount,
    activeKey: api.list?.activeKey,
    empty: !!api.list && !api.tree,
    pendingEffects: memory.__pendingEffects,
  };
}
export function presentation(state, spec) {
  const memory = memoryFor(state, spec),
    api = execute(memory, spec);
  return present(api, memory, spec);
}
function encodeEffect(effect) {
  if (!effect.args) return computedValue(effect);
  const args = effect.args.map((value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return value;
    const descriptors = Object.getOwnPropertyDescriptors(value);
    return Object.fromEntries(
      Object.entries(descriptors)
        .filter(([key, descriptor]) => key !== "props" || descriptor.enumerable)
        .map(([key, descriptor]) => [key, descriptor.get ? value[key] : descriptor.value]),
    );
  });
  return computedValue({ ...effect, args });
}
export function transition(state, actions, spec) {
  const memory = memoryFor(state, spec),
    queryOnly = (Array.isArray(actions) ? actions : [actions]).every(
      (action) => action.type === "nodeDisabled",
    ),
    effects = queryOnly ? [] : [...memory.__pendingEffects];
  if (!queryOnly) memory.__pendingEffects = [];
  const h = host(memory, effects);
  h.reset();
  const api = render(memory, spec, h, effects),
    flags = { preventDefault: false, stopPropagation: false };
  let nodeDisabled;
  const event = {
    preventDefault() {
      flags.preventDefault = true;
    },
    stopPropagation() {
      flags.stopPropagation = true;
    },
  };
  for (const action of Array.isArray(actions) ? actions : [actions]) {
    if (action.type === "sync") continue;
    if (action.type === "search") api.base.onSearch(action.text, { source: action.source });
    else if (action.type === "clear")
      api.base.onDisplayValuesChange([], { type: "clear", values: api.base.displayValues });
    else if (action.type === "remove") {
      const item = api.base.displayValues.find(
        (item) => Object.is(item.value, action.value) || item.value === action.value,
      );
      if (!item) throw Error("treeselect: unknown display value");
      api.base.onDisplayValuesChange(
        api.base.displayValues.filter((value) => value !== item),
        { type: "remove", values: [item] },
      );
    } else if (action.type === "popupVisible") api.base.onPopupVisibleChange(action.open);
    else if (action.type === "listDestroyed") memory.__listMounted = false;
    else if (action.type === "keyDown" || action.type === "keyUp")
      api.ref.current?.[action.type === "keyDown" ? "onKeyDown" : "onKeyUp"]({
        ...event,
        which: action.which,
        ...Object.fromEntries(
          ["key", "shiftKey", "ctrlKey", "metaKey", "altKey"]
            .filter((key) => Object.hasOwn(action, key))
            .map((key) => [key, action[key]]),
        ),
      });
    else if (action.type === "scrollTo") api.ref.current?.scrollTo?.(action.config);
    else if (action.type === "nodeDisabled") {
      if (!api.list) throw Error("treeselect: list unavailable");
      nodeDisabled = !!api.list.nodeDisabled(action.node);
    } else if (action.type === "listMouseDown") api.list?.node.props.onMouseDown(event);
    else if (action.type === "treeSelect" || action.type === "treeCheck") {
      if (!api.tree) throw Error("treeselect: Tree unavailable");
      api.tree[action.type === "treeSelect" ? "onSelect" : "onCheck"](action.keys, action.info);
    } else if (action.type === "treeExpand") api.tree?.onExpand(action.keys, action.info);
    else if (action.type === "treeActive") api.tree?.onActiveChange(action.key);
    else if (action.type === "treeLoad") api.tree?.onLoad?.(action.keys, action.info);
    else if (action.type === "treeScroll") api.tree?.onScroll?.(action.event);
    else throw Error("treeselect: invalid action");
  }
  const nextAPI = execute(memory, spec, effects);
  if (queryOnly) memory.__pendingEffects.push(...effects);
  const next = output(memory);
  return {
    state: next,
    presentation: present(nextAPI, memory, spec),
    effects,
    encodedEffects: effects.map(encodeEffect),
    nodeDisabled,
    ...flags,
  };
}
