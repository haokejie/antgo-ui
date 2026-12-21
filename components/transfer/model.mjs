const isFunction = (val) => {
  return typeof val === "function";
};
const isNumber = (val) => {
  return typeof val === "number" && !Number.isNaN(val);
};
const isString = (val) => {
  return typeof val === "string";
};
const isPlainObject = (val) => {
  return val !== null && typeof val === "object";
};
const groupKeysMap = (keys) => {
  const map = new Map();
  keys.forEach((key, index) => {
    map.set(key, index);
  });
  return map;
};
const groupDisabledKeysMap = (dataSource) => {
  const map = new Map();
  dataSource.forEach(({ disabled, key }, index) => {
    if (disabled) {
      map.set(key, index);
    }
  });
  return map;
};
function filterKeys(keys, dataKeys) {
  const filteredKeys = keys.filter((key) => dataKeys.has(key));
  return keys.length === filteredKeys.length ? keys : filteredKeys;
}
function flattenKeys(keys) {
  return JSON.stringify(Array.from(keys, (key) => [typeof key, String(key)]));
}
const useData = (dataSource, rowKey, targetKeys) => {
  const mergedDataSource = (dataSource || []).map((record) => {
    if (rowKey) {
      return {
        ...record,
        key: rowKey(record),
      };
    }
    return record;
  });
  const [leftDataSource, rightDataSource] = (() => {
    const leftData = [];
    const rightData = Array.from({
      length: targetKeys?.length ?? 0,
    });
    const targetKeysMap = groupKeysMap(targetKeys || []);
    mergedDataSource.forEach((record) => {
      // rightData should be ordered by targetKeys
      // leftData should be ordered by dataSource
      if (targetKeysMap.has(record.key)) {
        const idx = targetKeysMap.get(record.key);
        rightData[idx] = record;
      } else {
        leftData.push(record);
      }
    });
    return [leftData, rightData];
  })();
  return [mergedDataSource, leftDataSource, rightDataSource.filter(Boolean)];
};
export function splitData(data, targetKeys, rowKey) {
  const [merged, left, right] = useData(data, rowKey, targetKeys);
  return { merged, left, right };
}
export function selection(leftDataSource, rightDataSource, mergedSelectedKeys) {
  const [leftKeys, rightKeys] = (() => [
    new Set(leftDataSource.map((src) => src?.key)),
    new Set(rightDataSource.map((src) => src?.key)),
  ])();
  const sourceSelectedKeys = (() => filterKeys(mergedSelectedKeys, leftKeys))();
  const targetSelectedKeys = (() => filterKeys(mergedSelectedKeys, rightKeys))();
  let cleanedSelectedKeys;
  const setMergedSelectedKeys = (next) => {
    cleanedSelectedKeys = next;
  };
  (() => {
    setMergedSelectedKeys(
      [].concat(
        Array.from(filterKeys(mergedSelectedKeys, leftKeys)),
        Array.from(filterKeys(mergedSelectedKeys, rightKeys)),
      ),
    );
  })();
  return {
    sourceSelectedKeys,
    targetSelectedKeys,
    cleanedSelectedKeys,
    leftFingerprint: flattenKeys(leftKeys),
    rightFingerprint: flattenKeys(rightKeys),
  };
}
function selectRange(
  prevSelectedIndex,
  currentSelectedIndex,
  data,
  selectedKeys,
  setPrevSelectedIndex,
) {
  const getKey = (item) => item.key;
  const configPrevSelectedIndex = prevSelectedIndex ?? currentSelectedIndex;
  // add/delete the selected range
  const startIndex = Math.min(configPrevSelectedIndex || 0, currentSelectedIndex);
  const endIndex = Math.max(configPrevSelectedIndex || 0, currentSelectedIndex);
  const rangeKeys = data.slice(startIndex, endIndex + 1).map(getKey);
  const shouldSelected = rangeKeys.some((rangeKey) => !selectedKeys.has(rangeKey));
  const changedKeys = [];
  rangeKeys.forEach((item) => {
    if (shouldSelected) {
      if (!selectedKeys.has(item)) {
        changedKeys.push(item);
      }
      selectedKeys.add(item);
    } else {
      selectedKeys.delete(item);
      changedKeys.push(item);
    }
  });
  setPrevSelectedIndex(shouldSelected ? endIndex : null);
  return changedKeys;
}
function operate(mergedDataSource, targetKeys, state, kind, args) {
  const nextState = {
    ...state,
    prevSelectedIndex: { ...state.prevSelectedIndex },
    prevDataKeys: { left: [...state.prevDataKeys.left], right: [...state.prevDataKeys.right] },
  };
  const result = { state: nextState, selectedKeys: null, events: [] };
  const { sourceSelectedKeys, targetSelectedKeys } = state;
  const { left: leftDataSource, right: rightDataSource } = splitData(mergedDataSource, targetKeys);
  const props = { selectedKeys: state.controlled ? [] : undefined };
  const prevDataKeysRef = { current: nextState.prevDataKeys };
  const setMergedSelectedKeys = (next) => {
    result.selectedKeys = next;
  };
  const setSourceSelectedKeys = (nextSrcKeys) => {
    setMergedSelectedKeys([].concat(Array.from(nextSrcKeys), Array.from(targetSelectedKeys)));
  };
  const setTargetSelectedKeys = (nextTargetKeys) => {
    setMergedSelectedKeys([].concat(Array.from(sourceSelectedKeys), Array.from(nextTargetKeys)));
  };
  const updateLeftPrevSelectedIndex = (next) => {
    nextState.prevSelectedIndex.left = next;
  };
  const updateRightPrevSelectedIndex = (next) => {
    nextState.prevSelectedIndex.right = next;
  };
  const leftMultipleSelect = (index, data, holder) =>
    selectRange(state.prevSelectedIndex.left, index, data, holder, updateLeftPrevSelectedIndex);
  const rightMultipleSelect = (index, data, holder) =>
    selectRange(state.prevSelectedIndex.right, index, data, holder, updateRightPrevSelectedIndex);
  const onSelectChange = (sourceSelectedKeys, targetSelectedKeys) =>
    result.events.push({ type: "select", sourceSelectedKeys, targetSelectedKeys });
  const onChange = (targetKeys, direction, moveKeys) => {
    result.targetKeys = targetKeys;
    result.events.push({ type: "change", targetKeys, direction, moveKeys });
  };
  const setStateKeys = (direction, keys) => {
    if (direction === "left") {
      setSourceSelectedKeys(isFunction(keys) ? keys(sourceSelectedKeys || []) : keys);
    } else {
      setTargetSelectedKeys(isFunction(keys) ? keys(targetSelectedKeys || []) : keys);
    }
  };
  const setPrevSelectedIndex = (direction, value) => {
    const isLeftDirection = direction === "left";
    const updatePrevSelectedIndex = isLeftDirection
      ? updateLeftPrevSelectedIndex
      : updateRightPrevSelectedIndex;
    updatePrevSelectedIndex(value);
  };
  const handleSelectChange = (direction, holder) => {
    if (direction === "left") {
      onSelectChange?.(holder, targetSelectedKeys);
    } else {
      onSelectChange?.(sourceSelectedKeys, holder);
    }
  };
  const moveTo = (direction) => {
    const moveKeys = direction === "right" ? sourceSelectedKeys : targetSelectedKeys;
    const dataSourceDisabledKeysMap = groupDisabledKeysMap(mergedDataSource);
    // filter the disabled options
    const newMoveKeys = moveKeys.filter((key) => !dataSourceDisabledKeysMap.has(key));
    const newMoveKeysMap = groupKeysMap(newMoveKeys);
    // move items to target box
    const newTargetKeys =
      direction === "right"
        ? newMoveKeys.concat(targetKeys)
        : targetKeys.filter((targetKey) => !newMoveKeysMap.has(targetKey));
    // empty checked keys
    const oppositeDirection = direction === "right" ? "left" : "right";
    setStateKeys(oppositeDirection, []);
    handleSelectChange(oppositeDirection, []);
    onChange?.(newTargetKeys, direction, newMoveKeys);
  };
  const moveToLeft = () => {
    moveTo("left");
    setPrevSelectedIndex("left", null);
  };
  const moveToRight = () => {
    moveTo("right");
    setPrevSelectedIndex("right", null);
  };
  const onItemSelectAll = (direction, keys, checkAll) => {
    setStateKeys(direction, (prevKeys) => {
      let mergedCheckedKeys = [];
      if (checkAll === "replace") {
        mergedCheckedKeys = keys;
      } else if (checkAll) {
        // Merge current keys with origin key
        mergedCheckedKeys = Array.from(new Set([].concat(Array.from(prevKeys), Array.from(keys))));
      } else {
        const selectedKeysMap = groupKeysMap(keys);
        // Remove current keys from origin keys
        mergedCheckedKeys = prevKeys.filter((key) => !selectedKeysMap.has(key));
      }
      handleSelectChange(direction, mergedCheckedKeys);
      return mergedCheckedKeys;
    });
    setPrevSelectedIndex(direction, null);
  };
  const handleSingleSelect = (direction, holder, selectedKey, checked, currentSelectedIndex) => {
    const isSelected = holder.has(selectedKey);
    if (isSelected) {
      holder.delete(selectedKey);
      setPrevSelectedIndex(direction, null);
    }
    if (checked) {
      holder.add(selectedKey);
      setPrevSelectedIndex(direction, currentSelectedIndex);
    }
  };
  const handleMultipleSelect = (direction, data, holder, currentSelectedIndex) => {
    const isLeftDirection = direction === "left";
    const multipleSelect = isLeftDirection ? leftMultipleSelect : rightMultipleSelect;
    multipleSelect(currentSelectedIndex, data, holder);
  };
  const onItemSelect = (direction, selectedKey, checked, multiple, filteredItems) => {
    const isLeftDirection = direction === "left";
    const holder = isLeftDirection ? sourceSelectedKeys : targetSelectedKeys;
    const holderSet = new Set(holder);
    const data = (filteredItems ?? (isLeftDirection ? leftDataSource : rightDataSource)).filter(
      (item) => !item.disabled,
    );
    const currentSelectedIndex = data.findIndex((item) => item.key === selectedKey);
    const dataKeys = data.map((item) => item.key);
    const prevDataKeys = prevDataKeysRef.current[direction];
    const isSameData =
      dataKeys.length === prevDataKeys.length &&
      dataKeys.every((key, index) => key === prevDataKeys[index]);
    prevDataKeysRef.current[direction] = dataKeys;
    // multiple select by hold down the shift key
    if (multiple && holder.length > 0 && isSameData) {
      handleMultipleSelect(direction, data, holderSet, currentSelectedIndex);
    } else {
      handleSingleSelect(direction, holderSet, selectedKey, checked, currentSelectedIndex);
    }
    const holderArr = Array.from(holderSet);
    handleSelectChange(direction, holderArr);
    if (!props.selectedKeys) {
      setStateKeys(direction, holderArr);
    }
  };
  const onRightItemRemove = (keys) => {
    setStateKeys("right", []);
    if (targetSelectedKeys.length > 0) {
      handleSelectChange("right", []);
    }
    onChange?.(
      targetKeys.filter((key) => !keys.includes(key)),
      "left",
      Array.from(keys),
    );
  };
  ({
    move: (direction) => (direction === "left" ? moveToLeft() : moveToRight()),
    selectAll: onItemSelectAll,
    selectItem: onItemSelect,
    remove: onRightItemRemove,
  })[kind](...args);
  return result;
}
export function move(data, targetKeys, state, direction) {
  return operate(data, targetKeys, state, "move", [direction]);
}
export function selectAll(state, direction, keys, checkAll) {
  return operate([], [], state, "selectAll", [direction, keys, checkAll]);
}
export function remove(targetKeys, state, keys) {
  return operate([], targetKeys, state, "remove", [keys]);
}
export function selectItem(
  data,
  targetKeys,
  state,
  direction,
  key,
  checked,
  multiple,
  filteredItems,
) {
  return operate(data, targetKeys, state, "selectItem", [
    direction,
    key,
    checked,
    multiple,
    filteredItems,
  ]);
}
function getEnabledItemKeys(items) {
  return items.reduce((keys, data) => {
    if (!data.disabled) {
      keys.push(data.key);
    }
    return keys;
  }, []);
}
function getTextFromRenderResult(renderResult, item) {
  for (const value of [renderResult, item.title, item.key]) {
    if (isString(value)) {
      return value;
    }
    if (isNumber(value)) {
      return String(value);
    }
  }
  return "";
}
export function renderedText(renderResult, item) {
  return getTextFromRenderResult(renderResult, item);
}
export const showSearch = (showSearch) => {
  if (isPlainObject(showSearch)) {
    return {
      ...showSearch,
      defaultValue: showSearch.defaultValue || "",
    };
  }
  return {
    defaultValue: "",
    placeholder: "",
  };
};
export function filterItems(dataSource, filterValue, texts, direction, filterOption) {
  let index = 0;
  const renderItem = (item) => {
    const at = index++;
    return { item, index: at, renderedText: texts[at] };
  };
  const matchFilter = (text, item) => {
    if (isFunction(filterOption)) {
      return filterOption(filterValue, item, direction);
    }
    return text.includes(filterValue);
  };
  const [items, renderItems] = (() => {
    const filterItems = [];
    const filterRenderItems = [];
    dataSource.forEach((item) => {
      const renderedItem = renderItem(item);
      if (filterValue && !matchFilter(renderedItem.renderedText, item)) {
        return;
      }
      filterItems.push(item);
      filterRenderItems.push(renderedItem);
    });
    return [filterItems, filterRenderItems];
  })();
  return { items, indexes: renderItems.map((item) => item.index) };
}
export function checkStatus(filteredItems, checkedKeys) {
  const checkedActiveItems = (() => {
    return filteredItems.filter((item) => checkedKeys.includes(item.key) && !item.disabled);
  })();
  const status = (() => {
    if (checkedActiveItems.length === 0) {
      return "none";
    }
    const checkedKeysMap = groupKeysMap(checkedKeys);
    if (filteredItems.every((item) => checkedKeysMap.has(item.key) || !!item.disabled)) {
      return "all";
    }
    return "part";
  })();
  return {
    status,
    selectedCount: checkedActiveItems.length,
    totalCount: filteredItems.length,
    enabledKeys: getEnabledItemKeys(filteredItems),
  };
}
export function invertKeys(checkedKeys, availablePageItemKeys) {
  let result;
  const onItemSelectAll = (keys) => {
    result = keys;
  };
  const checkedKeySet = new Set(checkedKeys);
  const newCheckedKeysSet = new Set(checkedKeySet);
  availablePageItemKeys.forEach((key) => {
    if (checkedKeySet.has(key)) {
      newCheckedKeysSet.delete(key);
    } else {
      newCheckedKeysSet.add(key);
    }
  });
  onItemSelectAll?.(Array.from(newCheckedKeysSet), "replace");
  return result;
}
const parsePagination = (pagination) => {
  const defaultPagination = {
    simple: true,
    showSizeChanger: false,
    showLessItems: false,
  };
  return {
    ...defaultPagination,
    ...pagination,
  };
};
export const defaultPageSize = 10;
export function pagination(pagination, current, innerPageSize, count) {
  const mergedPagination = (() => {
    if (!pagination) {
      return null;
    }
    const convertPagination = isPlainObject(pagination) ? pagination : {};
    return parsePagination(convertPagination);
  })();
  const value = mergedPagination?.pageSize,
    innerValue = innerPageSize;
  const pageSize = value !== undefined ? value : innerValue;
  const filteredRenderItems = { length: count };
  let clampedCurrent = current;
  const setCurrent = (next) => {
    clampedCurrent = next;
  };
  (() => {
    if (mergedPagination) {
      const maxPageCount = Math.ceil(filteredRenderItems.length / pageSize);
      setCurrent(Math.max(1, Math.min(current, maxPageCount)));
    }
  })();
  return {
    config: mergedPagination,
    current,
    clampedCurrent,
    pageSize,
    start: mergedPagination ? (current - 1) * pageSize : 0,
    end: mergedPagination ? current * pageSize : count,
  };
}
