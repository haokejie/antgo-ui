import {
  calculateRange,
  createSizeGetter,
  getSpinSize,
  keepInRange as sharedKeepInRange,
} from "../../internal/browser/shared/virtual-list.ts";
import { conductCheck, convertDataToEntities } from "../tree/model.mjs";

const viewOps = {
    isValidElement: () => false,
    Fragment: "__fragment",
    createElement(type, props, ...children) {
      return {
        type,
        props: {
          ...props,
          ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}),
        },
      };
    },
  },
  useEvent = (fn) => fn;
const warning = () => {};
warning.deprecated = () => {};
const devUseWarning = () => warning;
const KeyCode = { ENTER: 13 },
  Checkbox = "__checkbox",
  Radio = "__radio",
  Dropdown = "__dropdown",
  SelectionMenu = "__selectionMenu",
  Tooltip = "__tooltip",
  CaretUpOutlined = "__up",
  CaretDownOutlined = "__down",
  _DownOutlined = "__down",
  FilterDropdown = "__filter",
  TableMeasureRowContext = false,
  EXPAND_COLUMN = {},
  INTERNAL_HOOKS = "rc-table-internal-hook",
  INTERNAL_COL_DEFINE = "RC_TABLE_INTERNAL_COL_DEFINE";
const placeholderRenders = new WeakSet();
function markPlaceholderColumns(columns) {
  for (const column of columns) placeholderRenders.add(column.render);
  return columns;
}

import { classes as joinClasses } from "../../internal/browser/shared/classes.mjs";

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
const getColumnKey = (column, defaultKey) => {
  if ("key" in column && isNonNullable(column.key)) {
    return column.key;
  }
  if (column.dataIndex) {
    return Array.isArray(column.dataIndex) ? column.dataIndex.join(".") : column.dataIndex;
  }
  return defaultKey;
};
function getColumnPos(index, pos) {
  return pos ? `${pos}-${index}` : `${index}`;
}
const renderColumnTitle = (title, props) => {
  if (isFunction(title)) {
    return title(props);
  }
  return title;
};
const safeColumnTitle = (title, props) => {
  const result = renderColumnTitle(title, props);
  if (isPlainObject(result) || Array.isArray(result)) {
    return "";
  }
  return result;
};
const isNonNullable = (value) => value !== null && value !== undefined;
/**
 * Deeply compares two object literals.
 * @param obj1 object 1
 * @param obj2 object 2
 * @param shallow shallow compare
 * @returns
 */
function isEqual(obj1, obj2, shallow = false) {
  // https://github.com/mapbox/mapbox-gl-js/pull/5979/files#diff-fde7145050c47cc3a306856efd5f9c3016e86e859de9afbd02c879be5067e58f
  const refSet = new Set();
  function deepEqual(a, b, level = 1) {
    const circular = refSet.has(a);
    warning(!circular, "Warning: There may be circular references");
    if (circular) {
      return false;
    }
    if (a === b) {
      return true;
    }
    if (shallow && level > 1) {
      return false;
    }
    refSet.add(a);
    const newLevel = level + 1;
    if (Array.isArray(a)) {
      if (!Array.isArray(b) || a.length !== b.length) {
        return false;
      }
      for (let i = 0; i < a.length; i++) {
        if (!deepEqual(a[i], b[i], newLevel)) {
          return false;
        }
      }
      return true;
    }
    if (a && b && typeof a === "object" && typeof b === "object") {
      const keys = Object.keys(a);
      if (keys.length !== Object.keys(b).length) {
        return false;
      }
      return keys.every((key) => deepEqual(a[key], b[key], newLevel));
    }
    // other
    return false;
  }
  return deepEqual(obj1, obj2);
}
/**
 * Merges multiple props objects into one. Unlike `Object.assign()` or `{ ...a, ...b }`, it skips
 * properties whose value is explicitly set to `undefined`.
 */
function mergeProps(...items) {
  const ret = {};
  for (const item of items) {
    if (item) {
      for (const key of Object.keys(item)) {
        if (item[key] !== undefined) {
          ret[key] = item[key];
        }
      }
    }
  }
  return ret;
}
function getValue(entity, path) {
  let current = entity;
  for (let i = 0; i < path.length; i += 1) {
    if (current === null || current === undefined) {
      return undefined;
    }
    current = current[path[i]];
  }
  return current;
}
const ASCEND = "ascend";
const DESCEND = "descend";
const getMultiplePriority = (column) => {
  if (isPlainObject(column.sorter) && isNumber(column.sorter.multiple)) {
    return column.sorter.multiple;
  }
  return false;
};
const getSortFunction = (sorter) => {
  if (isFunction(sorter)) {
    return sorter;
  }
  if (isPlainObject(sorter) && sorter.compare) {
    return sorter.compare;
  }
  return false;
};
const nextSortDirection = (sortDirections, current) => {
  if (!current) {
    return sortDirections[0];
  }
  return sortDirections[sortDirections.indexOf(current) + 1];
};
const collectSortStates = (columns, init, pos) => {
  let sortStates = [];
  const pushState = (column, columnPos, sortOrder = column.sortOrder) => {
    sortStates.push({
      column,
      key: getColumnKey(column, columnPos),
      multiplePriority: getMultiplePriority(column),
      sortOrder,
    });
  };
  (columns || []).forEach((column, index) => {
    const columnPos = getColumnPos(index, pos);
    if (column.children) {
      if ("sortOrder" in column) {
        // Controlled
        pushState(column, columnPos);
      } else if (init && column.sorter && column.defaultSortOrder) {
        // Default sorter
        pushState(column, columnPos, column.defaultSortOrder);
      }
      sortStates = [].concat(
        Array.from(sortStates),
        Array.from(collectSortStates(column.children, init, columnPos)),
      );
    } else if (column.sorter) {
      if ("sortOrder" in column) {
        // Controlled
        pushState(column, columnPos);
      } else if (init && column.defaultSortOrder) {
        // Default sorter
        pushState(column, columnPos, column.defaultSortOrder);
      }
    }
  });
  return sortStates;
};
const injectSorter = (
  prefixCls,
  columns,
  sorterStates,
  triggerSorter,
  defaultSortDirections,
  tableLocale,
  tableShowSorterTooltip,
  pos,
  a11yLocale,
) => {
  const finalColumns = (columns || []).map((column, index) => {
    const columnPos = getColumnPos(index, pos);
    let newColumn = column;
    if (newColumn.sorter) {
      const sortDirections = newColumn.sortDirections || defaultSortDirections;
      const showSorterTooltip =
        newColumn.showSorterTooltip === undefined
          ? tableShowSorterTooltip
          : newColumn.showSorterTooltip;
      const columnKey = getColumnKey(newColumn, columnPos);
      const sorterState = sorterStates.find(({ key }) => key === columnKey);
      const sortOrder = sorterState ? sorterState.sortOrder : null;
      const nextSortOrder = nextSortDirection(sortDirections, sortOrder);
      let sorter;
      if (column.sortIcon) {
        sorter = column.sortIcon({
          sortOrder,
        });
      } else {
        const upNode =
          sortDirections.includes(ASCEND) &&
          viewOps.createElement(CaretUpOutlined, {
            className: joinClasses(`${prefixCls}-column-sorter-up`, {
              active: sortOrder === ASCEND,
            }),
          });
        const downNode =
          sortDirections.includes(DESCEND) &&
          viewOps.createElement(CaretDownOutlined, {
            className: joinClasses(`${prefixCls}-column-sorter-down`, {
              active: sortOrder === DESCEND,
            }),
          });
        sorter = viewOps.createElement(
          "span",
          {
            className: joinClasses(`${prefixCls}-column-sorter`, {
              [`${prefixCls}-column-sorter-full`]: !!(upNode && downNode),
            }),
          },
          viewOps.createElement(
            "span",
            {
              className: `${prefixCls}-column-sorter-inner`,
              "aria-hidden": "true",
            },
            upNode,
            downNode,
          ),
        );
      }
      const { cancelSort, triggerAsc, triggerDesc } = tableLocale || {};
      let sortTip = cancelSort;
      if (nextSortOrder === DESCEND) {
        sortTip = triggerDesc;
      } else if (nextSortOrder === ASCEND) {
        sortTip = triggerAsc;
      }
      const tooltipProps = isPlainObject(showSorterTooltip)
        ? {
            title: sortTip,
            ...showSorterTooltip,
          }
        : {
            title: sortTip,
          };
      newColumn = {
        ...newColumn,
        className: joinClasses(newColumn.className, {
          [`${prefixCls}-column-sort`]: sortOrder,
        }),
        title: (renderProps) => {
          const columnSortersClass = `${prefixCls}-column-sorters`;
          const renderColumnTitleWrapper = viewOps.createElement(
            "span",
            {
              className: `${prefixCls}-column-title`,
            },
            renderColumnTitle(column.title, renderProps),
          );
          const renderSortTitle = viewOps.createElement(
            "div",
            {
              className: columnSortersClass,
            },
            renderColumnTitleWrapper,
            sorter,
          );
          if (showSorterTooltip) {
            if (
              typeof showSorterTooltip !== "boolean" &&
              showSorterTooltip?.target === "sorter-icon"
            ) {
              return viewOps.createElement(
                "div",
                {
                  className: joinClasses(
                    columnSortersClass,
                    `${columnSortersClass}-tooltip-target-sorter`,
                  ),
                },
                renderColumnTitleWrapper,
                viewOps.createElement(
                  Tooltip,
                  {
                    ...tooltipProps,
                  },
                  sorter,
                ),
              );
            }
            return viewOps.createElement(
              Tooltip,
              {
                ...tooltipProps,
              },
              renderSortTitle,
            );
          }
          return renderSortTitle;
        },
        onHeaderCell: (col) => {
          const cell = column.onHeaderCell?.(col) || {};
          const originOnClick = cell.onClick;
          const originOKeyDown = cell.onKeyDown;
          cell.onClick = (event) => {
            triggerSorter({
              column,
              key: columnKey,
              sortOrder: nextSortOrder,
              multiplePriority: getMultiplePriority(column),
            });
            originOnClick?.(event);
          };
          cell.onKeyDown = (event) => {
            if (event.keyCode === KeyCode.ENTER) {
              triggerSorter({
                column,
                key: columnKey,
                sortOrder: nextSortOrder,
                multiplePriority: getMultiplePriority(column),
              });
            }
            originOKeyDown?.(event);
          };
          const renderTitle = safeColumnTitle(column.title, {});
          const displayTitle = renderTitle?.toString();
          // Inform the screen-reader so it can tell the visually impaired user which column is sorted
          if (sortOrder) {
            cell["aria-sort"] = sortOrder === "ascend" ? "ascending" : "descending";
          }
          // Inform the screen-reader so it can tell the visually impaired user that this column can be sorted
          cell["aria-description"] = a11yLocale?.sortable;
          cell["aria-label"] = displayTitle || "";
          cell.className = joinClasses(cell.className, `${prefixCls}-column-has-sorters`);
          cell.tabIndex = 0;
          if (column.ellipsis) {
            cell.title = (renderTitle ?? "").toString();
          }
          return cell;
        },
      };
    }
    if ("children" in newColumn) {
      newColumn = {
        ...newColumn,
        children: injectSorter(
          prefixCls,
          newColumn.children,
          sorterStates,
          triggerSorter,
          defaultSortDirections,
          tableLocale,
          tableShowSorterTooltip,
          columnPos,
          a11yLocale,
        ),
      };
    }
    return newColumn;
  });
  return finalColumns;
};
const stateToInfo = (sorterState) => {
  const { column, sortOrder } = sorterState;
  return {
    column,
    order: sortOrder,
    field: column.dataIndex,
    columnKey: column.key,
  };
};
const generateSorterInfo = (sorterStates) => {
  const activeSorters = sorterStates.reduce((list, sorterState) => {
    if (sorterState.sortOrder) {
      list.push(stateToInfo(sorterState));
    }
    return list;
  }, []);
  // =========== Legacy compatible support ===========
  // https://github.com/ant-design/ant-design/pull/19226
  if (activeSorters.length === 0 && sorterStates.length) {
    const lastIndex = sorterStates.length - 1;
    return {
      ...stateToInfo(sorterStates[lastIndex]),
      column: undefined,
      order: undefined,
      field: undefined,
      columnKey: undefined,
    };
  }
  if (activeSorters.length <= 1) {
    return activeSorters[0] || {};
  }
  return activeSorters;
};
const getSortData = (data, sortStates, childrenColumnName) => {
  const innerSorterStates = sortStates
    .slice()
    .sort((a, b) => b.multiplePriority - a.multiplePriority);
  const cloneData = data.slice();
  const runningSorters = innerSorterStates.filter(
    ({ column: { sorter }, sortOrder }) => getSortFunction(sorter) && sortOrder,
  );
  // Skip if no sorter needed
  if (!runningSorters.length) {
    return cloneData;
  }
  return cloneData
    .sort((record1, record2) => {
      for (let i = 0; i < runningSorters.length; i += 1) {
        const sorterState = runningSorters[i];
        const {
          column: { sorter },
          sortOrder,
        } = sorterState;
        const compareFn = getSortFunction(sorter);
        if (compareFn && sortOrder) {
          const compareResult = compareFn(record1, record2, sortOrder);
          if (compareResult !== 0) {
            return sortOrder === ASCEND ? compareResult : -compareResult;
          }
        }
      }
      return 0;
    })
    .map((record) => {
      const subRecords = record[childrenColumnName];
      if (subRecords) {
        return {
          ...record,
          [childrenColumnName]: getSortData(subRecords, sortStates, childrenColumnName),
        };
      }
      return record;
    });
};

export { nextSortDirection };

function flattenKeys(filters) {
  let keys = [];
  (filters || []).forEach(({ value, children }) => {
    keys.push(value);
    if (children) {
      keys = [].concat(Array.from(keys), Array.from(flattenKeys(children)));
    }
  });
  return keys;
}
function hasSubMenu(filters) {
  return filters.some(({ children }) => children);
}
const searchValueMatched = (normalizedSearchValue, text) => {
  if (typeof text === "string" || isNumber(text)) {
    return text.toString().toLowerCase().includes(normalizedSearchValue);
  }
  return false;
};
const renderFilterItems = (options) => {
  const {
    filters,
    prefixCls,
    filteredKeys,
    filterMultiple,
    searchValue,
    normalizedSearchValue,
    filterSearch,
  } = options;
  return filters.map((filter, index) => {
    const key = String(filter.value);
    if (filter.children) {
      return {
        key: key || index,
        label: filter.text,
        popupClassName: `${prefixCls}-dropdown-submenu`,
        children: renderFilterItems({
          filters: filter.children,
          prefixCls,
          filteredKeys,
          filterMultiple,
          searchValue,
          normalizedSearchValue,
          filterSearch,
        }),
      };
    }
    const Component = filterMultiple ? Checkbox : Radio;
    const item = {
      key: filter.value !== undefined ? key : index,
      label: viewOps.createElement(
        viewOps.Fragment,
        null,
        viewOps.createElement(Component, {
          checked: filteredKeys.includes(key),
        }),
        viewOps.createElement("span", null, filter.text),
      ),
    };
    if (normalizedSearchValue) {
      if (isFunction(filterSearch)) {
        return filterSearch(searchValue, filter) ? item : null;
      }
      return searchValueMatched(normalizedSearchValue, filter.text) ? item : null;
    }
    return item;
  });
};
function wrapStringListType(keys) {
  return keys || [];
}
const collectFilterStates = (columns, init, pos) => {
  let filterStates = [];
  (columns || []).forEach((column, index) => {
    const columnPos = getColumnPos(index, pos);
    const filterDropdownIsDefined = column.filterDropdown !== undefined;
    if (column.filters || filterDropdownIsDefined || "onFilter" in column) {
      if ("filteredValue" in column) {
        // Controlled
        let filteredValues = column.filteredValue;
        if (!filterDropdownIsDefined) {
          filteredValues = filteredValues?.map(String) ?? filteredValues;
        }
        filterStates.push({
          column,
          key: getColumnKey(column, columnPos),
          filteredKeys: filteredValues,
          forceFiltered: column.filtered,
        });
      } else {
        // Uncontrolled
        filterStates.push({
          column,
          key: getColumnKey(column, columnPos),
          filteredKeys:
            init && column.defaultFilteredValue ? column.defaultFilteredValue : undefined,
          forceFiltered: column.filtered,
        });
      }
    }
    if ("children" in column) {
      filterStates = [].concat(
        Array.from(filterStates),
        Array.from(collectFilterStates(column.children, init, columnPos)),
      );
    }
  });
  return filterStates;
};
function injectFilter(
  prefixCls,
  dropdownPrefixCls,
  columns,
  filterStates,
  locale,
  triggerFilter,
  getPopupContainer,
  pos,
  rootClassName,
) {
  return columns.map((column, index) => {
    const columnPos = getColumnPos(index, pos);
    const { filterOnClose = true, filterMultiple = true, filterMode, filterSearch } = column;
    let newColumn = column;
    if (newColumn.filters || newColumn.filterDropdown) {
      const columnKey = getColumnKey(newColumn, columnPos);
      const filterState = filterStates.find(({ key }) => columnKey === key);
      newColumn = {
        ...newColumn,
        title: (renderProps) =>
          viewOps.createElement(
            FilterDropdown,
            {
              tablePrefixCls: prefixCls,
              prefixCls: `${prefixCls}-filter`,
              dropdownPrefixCls: dropdownPrefixCls,
              column: newColumn,
              columnKey: columnKey,
              filterState: filterState,
              filterOnClose: filterOnClose,
              filterMultiple: filterMultiple,
              filterMode: filterMode,
              filterSearch: filterSearch,
              triggerFilter: triggerFilter,
              locale: locale,
              getPopupContainer: getPopupContainer,
              rootClassName: rootClassName,
            },
            renderColumnTitle(column.title, renderProps),
          ),
      };
    }
    if ("children" in newColumn) {
      newColumn = {
        ...newColumn,
        children: injectFilter(
          prefixCls,
          dropdownPrefixCls,
          newColumn.children,
          filterStates,
          locale,
          triggerFilter,
          getPopupContainer,
          columnPos,
          rootClassName,
        ),
      };
    }
    return newColumn;
  });
}
const generateFilterInfo = (filterStates) => {
  const currentFilters = {};
  filterStates.forEach(({ key, filteredKeys, column }) => {
    const keyAsString = key;
    const { filters, filterDropdown } = column;
    if (filterDropdown) {
      currentFilters[keyAsString] = filteredKeys || null;
    } else if (Array.isArray(filteredKeys)) {
      const keys = flattenKeys(filters);
      currentFilters[keyAsString] = keys.filter((originKey) =>
        filteredKeys.includes(String(originKey)),
      );
    } else {
      currentFilters[keyAsString] = null;
    }
  });
  return currentFilters;
};
const getFilterData = (data, filterStates, childrenColumnName) => {
  let childrenFiltered = false;
  const filterDatas = filterStates.reduce((currentData, filterState) => {
    const {
      column: { onFilter, filters },
      filteredKeys,
    } = filterState;
    if (onFilter && filteredKeys?.length) {
      // Preprocess the keys corresponding to the filter tree,
      // use Map to improve lookup performance to O(1).
      const flatKeys = flattenKeys(filters);
      const keyMap = new Map();
      flatKeys.forEach((k) => {
        const strKey = String(k);
        if (!keyMap.has(strKey)) {
          keyMap.set(strKey, k);
        }
      });
      const realKeys = filteredKeys.map((key) => {
        const strKey = String(key);
        return keyMap.get(strKey) ?? key;
      });
      const internalFilter = (subset) =>
        subset.reduce((acc, record) => {
          const clonedRecord = {
            ...record,
          };
          if (!childrenFiltered && clonedRecord[childrenColumnName]) {
            clonedRecord[childrenColumnName] = getFilterData(
              clonedRecord[childrenColumnName],
              filterStates,
              childrenColumnName,
            );
          }
          if (realKeys.some((realKey) => onFilter(realKey, clonedRecord))) {
            acc.push(clonedRecord);
          }
          return acc;
        }, []);
      const filteredData = internalFilter(currentData);
      // Descendants already passed all filters during the first active filter.
      childrenFiltered = true;
      return filteredData;
    }
    return currentData;
  }, data);
  return filterDatas;
};
const getMergedColumns = (rawMergedColumns) =>
  rawMergedColumns.flatMap((column) => {
    if ("children" in column) {
      return [column].concat(Array.from(getMergedColumns(column.children || [])));
    }
    return [column];
  });
const DEFAULT_PAGE_SIZE = 10;
function getPaginationParam(mergedPagination, pagination) {
  const param = {
    current: mergedPagination.current,
    pageSize: mergedPagination.pageSize,
  };
  const paginationObj = isPlainObject(pagination) ? pagination : {};
  Object.keys(paginationObj).forEach((pageProp) => {
    const value = mergedPagination[pageProp];
    if (!isFunction(value)) {
      param[pageProp] = value;
    }
  });
  return param;
}
const SELECTION_COLUMN = {};
const SELECTION_ALL = "SELECT_ALL";
const SELECTION_INVERT = "SELECT_INVERT";
const SELECTION_NONE = "SELECT_NONE";
const EMPTY_LIST = [];
const flattenData = (childrenColumnName, data, list = []) => {
  (data || []).forEach((record) => {
    list.push(record);
    if (isPlainObject(record) && childrenColumnName in record) {
      flattenData(childrenColumnName, record[childrenColumnName], list);
    }
  });
  return list;
};
function arrAdd(list, value) {
  const clone = (list || []).slice();
  if (clone.indexOf(value) === -1) {
    clone.push(value);
  }
  return clone;
}
function arrDel(list, value) {
  if (!list) return [];
  const clone = list.slice();
  const index = clone.indexOf(value);
  if (index >= 0) {
    clone.splice(index, 1);
  }
  return clone;
}
function filterHiddenColumns(columns) {
  return columns
    .filter((column) => column && typeof column === "object" && !column.hidden)
    .map((column) => {
      const subColumns = column.children;
      if (subColumns && subColumns.length > 0) {
        return {
          ...column,
          children: filterHiddenColumns(subColumns),
        };
      }
      return column;
    });
}
function flatColumns(columns, parentKey = "key") {
  return columns
    .filter((column) => column && typeof column === "object")
    .flatMap((column, index) => {
      const { fixed } = column;
      const parsedFixed =
        fixed === true || fixed === "left" ? "start" : fixed === "right" ? "end" : fixed;
      const mergedKey = `${parentKey}-${index}`;
      const subColumns = column.children;
      if (subColumns && subColumns.length > 0) {
        return flatColumns(subColumns, mergedKey).map((child) => ({
          ...child,
          fixed: child.fixed ?? parsedFixed,
        }));
      }
      return [{ key: mergedKey, ...column, fixed: parsedFixed }];
    });
}
function parseHeaderRows(rootColumns, classNames, styles) {
  const rows = [];
  function fillRowCells(columns, colIndex, rowIndex = 0) {
    // Init rows
    rows[rowIndex] = rows[rowIndex] || [];
    let currentColIndex = colIndex;
    const colSpans = columns.filter(Boolean).map((column) => {
      const cell = {
        key: column.key,
        className: joinClasses(column.className, classNames.cell) || "",
        style: styles.cell,
        children: column.title,
        column,
        colStart: currentColIndex,
      };
      let colSpan = 1;
      const subColumns = column.children;
      if (subColumns && subColumns.length > 0) {
        colSpan = fillRowCells(subColumns, currentColIndex, rowIndex + 1).reduce(
          (total, count) => total + count,
          0,
        );
        cell.hasSubColumns = true;
      }
      if ("colSpan" in column) {
        ({ colSpan } = column);
      }
      if ("rowSpan" in column) {
        cell.rowSpan = column.rowSpan;
      }
      cell.colSpan = colSpan;
      cell.colEnd = cell.colStart + colSpan - 1;
      rows[rowIndex].push(cell);
      currentColIndex += colSpan;
      return colSpan;
    });
    return colSpans;
  }
  // Generate `rows` cell data
  fillRowCells(rootColumns, 0);
  // Handle `rowSpan`
  const rowCount = rows.length;
  for (let rowIndex = 0; rowIndex < rowCount; rowIndex += 1) {
    rows[rowIndex].forEach((cell) => {
      if (!("rowSpan" in cell) && !cell.hasSubColumns) {
        cell.rowSpan = rowCount - rowIndex;
      }
    });
  }
  return rows;
}
function getColumnsKey(columns) {
  const columnKeys = [];
  const keys = {};
  columns.forEach((column) => {
    const { key, dataIndex } = column || {};
    let mergedKey = key || toArray(dataIndex).join("-") || INTERNAL_KEY_PREFIX;
    while (keys[mergedKey]) {
      mergedKey = `${mergedKey}_next`;
    }
    keys[mergedKey] = true;
    columnKeys.push(mergedKey);
  });
  return columnKeys;
}
function validNumberValue(value) {
  return typeof value === "number" && !Number.isNaN(value);
}
const INTERNAL_KEY_PREFIX = "RC_TABLE_KEY";
function toArray(arr) {
  if (arr === undefined || arr === null) {
    return [];
  }
  return Array.isArray(arr) ? arr : [arr];
}
function getExpandableProps(props) {
  const { expandable, ...legacyExpandableConfig } = props;
  let config;
  if ("expandable" in props) {
    config = {
      ...legacyExpandableConfig,
      ...expandable,
    };
  } else {
    config = legacyExpandableConfig;
  }
  if (config.showExpandColumn === false) {
    config.expandIconColumnIndex = -1;
  }
  return config;
}
function findAllChildrenKeys(data, getRowKey, childrenColumnName) {
  const keys = [];
  function dig(list) {
    (list || []).forEach((item, index) => {
      keys.push(getRowKey(item, index));
      dig(item[childrenColumnName]);
    });
  }
  dig(data);
  return keys;
}
const InternalExpandIcon = (props) => {
  const { prefixCls, type, expanded, expandable, onClick, locale } = props;
  const iconPrefix = `${prefixCls}-row-expand-icon`;
  if (type === "all" && !expandable) {
    return viewOps.createElement("span", {
      className: joinClasses(iconPrefix, `${iconPrefix}-spaced`),
    });
  }
  const ariaLabel =
    type === "all"
      ? expanded
        ? locale.collapseAll
        : locale.expandAll
      : expanded
        ? locale.collapse
        : locale.expand;
  return viewOps.createElement("button", {
    type: "button",
    onClick: onClick,
    className: joinClasses(iconPrefix, {
      [`${iconPrefix}-spaced`]: !expandable,
      [`${iconPrefix}-expanded`]: expandable && expanded,
      [`${iconPrefix}-collapsed`]: expandable && !expanded,
    }),
    "aria-label": ariaLabel,
    "aria-expanded": expanded,
  });
};
function useExpandIcon(locale, ExpandIcon, ...legacyRenderExpandIcon) {
  const MergedExpandIcon = useEvent((props) => {
    if (ExpandIcon) {
      return viewOps.createElement(ExpandIcon, {
        ...props,
      });
    }
    for (const renderExpandIcon of legacyRenderExpandIcon) {
      if (renderExpandIcon) {
        if (props.type === "row") {
          const { prefixCls, record, expanded, expandable, onClick } = props;
          return renderExpandIcon({
            prefixCls,
            record,
            expanded,
            expandable,
            onExpand: (_record, event) => onClick(event),
          });
        }
        return viewOps.createElement(InternalExpandIcon, {
          ...props,
          locale: locale,
        });
      }
    }
    return viewOps.createElement(InternalExpandIcon, {
      ...props,
      locale: locale,
    });
  });
  return MergedExpandIcon;
}
function DefaultExpandIcon({ prefixCls, type, onClick, expanded, expandable }) {
  const expandClassName = `${prefixCls}-row-expand-icon`;
  if (!expandable) {
    return viewOps.createElement("span", {
      className: joinClasses(expandClassName, `${prefixCls}-row-spaced`),
    });
  }
  const className = joinClasses(expandClassName, {
    [`${prefixCls}-row-expanded`]: expanded,
    [`${prefixCls}-row-collapsed`]: !expanded,
  });
  if (type === "all") {
    return viewOps.createElement("button", {
      type: "button",
      "aria-expanded": expanded,
      "aria-label": expanded ? "Collapse all rows" : "Expand all rows",
      className: className,
      onClick: onClick,
    });
  }
  return viewOps.createElement("span", {
    className: className,
    onClick: onClick,
  });
}
function renderExpandIcon({ prefixCls, record, onExpand, expanded, expandable }) {
  const onClick = (event) => {
    onExpand(record, event);
    event.stopPropagation();
  };
  return viewOps.createElement(DefaultExpandIcon, {
    type: "row",
    prefixCls: prefixCls,
    record: record,
    expanded: expanded,
    expandable: !!expandable,
    onClick: onClick,
  });
}
function renderSourceExpandIcon(ExpandIcon, props) {
  const { prefixCls, record, onExpand, expanded, expandable } = props;
  const onClick = (event) => {
    onExpand(record, event);
    event.stopPropagation();
  };
  return viewOps.createElement(ExpandIcon, {
    type: "row",
    prefixCls: prefixCls,
    record: record,
    expanded: expanded,
    expandable: !!expandable,
    onClick: onClick,
  });
}
function renderRowExpandIcon(Icon, props) {
  const row = renderSourceExpandIcon(Icon, props),
    icon = row.type(row.props);
  return icon.type(icon.props);
}
const _extends = Object.assign;
function isFixedStart(column) {
  return column.fixed === "start";
}
function isFixedEnd(column) {
  return column.fixed === "end";
}
function getCellFixedInfo(colStart, colEnd, columns, stickyOffsets) {
  const startColumn = columns[colStart] || {};
  const endColumn = columns[colEnd] || {};
  let fixStart = null;
  let fixEnd = null;
  if (isFixedStart(startColumn) && isFixedStart(endColumn)) {
    fixStart = stickyOffsets.start[colStart];
  } else if (isFixedEnd(endColumn) && isFixedEnd(startColumn)) {
    fixEnd = stickyOffsets.end[colEnd];
  }
  // check if need to add shadow
  let fixedStartShadow = false;
  let fixedEndShadow = false;
  // Calc `zIndex`.
  // first fixed start (start -> end) column `zIndex` should be greater than next column.
  // first fixed end (end -> start) column `zIndex` should be greater than next column.
  let zIndex = 0;
  let zIndexReverse = 0;
  if (fixStart !== null) {
    fixedStartShadow = !columns[colEnd + 1] || !isFixedStart(columns[colEnd + 1]);
    zIndex = columns.length * 2 - colStart; // Fix start always overlay fix end
    zIndexReverse = columns.length + colStart;
  }
  if (fixEnd !== null) {
    fixedEndShadow = !columns[colStart - 1] || !isFixedEnd(columns[colStart - 1]);
    zIndex = colEnd;
    zIndexReverse = columns.length - colEnd; // Fix end always overlay fix start
  }
  // Check if scrollLeft will show the shadow
  let offsetFixedStartShadow = 0;
  let offsetFixedEndShadow = 0;
  if (fixedStartShadow) {
    for (let i = 0; i < colStart; i += 1) {
      if (!isFixedStart(columns[i])) {
        offsetFixedStartShadow += stickyOffsets.widths[i] || 0;
      }
    }
  }
  if (fixedEndShadow) {
    for (let i = columns.length - 1; i > colEnd; i -= 1) {
      if (!isFixedEnd(columns[i])) {
        offsetFixedEndShadow += stickyOffsets.widths[i] || 0;
      }
    }
  }
  return {
    fixStart,
    fixEnd,
    fixedStartShadow,
    fixedEndShadow,
    offsetFixedStartShadow,
    offsetFixedEndShadow,
    isSticky: stickyOffsets.isSticky,
    zIndex,
    zIndexReverse,
  };
}
const useMemo = (fn) => fn();
/**
 * Get sticky column offset width
 */
function useStickyOffsets(colWidths, flattenColumns) {
  const stickyOffsets = useMemo(() => {
    const columnCount = flattenColumns.length;
    const getOffsets = (startIndex, endIndex, offset) => {
      const offsets = [];
      let total = 0;
      for (let i = startIndex; i !== endIndex; i += offset) {
        offsets.push(total);
        if (flattenColumns[i].fixed) {
          total += colWidths[i] || 0;
        }
      }
      return offsets;
    };
    const startOffsets = getOffsets(0, columnCount, 1);
    const endOffsets = getOffsets(columnCount - 1, -1, -1).reverse();
    return {
      start: startOffsets,
      end: endOffsets,
      widths: colWidths,
    };
  }, [colWidths, flattenColumns]);
  return stickyOffsets;
}
// All rows in one render share immutable leaf columns and the same column keys.
const sourceColumnKeys = getColumnsKey,
  columnKeysByLeaves = new WeakMap();
function sourceRowInfo(context, ...args) {
  const TableContext = false,
    useContext = () => context;
  const getColumnsKey = (columns) => {
    let keys = columnKeysByLeaves.get(columns);
    if (!keys) {
      keys = sourceColumnKeys(columns);
      columnKeysByLeaves.set(columns, keys);
    }
    return keys;
  };
  function useRowInfo(record, rowKey, recordIndex, indent) {
    const context = useContext(TableContext, [
      "prefixCls",
      "fixedInfoList",
      "flattenColumns",
      "expandableType",
      "expandRowByClick",
      "onTriggerExpand",
      "rowClassName",
      "expandedRowClassName",
      "indentSize",
      "expandIcon",
      "expandedRowRender",
      "forceRender",
      "expandIconColumnIndex",
      "expandedKeys",
      "childrenColumnName",
      "rowExpandable",
      "onRow",
    ]);
    const {
      flattenColumns,
      expandableType,
      expandedKeys,
      childrenColumnName,
      onTriggerExpand,
      rowExpandable,
      onRow,
      expandRowByClick,
      rowClassName,
    } = context;
    // ======================= Expandable =======================
    // Only when row is not expandable and `children` exist in record
    const nestExpandable = expandableType === "nest";
    const rowSupportExpand = expandableType === "row" && (!rowExpandable || rowExpandable(record));
    const mergedExpandable = rowSupportExpand || nestExpandable;
    const expanded = expandedKeys?.has(rowKey);
    const hasNestChildren = childrenColumnName && record?.[childrenColumnName];
    const onInternalTriggerExpand = useEvent(onTriggerExpand);
    // ========================= onRow ==========================
    const rowProps = onRow?.(record, recordIndex);
    const onRowClick = rowProps?.onClick;
    const onClick = (event, ...args) => {
      if (expandRowByClick && mergedExpandable) {
        onTriggerExpand(record, event);
      }
      onRowClick?.(event, ...args);
    };
    // ====================== RowClassName ======================
    let computeRowClassName;
    if (typeof rowClassName === "string") {
      computeRowClassName = rowClassName;
    } else if (typeof rowClassName === "function") {
      computeRowClassName = rowClassName(record, recordIndex, indent);
    }
    // ========================= Column =========================
    const columnsKey = getColumnsKey(flattenColumns);
    return {
      ...context,
      columnsKey,
      nestExpandable,
      expanded,
      hasNestChildren,
      record,
      onTriggerExpand: onInternalTriggerExpand,
      rowSupportExpand,
      expandable: mergedExpandable,
      rowProps: {
        ...rowProps,
        className: joinClasses(computeRowClassName, rowProps?.className),
        onClick,
      },
    };
  }
  return useRowInfo(...args);
}
// ==================================================================================
// ==                                 getCellProps                                 ==
// ==================================================================================
function getCellProps(
  rowInfo,
  column,
  colIndex,
  indent,
  index,
  rowKeys = [],
  expandedRowOffset = 0,
) {
  const {
    record,
    prefixCls,
    columnsKey,
    fixedInfoList,
    expandIconColumnIndex,
    nestExpandable,
    indentSize,
    expandIcon,
    expanded,
    hasNestChildren,
    onTriggerExpand,
    expandable,
    expandedKeys,
  } = rowInfo;
  const key = columnsKey[colIndex];
  const fixedInfo = fixedInfoList[colIndex];
  // ============= Used for nest expandable =============
  let appendCellNode;
  if (colIndex === (expandIconColumnIndex || 0) && nestExpandable) {
    appendCellNode = viewOps.createElement(
      viewOps.Fragment,
      null,
      viewOps.createElement("span", {
        style: {
          paddingLeft: `${indentSize * indent}px`,
        },
        className: `${prefixCls}-row-indent indent-level-${indent}`,
      }),
      expandIcon({
        prefixCls,
        expanded,
        expandable: hasNestChildren,
        record,
        onExpand: onTriggerExpand,
      }),
    );
  }
  const additionalCellProps = {
    ...column.onCell?.(record, index),
  };
  let originRowSpan;
  // Expandable row has offset
  if (expandedRowOffset) {
    const { rowSpan = 1 } = additionalCellProps;
    // For expandable row with rowSpan,
    // We should increase the rowSpan if the row is expanded
    if (expandable && rowSpan && colIndex < expandedRowOffset) {
      originRowSpan = rowSpan;
      let currentRowSpan = rowSpan;
      for (let i = index; i < index + rowSpan; i += 1) {
        const rowKey = rowKeys[i];
        if (expandedKeys.has(rowKey)) {
          currentRowSpan += 1;
        }
      }
      additionalCellProps.rowSpan = currentRowSpan;
    }
  }
  return {
    key,
    fixedInfo,
    appendCellNode,
    additionalCellProps: additionalCellProps,
    originRowSpan,
  };
}
function sourceExpandedMounted(lifecycle, expanded, rowSupportExpand, forceRender) {
  const _viewOps = lifecycle.viewOps;
  const expandedRef = lifecycle.ref("BodyRow:3721", false);
  expandedRef.current ||= expanded;
  return !!(rowSupportExpand && (forceRender || expandedRef.current || expanded));
}
function classList(value) {
  return joinClasses(value).split(" ").filter(Boolean);
}
export function cellValue(record, dataIndex) {
  const path =
    dataIndex === null || dataIndex === undefined || dataIndex === ""
      ? []
      : Array.isArray(dataIndex)
        ? dataIndex
        : [dataIndex];
  return getValue(record, path);
}
export function cellText(childNode) {
  let mergedChildNode = childNode; // Not crash if final `childNode` is not validate ReactNode
  if (
    typeof mergedChildNode === "object" &&
    !Array.isArray(mergedChildNode) &&
    !viewOps.isValidElement(mergedChildNode)
  ) {
    mergedChildNode = null;
  }
  function text(value) {
    if (value === null || value === undefined || typeof value === "boolean") return "";
    if (typeof value === "string" || typeof value === "number") return String(value);
    if (Array.isArray(value)) return value.map(text).join("");
    throw Error("table: object inside cell array requires a Render source");
  }
  return text(mergedChildNode);
}
const Input = "__filter_input",
  Menu = "__filter_menu",
  Tree = "__filter_tree",
  Button = "__filter_button",
  Empty = Object.assign(() => {}, { PRESENTED_IMAGE_SIMPLE: "__empty_simple" }),
  OverrideProvider = "__filter_override",
  FilterFilled = "__filter_filled",
  SearchOutlined = "__filter_search_icon";
const FilterSearch = (props) => {
  const { value, filterSearch, tablePrefixCls, locale, onChange } = props;
  if (!filterSearch) {
    return null;
  }
  return viewOps.createElement(
    "div",
    {
      className: `${tablePrefixCls}-filter-dropdown-search`,
    },
    viewOps.createElement(Input, {
      prefix: viewOps.createElement(SearchOutlined, null),
      placeholder: locale.filterSearchPlaceholder,
      onChange: onChange,
      value: value,
      // for skip min-width of input
      htmlSize: 1,
      className: `${tablePrefixCls}-filter-dropdown-search-input`,
    }),
  );
};
const onKeyDown = (event) => {
  const { keyCode } = event;
  if (keyCode === KeyCode.ENTER) {
    event.stopPropagation();
  }
};
const FilterDropdownMenuWrapper = (props, ref) =>
  viewOps.createElement(
    "div",
    {
      className: props.className,
      onClick: (e) => e.stopPropagation(),
      onKeyDown: onKeyDown,
      ref: ref,
      role: "presentation",
    },
    props.children,
  );
function mountSources(lifecycle, __config = {}) {
  const viewOps = lifecycle.viewOps,
    { useMemo, useCallback } = viewOps,
    ConfigContext = __config;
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
  const useForceUpdate = () => {
    return lifecycle.reducer("useForceUpdate:73", (ori) => ori + 1, 0);
  };
  const useSyncState = (initialValue) => {
    const ref = lifecycle.ref("useSyncState:142", initialValue);
    const [, forceUpdate] = lifecycle.scope("useSyncState:196", () => useForceUpdate());
    return [
      () => ref.current,
      (newValue) => {
        ref.current = newValue;
        forceUpdate();
      },
    ];
  };
  const useMultipleSelect = (getKey) => {
    const [prevSelectedIndex, setPrevSelectedIndex] = lifecycle.value(
      "useMultipleSelect:270",
      null,
    );
    const multipleSelect = useEvent((currentSelectedIndex, data, selectedKeys) => {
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
    });
    return [multipleSelect, setPrevSelectedIndex];
  };
  const useFilterSorter = (props) => {
    const {
      prefixCls,
      mergedColumns,
      baseColumns,
      sortDirections,
      tableLocale,
      showSorterTooltip,
      onSorterChange,
      globalLocale,
    } = props;
    // Use base (pre-responsive) columns to seed sort states so that
    // `defaultSortOrder` on a `responsive` column is honored even when the
    // column is not visible at the current breakpoint.
    // See: https://github.com/ant-design/ant-design/issues/32847
    const collectColumns = baseColumns ?? mergedColumns;
    const [sortStates, setSortStates] = lifecycle.value("useFilterSorter:10508", () =>
      collectSortStates(collectColumns, true),
    );
    const getColumnMap = (columns, pos, columnMap = new Map()) => {
      columns.forEach((item, index) => {
        const columnPos = getColumnPos(index, pos);
        if (item.sorter) {
          const key = getColumnKey(item, columnPos);
          if (!columnMap.has(key)) {
            columnMap.set(key, item);
          }
        }
        if (item.children) {
          getColumnMap(item.children, columnPos, columnMap);
        }
      });
      return columnMap;
    };
    const mergedSorterStates = viewOps.useMemo(() => {
      let validate = true;
      // Collect controlled `sortOrder` from the full (pre-responsive) column
      // set so that a controlled `sortOrder` on a hidden responsive column
      // still applies to the sorted data.
      let collectedStates = collectSortStates(collectColumns, false);
      // Refresh uncontrolled states before applying the same single/multiple-sort rules.
      if (!collectedStates.length) {
        const columnMap = getColumnMap(collectColumns);
        collectedStates = sortStates.flatMap((state) => {
          const column = columnMap.get(state.key);
          return column?.sorter
            ? [
                {
                  ...state,
                  column,
                  multiplePriority: getMultiplePriority(column),
                },
              ]
            : [];
        });
      }
      const validateStates = [];
      function patchStates(state) {
        if (validate) {
          validateStates.push(state);
        } else {
          validateStates.push({
            ...state,
            sortOrder: null,
          });
        }
      }
      let multipleMode = null;
      collectedStates.forEach((state) => {
        if (!state.sortOrder) {
          patchStates(state);
          return;
        }
        if (multipleMode === null) {
          patchStates(state);
          if (state.sortOrder) {
            if (state.multiplePriority === false) {
              validate = false;
            } else {
              multipleMode = true;
            }
          }
        } else if (multipleMode && state.multiplePriority !== false) {
          patchStates(state);
        } else {
          validate = false;
          patchStates(state);
        }
      });
      return validateStates;
    }, [collectColumns, sortStates]);
    // Get render columns title required props
    const columnTitleSorterProps = viewOps.useMemo(() => {
      const sortColumns = mergedSorterStates.map(({ column, sortOrder }) => ({
        column,
        order: sortOrder,
      }));
      return {
        sortColumns,
        // Legacy
        sortColumn: sortColumns[0]?.column,
        sortOrder: sortColumns[0]?.order,
      };
    }, [mergedSorterStates]);
    const triggerSorter = (sortState) => {
      let newSorterStates;
      const activeSorterState = mergedSorterStates.find(({ sortOrder }) => sortOrder);
      if (
        sortState.multiplePriority === false ||
        !activeSorterState ||
        activeSorterState.multiplePriority === false
      ) {
        newSorterStates = [sortState];
      } else {
        newSorterStates = [].concat(
          Array.from(mergedSorterStates.filter(({ key }) => key !== sortState.key)),
          [sortState],
        );
      }
      setSortStates(newSorterStates);
      onSorterChange(generateSorterInfo(newSorterStates), newSorterStates);
    };
    const transformColumns = (innerColumns) =>
      injectSorter(
        prefixCls,
        innerColumns,
        mergedSorterStates,
        triggerSorter,
        sortDirections,
        tableLocale,
        showSorterTooltip,
        undefined,
        globalLocale,
      );
    const getSorters = () => generateSorterInfo(mergedSorterStates);
    return [transformColumns, mergedSorterStates, columnTitleSorterProps, getSorters];
  };
  const useFilter = (props) => {
    const {
      prefixCls,
      dropdownPrefixCls,
      mergedColumns: rawMergedColumns,
      baseColumns,
      onFilterChange,
      getPopupContainer,
      locale: tableLocale,
      rootClassName,
    } = props;
    const _warning = devUseWarning("Table");
    const mergedColumns = viewOps.useMemo(
      () => getMergedColumns(baseColumns ?? rawMergedColumns ?? []),
      [baseColumns, rawMergedColumns],
    );
    const [filterStates, setFilterStates] = lifecycle.value("useFilter:6061", () =>
      collectFilterStates(mergedColumns, true),
    );
    const mergedFilterStates = viewOps.useMemo(() => {
      const collectedStates = collectFilterStates(mergedColumns, false);
      if (collectedStates.length === 0) {
        return collectedStates;
      }
      let filteredKeysIsAllNotControlled = true;
      let _filteredKeysIsAllControlled = true;
      collectedStates.forEach(({ filteredKeys }) => {
        if (filteredKeys !== undefined) {
          filteredKeysIsAllNotControlled = false;
        } else {
          _filteredKeysIsAllControlled = false;
        }
      });
      // Return if not controlled
      if (filteredKeysIsAllNotControlled) {
        // Filter column may have been removed
        const keyList = (mergedColumns || []).map((column, index) =>
          getColumnKey(column, getColumnPos(index)),
        );
        return filterStates.reduce((list, item) => {
          const keyIndex = keyList.indexOf(item.key);
          if (keyIndex !== -1) {
            const col = mergedColumns[keyIndex];
            list.push({
              ...item,
              column: {
                ...item.column,
                ...col,
              },
              forceFiltered: col.filtered,
            });
          }
          return list;
        }, []);
      }
      void 0;
      return collectedStates;
    }, [mergedColumns, filterStates]);
    const filters = viewOps.useMemo(
      () => generateFilterInfo(mergedFilterStates),
      [mergedFilterStates],
    );
    const triggerFilter = (filterState) => {
      const newFilterStates = mergedFilterStates.filter(({ key }) => key !== filterState.key);
      newFilterStates.push(filterState);
      setFilterStates(newFilterStates);
      onFilterChange(generateFilterInfo(newFilterStates), newFilterStates);
    };
    const transformColumns = (innerColumns) =>
      injectFilter(
        prefixCls,
        dropdownPrefixCls,
        innerColumns,
        mergedFilterStates,
        tableLocale,
        triggerFilter,
        getPopupContainer,
        undefined,
        rootClassName,
      );
    return [transformColumns, mergedFilterStates, filters];
  };
  function usePagination(total, onChange, pagination) {
    const { total: paginationTotal = 0, ...paginationObj } = isPlainObject(pagination)
      ? pagination
      : {};
    const [innerPagination, setInnerPagination] = lifecycle.value("usePagination:821", () => ({
      current: "defaultCurrent" in paginationObj ? paginationObj.defaultCurrent : 1,
      pageSize:
        "defaultPageSize" in paginationObj ? paginationObj.defaultPageSize : DEFAULT_PAGE_SIZE,
    }));
    // ============ Basic Pagination Config ============
    const mergedPagination = mergeProps(innerPagination, paginationObj, {
      total: paginationTotal > 0 ? paginationTotal : total,
    });
    // Reset `current` if data length or pageSize changed
    const maxPage = Math.ceil((paginationTotal || total) / mergedPagination.pageSize);
    if (mergedPagination.current > maxPage) {
      // Prevent a maximum page count of 0
      mergedPagination.current = maxPage || 1;
    }
    const refreshPagination = (current, pageSize) => {
      setInnerPagination({
        current: current ?? 1,
        pageSize: pageSize || mergedPagination.pageSize,
      });
    };
    const onInternalChange = (current, pageSize, info) => {
      if (pagination) {
        if (info) {
          pagination.onChange?.(current, pageSize, info);
        } else {
          pagination.onChange?.(current, pageSize);
        }
      }
      refreshPagination(current, pageSize);
      onChange(current, pageSize || mergedPagination?.pageSize);
    };
    if (pagination === false) {
      return [{}, () => {}];
    }
    return [
      {
        ...mergedPagination,
        onChange: onInternalChange,
      },
      refreshPagination,
    ];
  }
  const useLazyKVMap = (data, childrenColumnName, getRowKey) => {
    const mapCacheRef = lifecycle.ref("useLazyKVMap:165", {});
    function getRecordByKey(key) {
      if (
        mapCacheRef.current.data !== data ||
        mapCacheRef.current.childrenColumnName !== childrenColumnName ||
        mapCacheRef.current.getRowKey !== getRowKey
      ) {
        const kvMap = new Map();
        function dig(records) {
          records.forEach((record, index) => {
            const rowKey = getRowKey(record, index);
            kvMap.set(rowKey, record);
            if (isPlainObject(record) && childrenColumnName in record) {
              dig(record[childrenColumnName] || []);
            }
          });
        }
        dig(data);
        mapCacheRef.current = {
          data,
          childrenColumnName,
          kvMap,
          getRowKey,
        };
      }
      return mapCacheRef.current.kvMap?.get(key);
    }
    return [getRecordByKey];
  };
  const useSelection = (config, rowSelection) => {
    const {
      preserveSelectedRowKeys,
      selectedRowKeys,
      defaultSelectedRowKeys,
      getCheckboxProps,
      getTitleCheckboxProps,
      onChange: onSelectionChange,
      onSelect,
      onSelectAll,
      onSelectInvert,
      onSelectNone,
      onSelectMultiple,
      columnWidth: selectionColWidth,
      type: selectionType,
      selections,
      fixed,
      renderCell: customizeRenderCell,
      hideSelectAll,
      checkStrictly = true,
    } = rowSelection || {};
    const {
      prefixCls,
      data,
      pageData,
      getRecordByKey,
      getRowKey,
      expandType,
      childrenColumnName,
      locale: tableLocale,
      getPopupContainer,
    } = config;
    const {
      selectAll,
      selectRow = "Select row",
      selectedRow = "Row selected",
      selectionMenu = "Selection menu",
    } = tableLocale;
    const warning = devUseWarning("Table");
    // ========================= MultipleSelect =========================
    const [multipleSelect, updatePrevSelectedIndex] = lifecycle.scope("useSelection:2947", () =>
      useMultipleSelect((item) => item),
    );
    // ========================= Keys =========================
    const [mergedSelectedKeys, setMergedSelectedKeys] = lifecycle.scope("useSelection:3096", () =>
      useControlledState(defaultSelectedRowKeys || EMPTY_LIST, selectedRowKeys),
    );
    const mergedSelectedKeyList = mergedSelectedKeys ?? EMPTY_LIST;
    lifecycle.selectionRawKeys = mergedSelectedKeys;
    // ======================== Caches ========================
    const preserveRecordsRef = lifecycle.ref("useSelection:3328", new Map());
    const updatePreserveRecordsCache = useCallback(
      (keys) => {
        if (preserveSelectedRowKeys) {
          const newCache = new Map();
          // Keep key if mark as preserveSelectedRowKeys
          keys.forEach((key) => {
            let record = getRecordByKey(key);
            if (!record && preserveRecordsRef.current.has(key)) {
              record = preserveRecordsRef.current.get(key);
            }
            newCache.set(key, record);
          });
          // Refresh to new cache
          preserveRecordsRef.current = newCache;
        }
      },
      [getRecordByKey, preserveSelectedRowKeys],
    );
    // Update cache with selectedKeys
    lifecycle.effect("useSelection:3907", () => {
      updatePreserveRecordsCache(mergedSelectedKeyList);
    }, [mergedSelectedKeyList, updatePreserveRecordsCache]);
    // Preserved keys may no longer exist in `data`, so fall back to their cached records
    const getSelectedRecord = useCallback(
      (key) => {
        const record = getRecordByKey(key);
        return !record && preserveSelectedRowKeys ? preserveRecordsRef.current.get(key) : record;
      },
      [getRecordByKey, preserveSelectedRowKeys],
    );
    // Get flatten data
    const flattedData = useMemo(
      () => flattenData(childrenColumnName, pageData),
      [childrenColumnName, pageData],
    );
    const { keyEntities } = useMemo(() => {
      if (checkStrictly) {
        return {
          keyEntities: null,
        };
      }
      let convertData = data;
      if (preserveSelectedRowKeys) {
        // use flattedData keys
        const keysSet = new Set(flattedData.map(getRowKey));
        // remove preserveRecords that duplicate data
        const preserveRecords = Array.from(preserveRecordsRef.current).reduce(
          (total, [key, value]) => (keysSet.has(key) ? total : total.concat(value)),
          [],
        );
        convertData = [].concat(Array.from(convertData), Array.from(preserveRecords));
      }
      return convertDataToEntities(convertData, {
        externalGetKey: getRowKey,
        childrenPropName: childrenColumnName,
      });
    }, [data, getRowKey, checkStrictly, childrenColumnName, preserveSelectedRowKeys, flattedData]);
    // Get all checkbox props
    const checkboxPropsMap = useMemo(() => {
      const map = new Map();
      flattedData.forEach((record, index) => {
        const key = getRowKey(record, index);
        const checkboxProps = (getCheckboxProps ? getCheckboxProps(record) : null) || {};
        map.set(key, checkboxProps);
        void 0;
      });
      return map;
    }, [flattedData, getRowKey, getCheckboxProps]);
    const isCheckboxDisabled = useCallback(
      (r) => {
        const rowKey = getRowKey(r);
        let checkboxProps;
        if (checkboxPropsMap.has(rowKey)) {
          checkboxProps = checkboxPropsMap.get(getRowKey(r));
        } else {
          checkboxProps = getCheckboxProps ? getCheckboxProps(r) : undefined;
        }
        return !!checkboxProps?.disabled;
      },
      [checkboxPropsMap, getRowKey],
    );
    const [derivedSelectedKeys, derivedHalfSelectedKeys] = useMemo(() => {
      if (checkStrictly) {
        return [mergedSelectedKeyList, []];
      }
      const { checkedKeys, halfCheckedKeys } = conductCheck(
        mergedSelectedKeyList,
        true,
        keyEntities,
        isCheckboxDisabled,
      );
      return [checkedKeys || [], halfCheckedKeys];
    }, [mergedSelectedKeyList, checkStrictly, keyEntities, isCheckboxDisabled]);
    const derivedSelectedKeySet = useMemo(() => {
      const keys =
        selectionType === "radio" ? derivedSelectedKeys.slice(0, 1) : derivedSelectedKeys;
      return new Set(keys);
    }, [derivedSelectedKeys, selectionType]);
    const derivedHalfSelectedKeySet = useMemo(
      () => (selectionType === "radio" ? new Set() : new Set(derivedHalfSelectedKeys)),
      [derivedHalfSelectedKeys, selectionType],
    );
    // Reset if rowSelection reset
    lifecycle.effect("useSelection:7157", () => {
      if (!rowSelection) {
        setMergedSelectedKeys(EMPTY_LIST);
      }
    }, [!!rowSelection]);
    const setSelectedKeys = useCallback(
      (keys, method) => {
        let availableKeys;
        let records;
        updatePreserveRecordsCache(keys);
        if (preserveSelectedRowKeys) {
          availableKeys = keys;
          records = keys.map((key) => preserveRecordsRef.current.get(key));
        } else {
          // Filter key which not exist in the `dataSource`
          availableKeys = [];
          records = [];
          keys.forEach((key) => {
            const record = getRecordByKey(key);
            if (record !== undefined) {
              availableKeys.push(key);
              records.push(record);
            }
          });
        }
        setMergedSelectedKeys(availableKeys);
        onSelectionChange?.(availableKeys, records, {
          type: method,
        });
      },
      [setMergedSelectedKeys, getRecordByKey, onSelectionChange, preserveSelectedRowKeys],
    );
    // ====================== Selections ======================
    // Trigger single `onSelect` event
    const triggerSingleSelection = useCallback(
      (key, selected, keys, event) => {
        if (onSelect) {
          const rows = lifecycle.noteSelectionKeys(keys).map(getSelectedRecord);
          onSelect(getRecordByKey(key), selected, rows, event);
        }
        setSelectedKeys(keys, "single");
      },
      [onSelect, getRecordByKey, getSelectedRecord, setSelectedKeys],
    );
    const mergedSelections = useMemo(() => {
      if (!selections || hideSelectAll) {
        return null;
      }
      const selectionList =
        selections === true ? [SELECTION_ALL, SELECTION_INVERT, SELECTION_NONE] : selections;
      return selectionList.map((selection) => {
        let mergedSelection;
        if (selection === SELECTION_ALL) {
          mergedSelection = {
            key: "all",
            text: tableLocale.selectionAll,
            onSelect() {
              setSelectedKeys(
                flattenData(childrenColumnName, data).reduce((keys, record, index) => {
                  const key = getRowKey(record, index);
                  if (!isCheckboxDisabled(record) || derivedSelectedKeySet.has(key)) {
                    keys.push(key);
                  }
                  return keys;
                }, []),
                "all",
              );
            },
          };
        } else if (selection === SELECTION_INVERT) {
          mergedSelection = {
            key: "invert",
            text: tableLocale.selectInvert,
            onSelect() {
              const keySet = new Set(derivedSelectedKeySet);
              flattedData.forEach((record, index) => {
                const key = getRowKey(record, index);
                const checkProps = checkboxPropsMap.get(key);
                if (!checkProps?.disabled) {
                  if (keySet.has(key)) {
                    keySet.delete(key);
                  } else {
                    keySet.add(key);
                  }
                }
              });
              const keys = Array.from(keySet);
              if (onSelectInvert) {
                warning.deprecated(false, "onSelectInvert", "onChange");
                onSelectInvert(keys);
              }
              setSelectedKeys(keys, "invert");
            },
          };
        } else if (selection === SELECTION_NONE) {
          mergedSelection = {
            key: "none",
            text: tableLocale.selectNone,
            onSelect() {
              onSelectNone?.();
              setSelectedKeys(
                Array.from(derivedSelectedKeySet).filter((key) => {
                  const record = getSelectedRecord(key);
                  return record !== undefined && isCheckboxDisabled(record);
                }),
                "none",
              );
            },
          };
        } else {
          mergedSelection = selection;
        }
        return {
          ...mergedSelection,
          onSelect: (currentRowKeys) => {
            mergedSelection.onSelect?.(currentRowKeys);
            updatePrevSelectedIndex(null);
          },
        };
      });
    }, [
      selections,
      hideSelectAll,
      tableLocale.selectionAll,
      tableLocale.selectInvert,
      tableLocale.selectNone,
      checkboxPropsMap,
      isCheckboxDisabled,
      derivedSelectedKeySet,
      data,
      childrenColumnName,
      flattedData,
      getRowKey,
      getSelectedRecord,
      onSelectInvert,
      setSelectedKeys,
    ]);
    // ======================= Columns ========================
    const transformColumns = useCallback(
      (columns) => {
        // >>>>>>>>>>> Skip if not exists `rowSelection`
        if (!rowSelection) {
          void 0;
          return columns.filter((col) => col !== SELECTION_COLUMN);
        }
        // >>>>>>>>>>> Support selection
        let cloneColumns = Array.from(columns);
        const keySet = new Set(derivedSelectedKeySet);
        // Record key only need check with enabled
        const recordKeys = flattedData.reduce((keys, record, index) => {
          const key = getRowKey(record, index);
          if (!checkboxPropsMap.get(key).disabled) {
            keys.push(key);
          }
          return keys;
        }, []);
        const checkedCurrentAll = recordKeys.every((key) => keySet.has(key));
        const checkedCurrentSome = recordKeys.some((key) => keySet.has(key));
        const onSelectAllChange = () => {
          const changeKeys = [];
          if (checkedCurrentAll) {
            recordKeys.forEach((key) => {
              keySet.delete(key);
              changeKeys.push(key);
            });
          } else {
            recordKeys.forEach((key) => {
              if (!keySet.has(key)) {
                keySet.add(key);
                changeKeys.push(key);
              }
            });
          }
          const keys = Array.from(keySet);
          onSelectAll?.(
            !checkedCurrentAll,
            lifecycle.noteSelectionKeys(keys).map(getSelectedRecord),
            changeKeys.map(getRecordByKey),
          );
          setSelectedKeys(keys, "all");
          updatePrevSelectedIndex(null);
        };
        // ===================== Render =====================
        // Title Cell
        let title;
        let columnTitleCheckbox;
        if (selectionType !== "radio") {
          let customizeSelections;
          if (mergedSelections) {
            const menu = {
              getPopupContainer,
              items: mergedSelections.map((selection, index) => {
                const { key, text, onSelect: onSelectionClick } = selection;
                return {
                  key: key ?? index,
                  onClick: () => {
                    onSelectionClick?.(recordKeys);
                  },
                  label: text,
                };
              }),
            };
            customizeSelections = viewOps.createElement(
              "div",
              {
                className: `${prefixCls}-selection-extra`,
              },
              viewOps.createElement(SelectionMenu, {
                menu: menu,
                getPopupContainer: getPopupContainer,
                label: selectionMenu,
              }),
            );
          }
          const allDisabledData = flattedData.reduce((list, record, index) => {
            const key = getRowKey(record, index);
            const checkboxProps = checkboxPropsMap.get(key) || {};
            const item = {
              checked: keySet.has(key),
              ...checkboxProps,
            };
            if (item.disabled) {
              list.push(item);
            }
            return list;
          }, []);
          const allDisabled =
            !!allDisabledData.length && allDisabledData.length === flattedData.length;
          const allDisabledAndChecked =
            allDisabled && allDisabledData.every(({ checked }) => checked);
          const allDisabledSomeChecked =
            allDisabled && allDisabledData.some(({ checked }) => checked);
          const customCheckboxProps = getTitleCheckboxProps?.() || {};
          const { onChange, disabled } = customCheckboxProps;
          const selectAllLabel = isString(selectAll) && selectAll ? selectAll : "Select all";
          columnTitleCheckbox = viewOps.createElement(Checkbox, {
            "aria-label": selectAllLabel,
            ...customCheckboxProps,
            checked: !allDisabled
              ? !!flattedData.length && checkedCurrentAll
              : allDisabledAndChecked,
            indeterminate: !allDisabled
              ? !checkedCurrentAll && checkedCurrentSome
              : !allDisabledAndChecked && allDisabledSomeChecked,
            onChange: (e) => {
              onSelectAllChange();
              onChange?.(e);
            },
            disabled: disabled ?? (flattedData.length === 0 || allDisabled),
            skipGroup: true,
          });
          title =
            !hideSelectAll &&
            viewOps.createElement(
              "div",
              {
                className: `${prefixCls}-selection`,
              },
              columnTitleCheckbox,
              customizeSelections,
            );
        }
        // Body Cell
        lifecycle.selectionHeaderOrigin = columnTitleCheckbox;
        let renderCell;
        if (selectionType === "radio") {
          renderCell = (_, record, index) => {
            const key = getRowKey(record, index);
            const checked = keySet.has(key);
            const checkboxProps = checkboxPropsMap.get(key);
            const defaultAriaLabel = selectRow;
            return {
              node: viewOps.createElement(Radio, {
                "aria-label": defaultAriaLabel,
                ...checkboxProps,
                checked: checked,
                onClick: (e) => {
                  e.stopPropagation();
                  checkboxProps?.onClick?.(e);
                },
                onChange: (event) => {
                  if (!keySet.has(key)) {
                    triggerSingleSelection(key, true, [key], event.nativeEvent);
                  }
                  checkboxProps?.onChange?.(event);
                },
              }),
              checked,
            };
          };
        } else {
          renderCell = (_, record, index) => {
            const key = getRowKey(record, index);
            const checked = keySet.has(key);
            const indeterminate = derivedHalfSelectedKeySet.has(key);
            const checkboxProps = checkboxPropsMap.get(key);
            let mergedIndeterminate;
            if (expandType === "nest") {
              mergedIndeterminate = indeterminate;
              void 0;
            } else {
              mergedIndeterminate = checkboxProps?.indeterminate ?? indeterminate;
            }
            const defaultAriaLabel = checked ? selectedRow : selectRow;
            // Record checked
            return {
              node: viewOps.createElement(Checkbox, {
                "aria-label": defaultAriaLabel,
                ...checkboxProps,
                indeterminate: mergedIndeterminate,
                checked: checked,
                skipGroup: true,
                onClick: (e) => {
                  e.stopPropagation();
                  checkboxProps?.onClick?.(e);
                },
                onChange: (event) => {
                  const { nativeEvent } = event;
                  const { shiftKey } = nativeEvent;
                  const currentSelectedIndex = recordKeys.indexOf(key);
                  const isMultiple =
                    derivedSelectedKeySet.size > 0 &&
                    recordKeys.some((key) => derivedSelectedKeySet.has(key));
                  if (shiftKey && checkStrictly && isMultiple) {
                    const changedKeys = multipleSelect(currentSelectedIndex, recordKeys, keySet);
                    const keys = Array.from(keySet);
                    onSelectMultiple?.(
                      !checked,
                      lifecycle.noteSelectionKeys(keys).map(getSelectedRecord),
                      changedKeys.map(getRecordByKey),
                    );
                    setSelectedKeys(keys, "multiple");
                  } else {
                    // Single record selected
                    const originCheckedKeys = derivedSelectedKeys;
                    if (checkStrictly) {
                      const checkedKeys = checked
                        ? arrDel(originCheckedKeys, key)
                        : arrAdd(originCheckedKeys, key);
                      triggerSingleSelection(key, !checked, checkedKeys, nativeEvent);
                    } else {
                      // Always fill first
                      const result = conductCheck(
                        [].concat(Array.from(originCheckedKeys), [key]),
                        true,
                        keyEntities,
                        isCheckboxDisabled,
                      );
                      const { checkedKeys, halfCheckedKeys } = result;
                      let nextCheckedKeys = checkedKeys;
                      // If remove, we do it again to correction
                      if (checked) {
                        const tempKeySet = new Set(checkedKeys);
                        tempKeySet.delete(key);
                        nextCheckedKeys = conductCheck(
                          Array.from(tempKeySet),
                          {
                            checked: false,
                            halfCheckedKeys,
                          },
                          keyEntities,
                          isCheckboxDisabled,
                        ).checkedKeys;
                      }
                      triggerSingleSelection(key, !checked, nextCheckedKeys, nativeEvent);
                    }
                  }
                  if (checked) {
                    updatePrevSelectedIndex(null);
                  } else {
                    updatePrevSelectedIndex(currentSelectedIndex);
                  }
                  checkboxProps?.onChange?.(event);
                },
              }),
              checked,
            };
          };
        }
        lifecycle.selectionFactory = renderCell;
        const renderSelectionCell = (_, record, index) => {
          const { node, checked } = renderCell(_, record, index);
          if (customizeRenderCell) {
            return customizeRenderCell(checked, record, index, node);
          }
          return node;
        };
        // Insert selection column if not exist
        if (!cloneColumns.includes(SELECTION_COLUMN)) {
          // Always after expand icon
          if (
            cloneColumns.findIndex(
              (col) => col[INTERNAL_COL_DEFINE]?.columnType === "EXPAND_COLUMN",
            ) === 0
          ) {
            const [expandColumn, ...restColumns] = cloneColumns;
            cloneColumns = [expandColumn, SELECTION_COLUMN].concat(Array.from(restColumns));
          } else {
            // Normal insert at first column
            cloneColumns = [SELECTION_COLUMN].concat(Array.from(cloneColumns));
          }
        }
        // Deduplicate selection column
        const selectionColumnIndex = cloneColumns.indexOf(SELECTION_COLUMN);
        void 0;
        cloneColumns = cloneColumns.filter(
          (column, index) => column !== SELECTION_COLUMN || index === selectionColumnIndex,
        );
        // Fixed column logic
        const prevCol = cloneColumns[selectionColumnIndex - 1];
        const nextCol = cloneColumns[selectionColumnIndex + 1];
        let mergedFixed = fixed;
        if (mergedFixed === undefined) {
          if (nextCol?.fixed !== undefined) {
            mergedFixed = nextCol.fixed;
          } else if (prevCol?.fixed !== undefined) {
            mergedFixed = prevCol.fixed;
          }
        }
        if (
          mergedFixed &&
          prevCol &&
          prevCol[INTERNAL_COL_DEFINE]?.columnType === "EXPAND_COLUMN" &&
          prevCol.fixed === undefined
        ) {
          prevCol.fixed = mergedFixed;
        }
        const columnCls = joinClasses(`${prefixCls}-selection-col`, {
          [`${prefixCls}-selection-col-with-dropdown`]: selections && selectionType === "checkbox",
        });
        const renderColumnTitle = () => {
          if (!rowSelection?.columnTitle) {
            return title;
          }
          if (isFunction(rowSelection.columnTitle)) {
            return rowSelection.columnTitle(columnTitleCheckbox);
          }
          return rowSelection.columnTitle;
        };
        // Replace with real selection column
        const selectionColumn = {
          fixed: mergedFixed,
          width: selectionColWidth,
          className: `${prefixCls}-selection-column`,
          title: renderColumnTitle(),
          render: renderSelectionCell,
          onCell: rowSelection.onCell,
          align: rowSelection.align,
          [INTERNAL_COL_DEFINE]: {
            className: columnCls,
          },
        };
        return cloneColumns.map((col) => (col === SELECTION_COLUMN ? selectionColumn : col));
      },
      [
        getRowKey,
        flattedData,
        rowSelection,
        derivedSelectedKeys,
        derivedSelectedKeySet,
        derivedHalfSelectedKeySet,
        selectionColWidth,
        mergedSelections,
        expandType,
        checkboxPropsMap,
        onSelectMultiple,
        triggerSingleSelection,
        isCheckboxDisabled,
        selectAll,
        selectRow,
        selectedRow,
        selectionMenu,
      ],
    );
    return [transformColumns, derivedSelectedKeySet];
  };
  function useExpand(props, mergedData, getRowKey) {
    const expandableConfig = getExpandableProps(props);
    const {
      expandIcon,
      expandedRowKeys,
      defaultExpandedRowKeys,
      defaultExpandAllRows,
      expandedRowRender,
      onExpand,
      onExpandAll,
      onExpandedRowsChange,
      childrenColumnName,
      rowExpandable,
      showExpandAll,
    } = expandableConfig;
    const customizeExpandIcon = props.components?.ExpandIcon;
    const componentExpandIcon = viewOps.useMemo(
      () =>
        customizeExpandIcon
          ? (iconProps) => renderRowExpandIcon(customizeExpandIcon, iconProps)
          : undefined,
      [customizeExpandIcon],
    );
    const mergedExpandIcon = componentExpandIcon || expandIcon || renderExpandIcon;
    const mergedChildrenColumnName = childrenColumnName || "children";
    const expandableType = viewOps.useMemo(() => {
      if (expandedRowRender) {
        return "row";
      }

      /**
       * Fix https://github.com/ant-design/ant-design/issues/21154
       * This is a workaround to not to break current behavior.
       * We can remove follow code after final release.
       *
       * To other developer:
       *  Do not use `__PARENT_RENDER_ICON__` in prod since we will remove this when refactor
       */
      if (
        (props.expandable &&
          props.internalHooks === INTERNAL_HOOKS &&
          props.expandable.__PARENT_RENDER_ICON__) ||
        mergedData.some(
          (record) => record && typeof record === "object" && record[mergedChildrenColumnName],
        )
      ) {
        return "nest";
      }

      return false;
    }, [!!expandedRowRender, mergedData]);
    const [innerExpandedKeys, setInnerExpandedKeys] = lifecycle.value("useExpand:1909", () => {
      if (defaultExpandedRowKeys) {
        return defaultExpandedRowKeys;
      }
      if (defaultExpandAllRows) {
        return findAllChildrenKeys(mergedData, getRowKey, mergedChildrenColumnName);
      }
      return [];
    });
    const mergedExpandedKeys = viewOps.useMemo(
      () => new Set(expandedRowKeys || innerExpandedKeys || []),
      [expandedRowKeys, innerExpandedKeys],
    );
    const expandableRows = viewOps.useMemo(() => {
      if (!showExpandAll || expandableType !== "row") {
        return [];
      }
      return mergedData.reduce((rows, record, index) => {
        if (!rowExpandable || rowExpandable(record)) {
          rows.push({
            key: getRowKey(record, index),
            record,
          });
        }
        return rows;
      }, []);
      // `rowExpandable` is intentionally omitted because it is commonly an unstable inline function.
    }, [expandableType, getRowKey, mergedData, showExpandAll]);
    const allExpanded = viewOps.useMemo(
      () =>
        expandableRows.length > 0 && expandableRows.every(({ key }) => mergedExpandedKeys.has(key)),
      [expandableRows, mergedExpandedKeys],
    );
    const onTriggerExpand = viewOps.useCallback(
      (record) => {
        const key = getRowKey(record, mergedData.indexOf(record));
        let newExpandedKeys;
        const hasKey = mergedExpandedKeys.has(key);
        if (hasKey) {
          mergedExpandedKeys.delete(key);
          newExpandedKeys = [...mergedExpandedKeys];
        } else {
          newExpandedKeys = [...mergedExpandedKeys, key];
        }
        setInnerExpandedKeys(newExpandedKeys);
        if (onExpand) {
          onExpand(!hasKey, record);
        }
        if (onExpandedRowsChange) {
          onExpandedRowsChange(newExpandedKeys);
        }
      },
      [getRowKey, mergedExpandedKeys, mergedData, onExpand, onExpandedRowsChange],
    );
    const onTriggerExpandAll = useEvent((event) => {
      event.stopPropagation();
      if (!expandableRows.length) {
        return;
      }
      const nextExpanded = !allExpanded;
      const nextExpandedKeys = new Set(mergedExpandedKeys);
      expandableRows.forEach(({ key }) => {
        if (nextExpanded) {
          nextExpandedKeys.add(key);
        } else {
          nextExpandedKeys.delete(key);
        }
      });
      const keys = [...nextExpandedKeys];
      setInnerExpandedKeys(keys);
      onExpandAll?.(nextExpanded);
      onExpandedRowsChange?.(keys);
    });
    const expandAllInfo = viewOps.useMemo(
      () =>
        showExpandAll && expandableType === "row"
          ? {
              expanded: allExpanded,
              expandable: expandableRows.length > 0,
              onClick: onTriggerExpandAll,
            }
          : undefined,
      [allExpanded, expandableRows.length, expandableType, onTriggerExpandAll, showExpandAll],
    );
    // Warning if use `expandedRowRender` and nest children in the same time

    return [
      expandableConfig,
      expandableType,
      mergedExpandedKeys,
      mergedExpandIcon,
      mergedChildrenColumnName,
      onTriggerExpand,
      expandAllInfo,
    ];
  }
  function parseColWidth(totalWidth, width = "") {
    if (typeof width === "number") {
      return width;
    }
    if (width.endsWith("%")) {
      return (totalWidth * parseFloat(width)) / 100;
    }
    return null;
  }
  /**
   * Fill all column with width
   */
  function useWidthColumns(flattenColumns, scrollWidth, clientWidth) {
    return viewOps.useMemo(() => {
      // Fill width if needed
      if (scrollWidth && scrollWidth > 0) {
        let totalWidth = 0;
        let missWidthCount = 0;
        // collect not given width column
        flattenColumns.forEach((col) => {
          const colWidth = parseColWidth(scrollWidth, col.width);
          if (colWidth) {
            totalWidth += colWidth;
          } else {
            missWidthCount += 1;
          }
        });
        // Fill width
        const maxFitWidth = Math.max(scrollWidth, clientWidth);
        let restWidth = Math.max(maxFitWidth - totalWidth, missWidthCount);
        let restCount = missWidthCount;
        const avgWidth = restWidth / missWidthCount;
        let realTotal = 0;
        const filledColumns = flattenColumns.map((col) => {
          const clone = {
            ...col,
          };
          const colWidth = parseColWidth(scrollWidth, clone.width);
          if (colWidth) {
            clone.width = colWidth;
          } else {
            const colAvgWidth = Math.floor(avgWidth);
            clone.width = restCount === 1 ? restWidth : colAvgWidth;
            restWidth -= colAvgWidth;
            restCount -= 1;
          }
          realTotal += clone.width;
          return clone;
        });
        // If realTotal is less than clientWidth,
        // We need extend column width
        if (realTotal < maxFitWidth) {
          const scale = maxFitWidth / realTotal;
          restWidth = maxFitWidth;
          filledColumns.forEach((col, index) => {
            const colWidth = Math.floor(col.width * scale);
            col.width = index === filledColumns.length - 1 ? restWidth : colWidth;
            restWidth -= colWidth;
          });
        }
        return [filledColumns, Math.max(realTotal, maxFitWidth)];
      }
      return [flattenColumns, scrollWidth];
    }, [flattenColumns, scrollWidth, clientWidth]);
  }
  /**
   * Parse `columns` & `children` into `columns`.
   */
  function useColumns(
    {
      prefixCls,
      columns,
      children,
      expandable,
      expandedKeys,
      columnTitle,
      getRowKey,
      onTriggerExpand,
      expandIcon,
      ExpandIcon,
      expandAllInfo,
      rowExpandable,
      expandIconColumnIndex,
      expandedRowOffset = 0,
      direction,
      expandRowByClick,
      columnWidth,
      fixed,
      scrollWidth,
      clientWidth,
    },
    transformColumns,
  ) {
    const baseColumns = viewOps.useMemo(() => {
      const newColumns = columns || convertChildrenToColumns(children) || [];
      return filterHiddenColumns(newColumns.slice());
    }, [columns, children]);
    // ========================== Expand ==========================
    const withExpandColumns = viewOps.useMemo(() => {
      if (expandable) {
        let cloneColumns = baseColumns.slice();
        // >>> Warning if use `expandIconColumnIndex`

        // >>> Insert expand column if not exist
        if (!cloneColumns.includes(EXPAND_COLUMN)) {
          const expandColIndex = expandIconColumnIndex || 0;
          const insertIndex =
            expandColIndex === 0 && (fixed === "right" || fixed === "end")
              ? baseColumns.length
              : expandColIndex;
          if (insertIndex >= 0) {
            cloneColumns.splice(insertIndex, 0, EXPAND_COLUMN);
          }
        }
        // >>> Deduplicate additional expand column

        const expandColumnIndex = cloneColumns.indexOf(EXPAND_COLUMN);
        cloneColumns = cloneColumns.filter(
          (column, index) => column !== EXPAND_COLUMN || index === expandColumnIndex,
        );
        // >>> Check if expand column need to fixed
        const prevColumn = baseColumns[expandColumnIndex];
        let fixedColumn;
        if (fixed) {
          fixedColumn = fixed;
        } else {
          fixedColumn = prevColumn ? prevColumn.fixed : null;
        }
        const MergedExpandIcon = ExpandIcon || DefaultExpandIcon;
        const expandAllNode = expandAllInfo
          ? viewOps.createElement(
              MergedExpandIcon,
              Object.assign(
                {
                  type: "all",
                  prefixCls: prefixCls,
                },
                expandAllInfo,
              ),
            )
          : undefined;
        const mergedColumnTitle =
          typeof columnTitle === "function"
            ? columnTitle({
                expandIcon: expandAllNode,
              })
            : (columnTitle ?? expandAllNode);
        // >>> Create expandable column
        const expandColumn = {
          [INTERNAL_COL_DEFINE]: {
            className: `${prefixCls}-expand-icon-col`,
            columnType: "EXPAND_COLUMN",
          },
          title: mergedColumnTitle,
          fixed: fixedColumn,
          className: `${prefixCls}-row-expand-icon-cell`,
          width: columnWidth,
          render: (_, record, index) => {
            const rowKey = getRowKey(record, index);
            const expanded = expandedKeys.has(rowKey);
            const recordExpandable = rowExpandable ? rowExpandable(record) : true;
            const icon = expandIcon({
              prefixCls,
              expanded,
              expandable: recordExpandable,
              record,
              onExpand: onTriggerExpand,
            });
            if (expandRowByClick) {
              return viewOps.createElement(
                "span",
                {
                  onClick: (e) => e.stopPropagation(),
                },
                icon,
              );
            }
            return icon;
          },
        };
        return cloneColumns.map((col, index) => {
          const column = col === EXPAND_COLUMN ? expandColumn : col;
          if (index < expandedRowOffset) {
            return {
              ...column,
              fixed: column.fixed || "start",
            };
          }
          return column;
        });
      }

      return baseColumns.filter((col) => col !== EXPAND_COLUMN);
    }, [
      expandable,
      baseColumns,
      getRowKey,
      expandedKeys,
      expandIcon,
      ExpandIcon,
      expandAllInfo,
      columnTitle,
      direction,
      expandedRowOffset,
    ]);
    // ========================= Transform ========================
    const mergedColumns = viewOps.useMemo(() => {
      let finalColumns = withExpandColumns;
      if (transformColumns) {
        finalColumns = transformColumns(finalColumns);
      }
      // Always provides at least one column for table display
      if (!finalColumns.length) {
        finalColumns = markPlaceholderColumns([
          {
            render: () => null,
          },
        ]);
      }
      return finalColumns;
    }, [transformColumns, withExpandColumns, direction]);
    // ========================== Flatten =========================
    const flattenColumns = viewOps.useMemo(
      () => flatColumns(mergedColumns),

      [mergedColumns, direction, scrollWidth],
    );
    // ========================= FillWidth ========================
    const [filledColumns, realScrollWidth] = useWidthColumns(
      flattenColumns,
      scrollWidth,
      clientWidth,
    );
    return [mergedColumns, filledColumns, realScrollWidth];
  }
  // recursion (flat tree structure)
  function fillRecords(list, record, indent, childrenColumnName, expandedKeys, getRowKey, index) {
    const key = getRowKey(record, index);
    list.push({
      record,
      indent,
      index,
      rowKey: key,
    });
    const expanded = expandedKeys?.has(key);
    if (record && Array.isArray(record[childrenColumnName]) && expanded) {
      // expanded state, flat record
      for (let i = 0; i < record[childrenColumnName].length; i += 1) {
        fillRecords(
          list,
          record[childrenColumnName][i],
          indent + 1,
          childrenColumnName,
          expandedKeys,
          getRowKey,
          i,
        );
      }
    }
  }
  /**
   * flat tree data on expanded state
   *
   * @export
   * @template T
   * @param {*} data : table data
   * @param {string} childrenColumnName : 指定树形结构的列名
   * @param {Set<Key>} expandedKeys : 展开的行对应的keys
   * @param {GetRowKey<T>} getRowKey  : 获取当前rowKey的方法
   * @returns flattened data
   */
  function useFlattenRecords(data, childrenColumnName, expandedKeys, getRowKey) {
    const arr = viewOps.useMemo(() => {
      if (expandedKeys?.size) {
        const list = [];
        // collect flattened record
        for (let i = 0; i < data?.length; i += 1) {
          const record = data[i];
          // using array.push or spread operator may cause "Maximum call stack size exceeded" exception if array size is big enough.
          fillRecords(list, record, 0, childrenColumnName, expandedKeys, getRowKey, i);
        }
        return list;
      }
      return data?.map((item, index) => {
        return {
          record: item,
          indent: 0,
          index,
          rowKey: getRowKey(item, index),
        };
      });
    }, [data, childrenColumnName, expandedKeys, getRowKey]);
    return arr;
  }
  function sourceFilterDropdown(props) {
    const {
      tablePrefixCls,
      prefixCls,
      column,
      dropdownPrefixCls,
      columnKey,
      filterOnClose,
      filterMultiple,
      filterMode = "menu",
      filterSearch = false,
      filterState,
      triggerFilter,
      locale,
      children,
      getPopupContainer,
      rootClassName,
    } = props;
    const {
      filterResetToDefaultFilteredValue,
      defaultFilteredValue,
      filterDropdownProps = {},
      // Deprecated
      filterDropdownOpen,
      onFilterDropdownOpenChange,
    } = column;
    const [visible, setVisible] = lifecycle.value("FilterDropdown:3517", false);
    const inMeasureRow = viewOps.useContext(TableMeasureRowContext);
    const filtered = !!(
      filterState &&
      (filterState.filteredKeys?.length || filterState.forceFiltered)
    );
    const triggerOpen = (nextOpen) => {
      setVisible(nextOpen);
      filterDropdownProps.onOpenChange?.(nextOpen);
      // deprecated
      onFilterDropdownOpenChange?.(nextOpen);
    };
    // =================Warning===================

    const mergedVisible =
      filterDropdownProps.open ??
      filterDropdownOpen ??
      // deprecated
      visible; // inner state

    // ===================== Select Keys =====================
    const propFilteredKeys = filterState?.filteredKeys;
    const [getFilteredKeysSync, setFilteredKeysSync] = lifecycle.scope("FilterDropdown:4710", () =>
      useSyncState(wrapStringListType(propFilteredKeys)),
    );
    const onSelectKeys = ({ selectedKeys }) => {
      setFilteredKeysSync(selectedKeys);
    };
    const onCheck = (keys, { node, checked }) => {
      if (!filterMultiple) {
        onSelectKeys({
          selectedKeys: checked ? [node.key] : [],
        });
      } else {
        onSelectKeys({
          selectedKeys: keys,
        });
      }
    };
    lifecycle.effect("FilterDropdown:5106", () => {
      if (!mergedVisible) {
        return;
      }
      onSelectKeys({
        selectedKeys: wrapStringListType(propFilteredKeys),
      });
    }, [propFilteredKeys, mergedVisible]);
    // ====================== Open Keys ======================
    const [openKeys, setOpenKeys] = lifecycle.value("FilterDropdown:5398", []);
    const onOpenChange = (keys) => {
      setOpenKeys(keys);
    };
    // search in tree mode column filter
    const [searchValue, setSearchValue] = lifecycle.value("FilterDropdown:5558", "");
    const normalizedSearchValue = viewOps.useMemo(
      () => searchValue.trim().toLowerCase(),
      [searchValue],
    );
    const onSearch = (e) => {
      const { value } = e.target;
      setSearchValue(value);
    };
    // clear search value after close filter dropdown
    lifecycle.effect("FilterDropdown:5780", () => {
      if (!mergedVisible) {
        setSearchValue("");
      }
    }, [mergedVisible]);
    // ======================= Submit ========================
    const internalTriggerFilter = (keys) => {
      const mergedKeys = keys?.length ? keys : null;
      if (mergedKeys === null && !filterState?.filteredKeys) {
        return null;
      }
      if (isEqual(mergedKeys, filterState?.filteredKeys, true)) {
        return null;
      }
      triggerFilter({
        column,
        key: columnKey,
        filteredKeys: mergedKeys,
      });
    };
    const onConfirm = () => {
      triggerOpen(false);
      internalTriggerFilter(getFilteredKeysSync());
    };
    const onReset = (
      { confirm, closeDropdown } = {
        confirm: false,
        closeDropdown: false,
      },
    ) => {
      if (confirm) {
        internalTriggerFilter([]);
      }
      if (closeDropdown) {
        triggerOpen(false);
      }
      setSearchValue("");
      if (filterResetToDefaultFilteredValue) {
        setFilteredKeysSync((defaultFilteredValue || []).map(String));
      } else {
        setFilteredKeysSync([]);
      }
    };
    const doFilter = (
      { closeDropdown } = {
        closeDropdown: true,
      },
    ) => {
      if (closeDropdown) {
        triggerOpen(false);
      }
      internalTriggerFilter(getFilteredKeysSync());
    };
    const onDropdownOpenChange = (nextOpen, info) => {
      if (info.source === "trigger") {
        if (nextOpen && propFilteredKeys !== undefined) {
          // Sync filteredKeys on appear in controlled mode (propFilteredKeys !== undefined)
          setFilteredKeysSync(wrapStringListType(propFilteredKeys));
        }
        if (!nextOpen && !column.filterDropdown && filterOnClose) {
          onConfirm();
        } else {
          triggerOpen(nextOpen);
        }
      }
    };
    // ======================== Style ========================
    const dropdownMenuClass = joinClasses({
      [`${dropdownPrefixCls}-menu-without-submenu`]: !hasSubMenu(column.filters || []),
    });
    const onCheckAll = (e) => {
      if (e.target.checked) {
        const allFilterKeys = flattenKeys(column?.filters).map(String);
        setFilteredKeysSync(allFilterKeys);
      } else {
        setFilteredKeysSync([]);
      }
    };
    const getTreeData = ({ filters }) =>
      (filters || []).map((filter, index) => {
        const key = String(filter.value);
        const item = {
          title: filter.text,
          key: filter.value !== undefined ? key : String(index),
        };
        if (filter.children) {
          item.children = getTreeData({
            filters: filter.children,
          });
        }
        return item;
      });
    const getFilterData = (node) => ({
      ...node,
      text: node.title,
      value: node.key,
      children: node.children?.map(getFilterData) || [],
    });
    let dropdownContent, customProps, menuTemplate, emptyTemplate;
    const { direction, renderEmpty } = viewOps.useContext(ConfigContext);
    if (isFunction(column.filterDropdown)) {
      customProps = {
        prefixCls: `${dropdownPrefixCls}-custom`,
        setSelectedKeys: (selectedKeys) =>
          onSelectKeys({
            selectedKeys: selectedKeys,
          }),
        selectedKeys: getFilteredKeysSync(),
        confirm: doFilter,
        clearFilters: onReset,
        filters: column.filters,
        visible: mergedVisible,
        close: () => {
          triggerOpen(false);
        },
      };
      dropdownContent = column.filterDropdown(customProps);
    } else if (column.filterDropdown) {
      dropdownContent = column.filterDropdown;
    } else {
      const selectedKeys = getFilteredKeysSync() || [];
      if (filterMode !== "tree")
        menuTemplate = viewOps.createElement(Menu, {
          selectable: true,
          multiple: filterMultiple,
          prefixCls: `${dropdownPrefixCls}-menu`,
          className: dropdownMenuClass,
          onSelect: onSelectKeys,
          onDeselect: onSelectKeys,
          selectedKeys: selectedKeys,
          getPopupContainer: getPopupContainer,
          openKeys: openKeys,
          onOpenChange: onOpenChange,
          items: renderFilterItems({
            filters: column.filters || [],
            filterSearch,
            prefixCls,
            filteredKeys: selectedKeys,
            filterMultiple,
            searchValue,
            normalizedSearchValue: "",
          }),
        });
      const getFilterComponent = () => {
        const empty =
          renderEmpty?.("Table.filter") ??
          viewOps.createElement(Empty, {
            image: Empty.PRESENTED_IMAGE_SIMPLE,
            description: locale.filterEmptyText,
            styles: {
              image: {
                height: 24,
              },
            },
            style: {
              margin: 0,
              padding: "16px 0",
            },
          });
        emptyTemplate = empty;
        if ((column.filters || []).length === 0) {
          return empty;
        }
        if (filterMode === "tree") {
          return viewOps.createElement(
            viewOps.Fragment,
            null,
            viewOps.createElement(FilterSearch, {
              filterSearch: filterSearch,
              value: searchValue,
              onChange: onSearch,
              tablePrefixCls: tablePrefixCls,
              locale: locale,
            }),
            viewOps.createElement(
              "div",
              {
                className: `${tablePrefixCls}-filter-dropdown-tree`,
              },
              filterMultiple
                ? viewOps.createElement(
                    Checkbox,
                    {
                      checked: selectedKeys.length === flattenKeys(column.filters).length,
                      indeterminate:
                        selectedKeys.length > 0 &&
                        selectedKeys.length < flattenKeys(column.filters).length,
                      className: `${tablePrefixCls}-filter-dropdown-checkall`,
                      onChange: onCheckAll,
                    },
                    locale?.filterCheckall ?? locale?.filterCheckAll,
                  )
                : null,
              viewOps.createElement(Tree, {
                checkable: true,
                selectable: false,
                blockNode: true,
                multiple: filterMultiple,
                checkStrictly: !filterMultiple,
                className: `${dropdownPrefixCls}-menu`,
                onCheck: onCheck,
                checkedKeys: selectedKeys,
                selectedKeys: selectedKeys,
                showIcon: false,
                treeData: getTreeData({
                  filters: column.filters,
                }),
                autoExpandParent: true,
                defaultExpandAll: true,
                filterTreeNode: normalizedSearchValue
                  ? (node) => {
                      if (isFunction(filterSearch)) {
                        return filterSearch(searchValue, getFilterData(node));
                      }
                      return searchValueMatched(normalizedSearchValue, node.title);
                    }
                  : undefined,
              }),
            ),
          );
        }
        const items = renderFilterItems({
          filters: column.filters || [],
          filterSearch,
          prefixCls,
          filteredKeys: getFilteredKeysSync(),
          filterMultiple,
          searchValue,
          normalizedSearchValue,
        });
        const isEmpty = items.every((item) => item === null);
        return viewOps.createElement(
          viewOps.Fragment,
          null,
          viewOps.createElement(FilterSearch, {
            filterSearch: filterSearch,
            value: searchValue,
            onChange: onSearch,
            tablePrefixCls: tablePrefixCls,
            locale: locale,
          }),
          isEmpty
            ? empty
            : viewOps.createElement(Menu, {
                selectable: true,
                multiple: filterMultiple,
                prefixCls: `${dropdownPrefixCls}-menu`,
                className: dropdownMenuClass,
                onSelect: onSelectKeys,
                onDeselect: onSelectKeys,
                selectedKeys: selectedKeys,
                getPopupContainer: getPopupContainer,
                openKeys: openKeys,
                onOpenChange: onOpenChange,
                items: items,
              }),
        );
      };
      const getResetDisabled = () => {
        if (filterResetToDefaultFilteredValue) {
          return isEqual((defaultFilteredValue || []).map(String), selectedKeys, true);
        }
        return selectedKeys.length === 0;
      };
      dropdownContent = viewOps.createElement(
        viewOps.Fragment,
        null,
        getFilterComponent(),
        viewOps.createElement(
          "div",
          {
            className: `${prefixCls}-dropdown-btns`,
          },
          viewOps.createElement(
            Button,
            {
              type: "link",
              size: "small",
              disabled: getResetDisabled(),
              onClick: () => onReset(),
            },
            locale.filterReset,
          ),
          viewOps.createElement(
            Button,
            {
              type: "primary",
              size: "small",
              onClick: onConfirm,
            },
            locale.filterConfirm,
          ),
        ),
      );
    }
    // We should not block customize Menu with additional props
    if (column.filterDropdown) {
      dropdownContent = viewOps.createElement(
        OverrideProvider,
        {
          selectable: undefined,
        },
        dropdownContent,
      );
    }
    dropdownContent = viewOps.createElement(
      FilterDropdownMenuWrapper,
      {
        className: `${prefixCls}-dropdown`,
      },
      dropdownContent,
    );
    const getDropdownTrigger = () => {
      let filterIcon;
      if (isFunction(column.filterIcon)) {
        filterIcon = column.filterIcon(filtered);
      } else if (column.filterIcon) {
        filterIcon = column.filterIcon;
      } else {
        filterIcon = viewOps.createElement(FilterFilled, null);
      }
      return viewOps.createElement(
        "span",
        {
          role: "button",
          tabIndex: -1,
          className: joinClasses(`${prefixCls}-trigger`, {
            active: filtered,
          }),
          onClick: (e) => {
            e.stopPropagation();
          },
        },
        filterIcon,
      );
    };
    const triggerNode = getDropdownTrigger();
    // MeasureRow：仅渲染静态 trigger，不渲染 Dropdown 实例
    if (inMeasureRow) {
      return viewOps.createElement(
        "div",
        {
          className: `${prefixCls}-column`,
        },
        viewOps.createElement(
          "span",
          {
            className: `${tablePrefixCls}-column-title`,
          },
          children,
        ),
        triggerNode,
      );
    }
    const mergedDropdownProps = mergeProps(
      {
        trigger: ["click"],
        placement: direction === "rtl" ? "bottomLeft" : "bottomRight",
        children: triggerNode,
        getPopupContainer,
      },
      {
        ...filterDropdownProps,
        rootClassName: joinClasses(rootClassName, filterDropdownProps.rootClassName),
        open: mergedVisible,
        onOpenChange: onDropdownOpenChange,
        popupRender: () => {
          const customRender =
            filterDropdownProps?.popupRender ?? filterDropdownProps?.dropdownRender;
          if (isFunction(customRender)) {
            return customRender(dropdownContent);
          }
          return dropdownContent;
        },
      },
    );
    const selectedKeys = getFilteredKeysSync();
    const getResetDisabled = () => {
      if (filterResetToDefaultFilteredValue) {
        return isEqual((defaultFilteredValue || []).map(String), selectedKeys, true);
      }
      return selectedKeys.length === 0;
    };
    return {
      columnKey,
      mergedVisible,
      filtered,
      custom: !!column.filterDropdown,
      getFilteredKeysSync,
      onSelectKeys,
      onCheck,
      onCheckAll,
      onOpenChange,
      onConfirm,
      onReset,
      doFilter,
      triggerOpen,
      onDropdownOpenChange,
      onSearch,
      searchValue,
      resetDisabled: getResetDisabled(),
      mergedDropdownProps,
      triggerNode,
      dropdownContent: mergedDropdownProps.popupRender(),
      customProps,
      menuTemplate,
      emptyTemplate,
    };
  }
  return {
    useFilterSorter,
    useFilter,
    usePagination,
    useSelection,
    useLazyKVMap,
    sourceFilterDropdown,
    useExpand,
    useColumns,
    useFlattenRecords,
  };
}

function renderSource(
  state,
  spec,
  h,
  events,
  interactions = true,
  metrics = {},
  projection = interactions ? "full" : "layout",
) {
  const _viewOps = h.viewOps,
    {
      useFilterSorter: useSorter,
      useFilter,
      usePagination,
      useSelection,
      useLazyKVMap,
      sourceFilterDropdown,
      useExpand,
      useColumns,
      useFlattenRecords,
    } = mountSources(h, { direction: spec.direction }),
    prefixCls = spec.prefixCls || "ant-table",
    dropdownPrefixCls = "ant-dropdown",
    baseColumns = spec.columns,
    screens = new Set(spec.screens),
    mergedColumns = baseColumns.filter(
      (column) => !column.responsive || column.responsive.some((point) => screens.has(point)),
    ),
    rawData = spec.rows,
    childrenColumnName = "children",
    pagination =
      spec.pagination === false
        ? false
        : {
            ...spec.pagination,
            onChange: (current, pageSize, info) =>
              events.push({ type: "paginationChange", current, pageSize, ...info }),
          },
    getRowKey = (row) => row.key,
    tableLocale = spec.locale || {},
    globalLocale = {},
    showSorterTooltip = false,
    sortDirections = spec.sortDirections,
    mergedScroll =
      spec.scrollToFirstRowOnChange === undefined
        ? undefined
        : { scrollToFirstRowOnChange: spec.scrollToFirstRowOnChange },
    internalRef = { body: { current: {} } },
    scrollTo = () => events.push({ type: "scrollTop" }),
    onChange = (pagination, filters, sorter, extra) =>
      events.push({ type: "change", pagination, filters, sorter: sorterInfo(sorter), extra });
  const components = undefined,
    table = undefined,
    expandable = spec.expandable || {},
    expandedRowRender = expandable.expandedRowRender ? () => null : undefined,
    expandIcon = undefined,
    indentSize = undefined,
    mergedExpandable = { ...expandable, childrenColumnName, expandedRowRender };
  const expandType = (() => {
    if (rawData.some((item) => item?.[childrenColumnName])) {
      return "nest";
    }
    if (expandedRowRender || expandable?.expandedRowRender) {
      return "row";
    }
    return null;
  })();
  const [getRecordByKey] = h.scope("records", () =>
    useLazyKVMap(rawData, childrenColumnName, getRowKey),
  );
  const changeEventInfo = {};
  const triggerOnChange = (info, action, reset = false) => {
    const changeInfo = {
      ...changeEventInfo,
      ...info,
    };
    if (reset) {
      changeEventInfo.resetPagination?.();
      // Reset event param
      if (changeInfo.pagination?.current) {
        changeInfo.pagination.current = 1;
      }
      // Trigger pagination events
      if (pagination) {
        pagination.onChange?.(1, changeInfo.pagination?.pageSize);
      }
    }
    if (
      mergedScroll &&
      mergedScroll.scrollToFirstRowOnChange !== false &&
      internalRef.body.current
    ) {
      scrollTo(0, {
        getContainer: () => internalRef.body.current,
        duration: shouldReduceMotion ? 0 : undefined,
      });
    }
    onChange?.(changeInfo.pagination, changeInfo.filters, changeInfo.sorter, {
      currentDataSource: getFilterData(
        getSortData(rawData, changeInfo.sorterStates, childrenColumnName),
        changeInfo.filterStates,
        childrenColumnName,
      ),
      action,
    });
  };

  const onSorterChange = (sorter, sorterStates) => {
    for (const state of sorterStates) columnObjects.add(state.column);
    triggerOnChange(
      {
        sorter,
        sorterStates,
      },
      "sort",
      false,
    );
  };

  const [transformSorterColumns, sortStates, sorterTitleProps, getSorters] = h.scope("sorter", () =>
    useSorter({
      prefixCls,
      mergedColumns,
      baseColumns,
      onSorterChange,
      sortDirections: sortDirections || ["ascend", "descend"],
      tableLocale,
      showSorterTooltip,
      globalLocale,
    }),
  );
  const sortedData = getSortData(rawData, sortStates, childrenColumnName);
  changeEventInfo.sorter = getSorters();
  changeEventInfo.sorterStates = sortStates;
  const onFilterChange = (filters, filterStates) => {
    for (const state of filterStates) columnObjects.add(state.column);
    triggerOnChange(
      {
        filters,
        filterStates,
      },
      "filter",
      true,
    );
  };

  const [transformFilterColumns, filterStates, filters] = h.scope("filter", () =>
    useFilter({
      prefixCls,
      dropdownPrefixCls,
      mergedColumns,
      baseColumns,
      onFilterChange,
      locale: tableLocale,
    }),
  );
  const mergedData = getFilterData(sortedData, filterStates, childrenColumnName);
  changeEventInfo.filters = filters;
  changeEventInfo.filterStates = filterStates;
  const onPaginationChange = (current, pageSize) => {
    triggerOnChange(
      {
        pagination: {
          ...changeEventInfo.pagination,
          current,
          pageSize,
        },
      },
      "paginate",
    );
  };

  const [mergedPagination, resetPagination] = h.scope("pagination", () =>
    usePagination(mergedData.length, onPaginationChange, pagination),
  );
  changeEventInfo.pagination =
    pagination === false ? {} : getPaginationParam(mergedPagination, pagination);
  changeEventInfo.resetPagination = resetPagination;
  const pageData = (() => {
    if (pagination === false || !mergedPagination.pageSize) {
      return mergedData;
    }
    const { current = 1, total, pageSize = DEFAULT_PAGE_SIZE } = mergedPagination;
    void 0;
    // Dynamic table data
    if (mergedData.length < total) {
      if (mergedData.length > pageSize) {
        void 0;
        return mergedData.slice((current - 1) * pageSize, current * pageSize);
      }
      return mergedData;
    }
    return mergedData.slice((current - 1) * pageSize, current * pageSize);
  })();
  const rawSelection = spec.rowSelection,
    mergedRowSelection = rawSelection
      ? {
          ...rawSelection,
          renderCell:
            h.selectionPresentation && rawSelection.renderCell
              ? (checked, record, index, node) => {
                  h.selectionRender = { checked, index, origin: selectionControl(node) };
                  return rawSelection.renderCell(checked, record, index, node);
                }
              : undefined,
          columnTitle:
            typeof rawSelection.columnTitle === "function" && !h.selectionPresentation
              ? undefined
              : rawSelection.columnTitle,
          selections: Array.isArray(rawSelection.selections)
            ? rawSelection.selections.map((item) =>
                typeof item === "string"
                  ? { all: SELECTION_ALL, invert: SELECTION_INVERT, none: SELECTION_NONE }[item]
                  : {
                      ...item,
                      onSelect: (keys) => {
                        item.onSelect?.(keys);
                        events.push({
                          type: "selectionCustom",
                          key: item.key,
                          changeableRowKeys: keys,
                        });
                      },
                    },
              )
            : rawSelection.selections,
          getTitleCheckboxProps: () => rawSelection.titleCheckboxProps || {},
          onChange: (keys, rows, info) =>
            events.push({
              type: "selectionChange",
              keys,
              rows: rowRefs(rows, keys),
              method: info.type,
            }),
          onSelect: (row, selected, rows, event) =>
            events.push({
              type: "select",
              row: rowRef(row, row?.key),
              selected,
              rows: rowRefs(rows, h.eventSelectionKeys),
              shiftKey: !!event?.shiftKey,
              nativeEvent: event,
            }),
          onSelectAll: (selected, rows, changeRows) =>
            events.push({
              type: "selectAll",
              selected,
              rows: rowRefs(rows, h.eventSelectionKeys),
              changeRows: rowRefs(changeRows),
            }),
          onSelectMultiple: (selected, rows, changeRows) =>
            events.push({
              type: "selectMultiple",
              selected,
              rows: rowRefs(rows, h.eventSelectionKeys),
              changeRows: rowRefs(changeRows),
            }),
          onSelectInvert: (keys) => events.push({ type: "selectInvert", keys }),
          onSelectNone: () => events.push({ type: "selectNone" }),
        }
      : undefined;
  const [transformSelectionColumns, selectedKeySet] = h.scope("selection", () =>
    useSelection(
      {
        prefixCls,
        data: mergedData,
        pageData,
        getRowKey,
        getRecordByKey,
        expandType,
        childrenColumnName,
        locale: tableLocale,
      },
      mergedRowSelection,
    ),
  );
  const isVirtualBody = virtualBodyEnabled(spec, pageData),
    rowClassName = isVirtualBody ? undefined : spec.rowClassName;
  const internalRowClassName = (record, index, indent) => {
    return joinClasses(
      {
        [`${prefixCls}-row-selected`]: selectedKeySet.has(getRowKey(record, index)),
      },
      isFunction(rowClassName) ? rowClassName(record, index, indent) : rowClassName,
    );
  };

  // Pass origin render status into `@rc-component/table`,
  // this can be removed when refactor with `@rc-component/table`
  // We only check when origin props use the expand icon,
  // so DO NOT use `mergedExpandable.expandIcon` directly!
  mergedExpandable.__PARENT_RENDER_ICON__ = expandable?.expandIcon;
  const MergedExpandIcon = useExpandIcon(
    tableLocale,
    components?.ExpandIcon,
    expandable?.expandIcon,
    table?.expandable?.expandIcon,
    expandIcon,
  );
  // Adjust expand icon index, no overwrite expandIconColumnIndex if set.
  if (expandType === "nest" && mergedExpandable.expandIconColumnIndex === undefined) {
    mergedExpandable.expandIconColumnIndex = mergedRowSelection ? 1 : 0;
  } else if (mergedExpandable.expandIconColumnIndex > 0 && mergedRowSelection) {
    mergedExpandable.expandIconColumnIndex -= 1;
  }
  // Indent size
  if (!isNumber(mergedExpandable.indentSize)) {
    mergedExpandable.indentSize = isNumber(indentSize) ? indentSize : 15;
  }
  const [
    expandableConfig,
    expandableType,
    expandedKeys,
    mergedExpandIcon,
    mergedChildrenColumnName,
    onTriggerExpand,
    expandAllInfo,
  ] = h.scope("expand", () =>
    useExpand(
      {
        components: { ExpandIcon: MergedExpandIcon },
        expandable: {
          ...mergedExpandable,
          onExpandAll: (expanded) => events.push({ type: "expandAll", expanded }),
          onExpand: (expanded, row) =>
            events.push({ type: "expand", expanded, row: rowRef(projectRow(row, spec)) }),
          onExpandedRowsChange: (keys) => events.push({ type: "expandedRowsChange", keys }),
        },
      },
      pageData,
      getRowKey,
    ),
  );
  const [columns, leaves, filledScrollX] = h.scope("columns", () =>
      useColumns(
        {
          prefixCls,
          columns: mergedColumns,
          ...expandableConfig,
          expandable: !!expandableConfig.expandedRowRender,
          columnTitle: undefined,
          expandedKeys,
          getRowKey,
          onTriggerExpand,
          expandIcon: mergedExpandIcon,
          ExpandIcon: MergedExpandIcon,
          expandAllInfo,
          direction: spec.direction || "ltr",
          scrollWidth: spec.virtual ? sourceVirtualOptions(spec).scroll.x : null,
          clientWidth: spec.virtual ? metrics.componentWidth || 0 : 0,
        },
        (columns) =>
          transformSelectionColumns(transformFilterColumns(transformSorterColumns(columns))),
      ),
    ),
    sortHandlers = new Map(),
    dropdowns = new Map();
  const flatData = useFlattenRecords(pageData, mergedChildrenColumnName, expandedKeys, getRowKey),
    activeRows = new Set(),
    rowPlans = new Map();
  const rowContext = {
    prefixCls,
    fixedInfoList: [],
    flattenColumns: leaves,
    expandableType,
    expandRowByClick: expandableConfig.expandRowByClick,
    onTriggerExpand,
    indentSize: expandableConfig.indentSize,
    expandIcon: mergedExpandIcon,
    expandedRowRender: expandableConfig.expandedRowRender,
    forceRender: expandableConfig.forceRender,
    expandIconColumnIndex: expandableConfig.expandIconColumnIndex,
    expandedKeys,
    childrenColumnName: mergedChildrenColumnName,
    rowExpandable: expandableConfig.rowExpandable,
    onRow: isVirtualBody ? undefined : spec.onRow,
    rowClassName: internalRowClassName,
  };
  // Virtual rows have no BodyRow hook slots. Only a full plan or an interaction
  // needs their controls; the virtual list renders its own measured window.
  const deferChoices = isVirtualBody && projection === "ssr";
  if (!isVirtualBody || projection === "full" || projection === "ssr")
    for (const [index, item] of flatData.entries()) {
      const scope = `body:${JSON.stringify(item.rowKey)}`;
      activeRows.add(`${scope}/`);
      const info = sourceRowInfo(rowContext, item.record, item.rowKey, index, item.indent),
        expandedMounted = isVirtualBody
          ? !!(info.rowSupportExpand && (expandableConfig.forceRender || info.expanded))
          : h.scope(scope, () =>
              sourceExpandedMounted(
                h,
                info.expanded,
                info.rowSupportExpand,
                expandableConfig.forceRender,
              ),
            ),
        iconIndex = expandableConfig.expandIconColumnIndex || 0,
        cell =
          !isVirtualBody && interactions && iconIndex >= 0 && iconIndex < leaves.length
            ? getCellProps(info, leaves[iconIndex], iconIndex, item.indent, index)
            : undefined,
        iconNode = info.nestExpandable ? findNode(cell?.appendCellNode, "button") : undefined;
      rowPlans.set(item.rowKey, {
        info,
        expandedMounted,
        paddingLeft: findNode(cell?.appendCellNode, "span")?.props.style?.paddingLeft || "",
        iconNode,
      });
    }
  for (const key of Object.keys(state))
    if (
      key.startsWith("body:") &&
      (isVirtualBody || ![...activeRows].some((prefix) => key.startsWith(prefix)))
    )
      delete state[key];
  function walk(list) {
    for (const col of list) {
      const key = getColumnKey(col);
      if (col.onHeaderCell) sortHandlers.set(key, col.onHeaderCell(col));
      if (typeof col.title === "function") {
        const node = findNode(col.title(sorterTitleProps), FilterDropdown);
        if (node)
          dropdowns.set(
            key,
            h.scope(`dropdown:${JSON.stringify(key)}`, () =>
              sourceFilterDropdown(filterSourceProps(node.props, events)),
            ),
          );
      }
      if (col.children) walk(col.children);
    }
  }
  if (interactions && spec.showHeader !== false) walk(columns);
  const selectionColumn = leaves.find(
      (column) => column.className === `${prefixCls}-selection-column`,
    ),
    headerVNode = selectionColumn?.title,
    headerCheckbox = findNode(headerVNode, Checkbox),
    headerOrigin = h.selectionHeaderOrigin,
    rowChecks = new Map();
  function rowCheck(item, index) {
    const node = h.selectionFactory(
      undefined,
      item.record,
      typeof rawSelection.renderCell === "function" ||
        typeof rawSelection.columnTitle === "function"
        ? item.index
        : index,
    ).node;
    return findNode(node, rawSelection.type === "radio" ? Radio : Checkbox);
  }
  if (selectionColumn && !deferChoices && (projection === "full" || projection === "ssr"))
    for (const [index, item] of flatData.entries()) {
      const checkbox = rowCheck(item, index);
      if (checkbox) rowChecks.set(item.record.key, checkbox);
    }
  return {
    columns,
    leaves,
    filledScrollX,
    rowContext,
    h,
    rawSelection,
    sortStates,
    filterStates,
    filters,
    sorter: getSorters(),
    pagination: mergedPagination,
    paginationParam: changeEventInfo.pagination,
    sortedData,
    mergedData,
    pageData,
    selectedKeySet,
    selectionColumn,
    headerCheckbox,
    headerOrigin,
    headerVNode,
    rowChecks,
    rowCheck,
    deferChoices,
    rawSelectionKeys: h.selectionRawKeys,
    selectionPresentation: !!h.selectionPresentation,
    sortHandlers,
    dropdowns,
    flatData,
    rowPlans,
    expandableType,
    expandedKeys,
    expandableConfig,
    onTriggerExpand,
    expandAllInfo,
  };
}

function filterSourceValue(value) {
  if (
    value &&
    typeof value === "object" &&
    ["AntgoFilterContent", "AntgoFilterIcon"].includes(value.type)
  ) {
    if (
      !plain(value.props) ||
      Object.keys(value).some((key) => !["type", "props", "children"].includes(key))
    )
      throw Error("table: invalid filter content marker");
    return viewOps.createElement(
      value.type,
      value.props,
      ...(Object.hasOwn(value, "children") ? [value.children] : []),
    );
  }
  return value;
}
function filterSourceProps(props, events) {
  const column = { ...props.column };
  if (typeof column.filterDropdownProps?.onOpenChange === "function") {
    const original = column.filterDropdownProps.onOpenChange;
    column.filterDropdownProps = {
      ...column.filterDropdownProps,
      onOpenChange: (open) => {
        original(open);
        events.push({ type: "filterOpen", key: props.columnKey, open });
      },
    };
  }
  for (const name of ["filterDropdown", "filterIcon"]) {
    const original = column[name];
    column[name] =
      typeof original === "function"
        ? (...args) => filterSourceValue(original(...args))
        : filterSourceValue(original);
  }
  return { ...props, column };
}
function filterValue(value) {
  if (value === undefined || typeof value === "function") return undefined;
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    typeof value === "number"
  )
    return value;
  if (Array.isArray(value)) return value.map((item) => filterValue(item) ?? null);
  if (typeof value === "object") {
    if (Object.hasOwn(value, "type") && Object.hasOwn(value, "props")) return filterNode(value);
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      const next = filterValue(item);
      if (next !== undefined) out[key] = next;
    }
    return out;
  }
  throw Error("table: invalid filter property");
}
function filterNode(value) {
  if (!value || typeof value !== "object" || !Object.hasOwn(value, "type"))
    throw Error("table: expected filter VNode");
  let type = value.type;
  if (type === FilterSearch || type === FilterDropdownMenuWrapper) {
    const next = type(value.props);
    return next === null ? null : filterNode(next);
  }
  const names = new Map([
    [viewOps.Fragment, "Fragment"],
    [Checkbox, "Checkbox"],
    [Radio, "Radio"],
    [Dropdown, "Dropdown"],
    [Menu, "Menu"],
    [Tree, "Tree"],
    [Input, "Input"],
    [Button, "Button"],
    [Empty, "Empty"],
    [OverrideProvider, "OverrideProvider"],
    [FilterFilled, "FilterFilled"],
    [SearchOutlined, "SearchOutlined"],
  ]);
  if (names.has(type)) type = names.get(type);
  else if (
    typeof type !== "string" ||
    !(/^[a-z][a-z0-9-]*$/.test(type) || ["AntgoFilterContent", "AntgoFilterIcon"].includes(type))
  )
    throw Error("table: unknown filter VNode type");
  const props = {};
  for (const [key, item] of Object.entries(value.props || {})) {
    if (["children", "ref", "key"].includes(key)) continue;
    const next = filterValue(item);
    if (next !== undefined) props[key] = next;
  }
  return {
    type,
    props,
    ...(Object.hasOwn(value.props || {}, "children")
      ? { children: filterValue(value.props.children) }
      : {}),
  };
}
function filterDropdownPlan(key, value) {
  const dropdownProps = {};
  for (const [name, item] of Object.entries(value.mergedDropdownProps)) {
    if (["children", "ref", "key"].includes(name)) continue;
    const next = filterValue(item);
    if (next !== undefined) dropdownProps[name] = next;
  }
  const content = filterNode(value.dropdownContent),
    tree = findNode(value.dropdownContent, Tree),
    treeFilterKeys = [];
  if (tree?.props.filterTreeNode) {
    const walk = (nodes) => {
      for (const node of nodes) {
        if (tree.props.filterTreeNode(node)) treeFilterKeys.push(node.key);
        if (node.children) walk(node.children);
      }
    };
    walk(tree.props.treeData);
  }
  return {
    key,
    open: !!value.mergedVisible,
    selectedKeys: value.getFilteredKeysSync(),
    search: value.searchValue,
    resetDisabled: value.resetDisabled,
    filtered: value.filtered,
    custom: value.custom,
    dropdownProps,
    trigger: filterNode(value.triggerNode),
    content,
    ...(tree ? { treeFilterKeys } : {}),
    ...(value.customProps
      ? {
          customProps: {
            prefixCls: value.customProps.prefixCls,
            selectedKeys: value.customProps.selectedKeys,
            visible: value.customProps.visible,
          },
        }
      : {}),
    ...(value.menuTemplate ? { menuTemplate: filterNode(value.menuTemplate) } : {}),
    ...(value.emptyTemplate ? { emptyTemplate: filterNode(value.emptyTemplate) } : {}),
  };
}
const slotLabels = {
  "BodyRow:3721": "expandedRef",
  "useControlledState:458": "[innerValue, setInnerValue]",
  "useControlledState:551": "layout",
  "useForceUpdate:73": "useForceUpdate",
  "useSyncState:142": "ref",
  "useMultipleSelect:270": "[prevSelectedIndex, setPrevSelectedIndex]",
  "useFilterSorter:10508": "[sortStates, setSortStates]",
  "useFilter:6061": "[filterStates, setFilterStates]",
  "usePagination:821": "[innerPagination, setInnerPagination]",
  "useLazyKVMap:165": "mapCacheRef",
  "useSelection:3328": "preserveRecordsRef",
  "useSelection:3907": "useSelection",
  "useSelection:7157": "useSelection",
  "useExpand:1909": "[innerExpandedKeys, setInnerExpandedKeys]",
  "FilterDropdown:3517": "[visible, setVisible]",
  "FilterDropdown:5106": "effect",
  "FilterDropdown:5398": "[openKeys, setOpenKeys]",
  "FilterDropdown:5558": "[searchValue, setSearchValue]",
  "FilterDropdown:5780": "effect",
};
const columnObjects = new WeakSet();
const plain = (value) =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
export function recordValue(row, childrenColumnName = "children") {
  const value = row.record;
  if (!plain(value) || !Object.hasOwn(value, childrenColumnName) || !Array.isArray(row.children))
    return value;
  return { ...value, [childrenColumnName]: recordValues(row.children, childrenColumnName) };
}
export function recordValues(rows, childrenColumnName = "children") {
  return rows.map((row) => recordValue(row, childrenColumnName));
}
function projectRow(row, spec) {
  return {
    ...row,
    record: recordValue(row, spec.childrenColumnName),
    ...(row.children ? { children: row.children.map((child) => projectRow(child, spec)) } : {}),
  };
}
const validKey = (value) =>
  typeof value === "string" || (typeof value === "number" && Number.isFinite(value));
function assertJSON(value, budget = { left: 200000 }, depth = 0) {
  if (--budget.left < 0 || depth > 64) throw Error("table: JSON budget exceeded");
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
  )
    return;
  if (Array.isArray(value)) {
    for (const item of value) assertJSON(item, budget, depth + 1);
    return;
  }
  if (plain(value)) {
    for (const item of Object.values(value)) assertJSON(item, budget, depth + 1);
    return;
  }
  throw Error("table: record must be finite JSON");
}
function columnMap(spec) {
  const map = new Map();
  function walk(columns) {
    for (const col of columns) {
      if (!plain(col) || !validKey(col.key) || map.has(col.key))
        throw Error("table: columns require unique stable keys");
      map.set(col.key, col);
      columnObjects.add(col);
      if (col.children) {
        if (!Array.isArray(col.children)) throw Error("table: invalid column children");
        walk(col.children);
      }
    }
  }
  walk(spec.columns);
  return map;
}
function validateSpec(spec) {
  if (!plain(spec) || !Array.isArray(spec.rows) || !Array.isArray(spec.columns))
    throw Error("table: rows and columns required");
  if (
    (spec.virtual !== undefined && typeof spec.virtual !== "boolean") ||
    (spec.listItemHeight !== undefined &&
      (typeof spec.listItemHeight !== "number" ||
        !Number.isFinite(spec.listItemHeight) ||
        spec.listItemHeight < 0))
  )
    throw Error("table: invalid virtual configuration");
  columnMap(spec);
  const keys = new Set();
  function walk(rows) {
    for (const row of rows) {
      if (!plain(row) || !validKey(row.key) || keys.has(row.key) || !Object.hasOwn(row, "record"))
        throw Error("table: rows require unique stable keys");
      keys.add(row.key);
      assertJSON(row.record);
      if (row.children !== undefined) {
        if (!Array.isArray(row.children)) throw Error("table: invalid row children");
        walk(row.children);
      }
    }
  }
  walk(spec.rows);
  if (spec.rowSelection) {
    if (
      spec.rowSelection.renderCell !== undefined &&
      typeof spec.rowSelection.renderCell !== "function"
    )
      throw Error("table: invalid selection renderCell");
    if (
      spec.rowSelection.type !== undefined &&
      !["checkbox", "radio"].includes(spec.rowSelection.type)
    )
      throw Error("table: invalid selection type");
    if (
      spec.rowSelection.checkStrictly !== undefined &&
      typeof spec.rowSelection.checkStrictly !== "boolean"
    )
      throw Error("table: invalid checkStrictly");
    if (
      spec.rowSelection.align !== undefined &&
      !["left", "right", "center"].includes(spec.rowSelection.align)
    )
      throw Error("table: invalid selection alignment");
    if (
      spec.rowSelection.selections !== undefined &&
      typeof spec.rowSelection.selections !== "boolean" &&
      (!Array.isArray(spec.rowSelection.selections) ||
        spec.rowSelection.selections.some((item) =>
          typeof item === "string"
            ? !["all", "invert", "none"].includes(item)
            : !plain(item) ||
              !validKey(item.key) ||
              (item.onSelect !== undefined && typeof item.onSelect !== "function"),
        ))
    )
      throw Error("table: invalid selection menu");
    for (const name of ["selectedRowKeys", "defaultSelectedRowKeys"])
      if (
        spec.rowSelection[name] != null &&
        (!Array.isArray(spec.rowSelection[name]) ||
          spec.rowSelection[name].some((key) => !validKey(key)))
      )
        throw Error("table: invalid selected keys");
  }
  if (spec.expandable)
    for (const name of ["expandedRowKeys", "defaultExpandedRowKeys"])
      if (
        spec.expandable[name] != null &&
        (!Array.isArray(spec.expandable[name]) ||
          spec.expandable[name].some((key) => !validKey(key)))
      )
        throw Error("table: invalid expanded keys");
  return spec;
}
function encoded(value, columns, depth = 0) {
  if (depth > 64) throw Error("table: state nesting limit");
  if (value === undefined) return { t: "u" };
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
  )
    return value;
  if (typeof value === "function") throw Error("table: unregistered function in state");
  if (value instanceof Map)
    return {
      t: "m",
      v: Array.from(value, ([key, item]) => [
        encoded(key, columns, depth + 1),
        encoded(item, columns, depth + 1),
      ]),
    };
  if (Array.isArray(value))
    return { t: "a", v: value.map((item) => encoded(item, columns, depth + 1)) };
  if (plain(value)) {
    if (columnObjects.has(value)) {
      if (!columns.has(value.key)) throw Error("table: stale column reference");
      return { t: "c", k: value.key };
    }
    return {
      t: "o",
      v: Object.entries(value).map(([key, item]) => [key, encoded(item, columns, depth + 1)]),
    };
  }
  throw Error("table: unsupported state value");
}
function decoded(value, columns, budget = { left: 200000 }, depth = 0) {
  if (--budget.left < 0 || depth > 64) throw Error("table: state budget exceeded");
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
  )
    return value;
  if (!plain(value) || typeof value.t !== "string") throw Error("table: invalid state marker");
  const exact = (keys) => {
    if (Object.keys(value).length !== keys.length || keys.some((key) => !Object.hasOwn(value, key)))
      throw Error("table: invalid state marker fields");
  };
  if (value.t === "u") {
    exact(["t"]);
    return undefined;
  }
  if (value.t === "c") {
    exact(["t", "k"]);
    if (!columns.has(value.k)) throw Error("table: stale column reference");
    return columns.get(value.k);
  }
  if (value.t === "a") {
    exact(["t", "v"]);
    if (!Array.isArray(value.v)) throw Error("table: invalid state array");
    return value.v.map((item) => decoded(item, columns, budget, depth + 1));
  }
  if (value.t === "o" || value.t === "m") {
    exact(["t", "v"]);
    if (!Array.isArray(value.v)) throw Error("table: invalid state entries");
    const seen = new Set(),
      entries = value.v.map((entry) => {
        if (!Array.isArray(entry) || entry.length !== 2) throw Error("table: invalid state entry");
        const key = value.t === "o" ? entry[0] : decoded(entry[0], columns, budget, depth + 1);
        if ((value.t === "o" && typeof key !== "string") || seen.has(key))
          throw Error("table: duplicate state key");
        seen.add(key);
        return [key, decoded(entry[1], columns, budget, depth + 1)];
      });
    return value.t === "m" ? new Map(entries) : Object.fromEntries(entries);
  }
  throw Error("table: unknown state marker");
}
function stateOutput(memory, spec) {
  const columns = columnMap(spec);
  return {
    version: 1,
    memory: Object.fromEntries(
      Object.entries(memory).map(([key, value]) => [key, encoded(value, columns)]),
    ),
  };
}
function host(memory) {
  let prefix = "",
    dirty = false,
    pending = [];
  const transient = new Map(),
    full = (key) => prefix + key,
    meta = memory.__effects ?? {};
  memory.__effects = meta;
  const signature = (value) =>
      JSON.stringify(value, (_key, item) =>
        typeof item === "function" ? "[function]" : item instanceof Map ? Array.from(item) : item,
      ),
    copy = (value) => value;
  const h = {
    memory,
    get dirty() {
      return dirty;
    },
    reset() {
      dirty = false;
      pending = [];
    },
    scope(key, fn) {
      const prior = prefix;
      prefix += `${key}/`;
      try {
        return fn();
      } finally {
        prefix = prior;
      }
    },
    value(key, initial) {
      key = full(key);
      if (!Object.hasOwn(memory, key))
        memory[key] = typeof initial === "function" ? initial() : copy(initial);
      const set = (next) => {
        const value = typeof next === "function" ? next(memory[key]) : next;
        if (signature(value) !== signature(memory[key])) {
          memory[key] = value;
          dirty = true;
        }
      };
      return [memory[key], set];
    },
    reducer(key, fn, initial) {
      const [value, set] = h.value(key, initial);
      return [value, (action) => set((previous) => fn(previous, action))];
    },
    ref(key, initial) {
      key = full(key);
      if (key.includes("useLazyKVMap:")) {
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
      if (!Object.hasOwn(memory, key)) memory[key] = copy(initial);
      return {
        get current() {
          return memory[key];
        },
        set current(value) {
          memory[key] = value;
        },
      };
    },
    effect(key, fn, deps) {
      h.queue(key, fn, deps, false);
    },
    layout(key, fn, deps) {
      h.queue(key, fn, deps, true);
    },
    queue(key, fn, deps, layout) {
      key = full(key);
      const sig = signature(deps);
      if (deps === undefined || meta[key]?.signature !== sig)
        pending.push({ key, fn, sig, layout, mount: meta[key] === undefined });
    },
    drain() {
      for (const effect of pending.sort((a, b) => Number(b.layout) - Number(a.layout))) {
        meta[effect.key] = { signature: effect.sig };
        effect.fn(effect.mount);
      }
    },
    noteSelectionKeys(keys) {
      h.eventSelectionKeys = keys;
      return keys;
    },
  };
  h.viewOps = {
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useContext: (value) => value,
    Fragment: "__fragment",
    createElement(type, props, ...children) {
      return {
        type,
        props: {
          ...props,
          ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}),
        },
      };
    },
  };
  return h;
}
function sorterInfo(value) {
  if (Array.isArray(value)) return value.map(sorterInfo);
  const { column: _column, ...info } = value;
  return info;
}
function rowRef(row, key = row?.key) {
  if (!validKey(key)) throw Error("table: missing source row key");
  return row === undefined ? { key } : { key, record: row.record };
}
function rowRefs(rows, keys = []) {
  return rows.map((row, index) => rowRef(row, row?.key ?? keys[index]));
}
function findNode(node, type) {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findNode(child, type);
      if (found) return found;
    }
  } else if (node && typeof node === "object") {
    if (node.type === type) return node;
    return findNode(node.props?.children, type);
  }
  return undefined;
}
function sourceColumnKey(column, leaves) {
  if (column.key !== undefined) return column.key;
  const matches = leaves
    .map((leaf, index) =>
      leaf === column || (typeof column.render === "function" && leaf.render === column.render)
        ? index
        : -1,
    )
    .filter((index) => index >= 0);
  if (matches.length !== 1) throw Error("table: original anonymous column has no unique SDK leaf");
  return getColumnsKey(leaves)[matches[0]];
}
function columnTree(columns, leaves) {
  return columns.map((col) => ({
    key: sourceColumnKey(col, leaves),
    ...Object.fromEntries(
      ["fixed", "width", "colSpan", "rowSpan"]
        .filter((key) => col[key] !== undefined)
        .map((key) => [key, col[key]]),
    ),
    ...(col.children ? { children: columnTree(col.children, leaves) } : {}),
    ...(col[INTERNAL_COL_DEFINE] ? { internal: col[INTERNAL_COL_DEFINE] } : {}),
  }));
}
function layoutColumns(api) {
  const leafColumns = api.leaves.map((col) => ({
      key: col.key,
      kind: placeholderRenders.has(col.render)
        ? "placeholder"
        : col === api.selectionColumn
          ? "selection"
          : col[INTERNAL_COL_DEFINE]?.columnType === "EXPAND_COLUMN"
            ? "expand"
            : "data",
      ...(col.dataIndex === undefined ? {} : { dataIndex: col.dataIndex }),
      ...(col.width === undefined ? {} : { width: col.width }),
      ...(col.fixed === undefined ? {} : { fixed: col.fixed }),
      ...(col.align === undefined ? {} : { align: col.align }),
      ...(col[INTERNAL_COL_DEFINE] ? { internal: col[INTERNAL_COL_DEFINE] } : {}),
    })),
    headerRows = parseHeaderRows(api.columns, {}, {}).map((row) =>
      row.map((cell) => ({
        key: cell.key,
        columnKey: sourceColumnKey(cell.column, api.leaves),
        colSpan: cell.colSpan,
        rowSpan: cell.rowSpan,
        colStart: cell.colStart,
        colEnd: cell.colEnd,
        isLeaf: !cell.hasSubColumns,
        hasSubColumns: !!cell.hasSubColumns,
      })),
    );
  return { columnTree: columnTree(api.columns, api.leaves), leafColumns, headerRows };
}
function layoutPlan(api) {
  return { ...layoutColumns(api), pageRows: api.pageData };
}
function selectionRow(row, checkbox) {
  const props = checkbox?.props || {};
  return {
    key: row.key,
    checked: !!props.checked,
    indeterminate: !!props.indeterminate,
    disabled: !!props.disabled,
    ariaLabel: props["aria-label"] || "",
    ...(checkbox ? { control: selectionControl(checkbox) } : {}),
  };
}
function expandAllPlan(api, spec) {
  const info = api.expandAllInfo;
  if (!info) return {};
  const icon = InternalExpandIcon({
    ...info,
    type: "all",
    prefixCls: spec.prefixCls || "ant-table",
    locale: spec.locale || {},
  });
  return {
    all: {
      classNames: classList(icon.props.className),
      ariaLabel: icon.props["aria-label"] || "",
      ariaExpanded: info.expanded,
      expandable: info.expandable,
    },
  };
}
function toPlan(api, spec) {
  const dropdown = findNode(api.headerVNode, SelectionMenu),
    logicalHeader =
      typeof spec.rowSelection?.columnTitle === "function" ? api.headerOrigin : api.headerCheckbox,
    selection = spec.rowSelection
      ? {
          keys: Array.from(api.selectedKeySet),
          ...(typeof spec.rowSelection.renderCell === "function" ||
          typeof spec.rowSelection.columnTitle === "function"
            ? { rawKeys: api.rawSelectionKeys }
            : {}),
          header: {
            checked: !!logicalHeader?.props.checked,
            indeterminate: !!logicalHeader?.props.indeterminate,
            disabled: !!logicalHeader?.props.disabled,
            hidden: !!spec.rowSelection.hideSelectAll,
            ...(typeof spec.rowSelection.columnTitle === "function" && api.h.selectionHeaderOrigin
              ? { originControl: selectionControl(api.h.selectionHeaderOrigin) }
              : {}),
            ...(Object.hasOwn(spec.rowSelection, "columnTitle") &&
            (typeof spec.rowSelection.columnTitle !== "function" || api.h.selectionPresentation)
              ? { title: selectionContent(api.headerVNode) }
              : {}),
            ...(api.headerCheckbox ? { control: selectionControl(api.headerCheckbox) } : {}),
          },
          rows: api.deferChoices
            ? []
            : api.flatData.map((item) =>
                selectionRow(item.record, api.rowChecks.get(item.record.key)),
              ),
          selections: dropdown?.props.menu.items.map((item) => item.key) || [],
        }
      : undefined;
  return {
    ...layoutColumns(api),
    sortedRows: api.sortedData.map((row) => projectRow(row, spec)),
    filteredRows: api.mergedData.map((row) => projectRow(row, spec)),
    pageRows: api.pageData.map((row) => projectRow(row, spec)),
    flatRows: api.flatData.map((item, index) => {
      const row = api.rowPlans.get(item.rowKey),
        info = row.info,
        iconNode =
          row.iconNode ||
          findNode(
            api.leaves
              .find((col) => col[INTERNAL_COL_DEFINE]?.columnType === "EXPAND_COLUMN")
              ?.render?.(undefined, item.record, index),
            "button",
          );
      return {
        ...projectRow(item.record, spec),
        indent: item.indent,
        index,
        renderIndex: item.index,
        expanded: !!info.expanded,
        expandable: !!info.expandable,
        hasNestChildren: !!info.hasNestChildren,
        expandedMounted: row.expandedMounted,
        expandIconColumnIndex: api.expandableConfig.expandIconColumnIndex || 0,
        paddingLeft: row.paddingLeft,
        ...(iconNode
          ? {
              icon: {
                classNames: classList(iconNode.props.className),
                ariaLabel: iconNode.props["aria-label"] || "",
                ariaExpanded: !!iconNode.props["aria-expanded"],
              },
            }
          : {}),
      };
    }),
    expansion: {
      ...expandAllPlan(api, spec),
      type: api.expandableType,
      keys: [...api.expandedKeys],
      expandRowByClick: !!api.expandableConfig.expandRowByClick,
      indentSize: api.expandableConfig.indentSize,
    },
    sortStates: api.sortStates.map(({ key, sortOrder, multiplePriority }) => ({
      key,
      sortOrder,
      multiplePriority,
    })),
    filters: api.filters,
    filterStates: api.filterStates.map(({ key, filteredKeys, forceFiltered }) => ({
      key,
      filteredKeys,
      forceFiltered,
    })),
    sorter: sorterInfo(api.sorter),
    pagination: {
      enabled: spec.pagination !== false,
      ...(api.pagination.current === undefined ? {} : { current: api.pagination.current }),
      ...(api.pagination.pageSize === undefined ? {} : { pageSize: api.pagination.pageSize }),
      ...(api.pagination.total === undefined ? {} : { total: api.pagination.total }),
      param: api.paginationParam,
    },
    ...(selection ? { selection } : {}),
    filterDropdowns: Array.from(api.dropdowns, ([key, value]) => filterDropdownPlan(key, value)),
  };
}
function execute(memory, spec, events = [], projection = "full") {
  const h = host(memory);
  let api;
  for (let count = 0; count < 12; count++) {
    h.reset();
    api = renderSource(memory, spec, h, events, true, {}, projection);
    h.drain();
    if (!h.dirty) return { h, api };
  }
  throw Error("table: source effects did not settle");
}
function initialize(spec, withPlan, metrics) {
  validateSpec(spec);
  if (spec.virtual) spec = presentationShape(spec);
  const memory = {},
    { api } = execute(memory, spec, [], withPlan ? "ssr" : "state");
  const state = stateOutput(memory, spec);
  if (!withPlan) return state;
  const plan = toPlan(api, spec);
  // The initial virtual render already resolved the original column widths.
  // Pass this exact frame to the layout code without rendering its data twice.
  if (spec.virtual && metrics && metrics.componentWidth !== undefined)
    return { state, plan, layout: layout(plan, spec, metrics) };
  if (spec.virtual && metrics)
    return {
      state,
      plan,
      layout: sourceLayout(
        plan,
        { ...spec, scroll: { ...spec.scroll, x: api.filledScrollX } },
        metrics,
        undefined,
        { leaves: api.leaves, columns: api.columns, layout: true },
      ),
    };
  return { state, plan };
}
export function initial(spec) {
  return initialize(spec, false);
}
export function initialPlan(spec, metrics) {
  return initialize(spec, true, metrics);
}
function checkSlot(key, value) {
  const label = slotLabels[key.slice(key.lastIndexOf("/") + 1)] || "";
  const keys = (array) => Array.isArray(array) && array.every(validKey);
  const columnStates = (rows, fields) => {
    if (!Array.isArray(rows)) throw Error("table: invalid column states");
    const seen = new Set();
    for (const row of rows) {
      if (
        !plain(row) ||
        Object.keys(row).some((field) => !fields.includes(field)) ||
        !validKey(row.key) ||
        !columnObjects.has(row.column) ||
        row.key !== getColumnKey(row.column) ||
        seen.has(row.key)
      )
        throw Error("table: inconsistent column state");
      seen.add(row.key);
    }
  };
  if (label === "expandedRef") {
    if (typeof value !== "boolean") throw Error("table: invalid expanded row mount state");
  } else if (label.includes("innerExpandedKeys")) {
    if (!keys(value)) throw Error("table: invalid expansion state");
  } else if (label.includes("sortStates")) {
    columnStates(value, ["column", "key", "sortOrder", "multiplePriority"]);
    if (
      !Array.isArray(value) ||
      value.some(
        (row) =>
          !plain(row) ||
          !validKey(row.key) ||
          !plain(row.column) ||
          (row.sortOrder !== undefined &&
            row.sortOrder !== null &&
            !["ascend", "descend"].includes(row.sortOrder)) ||
          (row.multiplePriority !== false && typeof row.multiplePriority !== "number"),
      )
    )
      throw Error("table: invalid sorter state");
  } else if (label.includes("filterStates")) {
    columnStates(value, ["column", "key", "filteredKeys", "forceFiltered"]);
    if (
      !Array.isArray(value) ||
      value.some(
        (row) =>
          !plain(row) ||
          !validKey(row.key) ||
          !plain(row.column) ||
          (row.forceFiltered !== undefined && typeof row.forceFiltered !== "boolean") ||
          (row.filteredKeys != null &&
            (!Array.isArray(row.filteredKeys) ||
              row.filteredKeys.some((key) => !validKey(key) && typeof key !== "boolean"))),
      )
    )
      throw Error("table: invalid filter state");
  } else if (label.includes("innerPagination")) {
    if (
      !plain(value) ||
      Object.keys(value).some((key) => !["current", "pageSize"].includes(key)) ||
      Object.values(value).some(
        (item) => item !== undefined && (typeof item !== "number" || !Number.isFinite(item)),
      )
    )
      throw Error("table: invalid page state");
  } else if (label.includes("innerValue")) {
    if (value != null && !keys(value)) throw Error("table: invalid selected keys");
  } else if (label === "preserveRecordsRef") {
    if (!(value instanceof Map)) throw Error("table: invalid selected cache");
    for (const [key, row] of value)
      if (
        !validKey(key) ||
        (row !== undefined && (!plain(row) || row.key !== key || !Object.hasOwn(row, "record")))
      )
        throw Error("table: invalid cached record");
  } else if (label.includes("prevSelectedIndex")) {
    if (value !== null && (!Number.isSafeInteger(value) || value < 0))
      throw Error("table: invalid shift frontier");
  } else if (label.includes("visible")) {
    if (typeof value !== "boolean") throw Error("table: invalid filter visibility");
  } else if (label.includes("searchValue")) {
    if (typeof value !== "string") throw Error("table: invalid filter search");
  } else if (label === "ref" || label.includes("openKeys")) {
    if (!Array.isArray(value) || value.some((key) => !validKey(key) && typeof key !== "boolean"))
      throw Error("table: invalid filter keys");
  } else if (label.includes("forceUpdate")) {
    if (!Number.isSafeInteger(value) || value < 0) throw Error("table: invalid force counter");
  }
}
export function readState(value, spec) {
  validateSpec(spec);
  if (spec.virtual) spec = presentationShape(spec);
  if (
    !plain(value) ||
    Object.keys(value).length !== 2 ||
    value.version !== 1 ||
    !plain(value.memory) ||
    !Object.hasOwn(value, "version") ||
    !Object.hasOwn(value, "memory")
  )
    throw Error("table: invalid state envelope");
  const fresh = initial(spec),
    expected = Object.keys(fresh.memory).filter((key) => !key.startsWith("body:")),
    actual = Object.keys(value.memory).filter((key) => !key.startsWith("body:"));
  const rowSlots = new Set();
  function visit(rows) {
    for (const row of rows) {
      rowSlots.add(`body:${JSON.stringify(row.key)}/BodyRow:3721`);
      if (row.children) visit(row.children);
    }
  }
  visit(spec.rows);
  if (
    Object.keys(value.memory).some((key) => key.startsWith("body:") && !rowSlots.has(key)) ||
    actual.length !== expected.length ||
    expected.some((key) => !Object.hasOwn(value.memory, key))
  )
    throw Error("table: stale or incomplete state slots");
  const columns = columnMap(spec),
    memory = Object.fromEntries(
      Object.entries(value.memory).map(([key, value]) => [key, decoded(value, columns)]),
    );
  for (const [key, item] of Object.entries(memory)) {
    if (key === "__effects") {
      if (!plain(item)) throw Error("table: invalid effect state");
      const freshEffects = decoded(fresh.memory.__effects, columns),
        names = Object.keys(freshEffects);
      if (
        Object.keys(item).length !== names.length ||
        names.some((name) => !Object.hasOwn(item, name))
      )
        throw Error("table: invalid effect keys");
      for (const state of Object.values(item))
        if (
          !plain(state) ||
          Object.keys(state).length !== 1 ||
          !Object.hasOwn(state, "signature") ||
          (state.signature !== undefined && typeof state.signature !== "string")
        )
          throw Error("table: invalid effect marker");
    } else checkSlot(key, item);
  }
  renderSource(memory, spec, host(memory), [], true, {}, "state");
  return stateOutput(memory, spec);
}
function inputMemory(state, spec, shapeSpec = spec) {
  const checked = readState(state, shapeSpec),
    columns = columnMap(spec);
  return Object.fromEntries(
    Object.entries(checked.memory).map(([key, value]) => [key, decoded(value, columns)]),
  );
}
export function filterPresentation(state, spec) {
  return plan(state, spec).filterDropdowns;
}
export function plan(state, spec) {
  if (spec.virtual) spec = presentationShape(spec);
  const memory = inputMemory(state, spec),
    h = host(memory);
  h.reset();
  return toPlan(renderSource(memory, spec, h, []), spec);
}
export function transition(state, actions, spec) {
  if (spec.virtual) spec = presentationShape(spec);
  const memory = inputMemory(state, spec),
    events = [],
    h = host(memory);
  h.reset();
  let api = renderSource(memory, spec, h, events);
  for (const action of Array.isArray(actions) ? actions : [actions]) {
    if (action.type === "expandAll") {
      if (!api.expandAllInfo) throw Error("table: expand all unavailable");
      api.expandAllInfo.onClick({ stopPropagation() {} });
    } else if (action.type === "expand" || action.type === "rowClick") {
      const row = api.flatData.find((item) => item.rowKey === action.key);
      if (!row) throw Error("table: unavailable expansion row");
      if (action.type === "rowClick") api.rowPlans.get(action.key).info.rowProps.onClick({});
      else if (api.rowPlans.get(action.key).info.expandable) api.onTriggerExpand(row.record);
    } else if (action.type === "sort") {
      const header = api.sortHandlers.get(action.key);
      if (!header?.onClick) throw Error("table: unavailable sorter");
      header.onClick({});
    } else if (action.type === "paginate") {
      if (spec.pagination === false) throw Error("table: pagination is disabled");
      api.pagination.onChange(
        action.current,
        action.pageSize,
        action.recommendPage === undefined ? undefined : { recommendPage: action.recommendPage },
      );
    } else if (action.type.startsWith("filter")) {
      const dropdown = api.dropdowns.get(action.key);
      if (!dropdown) throw Error("table: unavailable filter");
      if (action.type === "filterOpen")
        dropdown.onDropdownOpenChange(action.open, { source: "trigger" });
      else if (action.type === "filterKeys") dropdown.onSelectKeys({ selectedKeys: action.keys });
      else if (action.type === "filterSearch")
        dropdown.onSearch({ target: { value: action.search } });
      else if (action.type === "filterConfirm")
        dropdown.doFilter({ closeDropdown: action.closeDropdown ?? true });
      else if (action.type === "filterClose") dropdown.triggerOpen(false);
      else if (action.type === "filterTreeCheck")
        dropdown.onCheck(action.keys, { node: { key: action.nodeKey }, checked: action.checked });
      else if (action.type === "filterCheckAll")
        dropdown.onCheckAll({ target: { checked: action.checked } });
      else if (action.type === "filterMenuOpen") dropdown.onOpenChange(action.keys);
      else if (action.type === "filterReset")
        dropdown.onReset({
          confirm: action.confirm ?? false,
          closeDropdown: action.closeDropdown ?? false,
        });
      else throw Error("table: unsupported filter action");
    } else if (action.type === "selectRow") {
      const checkbox = api.rowChecks.get(action.key);
      if (!checkbox) throw Error("table: unavailable row selection");
      if (!checkbox.props.disabled)
        checkbox.props.onChange({
          nativeEvent: Object.hasOwn(action, "nativeEvent")
            ? action.nativeEvent
            : { shiftKey: !!action.shiftKey },
        });
    } else if (action.type === "selectAll") {
      const checkbox =
        api.headerCheckbox ??
        (typeof spec.rowSelection?.columnTitle === "function" ? api.headerOrigin : undefined);
      if (!checkbox || typeof checkbox.props.onChange !== "function")
        throw Error("table: unavailable header selection");
      if (!checkbox.props.disabled) checkbox.props.onChange({});
    } else if (action.type === "selection") {
      const dropdown = findNode(api.headerVNode, SelectionMenu),
        item = dropdown?.props.menu.items.find((item) => item.key === action.key);
      if (!item) throw Error("table: unavailable selection action");
      item.onClick();
    } else if (action.type !== "sync") throw Error("table: unsupported action");
  }
  const settled = execute(memory, spec, events);
  api = settled.api;
  return {
    state: stateOutput(memory, spec),
    plan: toPlan(api, spec),
    events: events.map((event) =>
      event.type === "change"
        ? {
            ...event,
            extra: {
              ...event.extra,
              currentDataSource: event.extra.currentDataSource.map((row) => projectRow(row, spec)),
            },
          }
        : event,
    ),
  };
}
export function scrollTo(body, config, rows) {
  const scrollBodyRef = { current: body },
    mergedData = rows,
    rowKey = "key",
    viewOps = { useMemo: (fn) => fn() };
  const getRowKey = viewOps.useMemo(() => {
    if (typeof rowKey === "function") {
      return rowKey;
    }
    return (record) => {
      const key = record?.[rowKey];

      return key;
    };
  }, [rowKey]);
  const nativeScrollTo = (config) => {
    if (scrollBodyRef.current instanceof HTMLElement) {
      // Native scroll
      const { index, top, key, offset, align = "nearest" } = config;
      if (validNumberValue(top)) {
        // In top mode, offset is ignored
        scrollBodyRef.current?.scrollTo({
          top,
        });
      } else {
        const mergedKey = key ?? getRowKey(mergedData[index]);
        const targetElement = scrollBodyRef.current.querySelector(`[data-row-key="${mergedKey}"]`);
        if (targetElement) {
          targetElement.scrollIntoView({
            block: align,
          });
          if (offset) {
            const container = scrollBodyRef.current;
            container.scrollTo({
              top: container.scrollTop + offset,
            });
          }
        }
      }
    } else if (scrollBodyRef.current?.scrollTo) {
      // Pass to proxy
      scrollBodyRef.current.scrollTo(config);
    }
  };
  return nativeScrollTo(config);
}
function useColumnWidth(colWidths, columCount) {
  return useMemo(() => {
    const cloneColumns = [];
    for (let i = 0; i < columCount; i += 1) {
      const val = colWidths[i];
      if (val !== undefined) {
        cloneColumns[i] = val;
      } else {
        return null;
      }
    }
    return cloneColumns;
  }, [colWidths.join("_"), columCount]);
}
function sourceColGroup(props, tableLayout) {
  const _extends = Object.assign;
  const { colWidths, columns, columCount } = props;
  const cols = [];
  const len = columCount || columns.length;
  // Only insert col with width & additional props
  // Skip if rest col do not have any useful info
  let mustInsert = false;
  for (let i = len - 1; i >= 0; i -= 1) {
    const width = colWidths[i];
    const column = columns?.[i];
    let additionalProps;
    let minWidth;
    if (column) {
      additionalProps = column[INTERNAL_COL_DEFINE];
      // fixed will cause layout problems
      if (tableLayout === "auto") {
        minWidth = column.minWidth;
      }
    }
    if (width || minWidth || additionalProps || mustInsert) {
      const { columnType, ...restAdditionalProps } = additionalProps || {};
      cols.unshift(
        viewOps.createElement(
          "col",
          Object.assign(
            {
              key: i,
              style: {
                width,
                minWidth,
              },
            },
            restAdditionalProps,
          ),
        ),
      );
      mustInsert = true;
    }
  }
  return cols.length > 0 ? viewOps.createElement("colgroup", null, cols) : null;
}
function fixedCell(info, prefixCls, allColumnsFixedLeft, scrollInfo) {
  const {
      fixStart,
      fixEnd,
      fixedStartShadow,
      fixedEndShadow,
      offsetFixedStartShadow,
      offsetFixedEndShadow,
      zIndex,
      zIndexReverse,
      isSticky,
    } = info,
    cellPrefixCls = `${prefixCls}-cell`,
    useContext = (_context, fn) => fn({ scrollInfo }),
    TableContext = false,
    ellipsis = false,
    appendNode = false,
    legacyCellProps = undefined,
    hovering = false; // ====================== Fixed =======================
  const fixedStyle = {};
  const isFixStart = typeof fixStart === "number" && !allColumnsFixedLeft;
  const isFixEnd = typeof fixEnd === "number" && !allColumnsFixedLeft;
  const [showFixStartShadow, showFixEndShadow] = useContext(TableContext, ({ scrollInfo }) => {
    if (!isFixStart && !isFixEnd) {
      return [false, false];
    }
    const [absScroll, scrollWidth] = scrollInfo;
    const showStartShadow =
      (isFixStart && fixedStartShadow && absScroll) -
        // For precision, we not show shadow by default which has better user experience.
        offsetFixedStartShadow >=
      1;
    const showEndShadow =
      (isFixEnd && fixedEndShadow && scrollWidth - absScroll) -
        // Same as above
        offsetFixedEndShadow >
      1;
    return [showStartShadow, showEndShadow];
  });
  if (isFixStart) {
    fixedStyle.insetInlineStart = fixStart;
    fixedStyle["--z-offset"] = zIndex;
    fixedStyle["--z-offset-reverse"] = zIndexReverse;
  }
  if (isFixEnd) {
    fixedStyle.insetInlineEnd = fixEnd;
    fixedStyle["--z-offset"] = zIndex;
    fixedStyle["--z-offset-reverse"] = zIndexReverse;
  }
  return {
    info,
    style: fixedStyle,
    classes: Object.fromEntries(
      Object.entries({
        // Fixed
        [`${cellPrefixCls}-fix`]: isFixStart || isFixEnd,
        [`${cellPrefixCls}-fix-start`]: isFixStart,
        [`${cellPrefixCls}-fix-end`]: isFixEnd,
        // Fixed shadow
        [`${cellPrefixCls}-fix-start-shadow`]: fixedStartShadow,
        [`${cellPrefixCls}-fix-start-shadow-show`]: fixedStartShadow && showFixStartShadow,
        [`${cellPrefixCls}-fix-end-shadow`]: fixedEndShadow,
        [`${cellPrefixCls}-fix-end-shadow-show`]: fixedEndShadow && showFixEndShadow,
        [`${cellPrefixCls}-ellipsis`]: ellipsis,
        [`${cellPrefixCls}-with-append`]: appendNode,
        [`${cellPrefixCls}-fix-sticky`]: (isFixStart || isFixEnd) && isSticky,
        [`${cellPrefixCls}-row-hover`]: !legacyCellProps && hovering,
      }).map(([key, value]) => [key, !!value]),
    ),
  };
}
function expandedStyle(
  isEmpty,
  horizonScroll,
  componentWidth,
  fixColumn,
  fixHeader,
  scrollbarSize,
  stickyOffset = 0,
) {
  return (isEmpty ? horizonScroll && componentWidth : fixColumn)
    ? {
        width: componentWidth - stickyOffset - (fixHeader && !isEmpty ? scrollbarSize : 0),
        position: "sticky",
        left: stickyOffset,
        overflow: "hidden",
      }
    : {};
}
export function wheelScroll(scrollLeft, deltaX, scrollWidth, clientWidth, direction = "ltr") {
  const maxScrollWidth = scrollWidth - clientWidth;
  let nextScroll = scrollLeft + deltaX;
  if (direction === "rtl") {
    nextScroll = Math.max(-maxScrollWidth, nextScroll);
    nextScroll = Math.min(0, nextScroll);
  } else {
    nextScroll = Math.min(maxScrollWidth, nextScroll);
    nextScroll = Math.max(0, nextScroll);
  }
  return nextScroll;
}

function columnPlans(node) {
  const colgroup = findNode(node, "colgroup");
  if (!colgroup) return [];
  const children = Array.isArray(colgroup.props.children)
    ? colgroup.props.children
    : [colgroup.props.children];
  return children.map((col) => ({
    index: col.props.key,
    ...(col.props.style.width === undefined ? {} : { width: col.props.style.width }),
    ...(col.props.style.minWidth === undefined ? {} : { minWidth: col.props.style.minWidth }),
    ...(col.props.className ? { className: col.props.className } : {}),
  }));
}
function headerPlan(columns, leaves) {
  return parseHeaderRows(columns, {}, {}).map((row) =>
    row.map((cell) => ({
      key: cell.key,
      columnKey: sourceColumnKey(cell.column, leaves),
      colSpan: cell.colSpan,
      rowSpan: cell.rowSpan,
      colStart: cell.colStart,
      colEnd: cell.colEnd,
      isLeaf: !cell.hasSubColumns,
      hasSubColumns: !!cell.hasSubColumns,
      ...(cell.column.scrollbar ? { scrollbar: true } : {}),
    })),
  );
}
const definedStyle = (value) =>
  Object.fromEntries(Object.entries(value || {}).filter(([, value]) => value !== undefined));
export function stickyInfo(sticky, prefixCls = "ant-table") {
  if (
    sticky !== undefined &&
    typeof sticky !== "boolean" &&
    (!plain(sticky) ||
      Object.entries(sticky).some(
        ([key, value]) =>
          !["offsetHeader", "offsetSummary", "offsetScroll"].includes(key) ||
          (value !== undefined && (typeof value !== "number" || !Number.isFinite(value))),
      ))
  )
    throw Error("table: invalid sticky configuration");
  const defaultContainer = null,
    viewOps = { useMemo: (fn) => fn() };
  /** Sticky header hooks */
  function useSticky(sticky, prefixCls) {
    const {
      offsetHeader = 0,
      offsetSummary = 0,
      offsetScroll = 0,
      getContainer = () => defaultContainer,
    } = typeof sticky === "object" ? sticky : {};
    const container = getContainer() || defaultContainer;
    const isSticky = !!sticky;
    return viewOps.useMemo(() => {
      return {
        isSticky,
        stickyClassName: isSticky ? `${prefixCls}-sticky-holder` : "",
        offsetHeader,
        offsetSummary,
        offsetScroll,
        container,
      };
    }, [isSticky, offsetScroll, offsetHeader, offsetSummary, prefixCls, container]);
  }

  const { container, ...info } = useSticky(sticky, prefixCls);
  return info;
}
function sourceLayout(plan, spec, metrics = {}, summary, projection) {
  if (spec.virtual && !projection) {
    const h = host({}),
      api = renderSource(
        {},
        presentationShape({
          ...spec,
          rows: plan.pageRows,
          pagination: false,
          expandable: { ...spec.expandable, expandedRowKeys: plan.expansion.keys },
        }),
        h,
        [],
        false,
        metrics,
      );
    const p = layoutPlan(api);
    return sourceLayout(
      p,
      { ...spec, scroll: { ...spec.scroll, x: api.filledScrollX } },
      metrics,
      summary,
      { leaves: api.leaves, columns: api.columns, layout: true },
    );
  }
  for (const [name, value] of Object.entries(metrics)) {
    if (name === "widths") {
      if (
        !Array.isArray(value) ||
        value.length > plan.leafColumns.length ||
        value.some(
          (width) =>
            width !== undefined &&
            (typeof width !== "number" || !Number.isFinite(width) || width < 0),
        )
      )
        throw Error("table: invalid measured column widths");
    } else if (
      !["componentWidth", "scrollbarSize", "scrollLeft", "scrollWidth", "clientWidth"].includes(
        name,
      ) ||
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      (name !== "scrollLeft" && value < 0)
    )
      throw Error("table: invalid layout metrics");
  }
  const prefixCls = spec.prefixCls || "ant-table",
    direction = spec.direction || "ltr",
    scroll = spec.virtual ? sourceVirtualOptions(spec).scroll : spec.scroll,
    mergedScrollX = scroll?.x,
    flattenColumns = (projection?.leaves || plan.leafColumns).map((col) => ({
      ...col,
      ...(col.internal ? { [INTERNAL_COL_DEFINE]: col.internal } : {}),
    })),
    columns = projection?.columns || spec.columns,
    expandableConfig = spec.expandable || {},
    hasData = plan.pageRows.length > 0,
    { isSticky, offsetHeader, offsetSummary, offsetScroll, stickyClassName } = stickyInfo(
      spec.sticky,
      prefixCls,
    ),
    tableLayout = spec.tableLayout,
    colWidths = virtualBodyEnabled(spec, plan.pageRows)
      ? sourceVirtualColumns(flattenColumns).map(([, width]) => width)
      : flattenColumns.map((_, index) => metrics.widths?.[index]),
    componentWidth = metrics.componentWidth || 0,
    scrollbarSize = spec.virtual ? 0 : metrics.scrollbarSize || 0,
    useInternalHooks = !!spec.virtual,
    tailor = !!spec.virtual;
  const fixHeader = scroll && isNonNullable(scroll.y);
  const horizonScroll = (scroll && isNonNullable(mergedScrollX)) || Boolean(expandableConfig.fixed);
  const fixColumn = horizonScroll && flattenColumns.some(({ fixed }) => fixed);
  // Scroll
  let scrollXStyle;
  let scrollYStyle;
  let scrollTableStyle;
  if (fixHeader) {
    scrollYStyle = {
      overflowY: hasData ? "scroll" : "auto",
      maxHeight: scroll.y,
    };
  }
  if (horizonScroll) {
    scrollXStyle = {
      overflowX: "auto",
    };
    // When no vertical scrollbar, should hide it
    // https://github.com/ant-design/ant-design/pull/20705
    // https://github.com/ant-design/ant-design/issues/21879
    if (!fixHeader) {
      scrollYStyle = {
        overflowY: "hidden",
      };
    }
    scrollTableStyle = {
      width: mergedScrollX === true ? "auto" : mergedScrollX,
      minWidth: "100%",
    };
  }
  const mergedTableLayout = (() => {
    if (tableLayout) {
      return tableLayout;
    }
    // https://github.com/ant-design/ant-design/issues/25227
    // When scroll.x is max-content, no need to fix table layout
    // it's width should stretch out to fit content
    if (fixColumn) {
      return mergedScrollX === "max-content" ? "auto" : "fixed";
    }
    if (fixHeader || isSticky || flattenColumns.some(({ ellipsis }) => ellipsis)) {
      return "fixed";
    }
    return "auto";
  })();
  const stickyOffsets = useStickyOffsets(colWidths, flattenColumns),
    allColumnsFixedLeft = flattenColumns.every((col) => col.fixed === "start");
  let scrollInfo = [0, 0],
    shadowStart = false,
    shadowEnd = false;
  const setScrollInfo = (fn) => {
      scrollInfo = fn(scrollInfo);
    },
    setShadowStart = (value) => {
      shadowStart = value;
    },
    setShadowEnd = (value) => {
      shadowEnd = value;
    },
    mergedScrollLeft = metrics.scrollLeft || 0,
    currentTarget = {
      scrollLeft: mergedScrollLeft,
      scrollWidth: metrics.scrollWidth || 0,
      clientWidth: metrics.clientWidth || 0,
    },
    scrollHeaderRef = { current: currentTarget };
  (() => {
    const measureTarget = currentTarget || scrollHeaderRef.current;
    if (measureTarget) {
      const scrollWidth =
        // Should use mergedScrollX in virtual table(useInternalHooks && tailor === true)
        useInternalHooks && tailor && typeof mergedScrollX === "number"
          ? mergedScrollX
          : measureTarget.scrollWidth;
      const clientWidth = measureTarget.clientWidth;
      const absScrollStart = Math.abs(mergedScrollLeft);
      setScrollInfo((ori) => {
        const nextScrollInfo = [absScrollStart, scrollWidth - clientWidth];
        return isEqual(ori, nextScrollInfo) ? ori : nextScrollInfo;
      });
      // There is no space to scroll
      if (scrollWidth === clientWidth) {
        setShadowStart(false);
        setShadowEnd(false);
        return;
      }
      setShadowStart(absScrollStart > 0);
      setShadowEnd(absScrollStart < scrollWidth - clientWidth - 1);
    }
  })();
  const combinationScrollBarSize = isSticky && !fixHeader ? 0 : scrollbarSize,
    columCount = flattenColumns.length,
    noData = !hasData;
  // Add scrollbar column
  const lastColumn = flattenColumns[flattenColumns.length - 1];
  const ScrollBarColumn = {
    fixed: lastColumn ? lastColumn.fixed : null,
    scrollbar: true,
    onHeaderCell: () => ({
      className: `${prefixCls}-cell-scrollbar`,
    }),
  };
  const columnsWithScrollbar = useMemo(
    () => (combinationScrollBarSize ? [...columns, ScrollBarColumn] : columns),
    [combinationScrollBarSize, columns],
  );
  const flattenColumnsWithScrollbar = useMemo(
    () => (combinationScrollBarSize ? [...flattenColumns, ScrollBarColumn] : flattenColumns),
    [combinationScrollBarSize, flattenColumns],
  );
  // Calculate the sticky offsets
  const headerStickyOffsets = useMemo(() => {
    const { start, end } = stickyOffsets;
    return {
      ...stickyOffsets,
      // left:
      //   direction === 'rtl' ? [...left.map(width => width + combinationScrollBarSize), 0] : left,
      // right:
      //   direction === 'rtl' ? right : [...right.map(width => width + combinationScrollBarSize), 0],
      start: start,
      end: [...end.map((width) => width + combinationScrollBarSize), 0],
      isSticky,
    };
  }, [combinationScrollBarSize, stickyOffsets, isSticky]);
  const mergedColumnWidth = useColumnWidth(colWidths, columCount);
  const isColGroupEmpty = useMemo(() => {
    // use original ColGroup if no data or no calculated column width, otherwise use calculated column width
    // Return original colGroup if no data, or mergedColumnWidth is empty, or all widths are falsy
    const noWidth = !mergedColumnWidth?.length || mergedColumnWidth.every((w) => !w);
    return noData || noWidth;
  }, [noData, mergedColumnWidth]);
  const bodyColGroup = columnPlans(
      sourceColGroup(
        { colWidths: flattenColumns.map((col) => col.width), columns: flattenColumns },
        mergedTableLayout,
      ),
    ),
    headerColGroup =
      !(fixHeader || isSticky) || isColGroupEmpty
        ? bodyColGroup
        : columnPlans(
            sourceColGroup(
              {
                colWidths: [...mergedColumnWidth, combinationScrollBarSize],
                columCount: columCount + 1,
                columns: flattenColumnsWithScrollbar,
              },
              mergedTableLayout,
            ),
          );
  // Header structure is the same original grouped matrix, plus the source scrollbar leaf.
  const baseHeaderRows = plan.headerRows,
    headerRows =
      (fixHeader || isSticky) && combinationScrollBarSize
        ? (() => {
            const roots = plan.columnTree;
            return headerPlan([...roots, ScrollBarColumn], flattenColumnsWithScrollbar);
          })()
        : baseHeaderRows;
  if (projection?.capture)
    return projection.capture({
      prefixCls,
      flattenColumns,
      columns,
      headerColumns: columnsWithScrollbar,
      headerLeaves: flattenColumnsWithScrollbar,
      stickyOffsets,
      headerStickyOffsets,
      headerRows,
      fixHeader,
      isSticky,
      scrollInfo,
      allColumnsFixedLeft,
      colWidths,
    });
  if (summary !== undefined)
    return sourceSummary(summary, {
      prefixCls,
      showHeader: spec.showHeader,
      fixHeader,
      isSticky,
      flattenColumns,
      stickyOffsets,
      flattenColumnsWithScrollbar,
      headerStickyOffsets,
      scrollInfo,
      allColumnsFixedLeft,
      headerColGroup,
      bodyColGroup,
      stickyClassName,
      offsetHeader,
      offsetSummary,
      offsetScroll,
      tableLayout: mergedTableLayout,
      scrollX: mergedScrollX,
      virtualBody: virtualBodyEnabled(spec, plan.pageRows),
    });
  const headerHolder = sourceHolder(
    `${prefixCls}-header`,
    {
      isSticky,
      stickyClassName,
      offsetHeader,
      tableLayout: mergedTableLayout,
      scrollX: mergedScrollX,
    },
    true,
  );
  const style = undefined;
  const tableStyle = {
    ...style,
  };
  // Add css var for sticky header `zIndex` calc
  if (isSticky) {
    tableStyle["--columns-count"] = flattenColumns.length;
  }
  return {
    isSticky,
    stickyClassName,
    offsetHeader,
    offsetSummary,
    offsetScroll,
    headerHolderClass: headerHolder.className,
    headerHolderStyle: headerHolder.style,
    sectionStyle: definedStyle(tableStyle),
    fixHeader: !!fixHeader,
    horizonScroll: !!horizonScroll,
    fixColumn: !!fixColumn,
    measureColumnWidth: !!(fixHeader || horizonScroll || isSticky),
    tableLayout: mergedTableLayout,
    scrollXStyle: definedStyle(scrollXStyle),
    scrollYStyle: definedStyle(scrollYStyle),
    scrollTableStyle: definedStyle(scrollTableStyle),
    classes: Object.fromEntries(
      Object.entries({
        [`${prefixCls}-rtl`]: direction === "rtl",
        [`${prefixCls}-fix-start-shadow`]: horizonScroll,
        [`${prefixCls}-fix-end-shadow`]: horizonScroll,
        [`${prefixCls}-fix-start-shadow-show`]: horizonScroll && shadowStart,
        [`${prefixCls}-fix-end-shadow-show`]: horizonScroll && shadowEnd,
        [`${prefixCls}-layout-fixed`]: tableLayout === "fixed",
        [`${prefixCls}-fixed-header`]: fixHeader,
        /** No used but for compatible */
        [`${prefixCls}-fixed-column`]: fixColumn,
        [`${prefixCls}-scroll-horizontal`]: horizonScroll,
        [`${prefixCls}-has-fix-start`]: flattenColumns[0]?.fixed,
        [`${prefixCls}-has-fix-end`]: flattenColumns[flattenColumns.length - 1]?.fixed === "end",
      }).map(([key, value]) => [key, !!value]),
    ),
    scrollInfo,
    shadowStart,
    shadowEnd,
    stickyOffsets,
    bodyColGroup,
    headerColGroup,
    headerRows,
    bodyFixed: flattenColumns.map((_, index) =>
      fixedCell(
        getCellFixedInfo(index, index, flattenColumns, stickyOffsets),
        prefixCls,
        allColumnsFixedLeft,
        scrollInfo,
      ),
    ),
    headerFixed: headerRows.map((row) =>
      row.map((cell) =>
        fixedCell(
          getCellFixedInfo(
            cell.colStart,
            cell.colEnd,
            fixHeader || isSticky ? flattenColumnsWithScrollbar : flattenColumns,
            fixHeader || isSticky ? headerStickyOffsets : stickyOffsets,
          ),
          prefixCls,
          allColumnsFixedLeft,
          scrollInfo,
        ),
      ),
    ),
    headerScrollbar: !!((fixHeader || isSticky) && combinationScrollBarSize),
    headerUseBodyColGroup: !(fixHeader || isSticky) || isColGroupEmpty,
    expandedStyle: expandedStyle(
      false,
      horizonScroll,
      componentWidth,
      fixColumn,
      fixHeader,
      scrollbarSize,
    ),
    emptyStyle: expandedStyle(
      true,
      horizonScroll,
      componentWidth,
      fixColumn,
      fixHeader,
      scrollbarSize,
    ),
  };
}
export function layout(plan, spec, metrics = {}) {
  return sourceLayout(plan, spec, metrics);
}
export function summaryLayout(plan, spec, summary, metrics = {}) {
  if (
    !plain(summary) ||
    !Array.isArray(summary.rows) ||
    (summary.fixed !== undefined &&
      typeof summary.fixed !== "boolean" &&
      summary.fixed !== "top" &&
      summary.fixed !== "bottom")
  )
    throw Error("table: invalid Summary");
  for (const row of summary.rows) {
    if (!plain(row) || !Array.isArray(row.cells)) throw Error("table: invalid Summary.Row");
    for (const cell of row.cells) {
      if (
        !plain(cell) ||
        !Number.isSafeInteger(cell.index) ||
        cell.index < 0 ||
        ["colSpan", "rowSpan"].some(
          (key) => cell[key] !== undefined && (!Number.isSafeInteger(cell[key]) || cell[key] < 0),
        ) ||
        (cell.align !== undefined && !["left", "right", "center"].includes(cell.align))
      )
        throw Error("table: invalid Summary.Cell");
    }
  }
  return sourceLayout(plan, spec, metrics, summary);
}

function sourceCellRuntime(TableContext) {
  let spans;
  const captureSpans = (colSpan, rowSpan) => {
      spans = { colSpan, rowSpan };
    },
    PerfContext = { Provider: "__cell_perf_provider" },
    useImmutableMark = () => undefined,
    useHoverState = () => [false, () => {}],
    _extends = Object.assign;
  const useContext = (ctx, selector) =>
    typeof selector === "function"
      ? selector(ctx)
      : typeof selector === "string"
        ? ctx[selector]
        : ctx;
  const viewOps = {
    Fragment: "__fragment",
    createElement(type, props, ...children) {
      return {
        type,
        props: {
          ...props,
          ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}),
        },
      };
    },
    useMemo: (fn) => fn(),
    useRef: (current) => ({ current }),
    useContext: (ctx) => ctx,
    isValidElement: (node) => !!node && typeof node === "object" && Object.hasOwn(node, "type"),
  };
  function isRenderCell(data) {
    return (
      data && typeof data === "object" && !Array.isArray(data) && !viewOps.isValidElement(data)
    );
  }

  function useCellRender(record, dataIndex, renderIndex, children, render, shouldCellUpdate) {
    // TODO: Remove this after next major version
    const perfRecord = viewOps.useContext(PerfContext);
    const mark = useImmutableMark();
    // ======================== Render ========================
    const retData = useMemo(
      () => {
        if (isNonNullable(children)) {
          return [children];
        }
        const path =
          dataIndex === null || dataIndex === undefined || dataIndex === ""
            ? []
            : Array.isArray(dataIndex)
              ? dataIndex
              : [dataIndex];
        const value = getValue(record, path);
        // Customize render node
        let returnChildNode = value;
        let returnCellProps;
        if (render) {
          const renderData = render(value, record, renderIndex);
          if (isRenderCell(renderData)) {
            returnChildNode = renderData.children;
            returnCellProps = renderData.props;
            perfRecord.renderWithProps = true;
          } else {
            returnChildNode = renderData;
          }
        }
        return [returnChildNode, returnCellProps];
      },
      [
        // Force update deps
        mark,
        // Normal deps
        record,
        children,
        dataIndex,
        render,
        renderIndex,
      ],
      (prev, next) => {
        if (shouldCellUpdate) {
          const [, prevRecord] = prev;
          const [, nextRecord] = next;
          return shouldCellUpdate(nextRecord, prevRecord);
        }
        // Legacy mode should always update
        if (perfRecord.renderWithProps) {
          return true;
        }
        return !isEqual(prev, next, true);
      },
    );
    return retData;
  }

  const getTitleFromCellRenderChildren = ({ ellipsis, rowType, children }) => {
    let title;
    const ellipsisConfig =
      ellipsis === true
        ? {
            showTitle: true,
          }
        : ellipsis;
    if (ellipsisConfig && (ellipsisConfig.showTitle || rowType === "header")) {
      if (typeof children === "string" || typeof children === "number") {
        title = children.toString();
      } else if (viewOps.isValidElement(children) && typeof children.props?.children === "string") {
        title = children.props?.children;
      }
    }
    return title;
  };

  const Cell = (props) => {
    const {
      component: Component,
      children,
      ellipsis,
      scope,
      // Style
      prefixCls,
      className,
      style,
      align,
      // Value
      record,
      render,
      dataIndex,
      renderIndex,
      shouldCellUpdate,
      // Row
      index,
      rowType,
      // Span
      colSpan,
      rowSpan,
      // Fixed
      fixStart,
      fixEnd,
      fixedStartShadow,
      fixedEndShadow,
      offsetFixedStartShadow,
      offsetFixedEndShadow,
      zIndex,
      zIndexReverse,
      // Private
      appendNode,
      additionalProps = {},
      originRowSpan,
      isSticky,
    } = props;
    const cellPrefixCls = `${prefixCls}-cell`;
    const { allColumnsFixedLeft, rowHoverable } = useContext(TableContext, [
      "allColumnsFixedLeft",
      "rowHoverable",
    ]);
    // ====================== Value =======================
    const [childNode, legacyCellProps] = useCellRender(
      record,
      dataIndex,
      renderIndex,
      children,
      render,
      shouldCellUpdate,
    );
    // ====================== Fixed =======================
    const fixedStyle = {};
    const isFixStart = typeof fixStart === "number" && !allColumnsFixedLeft;
    const isFixEnd = typeof fixEnd === "number" && !allColumnsFixedLeft;
    const [showFixStartShadow, showFixEndShadow] = useContext(TableContext, ({ scrollInfo }) => {
      if (!isFixStart && !isFixEnd) {
        return [false, false];
      }
      const [absScroll, scrollWidth] = scrollInfo;
      const showStartShadow =
        (isFixStart && fixedStartShadow && absScroll) -
          // For precision, we not show shadow by default which has better user experience.
          offsetFixedStartShadow >=
        1;
      const showEndShadow =
        (isFixEnd && fixedEndShadow && scrollWidth - absScroll) -
          // Same as above
          offsetFixedEndShadow >
        1;
      return [showStartShadow, showEndShadow];
    });
    if (isFixStart) {
      fixedStyle.insetInlineStart = fixStart;
      fixedStyle["--z-offset"] = zIndex;
      fixedStyle["--z-offset-reverse"] = zIndexReverse;
    }
    if (isFixEnd) {
      fixedStyle.insetInlineEnd = fixEnd;
      fixedStyle["--z-offset"] = zIndex;
      fixedStyle["--z-offset-reverse"] = zIndexReverse;
    }
    // ================ RowSpan & ColSpan =================
    const mergedColSpan = legacyCellProps?.colSpan ?? additionalProps.colSpan ?? colSpan ?? 1;
    const mergedRowSpan = legacyCellProps?.rowSpan ?? additionalProps.rowSpan ?? rowSpan ?? 1;
    const mergedHoverRowSpan = legacyCellProps?.rowSpan ?? originRowSpan ?? mergedRowSpan;
    // ====================== Hover =======================
    const [hovering, onHover] = useHoverState(index, mergedHoverRowSpan);
    const onMouseEnter = useEvent((event) => {
      if (record) {
        onHover(index, index + mergedHoverRowSpan - 1);
      }
      additionalProps?.onMouseEnter?.(event);
    });
    const onMouseLeave = useEvent((event) => {
      if (record) {
        onHover(-1, -1);
      }
      additionalProps?.onMouseLeave?.(event);
    });
    captureSpans(mergedColSpan, mergedRowSpan);
    // ====================== Render ======================
    if (mergedColSpan === 0 || mergedRowSpan === 0) {
      return null;
    }
    // >>>>> Title
    const title =
      additionalProps.title ??
      getTitleFromCellRenderChildren({
        rowType,
        ellipsis,
        children: childNode,
      });
    // >>>>> ClassName
    const mergedClassName = joinClasses(
      cellPrefixCls,
      className,
      {
        // Fixed
        [`${cellPrefixCls}-fix`]: isFixStart || isFixEnd,
        [`${cellPrefixCls}-fix-start`]: isFixStart,
        [`${cellPrefixCls}-fix-end`]: isFixEnd,
        // Fixed shadow
        [`${cellPrefixCls}-fix-start-shadow`]: fixedStartShadow,
        [`${cellPrefixCls}-fix-start-shadow-show`]: fixedStartShadow && showFixStartShadow,
        [`${cellPrefixCls}-fix-end-shadow`]: fixedEndShadow,
        [`${cellPrefixCls}-fix-end-shadow-show`]: fixedEndShadow && showFixEndShadow,
        [`${cellPrefixCls}-ellipsis`]: ellipsis,
        [`${cellPrefixCls}-with-append`]: appendNode,
        [`${cellPrefixCls}-fix-sticky`]: (isFixStart || isFixEnd) && isSticky,
        [`${cellPrefixCls}-row-hover`]: !legacyCellProps && hovering,
      },
      additionalProps.className,
      legacyCellProps?.className,
    );
    // >>>>> Style
    const alignStyle = {};
    if (align) {
      alignStyle.textAlign = align;
    }
    // The order is important since user can overwrite style.
    // For example ant-design/ant-design#51763
    const mergedStyle = {
      ...legacyCellProps?.style,
      ...fixedStyle,
      ...alignStyle,
      ...additionalProps.style,
      ...style,
    };
    // >>>>> Children Node
    let mergedChildNode = childNode;
    // Not crash if final `childNode` is not validate ReactNode
    if (
      typeof mergedChildNode === "object" &&
      !Array.isArray(mergedChildNode) &&
      !viewOps.isValidElement(mergedChildNode)
    ) {
      mergedChildNode = null;
    }
    if (ellipsis && (fixedStartShadow || fixedEndShadow)) {
      mergedChildNode = viewOps.createElement(
        "span",
        {
          className: `${cellPrefixCls}-content`,
        },
        mergedChildNode,
      );
    }
    return viewOps.createElement(
      Component,
      Object.assign({}, legacyCellProps, additionalProps, {
        className: mergedClassName,
        style: mergedStyle,
        // A11y
        title: title,
        scope: scope,
        // Hover
        onMouseEnter: rowHoverable ? onMouseEnter : undefined,
        onMouseLeave: rowHoverable ? onMouseLeave : undefined,
        //Span
        colSpan: mergedColSpan !== 1 ? mergedColSpan : null,
        rowSpan: mergedRowSpan !== 1 ? mergedRowSpan : null,
      }),
      appendNode,
      mergedChildNode,
    );
  };
  return {
    Cell,
    viewOps,
    PerfContext,
    render(props) {
      spans = undefined;
      const node = Cell(props);
      if (!spans) throw Error("table: missing original Cell spans");
      return { node, ...spans };
    },
  };
}

function sourceHolder(className, frame, header = false) {
  const { isSticky, stickyClassName, tableLayout, scrollX } = frame,
    stickyTopOffset = header ? frame.offsetHeader : undefined,
    stickyBottomOffset = header ? undefined : frame.offsetSummary,
    style = undefined;
  return {
    className: joinClasses(className, {
      [stickyClassName]: !!stickyClassName,
    }),
    style: definedStyle({
      overflow: "hidden",
      ...(isSticky
        ? {
            top: stickyTopOffset,
            bottom: stickyBottomOffset,
          }
        : {}),
      ...style,
    }),
    tableStyle: definedStyle({
      tableLayout,
      minWidth: "100%",
      // https://github.com/ant-design/ant-design/issues/54894
      width: scrollX,
    }),
  };
}
function sourceSummary(summary, frame) {
  const { prefixCls, showHeader, fixHeader, isSticky, scrollInfo, allColumnsFixedLeft } = frame;
  const TableContext = { prefixCls, scrollInfo, allColumnsFixedLeft, rowHoverable: false },
    SummaryContext = { Provider: "__summary_provider" },
    runtime = sourceCellRuntime(TableContext),
    { viewOps, Cell } = runtime,
    _extends = Object.assign;
  const useContext = (ctx, keys) =>
    typeof keys === "function" ? keys(ctx) : typeof keys === "string" ? ctx[keys] : ctx;
  const SummaryCell = (props) => {
    const { className, index, children, colSpan = 1, rowSpan, align } = props;
    const { prefixCls } = useContext(TableContext, ["prefixCls"]);
    const { scrollColumnIndex, stickyOffsets, flattenColumns } = viewOps.useContext(SummaryContext);
    const lastIndex = index + colSpan - 1;
    const mergedColSpan = lastIndex + 1 === scrollColumnIndex ? colSpan + 1 : colSpan;
    const fixedInfo = viewOps.useMemo(
      () => getCellFixedInfo(index, index + mergedColSpan - 1, flattenColumns, stickyOffsets),
      [index, mergedColSpan, flattenColumns, stickyOffsets],
    );
    return viewOps.createElement(
      Cell,
      Object.assign(
        {
          className: className,
          index: index,
          component: "td",
          prefixCls: prefixCls,
          record: null,
          dataIndex: null,
          align: align,
          colSpan: mergedColSpan,
          rowSpan: rowSpan,
          render: () => children,
        },
        fixedInfo,
      ),
    );
  };

  const Footer = (props) => {
    const { children, stickyOffsets, flattenColumns } = props;
    const prefixCls = useContext(TableContext, "prefixCls");
    const lastColumnIndex = flattenColumns.length - 1;
    const scrollColumn = flattenColumns[lastColumnIndex];
    const summaryContext = viewOps.useMemo(
      () => ({
        stickyOffsets,
        flattenColumns,
        scrollColumnIndex: scrollColumn?.scrollbar ? lastColumnIndex : null,
      }),
      [scrollColumn, flattenColumns, lastColumnIndex, stickyOffsets],
    );
    return viewOps.createElement(
      SummaryContext.Provider,
      {
        value: summaryContext,
      },
      viewOps.createElement(
        "tfoot",
        {
          className: `${prefixCls}-summary`,
        },
        children,
      ),
    );
  };

  const FooterRow = (props) => {
    const { children, ...restProps } = props;
    return viewOps.createElement("tr", restProps, children);
  };

  const Summary = (props) => {
    const { children } = props;
    return children;
  };

  const summaryNode = viewOps.createElement(Summary, { fixed: summary.fixed }, summary.rows);
  const fixFooter =
    (fixHeader || isSticky) &&
    viewOps.isValidElement(summaryNode) &&
    summaryNode.type === Summary &&
    summaryNode.props.fixed;
  const placement = !fixFooter
      ? frame.virtualBody
        ? "none"
        : "body"
      : fixFooter === "top"
        ? showHeader === false
          ? "none"
          : "top"
        : "bottom",
    fixed = !!fixFooter;
  const footer = Footer({
    children: Summary(summaryNode.props),
    stickyOffsets: fixed ? frame.headerStickyOffsets : frame.stickyOffsets,
    flattenColumns: fixed ? frame.flattenColumnsWithScrollbar : frame.flattenColumns,
  });
  if (footer.type !== SummaryContext.Provider || footer.props.children.type !== "tfoot")
    throw Error("table: invalid original Footer projection");
  Object.assign(SummaryContext, footer.props.value);
  const rows = summary.rows.map((row) => {
    const tr = FooterRow({ children: row.cells });
    if (tr.type !== "tr") throw Error("table: invalid original Summary.Row projection");
    return {
      cells: tr.props.children.map((props) => {
        const rendered = SummaryCell({ ...props, children: undefined });
        if (rendered.type !== Cell || rendered.props.component !== "td")
          throw Error("table: invalid original Summary.Cell projection");
        const { node: cell } = runtime.render(rendered.props);
        if (cell !== null && cell.type !== "td")
          throw Error("table: invalid original Cell projection");
        return {
          className: cell?.props.className || "",
          style: definedStyle(cell?.props.style),
          colSpan: cell?.props.colSpan ?? rendered.props.colSpan,
          rowSpan: cell?.props.rowSpan ?? rendered.props.rowSpan,
          align: rendered.props.align,
          visible: cell !== null,
        };
      }),
    };
  });
  const holder = sourceHolder(`${prefixCls}-summary`, frame);
  return {
    placement,
    tfootClass: footer.props.children.props.className,
    holderClass: fixed ? holder.className : "",
    holderStyle: fixed ? holder.style : {},
    tableStyle: fixed ? holder.tableStyle : {},
    colGroup: fixed ? frame.headerColGroup : frame.bodyColGroup,
    rows,
  };
}

function selectionControl(node) {
  if (![Checkbox, Radio].includes(node.type))
    throw Error("table: invalid original selection control");
  return {
    type: node.type === Radio ? "radio" : "checkbox",
    attrs: nativeAttrs(node.props),
    className: node.props.className || "",
    style: definedStyle(node.props.style),
  };
}
function nativeAttrs(props) {
  const result = {};
  for (const [key, value] of Object.entries(props)) {
    if (
      ["children", "key", "ref", "className", "style"].includes(key) ||
      value === undefined ||
      typeof value === "function"
    )
      continue;
    assertJSON(value);
    result[key] = value;
  }
  return result;
}
function selectionContent(value) {
  if (value === undefined) return undefined;
  if (Array.isArray(value)) return value.map(selectionContent);
  if (
    value &&
    typeof value === "object" &&
    Object.hasOwn(value, "type") &&
    Object.hasOwn(value, "props")
  ) {
    if (typeof value.type !== "string")
      throw Error("table: selection content requires a finite node type");
    const props = {};
    for (const [key, item] of Object.entries(value.props)) {
      if (["key", "ref"].includes(key) || typeof item === "function") continue;
      props[key] = selectionContent(item);
    }
    return { type: value.type, props };
  }
  if (plain(value)) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => typeof item !== "function")
        .map(([key, item]) => [key, selectionContent(item)]),
    );
  }
  assertJSON(value);
  return value;
}
function presentationShape(spec) {
  const columns = (items) =>
    items.map((column) => {
      const shape = { ...column };
      delete shape.onCell;
      delete shape.onHeaderCell;
      if (column.children) shape.children = columns(column.children);
      return shape;
    });
  const shape = { ...spec, columns: columns(spec.columns) };
  delete shape.onRow;
  delete shape.onHeaderRow;
  if (typeof shape.rowClassName === "function") delete shape.rowClassName;
  if (shape.rowSelection?.onCell) {
    shape.rowSelection = { ...shape.rowSelection };
    delete shape.rowSelection.onCell;
  }
  return shape;
}
export function cellPresentation(state, spec, metrics = {}, semantics = {}) {
  const memory = inputMemory(state, spec, presentationShape(spec)),
    h = host(memory);
  h.selectionPresentation = true;
  const api = renderSource(memory, spec, h, [], false),
    p = layoutPlan(api),
    frame = sourceLayout(p, spec, metrics, undefined, {
      leaves: api.leaves,
      columns: api.columns,
      capture: (frame) => frame,
    });
  const classNames = {},
    styles = {};
  for (const part of ["body", "header"]) {
    classNames[part] = {
      row: semantics[part]?.row?.className,
      cell: semantics[part]?.cell?.className,
    };
    styles[part] = { row: semantics[part]?.row?.style, cell: semantics[part]?.cell?.style };
  }
  const TableContext = {
      ...frame,
      flattenColumns: frame.flattenColumns,
      fixedInfoList: frame.flattenColumns.map((_, index) =>
        getCellFixedInfo(index, index, frame.flattenColumns, frame.stickyOffsets),
      ),
      getComponent: (_path, fallback) => fallback,
      getRowKey: (row) => row.key,
      expandedKeys: api.expandedKeys,
      childrenColumnName: spec.childrenColumnName || "children",
      emptyNode: null,
      classNames,
      styles,
      expandedRowOffset: 0,
      onColumnResize: () => {},
    },
    runtime = sourceCellRuntime(TableContext),
    { viewOps, Cell, PerfContext } = runtime,
    _extends = Object.assign,
    MeasureRow = "__measure_row",
    ExpandedRow = "__expanded_row",
    useFlattenRecords = () => api.flatData;
  const useContext = (ctx, selector) =>
      typeof selector === "function"
        ? selector(ctx)
        : typeof selector === "string"
          ? ctx[selector]
          : ctx,
    useRowInfo = (_record, key) => {
      const row = api.rowPlans.get(key);
      if (!row) throw Error("table: missing current original RowInfo");
      return { ...row.info, ...TableContext };
    };
  function computedExpandedClassName(cls, record, index, indent) {
    if (typeof cls === "string") {
      return cls;
    }
    if (typeof cls === "function") {
      return cls(record, index, indent);
    }
    return "";
  }

  const BodyRow = (props) => {
    const {
      className,
      style,
      classNames,
      styles,
      record,
      index,
      renderIndex,
      rowKey,
      rowKeys,
      indent = 0,
      rowComponent: RowComponent,
      cellComponent,
      scopeCellComponent,
      expandedRowInfo,
    } = props;
    const rowInfo = useRowInfo(record, rowKey, index, indent);
    const {
      prefixCls,
      flattenColumns,
      expandedRowClassName,
      expandedRowRender,
      forceRender,
      rowProps,
      // Misc
      expanded,
      rowSupportExpand,
    } = rowInfo;
    // Keep the expanded row mounted after it has been expanded
    const expandedRef = viewOps.useRef(false);
    expandedRef.current ||= expanded;

    // 若没有 expandedRowRender 参数, 将使用 baseRowNode 渲染 Children
    // 此时如果 level > 1 则说明是 expandedRow, 一样需要附加 computedExpandedRowClassName
    const expandedClsName = computedExpandedClassName(expandedRowClassName, record, index, indent);
    // ======================== Base tr row ========================
    const baseRowNode = viewOps.createElement(
      RowComponent,
      Object.assign({}, rowProps, {
        "data-row-key": rowKey,
        className: joinClasses(
          className,
          `${prefixCls}-row`,
          `${prefixCls}-row-level-${indent}`,
          rowProps?.className,
          classNames.row,
          {
            [expandedClsName]: indent >= 1,
          },
        ),
        style: {
          ...style,
          ...rowProps?.style,
          ...styles.row,
        },
      }),
      flattenColumns.map((column, colIndex) => {
        const { render, dataIndex, className: columnClassName } = column;
        const { key, fixedInfo, appendCellNode, additionalCellProps, originRowSpan } = getCellProps(
          rowInfo,
          column,
          colIndex,
          indent,
          index,
          rowKeys,
          expandedRowInfo?.offset,
        );
        return viewOps.createElement(
          Cell,
          Object.assign(
            {
              className: joinClasses(columnClassName, classNames.cell),
              style: styles.cell,
              ellipsis: column.ellipsis,
              align: column.align,
              scope: column.rowScope,
              component: column.rowScope ? scopeCellComponent : cellComponent,
              prefixCls: prefixCls,
              key: key,
              record: record,
              index: index,
              renderIndex: renderIndex,
              dataIndex: dataIndex,
              render: render,
              shouldCellUpdate: column.shouldCellUpdate,
            },
            fixedInfo,
            {
              appendNode: appendCellNode,
              additionalProps: additionalCellProps,
              originRowSpan: originRowSpan,
            },
          ),
        );
      }),
    );
    // ======================== Expand Row =========================
    let expandRowNode;
    if (rowSupportExpand && (forceRender || expandedRef.current || expanded)) {
      const expandContent = expandedRowRender(record, index, indent + 1, expanded);
      expandRowNode = viewOps.createElement(
        ExpandedRow,
        {
          expanded: expanded,
          className: joinClasses(
            `${prefixCls}-expanded-row`,
            `${prefixCls}-expanded-row-level-${indent + 1}`,
            expandedClsName,
          ),
          prefixCls: prefixCls,
          component: RowComponent,
          cellComponent: cellComponent,
          colSpan: expandedRowInfo ? expandedRowInfo.colSpan : flattenColumns.length,
          isEmpty: false,
          stickyOffset: expandedRowInfo?.sticky,
        },
        expandContent,
      );
    }
    return viewOps.createElement(viewOps.Fragment, null, baseRowNode, expandRowNode);
  };

  const Body = (props) => {
    const { data, measureColumnWidth } = props;
    const {
      prefixCls,
      getComponent,
      onColumnResize,
      flattenColumns,
      getRowKey,
      expandedKeys,
      childrenColumnName,
      emptyNode,
      classNames,
      styles,
      expandedRowOffset = 0,
      colWidths,
    } = useContext(TableContext, [
      "prefixCls",
      "getComponent",
      "onColumnResize",
      "flattenColumns",
      "getRowKey",
      "expandedKeys",
      "childrenColumnName",
      "emptyNode",
      "classNames",
      "styles",
      "expandedRowOffset",
      "fixedInfoList",
      "colWidths",
    ]);
    const { body: bodyCls = {} } = classNames || {};
    const { body: bodyStyles = {} } = styles || {};
    const flattenData = useFlattenRecords(data, childrenColumnName, expandedKeys, getRowKey);
    const rowKeys = viewOps.useMemo(() => flattenData.map((item) => item.rowKey), [flattenData]);
    // =================== Performance ====================
    const perfRef = viewOps.useRef({
      renderWithProps: false,
    });
    // ===================== Expanded =====================
    // `expandedRowOffset` data is same for all the rows.
    // Let's calc on Body side to save performance.
    const expandedRowInfo = viewOps.useMemo(() => {
      const expandedColSpan = flattenColumns.length - expandedRowOffset;
      let expandedStickyStart = 0;
      for (let i = 0; i < expandedRowOffset; i += 1) {
        expandedStickyStart += colWidths[i] || 0;
      }
      return {
        offset: expandedRowOffset,
        colSpan: expandedColSpan,
        sticky: expandedStickyStart,
      };
    }, [flattenColumns.length, expandedRowOffset, colWidths]);
    // ====================== Render ======================
    const WrapperComponent = getComponent(["body", "wrapper"], "tbody");
    const trComponent = getComponent(["body", "row"], "tr");
    const tdComponent = getComponent(["body", "cell"], "td");
    const thComponent = getComponent(["body", "cell"], "th");
    let rows;
    if (data.length) {
      rows = flattenData.map((item, idx) => {
        const { record, indent, index: renderIndex, rowKey } = item;
        return viewOps.createElement(BodyRow, {
          classNames: bodyCls,
          styles: bodyStyles,
          key: rowKey,
          rowKey: rowKey,
          rowKeys: rowKeys,
          record: record,
          index: idx,
          renderIndex: renderIndex,
          rowComponent: trComponent,
          cellComponent: tdComponent,
          scopeCellComponent: thComponent,
          indent: indent,
          // Expanded row info
          expandedRowInfo: expandedRowInfo,
        });
      });
    } else {
      rows = viewOps.createElement(
        ExpandedRow,
        {
          expanded: true,
          className: `${prefixCls}-placeholder`,
          prefixCls: prefixCls,
          component: trComponent,
          cellComponent: tdComponent,
          colSpan: flattenColumns.length,
          isEmpty: true,
        },
        emptyNode,
      );
    }
    const columnsKey = getColumnsKey(flattenColumns);
    return viewOps.createElement(
      PerfContext.Provider,
      {
        value: perfRef.current,
      },
      viewOps.createElement(
        WrapperComponent,
        {
          style: bodyStyles.wrapper,
          className: joinClasses(`${prefixCls}-tbody`, bodyCls.wrapper),
        },
        measureColumnWidth &&
          viewOps.createElement(MeasureRow, {
            prefixCls: prefixCls,
            columnsKey: columnsKey,
            onColumnResize: onColumnResize,
            columns: flattenColumns,
          }),
        rows,
      ),
    );
  };

  const HeaderRow = (props) => {
    const {
      cells,
      stickyOffsets,
      flattenColumns,
      rowComponent: RowComponent,
      cellComponent: CellComponent,
      onHeaderRow,
      index,
      classNames,
      styles,
    } = props;
    const { prefixCls } = useContext(TableContext, ["prefixCls"]);
    let rowProps;
    if (onHeaderRow) {
      rowProps = onHeaderRow(
        cells.map((cell) => cell.column),
        index,
      );
    }
    const columnsKey = getColumnsKey(cells.map((cell) => cell.column));
    return viewOps.createElement(
      RowComponent,
      Object.assign({}, rowProps, {
        className: classNames.row,
        style: styles.row,
      }),
      cells.map((cell, cellIndex) => {
        const { column, colStart, colEnd, colSpan } = cell;
        const fixedInfo = getCellFixedInfo(colStart, colEnd, flattenColumns, stickyOffsets);
        const additionalProps = column?.onHeaderCell?.(column) || {};
        return viewOps.createElement(
          Cell,
          Object.assign(
            {},
            cell,
            {
              scope: column.title ? (colSpan > 1 ? "colgroup" : "col") : null,
              ellipsis: column.ellipsis,
              align: column.align,
              component: CellComponent,
              prefixCls: prefixCls,
              key: columnsKey[cellIndex],
            },
            fixedInfo,
            {
              additionalProps: additionalProps,
              rowType: "header",
            },
          ),
        );
      }),
    );
  };

  const Header = (props) => {
    const { stickyOffsets, columns, flattenColumns, onHeaderRow } = props;
    const { prefixCls, getComponent, classNames, styles } = useContext(TableContext, [
      "prefixCls",
      "getComponent",
      "classNames",
      "styles",
    ]);
    const { header: headerCls = {} } = classNames || {};
    const { header: headerStyles = {} } = styles || {};
    const rows = viewOps.useMemo(
      () => parseHeaderRows(columns, headerCls, headerStyles),
      [columns, headerCls, headerStyles],
    );
    const WrapperComponent = getComponent(["header", "wrapper"], "thead");
    const trComponent = getComponent(["header", "row"], "tr");
    const thComponent = getComponent(["header", "cell"], "th");
    return viewOps.createElement(
      WrapperComponent,
      {
        className: joinClasses(`${prefixCls}-thead`, headerCls.wrapper),
        style: headerStyles.wrapper,
      },
      rows.map((row, rowIndex) => {
        const rowNode = viewOps.createElement(HeaderRow, {
          classNames: headerCls,
          styles: headerStyles,
          key: rowIndex,
          flattenColumns: flattenColumns,
          cells: row,
          stickyOffsets: stickyOffsets,
          rowComponent: trComponent,
          cellComponent: thComponent,
          onHeaderRow: onHeaderRow,
          index: rowIndex,
        });
        return rowNode;
      }),
    );
  };

  function projectCell(vnode, columnIndex, columnKey, kind) {
    if (vnode.type !== Cell) throw Error("table: invalid original row Cell projection");
    h.selectionRender = undefined;
    const rendered = runtime.render(vnode.props),
      node = rendered.node;
    if (node !== null && !["td", "th"].includes(node.type))
      throw Error("table: invalid original Cell element");
    const append = vnode.props.appendNode,
      icon = findNode(append, "button");
    return {
      ...(vnode.props.key === undefined ? {} : { key: vnode.props.key }),
      columnKey,
      columnIndex,
      kind,
      component: vnode.props.component,
      attrs: node ? nativeAttrs(node.props) : {},
      className: node?.props.className || "",
      style: definedStyle(node?.props.style),
      colSpan: rendered.colSpan,
      rowSpan: rendered.rowSpan,
      visible: node !== null,
      ...(h.selectionRender ? { selectionRender: h.selectionRender } : {}),
      ...(append
        ? {
            append: {
              paddingLeft: findNode(append, "span")?.props.style?.paddingLeft || "",
              ...(icon
                ? {
                    icon: {
                      classNames: classList(icon.props.className),
                      ariaLabel: icon.props["aria-label"] || "",
                      ariaExpanded: !!icon.props["aria-expanded"],
                    },
                  }
                : {}),
            },
          }
        : {}),
    };
  }
  function headerIdentity(cell, rowIndex, cellIndex) {
    const column = frame.headerRows[rowIndex]?.[cellIndex];
    if (!column) throw Error("table: missing original header identity");
    if (!validKey(column.columnKey)) throw Error("table: missing SDK header key");
    if (column.scrollbar) {
      if (!cell.props.column?.scrollbar)
        throw Error("table: mismatched original scrollbar identity");
      return { columnKey: column.columnKey, kind: "scrollbar" };
    }
    if (!column.isLeaf) {
      if (!cell.props.hasSubColumns) throw Error("table: mismatched original header group");
      return { columnKey: column.columnKey, kind: "data" };
    }
    const leaf = p.leafColumns.find((leaf) => leaf.key === column.columnKey);
    if (!leaf) throw Error("table: header leaf has no SDK column");
    return { columnKey: leaf.key, kind: leaf.kind };
  }
  function projectRow(vnode, index, body) {
    const row = body ? BodyRow(vnode.props).props.children[0] : HeaderRow(vnode.props);
    if (row.type !== "tr") throw Error("table: invalid original row element");
    const children = row.props.children;
    if (!Array.isArray(children)) throw Error("table: invalid original row cells");
    return {
      ...(body ? { key: vnode.props.rowKey, indent: vnode.props.indent } : {}),
      index,
      component: row.type,
      attrs: nativeAttrs(row.props),
      className: row.props.className || "",
      style: definedStyle(row.props.style),
      cells: children.map((cell, columnIndex) => {
        const identity = body
          ? { columnKey: p.leafColumns[columnIndex].key, kind: p.leafColumns[columnIndex].kind }
          : headerIdentity(cell, index, columnIndex);
        return projectCell(
          cell,
          body ? columnIndex : cell.props.colStart,
          identity.columnKey,
          identity.kind,
        );
      }),
    };
  }
  const virtualBody = virtualBodyEnabled(spec, api.pageData);
  let bodyRows = [];
  if (!virtualBody) {
    const body = Body({ data: api.pageData, measureColumnWidth: false });
    if (body.type !== PerfContext.Provider || body.props.children.type !== "tbody")
      throw Error("table: invalid original Body projection");
    bodyRows = api.pageData.length ? body.props.children.props.children[1] : [];
  }
  let headerRows = [];
  if (spec.showHeader !== false) {
    const fixed = frame.fixHeader || frame.isSticky,
      header = Header({
        columns: fixed ? frame.headerColumns : api.columns,
        flattenColumns: fixed ? frame.headerLeaves : frame.flattenColumns,
        stickyOffsets: fixed ? frame.headerStickyOffsets : frame.stickyOffsets,
        onHeaderRow: spec.onHeaderRow,
      });
    if (header.type !== "thead" || !Array.isArray(header.props.children))
      throw Error("table: invalid original Header projection");
    headerRows = header.props.children;
  }
  return {
    body: bodyRows.map((row, index) => projectRow(row, index, true)),
    header: headerRows.map((row, index) => projectRow(row, index, false)),
  };
}

function sourceVirtualOptions(spec) {
  const viewOps = { ...sourceCellRuntime({}).viewOps, useMemo: (fn) => fn() },
    StaticContext = { Provider: "__virtual_static" },
    Table = "__virtual_table",
    Grid = "__virtual_grid",
    DEFAULT_PREFIX = "rc-table",
    _extends = Object.assign;
  const renderBody = (rawData, props) => {
    const { ref, onScroll } = props;
    return viewOps.createElement(Grid, {
      ref: ref,
      data: rawData,
      onScroll: onScroll,
    });
  };

  const VirtualTable = (props, ref) => {
    const {
      data,
      columns,
      scroll,
      sticky,
      prefixCls = DEFAULT_PREFIX,
      className,
      listItemHeight,
      components,
      onScroll,
    } = props;
    let { x: scrollX, y: scrollY } = scroll || {};
    // Fill scrollX
    if (typeof scrollX !== "number") {
      scrollX = 1;
    }
    // Fill scrollY
    if (typeof scrollY !== "number") {
      scrollY = 500;
    }
    const getComponent = useEvent(
      (path, defaultComponent) => getValue(components, path) || defaultComponent,
    );
    // Memo this
    const onInternalScroll = useEvent(onScroll);
    // ========================= Context ==========================
    const context = viewOps.useMemo(
      () => ({
        sticky,
        scrollY,
        listItemHeight,
        getComponent,
        onScroll: onInternalScroll,
      }),
      [sticky, scrollY, listItemHeight, getComponent, onInternalScroll],
    );
    // ========================== Render ==========================
    return viewOps.createElement(
      StaticContext.Provider,
      {
        value: context,
      },
      viewOps.createElement(
        Table,
        Object.assign({}, props, {
          className: joinClasses(className, `${prefixCls}-virtual`),
          scroll: {
            ...scroll,
            x: scrollX,
          },
          components: {
            ...components,
            // fix https://github.com/ant-design/ant-design/issues/48991
            body: data?.length ? renderBody : undefined,
          },
          columns: columns,
          internalHooks: INTERNAL_HOOKS,
          tailor: true,
          ref: ref,
        }),
      ),
    );
  };
  const result = VirtualTable(
    {
      data: spec.rows,
      columns: spec.columns,
      scroll: spec.scroll,
      sticky: spec.sticky,
      prefixCls: spec.prefixCls || "ant-table",
      listItemHeight: spec.listItemHeight,
    },
    null,
  );
  if (result.type !== StaticContext.Provider || result.props.children.type !== Table)
    throw Error("table: invalid original VirtualTable");
  return { ...result.props.children.props, scrollY: result.props.value.scrollY };
}
function virtualBodyEnabled(spec, pageData) {
  if (!spec.virtual || !pageData.length) return false;
  const scroll = sourceVirtualOptions(spec).scroll,
    fixHeader = scroll && isNonNullable(scroll.y),
    { isSticky } = stickyInfo(spec.sticky, spec.prefixCls || "ant-table");
  return !!(fixHeader || isSticky);
}
function sourceVirtualColumns(flattenColumns) {
  return (() => {
    let total = 0;
    return flattenColumns.map(({ width, minWidth, key }) => {
      const finalWidth = Math.max(width || 0, minWidth || 0);
      total += finalWidth;
      return [key, finalWidth, total];
    });
  })();
}
export function virtualItemHeight(token, mergedSize) {
  return (() => {
    const { fontSize, lineHeight, lineWidth, padding, paddingXS, paddingSM } = token;
    const fontHeight = Math.floor(fontSize * lineHeight);
    switch (mergedSize) {
      case "medium":
        return paddingSM * 2 + fontHeight + lineWidth;
      case "small":
        return paddingXS * 2 + fontHeight + lineWidth;
      default:
        return padding * 2 + fontHeight + lineWidth;
    }
  })();
}
export function createVirtualBodyRef(list) {
  const listRef = {
      get current() {
        return list();
      },
    },
    ALIGN_MAP = {
      start: "top",
      end: "bottom",
      nearest: "auto",
    };
  return (() => {
    const obj = {
      scrollTo: (config) => {
        const { align, offset, ...restConfig } = config;
        const virtualAlign = ALIGN_MAP[align] ?? (offset ? "top" : "auto");
        listRef.current?.scrollTo({
          ...restConfig,
          offset,
          align: virtualAlign,
        });
      },
      nativeElement: listRef.current?.nativeElement,
    };
    Object.defineProperty(obj, "scrollLeft", {
      get: () => listRef.current?.getScrollInfo().x || 0,
      set: (value) => {
        listRef.current?.scrollTo({
          left: value,
        });
      },
    });
    // https://github.com/ant-design/ant-design/issues/54734
    Object.defineProperty(obj, "scrollTop", {
      get: () => listRef.current?.getScrollInfo().y || 0,
      set: (value) => {
        listRef.current?.scrollTo({
          top: value,
        });
      },
    });
    return obj;
  })();
}
function elementPlan(node) {
  if (!node || typeof node.type !== "string")
    throw Error("table: invalid original virtual element");
  return {
    component: node.type,
    attrs: nativeAttrs(node.props),
    className: node.props.className || "",
    style: definedStyle(node.props.style),
  };
}
export function virtualPresentation(state, spec, metrics = {}, semantics = {}, onRow) {
  return prepareVirtualPresentation(state, spec, metrics.componentWidth)(metrics, semantics, onRow);
}
// A scalar table can keep its validated row and column projection across scroll offsets.
export function prepareVirtualPresentation(state, spec, componentWidth) {
  if (!spec.virtual) throw Error("table: virtual presentation requires virtual");
  const memory = inputMemory(state, spec, presentationShape(spec)),
    h = host(memory);
  h.selectionPresentation = true;
  const api = renderSource(memory, spec, h, [], false, { componentWidth }),
    itemKeys = api.flatData.map((item) => item.rowKey);
  return (metrics, semantics, onRow) => {
    if (metrics.componentWidth !== componentWidth)
      throw Error("table: virtual column width changed");
    return virtualWindow(spec, api, h, itemKeys, metrics, semantics, onRow);
  };
}
function virtualWindow(spec, api, h, itemKeys, metrics, semantics, onRow) {
  const p = layoutPlan(api),
    options = sourceVirtualOptions(spec),
    scrollX = api.filledScrollX ?? options.scroll.x,
    scrollY = options.scrollY,
    itemHeight = (() => {
      const listItemHeight = spec.listItemHeight;
      return listItemHeight || 24;
    })();
  const heights = new Map(metrics.heights || []);
  for (const [key, height] of heights)
    if (!validKey(key) || typeof height !== "number" || !Number.isFinite(height) || height < 0)
      throw Error("table: invalid virtual measured height");
  for (const name of ["scrollTop", "scrollLeft", "fillerHeight", "holderWidth", "holderHeight"])
    if (
      metrics[name] !== undefined &&
      (typeof metrics[name] !== "number" ||
        !Number.isFinite(metrics[name]) ||
        (name !== "scrollLeft" && metrics[name] < 0))
    )
      throw Error("table: invalid virtual metric");
  const nativeLayoutMetrics = {};
  for (const key of [
    "widths",
    "componentWidth",
    "scrollbarSize",
    "scrollLeft",
    "scrollWidth",
    "clientWidth",
  ])
    if (metrics[key] !== undefined) nativeLayoutMetrics[key] = metrics[key];
  const nativeLayout = sourceLayout(
    p,
    { ...spec, scroll: { ...options.scroll, x: scrollX } },
    nativeLayoutMetrics,
    undefined,
    { leaves: api.leaves, columns: api.columns, layout: true },
  );
  const range = calculateRange({
      itemCount: api.flatData.length,
      height: scrollY,
      itemHeight,
      scrollTop: metrics.scrollTop || 0,
      itemKeys,
      heights,
      scrollWidth: scrollX,
      holderWidth: metrics.holderWidth || 0,
      fillerHeight: metrics.fillerHeight,
    }),
    base = {
      bodyKind:
        api.pageData.length && (nativeLayout.fixHeader || nativeLayout.isSticky)
          ? "virtual"
          : "table",
      scrollX,
      scrollY,
      itemHeight,
      columnsOffset: [],
      leafColumns: p.leafColumns,
      range,
      rows: [],
      extraRows: [],
      scrollbars: {},
      renderContext: {
        start: range.start,
        end: range.end,
        offset: range.offset,
        rows: [],
        extra: [],
      },
    };
  if (base.bodyKind === "table") return base;
  const layoutMetrics = {
    componentWidth: metrics.componentWidth,
    widths: sourceVirtualColumns(api.leaves).map(([, width]) => width),
    scrollLeft: metrics.scrollLeft,
    clientWidth: metrics.holderWidth,
  };
  for (const key of Object.keys(layoutMetrics))
    if (layoutMetrics[key] === undefined) delete layoutMetrics[key];
  const frame = sourceLayout(
      p,
      { ...spec, scroll: { ...options.scroll, x: scrollX } },
      layoutMetrics,
      undefined,
      { leaves: api.leaves, columns: api.columns, capture: (frame) => frame },
    ),
    classNames = {},
    styles = {};
  for (const part of ["body", "header"]) {
    classNames[part] = {
      row: semantics[part]?.row?.className,
      cell: semantics[part]?.cell?.className,
    };
    styles[part] = { row: semantics[part]?.row?.style, cell: semantics[part]?.cell?.style };
  }
  const TableContext = {
      ...api.rowContext,
      ...frame,
      scrollX,
      prefixCls: spec.prefixCls || "ant-table",
      componentWidth: metrics.componentWidth || 0,
      fixColumn: api.leaves.some((col) => !!col.fixed),
      flattenColumns: api.leaves,
      fixedInfoList: api.leaves.map((_, index) =>
        getCellFixedInfo(index, index, frame.flattenColumns, frame.stickyOffsets),
      ),
      getRowKey: (row) => row.key,
      expandedKeys: api.expandedKeys,
      childrenColumnName: spec.childrenColumnName || "children",
      onColumnResize: () => {},
      rowHoverable: false,
      classNames,
      styles,
      expandedRowOffset: 0,
    },
    runtime = sourceCellRuntime(TableContext),
    { Cell } = runtime,
    viewOps = {
      ...runtime.viewOps,
      forwardRef: (fn) => fn,
      useMemo: (fn) => fn(),
      useEffect: () => {},
      useRef: (current) => ({ current }),
      useImperativeHandle: (target, create) => {
        if (target) target.current = create();
      },
    },
    StaticContext = {
      sticky: spec.sticky,
      scrollY,
      listItemHeight: spec.listItemHeight,
      getComponent: (_path, fallback) => fallback,
      onScroll: () => {},
    },
    GridContext = { Provider: "__virtual_grid" },
    VirtualList = "__virtual_list",
    _extends = Object.assign;
  const useContext = (ctx, selector) =>
      typeof selector === "function"
        ? selector(ctx)
        : typeof selector === "string"
          ? ctx[selector]
          : ctx,
    useFlattenRecords = () => api.flatData;
  const selectedKeySet = api.selectedKeySet,
    getRowKey = (row) => row.key,
    rowClassName = spec.rowClassName,
    prefixCls = TableContext.prefixCls;
  const internalRowClassName = (record, index, indent) => {
    return joinClasses(
      {
        [`${prefixCls}-row-selected`]: selectedKeySet.has(getRowKey(record, index)),
      },
      isFunction(rowClassName) ? rowClassName(record, index, indent) : rowClassName,
    );
  };

  const useRowInfo = (record, key, index, indent) =>
    sourceRowInfo(
      { ...TableContext, onRow: spec.onRow, rowClassName: internalRowClassName },
      record,
      key,
      index,
      indent,
    );
  function computedExpandedClassName(cls, record, index, indent) {
    if (typeof cls === "string") {
      return cls;
    }
    if (typeof cls === "function") {
      return cls(record, index, indent);
    }
    return "";
  }

  /**
   * Return the width of the column by `colSpan`.
   * When `colSpan` is `0` will be trade as `1`.
   */
  function getColumnWidth(colIndex, colSpan, columnsOffset) {
    const mergedColSpan = colSpan || 1;
    return columnsOffset[colIndex + mergedColSpan] - (columnsOffset[colIndex] || 0);
  }

  let hiddenCell;
  const captureVirtualCell = (value) => {
    hiddenCell = value;
  };
  const VirtualCell = (props) => {
    const {
      rowInfo,
      column,
      colIndex,
      indent,
      index,
      component,
      renderIndex,
      record,
      style,
      className,
      inverse,
      getHeight,
    } = props;
    const { render, dataIndex, className: columnClassName, width: colWidth } = column;
    const { columnsOffset } = useContext(GridContext, ["columnsOffset"]);
    // TODO: support `expandableRowOffset`
    const { key, fixedInfo, appendCellNode, additionalCellProps, originRowSpan } = getCellProps(
      rowInfo,
      column,
      colIndex,
      indent,
      index,
    );
    const { style: cellStyle, colSpan = 1, rowSpan = 1 } = additionalCellProps;
    // ========================= ColWidth =========================
    // column width
    const startColIndex = colIndex - 1;
    const concatColWidth = getColumnWidth(startColIndex, colSpan, columnsOffset);
    // margin offset
    const marginOffset = colSpan > 1 ? colWidth - concatColWidth : 0;
    // ========================== Style ===========================
    const mergedStyle = {
      ...cellStyle,
      ...style,
      flex: `0 0 ${concatColWidth}px`,
      width: `${concatColWidth}px`,
      marginRight: marginOffset,
      pointerEvents: "auto",
    };
    // When `colSpan` or `rowSpan` is `0`, should skip render.
    const needHide = viewOps.useMemo(() => {
      if (inverse) {
        return rowSpan <= 1;
      } else {
        return colSpan === 0 || rowSpan === 0 || rowSpan > 1;
      }
    }, [rowSpan, colSpan, inverse]);
    // 0 rowSpan or colSpan should not render
    if (needHide) {
      mergedStyle.visibility = "hidden";
    } else if (inverse) {
      mergedStyle.height = getHeight?.(rowSpan);
    }
    const mergedRender = needHide ? () => null : render;
    // ========================== Render ==========================
    const cellSpan = {};
    // Virtual should reset `colSpan` & `rowSpan`
    if (rowSpan === 0 || colSpan === 0) {
      cellSpan.rowSpan = 1;
      cellSpan.colSpan = 1;
    }
    captureVirtualCell(needHide);
    return viewOps.createElement(
      Cell,
      Object.assign(
        {
          className: joinClasses(columnClassName, className),
          ellipsis: column.ellipsis,
          align: column.align,
          scope: column.rowScope,
          component: component,
          prefixCls: rowInfo.prefixCls,
          key: key,
          record: record,
          index: index,
          renderIndex: renderIndex,
          dataIndex: dataIndex,
          render: mergedRender,
          shouldCellUpdate: column.shouldCellUpdate,
        },
        fixedInfo,
        {
          appendNode: appendCellNode,
          originRowSpan: originRowSpan,
          additionalProps: {
            ...additionalCellProps,
            style: mergedStyle,
            ...cellSpan,
          },
        },
      ),
    );
  };
  const BodyLine = viewOps.forwardRef((props, ref) => {
    const { data, index, className, rowKey, style, extra, getHeight, ...restProps } = props;
    const { record, indent, index: renderIndex } = data;
    const { scrollX, flattenColumns, prefixCls, fixColumn, componentWidth, classNames, styles } =
      useContext(TableContext, [
        "prefixCls",
        "flattenColumns",
        "fixColumn",
        "componentWidth",
        "scrollX",
        "classNames",
        "styles",
      ]);
    const { getComponent } = useContext(StaticContext, ["getComponent"]);
    const rowInfo = useRowInfo(record, rowKey, index, indent);
    const RowComponent = getComponent(["body", "row"], "div");
    const cellComponent = getComponent(["body", "cell"], "div");
    // ========================== Expand ==========================
    const {
      rowSupportExpand,
      expanded,
      rowProps,
      expandedRowRender,
      expandedRowClassName,
      forceRender,
    } = rowInfo;
    const expandedClsName = computedExpandedClassName(expandedRowClassName, record, index, indent);
    let expandRowNode;
    if (!extra && rowSupportExpand && (forceRender || expanded)) {
      const expandContent = expandedRowRender(record, index, indent + 1, expanded);
      let additionalProps = {};
      if (fixColumn) {
        additionalProps = {
          style: {
            ["--virtual-width"]: `${componentWidth}px`,
          },
        };
      }
      const rowCellCls = `${prefixCls}-expanded-row-cell`;
      expandRowNode = viewOps.createElement(
        RowComponent,
        {
          className: joinClasses(
            `${prefixCls}-expanded-row`,
            `${prefixCls}-expanded-row-level-${indent + 1}`,
            expandedClsName,
          ),
          style: {
            display: expanded ? undefined : "none",
          },
        },
        viewOps.createElement(
          Cell,
          {
            component: cellComponent,
            prefixCls: prefixCls,
            className: joinClasses(rowCellCls, {
              [`${rowCellCls}-fixed`]: fixColumn,
            }),
            additionalProps: additionalProps,
          },
          expandContent,
        ),
      );
    }
    // ========================== Render ==========================
    const rowStyle = {
      ...style,
      width: scrollX,
    };
    if (extra) {
      rowStyle.position = "absolute";
      rowStyle.pointerEvents = "none";
    }
    const rowNode = viewOps.createElement(
      RowComponent,
      Object.assign({}, rowProps, restProps, {
        "data-row-key": rowKey,
        ref: rowSupportExpand ? null : ref,
        className: joinClasses(
          className,
          `${prefixCls}-row`,
          rowProps?.className,
          classNames?.body?.row,
          {
            [expandedClsName]: indent >= 1,
            [`${prefixCls}-row-extra`]: extra,
          },
        ),
        style: {
          ...rowStyle,
          ...rowProps?.style,
          ...styles?.body?.row,
        },
      }),
      flattenColumns.map((column, colIndex) => {
        return viewOps.createElement(VirtualCell, {
          key: colIndex,
          className: classNames?.body?.cell,
          style: styles?.body?.cell,
          component: cellComponent,
          rowInfo: rowInfo,
          column: column,
          colIndex: colIndex,
          indent: indent,
          index: index,
          renderIndex: renderIndex,
          record: record,
          inverse: extra,
          getHeight: getHeight,
        });
      }),
    );
    if (rowSupportExpand) {
      return viewOps.createElement(
        "div",
        {
          ref: ref,
        },
        rowNode,
        expandRowNode,
      );
    }
    return rowNode;
  });

  const Grid = viewOps.forwardRef((props, ref) => {
    const { data, onScroll } = props;
    const {
      flattenColumns,
      onColumnResize,
      getRowKey,
      expandedKeys,
      prefixCls,
      childrenColumnName,
      scrollX,
      direction,
    } = useContext(TableContext, [
      "flattenColumns",
      "onColumnResize",
      "getRowKey",
      "prefixCls",
      "expandedKeys",
      "childrenColumnName",
      "scrollX",
      "direction",
    ]);
    const {
      sticky,
      scrollY,
      listItemHeight,
      getComponent,
      onScroll: onTablePropScroll,
    } = useContext(StaticContext);
    // =========================== Ref ============================
    const listRef = viewOps.useRef(null);
    // =========================== Data ===========================
    const flattenData = useFlattenRecords(data, childrenColumnName, expandedKeys, getRowKey);
    // ========================== Column ==========================
    const columnsWidth = viewOps.useMemo(() => {
      let total = 0;
      return flattenColumns.map(({ width, minWidth, key }) => {
        const finalWidth = Math.max(width || 0, minWidth || 0);
        total += finalWidth;
        return [key, finalWidth, total];
      });
    }, [flattenColumns]);
    const columnsOffset = viewOps.useMemo(
      () => columnsWidth.map((colWidth) => colWidth[2]),
      [columnsWidth],
    );
    viewOps.useEffect(() => {
      columnsWidth.forEach(([key, width]) => {
        onColumnResize(key, width);
      });
    }, [columnsWidth]);
    // =========================== Ref ============================
    viewOps.useImperativeHandle(ref, () => {
      const obj = {
        scrollTo: (config) => {
          const { align, offset, ...restConfig } = config;
          const virtualAlign = ALIGN_MAP[align] ?? (offset ? "top" : "auto");
          listRef.current?.scrollTo({
            ...restConfig,
            offset,
            align: virtualAlign,
          });
        },
        nativeElement: listRef.current?.nativeElement,
      };
      Object.defineProperty(obj, "scrollLeft", {
        get: () => listRef.current?.getScrollInfo().x || 0,
        set: (value) => {
          listRef.current?.scrollTo({
            left: value,
          });
        },
      });
      // https://github.com/ant-design/ant-design/issues/54734
      Object.defineProperty(obj, "scrollTop", {
        get: () => listRef.current?.getScrollInfo().y || 0,
        set: (value) => {
          listRef.current?.scrollTo({
            top: value,
          });
        },
      });
      return obj;
    });
    // ======================= Col/Row Span =======================
    const getRowSpan = (column, index) => {
      const record = flattenData[index]?.record;
      const { onCell } = column;
      if (onCell) {
        const cellProps = onCell(record, index);
        return cellProps?.rowSpan ?? 1;
      }
      return 1;
    };
    const extraRender = (info) => {
      const { start, end, getSize, offsetY } = info;
      // Do nothing if no data
      if (end < 0) {
        return null;
      }
      // Find first rowSpan column
      let firstRowSpanColumns = flattenColumns.filter(
        // rowSpan is 0
        (column) => getRowSpan(column, start) === 0,
      );
      let startIndex = start;
      for (let i = start; i >= 0; i -= 1) {
        firstRowSpanColumns = firstRowSpanColumns.filter((column) => getRowSpan(column, i) === 0);
        if (!firstRowSpanColumns.length) {
          startIndex = i;
          break;
        }
      }
      // Find last rowSpan column
      let lastRowSpanColumns = flattenColumns.filter(
        // rowSpan is not 1
        (column) => getRowSpan(column, end) !== 1,
      );
      let endIndex = end;
      for (let i = end; i < flattenData.length; i += 1) {
        lastRowSpanColumns = lastRowSpanColumns.filter((column) => getRowSpan(column, i) !== 1);
        if (!lastRowSpanColumns.length) {
          endIndex = Math.max(i - 1, end);
          break;
        }
      }
      // Collect the line who has rowSpan
      const spanLines = [];
      for (let i = startIndex; i <= endIndex; i += 1) {
        const item = flattenData[i];
        // This code will never reach, just incase
        if (!item) {
          continue;
        }
        if (flattenColumns.some((column) => getRowSpan(column, i) > 1)) {
          spanLines.push(i);
        }
      }
      // Patch extra line on the page
      const nodes = spanLines.map((index) => {
        const item = flattenData[index];
        const rowKey = getRowKey(item.record, index);
        const getHeight = (rowSpan) => {
          const endItemIndex = index + rowSpan - 1;
          const endItem = flattenData[endItemIndex];
          if (!endItem?.record) {
            // clamp 到当前可用的最后一行，或退化为默认高度
            const safeEndIndex = Math.min(endItemIndex, flattenData.length - 1);
            const safeEndItem = flattenData[safeEndIndex];
            const endItemKey = getRowKey(safeEndItem.record, safeEndIndex);
            const sizeInfo = getSize(rowKey, endItemKey);
            return sizeInfo.bottom - sizeInfo.top;
          }
          const endItemKey = getRowKey(endItem.record, endItemIndex);
          const sizeInfo = getSize(rowKey, endItemKey);
          return sizeInfo.bottom - sizeInfo.top;
        };
        const sizeInfo = getSize(rowKey);
        return viewOps.createElement(BodyLine, {
          key: index,
          data: item,
          rowKey: rowKey,
          index: index,
          style: {
            top: -offsetY + sizeInfo.top,
          },
          extra: true,
          getHeight: getHeight,
        });
      });
      return nodes;
    };
    // ========================= Context ==========================
    const gridContext = viewOps.useMemo(
      () => ({
        columnsOffset,
      }),
      [columnsOffset],
    );
    // ========================== Render ==========================
    const tblPrefixCls = `${prefixCls}-tbody`;
    // default 'div' in @rc-component/virtual-list
    const wrapperComponent = getComponent(["body", "wrapper"]);
    // ========================== Sticky Scroll Bar ==========================
    const horizontalScrollBarStyle = {};
    if (sticky) {
      horizontalScrollBarStyle.position = "sticky";
      horizontalScrollBarStyle.bottom = 0;
      if (typeof sticky === "object" && sticky.offsetScroll) {
        horizontalScrollBarStyle.bottom = sticky.offsetScroll;
      }
    }
    return viewOps.createElement(
      GridContext.Provider,
      {
        value: gridContext,
      },
      viewOps.createElement(
        VirtualList,
        {
          fullHeight: false,
          ref: listRef,
          prefixCls: `${tblPrefixCls}-virtual`,
          styles: {
            horizontalScrollBar: horizontalScrollBarStyle,
          },
          className: tblPrefixCls,
          height: scrollY,
          itemHeight: listItemHeight || 24,
          data: flattenData,
          itemKey: (item) => getRowKey(item.record),
          component: wrapperComponent,
          scrollWidth: scrollX,
          direction: direction,
          onVirtualScroll: ({ x }) => {
            onScroll({
              currentTarget: listRef.current?.nativeElement,
              scrollLeft: x,
            });
          },
          onScroll: onTablePropScroll,
          extraRender: extraRender,
        },
        (item, index, itemProps) => {
          const rowKey = getRowKey(item.record, index);
          return viewOps.createElement(BodyLine, {
            data: item,
            rowKey: rowKey,
            index: index,
            style: itemProps.style,
          });
        },
      ),
    );
  });
  const grid = Grid({ data: api.pageData, onScroll: () => {} }, null);
  if (grid.type !== GridContext.Provider || grid.props.children.type !== VirtualList)
    throw Error("table: invalid original BodyGrid");
  Object.assign(GridContext, grid.props.value);
  const list = grid.props.children.props,
    getSize = createSizeGetter(itemKeys, heights, itemHeight),
    extra = list.extraRender({
      start: range.start,
      end: range.end,
      getSize,
      offsetY: range.offset,
      offsetX: metrics.scrollLeft || 0,
      scrollTop: metrics.scrollTop || 0,
      virtual: range.inVirtual,
      rtl: spec.direction === "rtl",
    });
  function cell(vnode, index) {
    if (vnode.type !== VirtualCell) throw Error("table: invalid original VirtualCell");
    hiddenCell = undefined;
    const original = VirtualCell(vnode.props),
      hidden = hiddenCell;
    if (original.type !== Cell || typeof hidden !== "boolean")
      throw Error("table: invalid original virtual Cell");
    h.selectionRender = undefined;
    const rendered = runtime.render(original.props),
      node = rendered.node;
    if (node !== null && node.type !== "div") throw Error("table: virtual Cell must be div");
    const append = original.props.appendNode,
      icon = findNode(append, "button");
    return {
      columnKey: p.leafColumns[index].key,
      columnIndex: index,
      kind: p.leafColumns[index].kind,
      ...(node
        ? elementPlan(node)
        : { component: original.props.component, attrs: {}, className: "", style: {} }),
      colSpan: rendered.colSpan,
      rowSpan: rendered.rowSpan,
      domPresent: node !== null,
      contentRequired: node !== null && !hidden,
      ...(h.selectionRender ? { selectionRender: h.selectionRender } : {}),
      ...(append
        ? {
            append: {
              paddingLeft: findNode(append, "span")?.props.style?.paddingLeft || "",
              ...(icon
                ? {
                    icon: {
                      classNames: classList(icon.props.className),
                      ariaLabel: icon.props["aria-label"] || "",
                      ariaExpanded: !!icon.props["aria-expanded"],
                    },
                  }
                : {}),
            },
          }
        : {}),
    };
  }
  function row(vnode) {
    if (vnode.type !== BodyLine) throw Error("table: invalid original BodyLine");
    if (onRow) {
      const { data, index } = vnode.props;
      const choice =
        api.selectionColumn && typeof api.rawSelection.renderCell !== "function"
          ? selectionRow(data.record, api.rowCheck(data, index))
          : undefined;
      onRow(projectRow(data.record, spec), choice);
    }
    const result = BodyLine(vnode.props),
      wrapped = !Object.hasOwn(result.props, "data-row-key"),
      main = wrapped ? result.props.children[0] : result,
      expanded = wrapped ? result.props.children[1] : undefined;
    return {
      key: vnode.props.rowKey,
      index: vnode.props.index,
      renderIndex: vnode.props.data.index,
      indent: vnode.props.data.indent,
      extra: !!vnode.props.extra,
      ...(wrapped ? { wrapper: elementPlan(result) } : {}),
      row: elementPlan(main),
      cells: main.props.children.map(cell),
      ...(expanded
        ? {
            expanded: {
              row: elementPlan(expanded),
              cell: elementPlan(runtime.render(expanded.props.children.props).node),
              contentRequired: true,
            },
          }
        : {}),
    };
  }
  const visibleItems = api.flatData.slice(range.start, range.end + 1);
  const rows = visibleItems.map((item, index) =>
    row(
      list.children(item, range.start + index, {
        style: { width: scrollX },
        offsetX: metrics.scrollLeft || 0,
      }),
    ),
  );
  const extraRows = (extra || []).map(row);
  const view = sourceVirtualListPlan(list, range, metrics, rows, extraRows);
  return {
    ...base,
    ...view,
    rows,
    extraRows,
    columnsOffset: [...GridContext.columnsOffset],
    renderContext: {
      start: range.start,
      end: range.end,
      offset: range.offset,
      rows: rows.map((row) => row.key),
      extra: extraRows.map((row) => row.key),
    },
  };
}
function sourceVirtualListPlan(props, range, metrics, rows, extraRows) {
  const runtime = sourceCellRuntime({}),
    viewOps = { ...runtime.viewOps, forwardRef: (fn) => fn },
    ResizeObserver = "__virtual_resize",
    ScrollBar = "__virtual_scrollbar",
    _extends = Object.assign;
  const Filler = viewOps.forwardRef(
    (
      { height, offsetY, offsetX, children, prefixCls, onInnerResize, innerProps, rtl, extra },
      ref,
    ) => {
      let outerStyle = {};
      let innerStyle = {
        display: "flex",
        flexDirection: "column",
      };
      if (offsetY !== undefined) {
        // Not set `width` since this will break `sticky: right`
        outerStyle = {
          height,
          position: "relative",
          overflow: "hidden",
        };
        innerStyle = {
          ...innerStyle,
          transform: `translateY(${offsetY}px)`,
          [rtl ? "marginRight" : "marginLeft"]: -offsetX || 0,
          position: "absolute",
          left: 0,
          right: 0,
          top: 0,
        };
      }
      return viewOps.createElement(
        "div",
        {
          style: outerStyle,
        },
        viewOps.createElement(
          ResizeObserver,
          {
            onResize: ({ offsetHeight }) => {
              if (offsetHeight && onInnerResize) {
                onInnerResize();
              }
            },
          },
          viewOps.createElement(
            "div",
            Object.assign(
              {
                style: innerStyle,
                className: joinClasses({
                  [`${prefixCls}-holder-inner`]: prefixCls,
                }),
                ref: ref,
              },
              innerProps,
            ),
            children,
            extra,
          ),
        ),
      );
    },
  );

  const ScrollStyle = {
    overflowY: "auto",
    overflowAnchor: "none",
  };

  const {
      prefixCls,
      className,
      height,

      fullHeight = true,
      direction,
      scrollWidth,
      styles,
      component: Component = "div",
    } = props,
    style = undefined,
    restProps = {},
    innerProps = undefined,
    isRTL = direction === "rtl",
    mergedClassName = joinClasses(prefixCls, { [`${prefixCls}-rtl`]: isRTL }, className),
    componentRef = {},
    containerRef = {},
    fillerInnerRef = {},
    verticalScrollBarRef = {},
    horizontalScrollBarRef = {},
    size = { width: metrics.holderWidth || 0, height: metrics.holderHeight ?? height },
    scrollHeight = range.scrollHeight,
    fillerOffset = range.offset,
    offsetLeft = metrics.scrollLeft || 0,
    offsetTop = metrics.scrollTop || 0,
    useVirtual = range.useVirtual,
    inVirtual = range.inVirtual,
    scrollMoving = !!metrics.scrollMoving,
    onHolderResize = () => {},
    onFallbackScroll = () => {},
    delayHideScrollBar = () => {},
    collectHeight = () => {},
    extraContent = extraRows,
    listChildren = rows,
    onScrollBar = () => {},
    onScrollbarStartMove = () => {},
    onScrollbarStopMove = () => {},
    verticalScrollBarSpinSize = getSpinSize(size.height, scrollHeight),
    horizontalScrollBarSpinSize = getSpinSize(size.width, scrollWidth),
    showScrollBar = "optional";
  const render = () => {
    let componentStyle = null;
    if (height) {
      componentStyle = {
        [fullHeight ? "height" : "maxHeight"]: height,
        ...ScrollStyle,
      };
      if (useVirtual) {
        componentStyle.overflowY = "hidden";
        if (scrollWidth) {
          componentStyle.overflowX = "hidden";
        }
        if (scrollMoving) {
          componentStyle.pointerEvents = "none";
        }
      }
    }
    const containerProps = {};
    if (isRTL) {
      containerProps.dir = "rtl";
    }
    return viewOps.createElement(
      "div",
      Object.assign(
        {
          ref: containerRef,
          style: {
            ...style,
            position: "relative",
          },
          className: mergedClassName,
        },
        containerProps,
        restProps,
      ),
      viewOps.createElement(
        ResizeObserver,
        {
          onResize: onHolderResize,
        },
        viewOps.createElement(
          Component,
          {
            className: `${prefixCls}-holder`,
            style: componentStyle,
            ref: componentRef,
            onScroll: onFallbackScroll,
            onMouseEnter: delayHideScrollBar,
          },
          viewOps.createElement(
            Filler,
            {
              prefixCls: prefixCls,
              height: scrollHeight,
              offsetX: offsetLeft,
              offsetY: fillerOffset,
              scrollWidth: scrollWidth,
              onInnerResize: collectHeight,
              ref: fillerInnerRef,
              innerProps: innerProps,
              rtl: isRTL,
              extra: extraContent,
            },
            listChildren,
          ),
        ),
      ),
      inVirtual &&
        scrollHeight > height &&
        viewOps.createElement(ScrollBar, {
          ref: verticalScrollBarRef,
          prefixCls: prefixCls,
          scrollOffset: offsetTop,
          scrollRange: scrollHeight,
          rtl: isRTL,
          onScroll: onScrollBar,
          onStartMove: onScrollbarStartMove,
          onStopMove: onScrollbarStopMove,
          spinSize: verticalScrollBarSpinSize,
          containerSize: size.height,
          style: styles?.verticalScrollBar,
          thumbStyle: styles?.verticalScrollBarThumb,
          showScrollBar: showScrollBar,
        }),
      inVirtual &&
        scrollWidth > size.width &&
        viewOps.createElement(ScrollBar, {
          ref: horizontalScrollBarRef,
          prefixCls: prefixCls,
          scrollOffset: offsetLeft,
          scrollRange: scrollWidth,
          rtl: isRTL,
          onScroll: onScrollBar,
          onStartMove: onScrollbarStartMove,
          onStopMove: onScrollbarStopMove,
          spinSize: horizontalScrollBarSpinSize,
          containerSize: size.width,
          horizontal: true,
          style: styles?.horizontalScrollBar,
          thumbStyle: styles?.horizontalScrollBarThumb,
          showScrollBar: showScrollBar,
        }),
    );
  };
  const root = render(),
    observer = root.props.children[0],
    holder = observer.props.children,
    filler = holder.props.children;
  if (root.type !== "div" || observer.type !== ResizeObserver || filler.type !== Filler)
    throw Error("table: invalid original virtual List projection");
  const fill = Filler(filler.props, null),
    inner = fill.props.children.props.children;
  if (fill.type !== "div" || inner.type !== "div")
    throw Error("table: invalid original virtual Filler");
  const bars = {};
  for (const node of root.props.children.slice(1)) {
    if (!node) continue;
    if (node.type !== ScrollBar) throw Error("table: invalid original virtual scrollbar");
    const { ref, onScroll, onStartMove, onStopMove, ...props } = node.props;
    bars[props.horizontal ? "horizontal" : "vertical"] = props;
  }
  return {
    root: elementPlan(root),
    holder: elementPlan(holder),
    filler: elementPlan(fill),
    inner: elementPlan(inner),
    scrollbars: bars,
  };
}

export function virtualScrollbarPresentation(props) {
  const viewOps = {
      ...sourceCellRuntime({}).viewOps,
      forwardRef: (fn) => fn,
      useMemo: (fn) => fn(),
      useState: (initial) => [initial, () => {}],
      useRef: (current) => ({ current }),
      useEffect: () => {},
      useImperativeHandle: () => {},
    },
    useEvent = (fn) => fn;
  function getScrollOffsetByThumbTop(thumbTop, enabledScrollRange, enabledOffsetRange) {
    if (enabledScrollRange <= 0 || enabledOffsetRange <= 0) {
      return 0;
    }
    const mergedThumbTop = Math.max(Math.min(thumbTop, enabledOffsetRange), 0);
    const ptg = mergedThumbTop / enabledOffsetRange;
    let nextScrollOffset = Math.ceil(ptg * enabledScrollRange);
    nextScrollOffset = Math.max(nextScrollOffset, 0);
    nextScrollOffset = Math.min(nextScrollOffset, enabledScrollRange);
    return nextScrollOffset;
  }

  const ScrollBar = viewOps.forwardRef((props, ref) => {
    const {
      prefixCls,
      rtl,
      scrollOffset,
      scrollRange,
      onStartMove,
      onStopMove,
      onScroll,
      horizontal,
      spinSize,
      containerSize,
      style,
      thumbStyle: propsThumbStyle,
      showScrollBar,
    } = props;
    const [dragging, setDragging] = viewOps.useState(false);
    const [pageXY, setPageXY] = viewOps.useState(null);
    const [startTop, setStartTop] = viewOps.useState(null);
    const isLTR = !rtl;
    // ========================= Refs =========================
    const scrollbarRef = viewOps.useRef(null);
    const thumbRef = viewOps.useRef(null);
    // ======================= Visible ========================
    const [visible, setVisible] = viewOps.useState(showScrollBar);
    const visibleTimeoutRef = viewOps.useRef(undefined);
    const delayHidden = () => {
      if (showScrollBar === true || showScrollBar === false) return;
      clearTimeout(visibleTimeoutRef.current);
      setVisible(true);
      visibleTimeoutRef.current = setTimeout(() => {
        setVisible(false);
      }, 3000);
    };
    // ======================== Range =========================
    const enableScrollRange = scrollRange - containerSize || 0;
    const enableOffsetRange = containerSize - spinSize || 0;
    // ========================= Top ==========================
    const top = viewOps.useMemo(() => {
      if (scrollOffset === 0 || enableScrollRange === 0) {
        return 0;
      }
      const ptg = scrollOffset / enableScrollRange;
      return ptg * enableOffsetRange;
    }, [scrollOffset, enableScrollRange, enableOffsetRange]);
    // ====================== Container =======================
    const isThumbTarget = (target) => {
      return !!target && thumbRef.current?.contains(target);
    };
    const scrollToTrackPosition = (e) => {
      const scrollbarEle = scrollbarRef.current;
      if (!scrollbarEle) {
        return;
      }
      const rect = scrollbarEle.getBoundingClientRect();
      const pagePosition = getPageXY(e, horizontal);
      let nextTop;
      if (!Number.isFinite(pagePosition)) {
        return;
      }
      if (horizontal) {
        const horizontalStart = isLTR ? rect.left : rect.right;
        if (!Number.isFinite(horizontalStart)) {
          return;
        }
        nextTop =
          (isLTR ? pagePosition - horizontalStart : horizontalStart - pagePosition) - spinSize / 2;
      } else {
        if (!Number.isFinite(rect.top)) {
          return;
        }
        nextTop = pagePosition - rect.top - spinSize / 2;
      }
      onScroll(
        getScrollOffsetByThumbTop(nextTop, enableScrollRange, enableOffsetRange),
        horizontal,
      );
    };
    const onContainerMouseDown = (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (e.button !== 0 || isThumbTarget(e.target)) {
        return;
      }
      scrollToTrackPosition(e);
    };
    // ======================== Thumb =========================
    const stateRef = viewOps.useRef({
      top,
      dragging,
      pageY: pageXY,
      startTop,
    });
    stateRef.current = {
      top,
      dragging,
      pageY: pageXY,
      startTop,
    };
    const onThumbMouseDown = useEvent((e) => {
      setDragging(true);
      setPageXY(getPageXY(e, horizontal));
      setStartTop(stateRef.current.top);
      onStartMove();
      e.stopPropagation();
      e.preventDefault();
    });
    // ======================== Effect ========================
    // React make event as passive, but we need to preventDefault
    // Add event on dom directly instead.
    // ref: https://github.com/facebook/react/issues/9809
    viewOps.useEffect(() => {
      const onScrollbarTouchStart = (e) => {
        e.preventDefault();
      };
      const scrollbarEle = scrollbarRef.current;
      const thumbEle = thumbRef.current;
      scrollbarEle.addEventListener("touchstart", onScrollbarTouchStart, {
        passive: false,
      });
      thumbEle.addEventListener("touchstart", onThumbMouseDown, {
        passive: false,
      });
      return () => {
        scrollbarEle.removeEventListener("touchstart", onScrollbarTouchStart);
        thumbEle.removeEventListener("touchstart", onThumbMouseDown);
      };
    }, [onThumbMouseDown]);
    // Pass to effect
    const enableScrollRangeRef = viewOps.useRef(undefined);
    enableScrollRangeRef.current = enableScrollRange;
    const enableOffsetRangeRef = viewOps.useRef(undefined);
    enableOffsetRangeRef.current = enableOffsetRange;
    viewOps.useEffect(() => {
      if (dragging) {
        let moveRafId;
        const onMouseMove = (e) => {
          const {
            dragging: stateDragging,
            pageY: statePageY,
            startTop: stateStartTop,
          } = stateRef.current;
          raf.cancel(moveRafId);
          const rect = scrollbarRef.current.getBoundingClientRect();
          const scale = containerSize / (horizontal ? rect.width : rect.height);
          if (stateDragging) {
            const offset = (getPageXY(e, horizontal) - statePageY) * scale;
            let newTop = stateStartTop;
            if (!isLTR && horizontal) {
              newTop -= offset;
            } else {
              newTop += offset;
            }
            const tmpEnableScrollRange = enableScrollRangeRef.current;
            const tmpEnableOffsetRange = enableOffsetRangeRef.current;
            const newScrollTop = getScrollOffsetByThumbTop(
              newTop,
              tmpEnableScrollRange,
              tmpEnableOffsetRange,
            );
            moveRafId = raf(() => {
              onScroll(newScrollTop, horizontal);
            });
          }
        };
        const onMouseUp = () => {
          setDragging(false);
          onStopMove();
        };
        window.addEventListener("mousemove", onMouseMove, {
          passive: true,
        });
        window.addEventListener("touchmove", onMouseMove, {
          passive: true,
        });
        window.addEventListener("mouseup", onMouseUp, {
          passive: true,
        });
        window.addEventListener("touchend", onMouseUp, {
          passive: true,
        });
        return () => {
          window.removeEventListener("mousemove", onMouseMove);
          window.removeEventListener("touchmove", onMouseMove);
          window.removeEventListener("mouseup", onMouseUp);
          window.removeEventListener("touchend", onMouseUp);
          raf.cancel(moveRafId);
        };
      }
    }, [dragging]);
    viewOps.useEffect(() => {
      delayHidden();
      return () => {
        clearTimeout(visibleTimeoutRef.current);
      };
    }, [scrollOffset]);
    // ====================== Imperative ======================
    viewOps.useImperativeHandle(ref, () => ({
      delayHidden,
    }));
    // ======================== Render ========================
    const scrollbarPrefixCls = `${prefixCls}-scrollbar`;
    const containerStyle = {
      position: "absolute",
      visibility: visible ? null : "hidden",
    };
    const thumbStyle = {
      position: "absolute",
      borderRadius: 99,
      background: "var(--rc-virtual-list-scrollbar-bg, rgba(0, 0, 0, 0.5))",
      cursor: "pointer",
      userSelect: "none",
    };
    if (horizontal) {
      Object.assign(containerStyle, {
        height: 8,
        left: 0,
        right: 0,
        bottom: 0,
      });
      Object.assign(thumbStyle, {
        height: "100%",
        width: spinSize,
        [isLTR ? "left" : "right"]: top,
      });
    } else {
      Object.assign(containerStyle, {
        width: 8,
        top: 0,
        bottom: 0,
        [isLTR ? "right" : "left"]: 0,
      });
      Object.assign(thumbStyle, {
        width: "100%",
        height: spinSize,
        top,
      });
    }
    return viewOps.createElement(
      "div",
      {
        ref: scrollbarRef,
        className: joinClasses(scrollbarPrefixCls, {
          [`${scrollbarPrefixCls}-horizontal`]: horizontal,
          [`${scrollbarPrefixCls}-vertical`]: !horizontal,
          [`${scrollbarPrefixCls}-visible`]: visible,
        }),
        style: {
          ...containerStyle,
          ...style,
        },
        onMouseDown: onContainerMouseDown,
        onMouseMove: delayHidden,
      },
      viewOps.createElement("div", {
        ref: thumbRef,
        className: joinClasses(`${scrollbarPrefixCls}-thumb`, {
          [`${scrollbarPrefixCls}-thumb-moving`]: dragging,
        }),
        style: {
          ...thumbStyle,
          ...propsThumbStyle,
        },
        onMouseDown: onThumbMouseDown,
      }),
    );
  });

  const node = ScrollBar(props, null);
  if (node.type !== "div" || node.props.children.type !== "div")
    throw Error("table: invalid original scrollbar SSR");
  return { root: elementPlan(node), thumb: elementPlan(node.props.children) };
}
export function createVirtualScrollbar(options) {
  if (
    !options ||
    ["element", "thumb", "props", "onScroll", "onChange"].some(
      (key) => typeof options[key] !== "function",
    )
  )
    throw Error("table: virtual scrollbar capabilities required");
  const initial = options.element();
  if (!initial?.ownerDocument?.defaultView)
    throw Error("table: virtual scrollbar needs a real element");
  const document = initial.ownerDocument,
    window = document.defaultView,
    setTimeout = window.setTimeout.bind(window),
    clearTimeout = window.clearTimeout.bind(window),
    slots = [],
    effects = new Set(),
    ref = { current: undefined };
  let cursor = 0,
    disposed = false,
    scheduled = false,
    rendered,
    notified;
  const sameDeps = (a, b) =>
    a !== undefined &&
    b !== undefined &&
    a.length === b.length &&
    a.every((value, index) => Object.is(value, b[index]));
  const schedule = () => {
    if (disposed || scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      if (!disposed) render();
    });
  };
  const useRef = (initial) => {
    const index = cursor++;
    if (!slots[index]) slots[index] = { ref: { current: initial } };
    return slots[index].ref;
  };
  const useState = (initial) => {
    const index = cursor++;
    if (!slots[index])
      slots[index] = { value: typeof initial === "function" ? initial() : initial };
    const slot = slots[index];
    return [
      slot.value,
      (next) => {
        if (disposed) return;
        const value = typeof next === "function" ? next(slot.value) : next;
        if (!Object.is(value, slot.value)) {
          slot.value = value;
          schedule();
        }
      },
    ];
  };
  const useEffect = (callback, deps) => {
    const index = cursor++;
    if (!slots[index]) slots[index] = {};
    const slot = slots[index];
    if (!sameDeps(slot.deps, deps)) {
      slot.next = { callback, deps };
      effects.add(slot);
    }
  };
  const useEvent = (callback) => {
    const index = cursor++;
    if (!slots[index]) {
      const slot = { callback };
      slot.event = (...args) => slot.callback(...args);
      slots[index] = slot;
    }
    slots[index].callback = callback;
    return slots[index].event;
  };
  const viewOps = {
    ...sourceCellRuntime({}).viewOps,
    forwardRef: (fn) => fn,
    useRef,
    useState,
    useEffect,
    useMemo: (fn) => fn(),
    useImperativeHandle(target, create) {
      target.current = create();
    },
  };
  const raf = (() => {
    let raf = (callback) => +setTimeout(callback, 16);
    let caf = (num) => clearTimeout(num);
    if (typeof window !== "undefined" && "requestAnimationFrame" in window) {
      raf = (callback) => window.requestAnimationFrame(callback);
      caf = (handle) => window.cancelAnimationFrame(handle);
    }
    let rafUUID = 0;
    const rafIds = new Map();
    function cleanup(id) {
      rafIds.delete(id);
    }
    const wrapperRaf = (callback, times = 1) => {
      rafUUID += 1;
      const id = rafUUID;
      function callRef(leftTimes) {
        if (leftTimes === 0) {
          // Clean up
          cleanup(id);
          // Trigger
          callback();
        } else {
          // Next raf
          const realId = raf(() => {
            callRef(leftTimes - 1);
          });
          // Bind real raf id
          rafIds.set(id, realId);
        }
      }
      callRef(times);
      return id;
    };
    wrapperRaf.cancel = (id) => {
      const realId = rafIds.get(id);
      cleanup(id);
      return caf(realId);
    };
    return wrapperRaf;
  })();
  function getPageXY(e, horizontal) {
    const obj = "touches" in e ? e.touches[0] : e;
    return obj[horizontal ? "pageX" : "pageY"] - window[horizontal ? "scrollX" : "scrollY"];
  }

  function getScrollOffsetByThumbTop(thumbTop, enabledScrollRange, enabledOffsetRange) {
    if (enabledScrollRange <= 0 || enabledOffsetRange <= 0) {
      return 0;
    }
    const mergedThumbTop = Math.max(Math.min(thumbTop, enabledOffsetRange), 0);
    const ptg = mergedThumbTop / enabledOffsetRange;
    let nextScrollOffset = Math.ceil(ptg * enabledScrollRange);
    nextScrollOffset = Math.max(nextScrollOffset, 0);
    nextScrollOffset = Math.min(nextScrollOffset, enabledScrollRange);
    return nextScrollOffset;
  }

  const ScrollBar = viewOps.forwardRef((props, ref) => {
    const {
      prefixCls,
      rtl,
      scrollOffset,
      scrollRange,
      onStartMove,
      onStopMove,
      onScroll,
      horizontal,
      spinSize,
      containerSize,
      style,
      thumbStyle: propsThumbStyle,
      showScrollBar,
    } = props;
    const [dragging, setDragging] = viewOps.useState(false);
    const [pageXY, setPageXY] = viewOps.useState(null);
    const [startTop, setStartTop] = viewOps.useState(null);
    const isLTR = !rtl;
    // ========================= Refs =========================
    const scrollbarRef = viewOps.useRef(null);
    const thumbRef = viewOps.useRef(null);
    // ======================= Visible ========================
    const [visible, setVisible] = viewOps.useState(showScrollBar);
    const visibleTimeoutRef = viewOps.useRef(undefined);
    const delayHidden = () => {
      if (showScrollBar === true || showScrollBar === false) return;
      clearTimeout(visibleTimeoutRef.current);
      setVisible(true);
      visibleTimeoutRef.current = setTimeout(() => {
        setVisible(false);
      }, 3000);
    };
    // ======================== Range =========================
    const enableScrollRange = scrollRange - containerSize || 0;
    const enableOffsetRange = containerSize - spinSize || 0;
    // ========================= Top ==========================
    const top = viewOps.useMemo(() => {
      if (scrollOffset === 0 || enableScrollRange === 0) {
        return 0;
      }
      const ptg = scrollOffset / enableScrollRange;
      return ptg * enableOffsetRange;
    }, [scrollOffset, enableScrollRange, enableOffsetRange]);
    // ====================== Container =======================
    const isThumbTarget = (target) => {
      return !!target && thumbRef.current?.contains(target);
    };
    const scrollToTrackPosition = (e) => {
      const scrollbarEle = scrollbarRef.current;
      if (!scrollbarEle) {
        return;
      }
      const rect = scrollbarEle.getBoundingClientRect();
      const pagePosition = getPageXY(e, horizontal);
      let nextTop;
      if (!Number.isFinite(pagePosition)) {
        return;
      }
      if (horizontal) {
        const horizontalStart = isLTR ? rect.left : rect.right;
        if (!Number.isFinite(horizontalStart)) {
          return;
        }
        nextTop =
          (isLTR ? pagePosition - horizontalStart : horizontalStart - pagePosition) - spinSize / 2;
      } else {
        if (!Number.isFinite(rect.top)) {
          return;
        }
        nextTop = pagePosition - rect.top - spinSize / 2;
      }
      onScroll(
        getScrollOffsetByThumbTop(nextTop, enableScrollRange, enableOffsetRange),
        horizontal,
      );
    };
    const onContainerMouseDown = (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (e.button !== 0 || isThumbTarget(e.target)) {
        return;
      }
      scrollToTrackPosition(e);
    };
    // ======================== Thumb =========================
    const stateRef = viewOps.useRef({
      top,
      dragging,
      pageY: pageXY,
      startTop,
    });
    stateRef.current = {
      top,
      dragging,
      pageY: pageXY,
      startTop,
    };
    const onThumbMouseDown = useEvent((e) => {
      setDragging(true);
      setPageXY(getPageXY(e, horizontal));
      setStartTop(stateRef.current.top);
      onStartMove();
      e.stopPropagation();
      e.preventDefault();
    });
    // ======================== Effect ========================
    // React make event as passive, but we need to preventDefault
    // Add event on dom directly instead.
    // ref: https://github.com/facebook/react/issues/9809
    viewOps.useEffect(() => {
      const onScrollbarTouchStart = (e) => {
        e.preventDefault();
      };
      const scrollbarEle = scrollbarRef.current;
      const thumbEle = thumbRef.current;
      scrollbarEle.addEventListener("touchstart", onScrollbarTouchStart, {
        passive: false,
      });
      thumbEle.addEventListener("touchstart", onThumbMouseDown, {
        passive: false,
      });
      return () => {
        scrollbarEle.removeEventListener("touchstart", onScrollbarTouchStart);
        thumbEle.removeEventListener("touchstart", onThumbMouseDown);
      };
    }, [onThumbMouseDown]);
    // Pass to effect
    const enableScrollRangeRef = viewOps.useRef(undefined);
    enableScrollRangeRef.current = enableScrollRange;
    const enableOffsetRangeRef = viewOps.useRef(undefined);
    enableOffsetRangeRef.current = enableOffsetRange;
    viewOps.useEffect(() => {
      if (dragging) {
        let moveRafId;
        const onMouseMove = (e) => {
          const {
            dragging: stateDragging,
            pageY: statePageY,
            startTop: stateStartTop,
          } = stateRef.current;
          raf.cancel(moveRafId);
          const rect = scrollbarRef.current.getBoundingClientRect();
          const scale = containerSize / (horizontal ? rect.width : rect.height);
          if (stateDragging) {
            const offset = (getPageXY(e, horizontal) - statePageY) * scale;
            let newTop = stateStartTop;
            if (!isLTR && horizontal) {
              newTop -= offset;
            } else {
              newTop += offset;
            }
            const tmpEnableScrollRange = enableScrollRangeRef.current;
            const tmpEnableOffsetRange = enableOffsetRangeRef.current;
            const newScrollTop = getScrollOffsetByThumbTop(
              newTop,
              tmpEnableScrollRange,
              tmpEnableOffsetRange,
            );
            moveRafId = raf(() => {
              onScroll(newScrollTop, horizontal);
            });
          }
        };
        const onMouseUp = () => {
          setDragging(false);
          onStopMove();
        };
        window.addEventListener("mousemove", onMouseMove, {
          passive: true,
        });
        window.addEventListener("touchmove", onMouseMove, {
          passive: true,
        });
        window.addEventListener("mouseup", onMouseUp, {
          passive: true,
        });
        window.addEventListener("touchend", onMouseUp, {
          passive: true,
        });
        return () => {
          window.removeEventListener("mousemove", onMouseMove);
          window.removeEventListener("touchmove", onMouseMove);
          window.removeEventListener("mouseup", onMouseUp);
          window.removeEventListener("touchend", onMouseUp);
          raf.cancel(moveRafId);
        };
      }
    }, [dragging]);
    viewOps.useEffect(() => {
      delayHidden();
      return () => {
        clearTimeout(visibleTimeoutRef.current);
      };
    }, [scrollOffset]);
    // ====================== Imperative ======================
    viewOps.useImperativeHandle(ref, () => ({
      delayHidden,
    }));
    // ======================== Render ========================
    const scrollbarPrefixCls = `${prefixCls}-scrollbar`;
    const containerStyle = {
      position: "absolute",
      visibility: visible ? null : "hidden",
    };
    const thumbStyle = {
      position: "absolute",
      borderRadius: 99,
      background: "var(--rc-virtual-list-scrollbar-bg, rgba(0, 0, 0, 0.5))",
      cursor: "pointer",
      userSelect: "none",
    };
    if (horizontal) {
      Object.assign(containerStyle, {
        height: 8,
        left: 0,
        right: 0,
        bottom: 0,
      });
      Object.assign(thumbStyle, {
        height: "100%",
        width: spinSize,
        [isLTR ? "left" : "right"]: top,
      });
    } else {
      Object.assign(containerStyle, {
        width: 8,
        top: 0,
        bottom: 0,
        [isLTR ? "right" : "left"]: 0,
      });
      Object.assign(thumbStyle, {
        width: "100%",
        height: spinSize,
        top,
      });
    }
    return viewOps.createElement(
      "div",
      {
        ref: scrollbarRef,
        className: joinClasses(scrollbarPrefixCls, {
          [`${scrollbarPrefixCls}-horizontal`]: horizontal,
          [`${scrollbarPrefixCls}-vertical`]: !horizontal,
          [`${scrollbarPrefixCls}-visible`]: visible,
        }),
        style: {
          ...containerStyle,
          ...style,
        },
        onMouseDown: onContainerMouseDown,
        onMouseMove: delayHidden,
      },
      viewOps.createElement("div", {
        ref: thumbRef,
        className: joinClasses(`${scrollbarPrefixCls}-thumb`, {
          [`${scrollbarPrefixCls}-thumb-moving`]: dragging,
        }),
        style: {
          ...thumbStyle,
          ...propsThumbStyle,
        },
        onMouseDown: onThumbMouseDown,
      }),
    );
  });

  function snapshot() {
    if (rendered?.type !== "div" || rendered.props.children?.type !== "div")
      throw Error("table: invalid original virtual scrollbar element");
    return { root: elementPlan(rendered), thumb: elementPlan(rendered.props.children) };
  }
  function render() {
    if (disposed) return;
    cursor = 0;
    rendered = ScrollBar(
      {
        ...options.props(),
        onScroll: options.onScroll,
        onStartMove: () => options.onStartMove?.(),
        onStopMove: () => options.onStopMove?.(),
      },
      ref,
    );
    rendered.props.ref.current = options.element();
    rendered.props.children.props.ref.current = options.thumb();
    for (const slot of effects) {
      slot.cleanup?.();
      const next = slot.next;
      slot.deps = next.deps;
      slot.next = undefined;
      slot.cleanup = next.callback();
    }
    effects.clear();
    const plan = snapshot(),
      signature = JSON.stringify(plan);
    if (signature !== notified) {
      notified = signature;
      options.onChange(plan);
    }
  }
  render();
  return {
    sync() {
      if (disposed) throw Error("table: disposed virtual scrollbar");
      render();
    },
    snapshot,
    mouseDown(event) {
      if (disposed) throw Error("table: disposed virtual scrollbar");
      rendered.props.onMouseDown(event);
    },
    thumbMouseDown(event) {
      if (disposed) throw Error("table: disposed virtual scrollbar");
      rendered.props.children.props.onMouseDown(event);
    },
    delayHidden() {
      if (disposed) throw Error("table: disposed virtual scrollbar");
      ref.current.delayHidden();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const slot of slots) slot.cleanup?.();
      effects.clear();
      ref.current = undefined;
    },
  };
}
export function mountVirtualInput(holder, input) {
  const window = holder.ownerDocument.defaultView;
  if (!window || !input.scheduler) throw Error("table: virtual input platform required");
  const navigator = window.navigator;
  function getPageXY(e, horizontal) {
    const obj = "touches" in e ? e.touches[0] : e;
    return obj[horizontal ? "pageX" : "pageY"] - window[horizontal ? "scrollX" : "scrollY"];
  }
  let disposed = false,
    cursor = 0,
    pending = [],
    updating = false;
  const slots = [],
    frames = new Set(),
    timeouts = new Set(),
    intervals = new Set(),
    clock = input.scheduler;
  const raf = (fn, times) => {
    let id;
    id = clock.raf(() => {
      frames.delete(id);
      if (!disposed) fn();
    }, times);
    frames.add(id);
    return id;
  };
  raf.cancel = (id) => {
    frames.delete(id);
    clock.cancelRaf(id);
  };
  const setTimeout = (fn, ms) => {
      let id;
      id = clock.setTimeout(() => {
        timeouts.delete(id);
        if (!disposed) fn();
      }, ms);
      timeouts.add(id);
      return id;
    },
    clearTimeout = (id) => {
      timeouts.delete(id);
      clock.clearTimeout(id);
    },
    setInterval = (fn, ms) => {
      const id = clock.setInterval(() => {
        if (!disposed) fn();
      }, ms);
      intervals.add(id);
      return id;
    },
    clearInterval = (id) => {
      intervals.delete(id);
      clock.clearInterval(id);
    };
  const same = (a, b) =>
    a !== undefined &&
    b !== undefined &&
    a.length === b.length &&
    a.every((value, index) => Object.is(value, b[index]));
  const effect = (fn, deps) => {
    const index = cursor++,
      slot = slots[index] ?? {};
    slots[index] = slot;
    if (!same(slot.deps, deps)) {
      slot.deps = deps;
      pending.push(() => {
        slot.cleanup?.();
        slot.cleanup = fn();
      });
    }
  };
  const viewOps = {
      useRef(initial) {
        const index = cursor++;
        if (!slots[index]) slots[index] = { current: initial };
        return slots[index];
      },
      useCallback(fn, deps) {
        const index = cursor++,
          slot = slots[index];
        if (slot && same(slot.deps, deps)) return slot.value;
        slots[index] = { deps, value: fn };
        return fn;
      },
      useEffect: effect,
      useLayoutEffect: effect,
    },
    useRef = viewOps.useRef,
    useLayoutEffect = viewOps.useLayoutEffect,
    componentRef = { current: holder };
  const useEvent = (callback) => {
    const fnRef = viewOps.useRef(callback);
    fnRef.current = callback;
    const memoFn = viewOps.useCallback((...args) => fnRef.current?.(...args), []);
    return memoFn;
  };

  const isFF = typeof navigator === "object" && /Firefox/i.test(navigator.userAgent);
  const useOriginScroll = (isScrollAtTop, isScrollAtBottom, isScrollAtLeft, isScrollAtRight) => {
    // Do lock for a wheel when scrolling
    const lockRef = useRef(false);
    const lockTimeoutRef = useRef(null);
    function lockScroll() {
      clearTimeout(lockTimeoutRef.current);
      lockRef.current = true;
      lockTimeoutRef.current = setTimeout(() => {
        lockRef.current = false;
      }, 50);
    }
    // Pass to ref since global add is in closure
    const scrollPingRef = useRef({
      top: isScrollAtTop,
      bottom: isScrollAtBottom,
      left: isScrollAtLeft,
      right: isScrollAtRight,
    });
    scrollPingRef.current.top = isScrollAtTop;
    scrollPingRef.current.bottom = isScrollAtBottom;
    scrollPingRef.current.left = isScrollAtLeft;
    scrollPingRef.current.right = isScrollAtRight;
    return (isHorizontal, delta, smoothOffset = false) => {
      const originScroll = isHorizontal
        ? // Pass origin wheel when on the left
          (delta < 0 && scrollPingRef.current.left) ||
          // Pass origin wheel when on the right
          (delta > 0 && scrollPingRef.current.right) // Pass origin wheel when on the top
        : (delta < 0 && scrollPingRef.current.top) ||
          // Pass origin wheel when on the bottom
          (delta > 0 && scrollPingRef.current.bottom);
      if (smoothOffset && originScroll) {
        // No need lock anymore when it's smooth offset from touchMove interval
        clearTimeout(lockTimeoutRef.current);
        lockRef.current = false;
      } else if (!originScroll || lockRef.current) {
        lockScroll();
      }
      return !lockRef.current && originScroll;
    };
  };
  function useFrameWheel(
    inVirtual,
    isScrollAtTop,
    isScrollAtBottom,
    isScrollAtLeft,
    isScrollAtRight,
    horizontalScroll,
    /***
     * Return `true` when you need to prevent default event
     */
    onWheelDelta,
  ) {
    const offsetRef = useRef(0);
    const nextFrameRef = useRef(null);
    // Firefox patch
    const wheelValueRef = useRef(null);
    const isMouseScrollRef = useRef(false);
    // Scroll status sync
    const originScroll = useOriginScroll(
      isScrollAtTop,
      isScrollAtBottom,
      isScrollAtLeft,
      isScrollAtRight,
    );
    function onWheelY(e, deltaY) {
      raf.cancel(nextFrameRef.current);
      // Do nothing when scroll at the edge, Skip check when is in scroll
      if (originScroll(false, deltaY)) return;
      // Skip if nest List has handled this event
      const event = e;
      if (!event._virtualHandled) {
        event._virtualHandled = true;
      } else {
        return;
      }
      offsetRef.current += deltaY;
      wheelValueRef.current = deltaY;
      // Proxy of scroll events
      if (!isFF) {
        event.preventDefault();
      }
      nextFrameRef.current = raf(() => {
        // Patch a multiple for Firefox to fix wheel number too small
        // ref: https://github.com/ant-design/ant-design/issues/26372#issuecomment-679460266
        const patchMultiple = isMouseScrollRef.current ? 10 : 1;
        onWheelDelta(offsetRef.current * patchMultiple, false);
        offsetRef.current = 0;
      });
    }
    function onWheelX(event, deltaX) {
      onWheelDelta(deltaX, true);
      if (!isFF) {
        event.preventDefault();
      }
    }
    // Check for which direction does wheel do. `sx` means `shift + wheel`
    const wheelDirectionRef = useRef(null);
    const wheelDirectionCleanRef = useRef(null);
    function onWheel(event) {
      if (!inVirtual) return;
      // Wait for 2 frame to clean direction
      raf.cancel(wheelDirectionCleanRef.current);
      wheelDirectionCleanRef.current = raf(() => {
        wheelDirectionRef.current = null;
      }, 2);
      const { deltaX, deltaY, shiftKey } = event;
      let mergedDeltaX = deltaX;
      let mergedDeltaY = deltaY;
      if (
        wheelDirectionRef.current === "sx" ||
        (!wheelDirectionRef.current && (shiftKey || false) && deltaY && !deltaX)
      ) {
        mergedDeltaX = deltaY;
        mergedDeltaY = 0;
        wheelDirectionRef.current = "sx";
      }
      const absX = Math.abs(mergedDeltaX);
      const absY = Math.abs(mergedDeltaY);
      if (wheelDirectionRef.current === null) {
        wheelDirectionRef.current = horizontalScroll && absX > absY ? "x" : "y";
      }
      if (wheelDirectionRef.current === "y") {
        onWheelY(event, mergedDeltaY);
      } else {
        onWheelX(event, mergedDeltaX);
      }
    }
    // A patch for firefox
    function onFireFoxScroll(event) {
      if (!inVirtual) return;
      isMouseScrollRef.current = event.detail === wheelValueRef.current;
    }
    return [onWheel, onFireFoxScroll];
  }

  const SMOOTH_PTG = 14 / 15;
  function useMobileTouchMove(inVirtual, listRef, callback) {
    const touchedRef = useRef(false);
    const touchXRef = useRef(0);
    const touchYRef = useRef(0);
    const elementRef = useRef(null);
    // Smooth scroll
    const intervalRef = useRef(null);

    let cleanUpEvents;
    const onTouchMove = (e) => {
      if (touchedRef.current) {
        const currentX = Math.ceil(e.touches[0].pageX);
        const currentY = Math.ceil(e.touches[0].pageY);
        let offsetX = touchXRef.current - currentX;
        let offsetY = touchYRef.current - currentY;
        const isHorizontal = Math.abs(offsetX) > Math.abs(offsetY);
        if (isHorizontal) {
          touchXRef.current = currentX;
        } else {
          touchYRef.current = currentY;
        }
        const scrollHandled = callback(isHorizontal, isHorizontal ? offsetX : offsetY, false, e);
        if (scrollHandled) {
          e.preventDefault();
        }
        // Smooth interval
        clearInterval(intervalRef.current);
        if (scrollHandled) {
          intervalRef.current = setInterval(() => {
            if (isHorizontal) {
              offsetX *= SMOOTH_PTG;
            } else {
              offsetY *= SMOOTH_PTG;
            }
            const offset = Math.trunc(isHorizontal ? offsetX : offsetY);
            if (!callback(isHorizontal, offset, true) || Math.abs(offset) <= 0.1) {
              clearInterval(intervalRef.current);
            }
          }, 16);
        }
      }
    };
    const onTouchEnd = () => {
      touchedRef.current = false;
      cleanUpEvents();
    };
    const onTouchStart = (e) => {
      cleanUpEvents();
      if (e.touches.length === 1 && !touchedRef.current) {
        touchedRef.current = true;
        touchXRef.current = Math.ceil(e.touches[0].pageX);
        touchYRef.current = Math.ceil(e.touches[0].pageY);
        elementRef.current = e.target;
        elementRef.current.addEventListener("touchmove", onTouchMove, {
          passive: false,
        });
        elementRef.current.addEventListener("touchend", onTouchEnd, {
          passive: true,
        });
      }
    };
    cleanUpEvents = () => {
      if (elementRef.current) {
        elementRef.current.removeEventListener("touchmove", onTouchMove);
        elementRef.current.removeEventListener("touchend", onTouchEnd);
      }
    };
    useLayoutEffect(() => {
      if (inVirtual) {
        listRef.current.addEventListener("touchstart", onTouchStart, {
          passive: true,
        });
      }
      return () => {
        listRef.current?.removeEventListener("touchstart", onTouchStart);
        cleanUpEvents();
        clearInterval(intervalRef.current);
      };
    }, [inVirtual]);
  }

  function smoothScrollOffset(offset) {
    return Math.floor(offset ** 0.5);
  }
  /**
   * Check the element itself or any of its ancestors is draggable.
   * Use the IDL attribute instead of `[draggable]` selector so that
   * implicitly draggable elements (`a[href]`, `img`) are also covered.
   */
  function isDraggable(ele) {
    let current = ele;
    while (current) {
      if (current.draggable) {
        return true;
      }
      current = current.parentElement;
    }
    return false;
  }
  function useScrollDrag(inVirtual, componentRef, onScrollOffset) {
    viewOps.useEffect(() => {
      const ele = componentRef.current;
      if (inVirtual && ele) {
        let mouseDownLock = false;
        let rafId;
        let offset;
        const stopScroll = () => {
          raf.cancel(rafId);
        };
        const continueScroll = () => {
          stopScroll();
          rafId = raf(() => {
            onScrollOffset(offset);
            continueScroll();
          });
        };
        const clearDragState = () => {
          mouseDownLock = false;
          stopScroll();
        };
        const onMouseDown = (e) => {
          // Skip if element set draggable
          // Note the mousedown target is the deepest node in the event path (e.g. the
          // title span inside a Tree node), while `draggable` is set on the ancestor.
          if (isDraggable(e.target) || e.button !== 0) {
            return;
          }
          // Skip if nest List has handled this event
          const event = e;
          if (!event._virtualHandled) {
            event._virtualHandled = true;
            mouseDownLock = true;
          }
        };
        const onMouseMove = (e) => {
          if (mouseDownLock) {
            const mouseY = getPageXY(e, false);
            const { top, bottom } = ele.getBoundingClientRect();
            if (mouseY <= top) {
              const diff = top - mouseY;
              offset = -smoothScrollOffset(diff);
              continueScroll();
            } else if (mouseY >= bottom) {
              const diff = mouseY - bottom;
              offset = smoothScrollOffset(diff);
              continueScroll();
            } else {
              stopScroll();
            }
          }
        };
        ele.addEventListener("mousedown", onMouseDown);
        ele.ownerDocument.addEventListener("mouseup", clearDragState);
        ele.ownerDocument.addEventListener("mousemove", onMouseMove);
        ele.ownerDocument.addEventListener("dragend", clearDragState);
        return () => {
          ele.removeEventListener("mousedown", onMouseDown);
          ele.ownerDocument.removeEventListener("mouseup", clearDragState);
          ele.ownerDocument.removeEventListener("mousemove", onMouseMove);
          ele.ownerDocument.removeEventListener("dragend", clearDragState);
          stopScroll();
        };
      }
    }, [inVirtual]);
  }

  /**
   * The mouse-drag path in `useScrollDrag` runs on `mousemove`, which the browser
   * does not fire during a native HTML5 drag — and it deliberately skips
   * draggable targets so it never fights the native drag. So when a consumer
   * (e.g. a draggable Tree) drags a node toward the edge of a virtual list, the
   * container is `overflow: hidden`, the browser's native drag-to-edge autoscroll
   * is disabled, and nothing scrolls.
   *
   * Drive the edge scrolling from the native drag events instead. `dragover` only
   * fires while a drag is in progress, so no extra "is dragging" flag is needed:
   * the listeners can stay mounted and simply do nothing until a drag happens.
   */
  function useDragEdgeScroll(inVirtual, componentRef, height, itemHeight, onScrollOffset) {
    const onScrollOffsetRef = viewOps.useRef(onScrollOffset);
    onScrollOffsetRef.current = onScrollOffset;
    viewOps.useEffect(() => {
      const ele = componentRef.current;
      if (!inVirtual || !ele || !height) {
        return;
      }
      // `height / 4` caps each band so the top and bottom never overlap on short
      // containers (an idle zone always remains in the middle); `itemHeight * 1.2`
      // keeps a roughly one-row band otherwise.
      const edgeThreshold = Math.min(itemHeight * 1.2, height / 4);
      let rafId = null;
      let offset = 0;
      const stopScroll = () => {
        if (rafId !== null) {
          raf.cancel(rafId);
          rafId = null;
        }
        offset = 0;
      };
      const scrollFrame = () => {
        onScrollOffsetRef.current(offset);
        rafId = raf(scrollFrame);
      };
      const continueScroll = () => {
        // `0` happens when the pointer sits exactly on the band boundary; spinning
        // the loop for a no-op would fire a scroll callback on every frame.
        if (offset === 0) {
          stopScroll();
          return;
        }
        if (rafId === null) {
          rafId = raf(scrollFrame);
        }
      };
      const onDragOver = (e) => {
        // Skip if a nested virtual List already handled this event, the same way
        // `useScrollDrag` does on `mousedown`: a nested List's `dragover` bubbles
        // to both holders and only the innermost one should scroll.
        const event = e;
        if (event._virtualHandled) {
          // A nested list took this event over. Stop our own loop first: it may
          // already be running from an earlier `dragover` near our edge, and
          // `dragleave` will not fire while the pointer stays inside our element.
          stopScroll();
          return;
        }
        // `dragover` keeps firing while the drag lasts, so mark each event: the
        // innermost holder sees it first and the outer ones bail out above.
        event._virtualHandled = true;
        const { top, bottom } = ele.getBoundingClientRect();
        const { clientY } = e;
        if (clientY <= top + edgeThreshold) {
          offset = -smoothScrollOffset(top + edgeThreshold - clientY);
          continueScroll();
        } else if (clientY >= bottom - edgeThreshold) {
          offset = smoothScrollOffset(clientY - (bottom - edgeThreshold));
          continueScroll();
        } else {
          stopScroll();
        }
      };
      const onDragLeave = (e) => {
        const related = e.relatedTarget;
        if (!related || !ele.contains(related)) {
          stopScroll();
        }
      };
      const ownerDocument = ele.ownerDocument;
      // `dragover` / `dragleave` need the container rect, so listen on it.
      // `drop` / `dragend` are listened on the document in the CAPTURE phase: a
      // consumer's node may stop their propagation in the bubble phase (rc-tree's
      // `TreeNode` does), so capture is the only reliable place to see the drag
      // ending.
      ele.addEventListener("dragover", onDragOver);
      ele.addEventListener("dragleave", onDragLeave);
      ownerDocument.addEventListener("drop", stopScroll, true);
      ownerDocument.addEventListener("dragend", stopScroll, true);
      return () => {
        stopScroll();
        ele.removeEventListener("dragover", onDragOver);
        ele.removeEventListener("dragleave", onDragLeave);
        ownerDocument.removeEventListener("drop", stopScroll, true);
        ownerDocument.removeEventListener("dragend", stopScroll, true);
      };
    }, [inVirtual, height, itemHeight]);
  }

  function render() {
    cursor = 0;
    pending = [];
    const useVirtual = input.enabled(),
      inVirtual = input.inVirtual(),
      offsetTop = input.top(),
      maxScrollHeight = input.max(),
      offsetLeft = input.left(),
      scrollWidth = input.scrollWidth(),
      size = { width: holder.offsetWidth },
      isRTL = input.rtl(),
      height = input.height(),
      itemHeight = input.itemHeight();
    const keepInRange = (value) => sharedKeepInRange(value, input.max()),
      setOffsetTop = (next) => input.scroll(typeof next === "function" ? next(input.top()) : next),
      setOffsetLeft = (next) =>
        input.scrollHorizontal(typeof next === "function" ? next(input.left()) : next),
      triggerScroll = () => input.triggerScroll(),
      flushSync = (fn) => fn();
    // ================================ Scroll ================================
    function syncScrollTop(newTop) {
      setOffsetTop((origin) => {
        let value;
        if (typeof newTop === "function") {
          value = newTop(origin);
        } else {
          value = newTop;
        }
        const alignedTop = keepInRange(value);
        componentRef.current.scrollTop = alignedTop;
        return alignedTop;
      });
    }

    const keepInHorizontalRange = (nextOffsetLeft) => {
      let tmpOffsetLeft = nextOffsetLeft;
      const max = scrollWidth ? scrollWidth - size.width : 0;
      tmpOffsetLeft = Math.max(tmpOffsetLeft, 0);
      tmpOffsetLeft = Math.min(tmpOffsetLeft, max);
      return tmpOffsetLeft;
    };

    const isScrollAtTop = offsetTop <= 0;
    const isScrollAtBottom = offsetTop >= maxScrollHeight;
    const isScrollAtLeft = offsetLeft <= 0;
    const isScrollAtRight = offsetLeft >= scrollWidth;

    const originScroll = useOriginScroll(
      isScrollAtTop,
      isScrollAtBottom,
      isScrollAtLeft,
      isScrollAtRight,
    );

    const onWheelDelta = useEvent((offsetXY, fromHorizontal) => {
      if (fromHorizontal) {
        flushSync(() => {
          setOffsetLeft((left) => {
            const nextOffsetLeft = left + (isRTL ? -offsetXY : offsetXY);
            return keepInHorizontalRange(nextOffsetLeft);
          });
        });
        triggerScroll();
      } else {
        syncScrollTop((top) => {
          const newTop = top + offsetXY;
          return newTop;
        });
      }
    });

    const [onRawWheel, onFireFoxScroll] = useFrameWheel(
      useVirtual,
      isScrollAtTop,
      isScrollAtBottom,
      isScrollAtLeft,
      isScrollAtRight,
      !!scrollWidth,
      onWheelDelta,
    );

    // Mobile touch move
    useMobileTouchMove(useVirtual, componentRef, (isHorizontal, delta, smoothOffset, e) => {
      const event = e;
      if (originScroll(isHorizontal, delta, smoothOffset)) {
        return false;
      }
      // Fix nest List trigger TouchMove event
      if (!event?._virtualHandled) {
        if (event) {
          event._virtualHandled = true;
        }
        onRawWheel({
          preventDefault() {},
          deltaX: isHorizontal ? delta : 0,
          deltaY: isHorizontal ? 0 : delta,
        });
        return true;
      }
      return false;
    });
    useScrollDrag(inVirtual, componentRef, (offset) => syncScrollTop((top) => top + offset));
    useDragEdgeScroll(inVirtual, componentRef, height, itemHeight, (offset) =>
      syncScrollTop((top) => top + offset),
    );
    useLayoutEffect(() => {
      // Firefox only
      function onMozMousePixelScroll(e) {
        // scrolling at top/bottom limit
        const scrollingUpAtTop = isScrollAtTop && e.detail < 0;
        const scrollingDownAtBottom = isScrollAtBottom && e.detail > 0;
        if (useVirtual && !scrollingUpAtTop && !scrollingDownAtBottom) {
          e.preventDefault();
        }
      }
      const componentEle = componentRef.current;
      componentEle.addEventListener("wheel", onRawWheel, {
        passive: false,
      });
      componentEle.addEventListener("DOMMouseScroll", onFireFoxScroll, {
        passive: true,
      });
      componentEle.addEventListener("MozMousePixelScroll", onMozMousePixelScroll, {
        passive: false,
      });
      return () => {
        componentEle.removeEventListener("wheel", onRawWheel);
        componentEle.removeEventListener("DOMMouseScroll", onFireFoxScroll);
        componentEle.removeEventListener("MozMousePixelScroll", onMozMousePixelScroll);
      };
    }, [useVirtual, isScrollAtTop, isScrollAtBottom]);
    for (const run of pending) run();
  }
  function update() {
    if (disposed) return;
    if (updating) throw Error("table: reentrant virtual input update");
    updating = true;
    try {
      render();
    } finally {
      updating = false;
    }
  }
  try {
    update();
  } catch (error) {
    dispose();
    throw error;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const slot of slots) slot?.cleanup?.();
    for (const id of frames) clock.cancelRaf(id);
    for (const id of timeouts) clock.clearTimeout(id);
    for (const id of intervals) clock.clearInterval(id);
    frames.clear();
    timeouts.clear();
    intervals.clear();
  }
  return { update, dispose };
}
function useContainerWidth(prefixCls) {
  const getContainerWidth = (ele, width) => {
    const container = ele.querySelector(`.${prefixCls}-container`);
    let returnWidth = width;
    if (container) {
      const style = getComputedStyle(container);
      const borderLeft = Number.parseInt(style.borderLeftWidth, 10);
      const borderRight = Number.parseInt(style.borderRightWidth, 10);
      returnWidth = width - borderLeft - borderRight;
    }
    return returnWidth;
  };
  return getContainerWidth;
}
export function containerWidth(element, width, prefixCls = "ant-table") {
  return useContainerWidth(prefixCls)(element, width);
}
export function createScrollController(options) {
  if (!options || typeof options.header !== "function" || typeof options.body !== "function")
    throw Error("table: scroll controller requires real target getters");
  const timers = options.timers || {
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    },
    pending = new Set(),
    cleanups = [];
  let disposed = false;
  const setTimeout = (callback, delay) => {
      let id;
      id = timers.setTimeout(() => {
        pending.delete(id);
        if (!disposed) callback();
      }, delay);
      pending.add(id);
      return id;
    },
    clearTimeout = (id) => {
      pending.delete(id);
      timers.clearTimeout(id);
    },
    useRef = (value) => ({ current: value }),
    useEffect = (fn) => {
      const cleanup = fn();
      if (typeof cleanup === "function") cleanups.push(cleanup);
    };
  /** Lock frame, when frame pass reset the lock. */
  function useTimeoutLock(defaultState) {
    const frameRef = useRef(defaultState || null);
    const timeoutRef = useRef(null);
    function cleanUp() {
      clearTimeout(timeoutRef.current);
    }
    function setState(newState) {
      frameRef.current = newState;
      cleanUp();
      timeoutRef.current = setTimeout(() => {
        frameRef.current = null;
        timeoutRef.current = undefined;
      }, 100);
    }
    function getState() {
      return frameRef.current;
    }
    useEffect(() => cleanUp, []);
    return [setState, getState];
  }

  const [setScrollTarget, getScrollTarget] = useTimeoutLock(null),
    scrollRetryTimeoutMap = new WeakMap(),
    scrollHeaderRef = {
      get current() {
        return options.header();
      },
    },
    scrollBodyRef = {
      get current() {
        return options.body();
      },
    },
    scrollSummaryRef = {
      get current() {
        return options.summary?.();
      },
    },
    stickyRef = {
      get current() {
        return options.sticky?.();
      },
    },
    EMPTY_SCROLL_TARGET = {};
  let useInternalHooks = false,
    tailor = false,
    mergedScrollX;
  let scrollInfo = [0, 0],
    shadowStart = false,
    shadowEnd = false;
  const setScrollInfo = (fn) => {
      scrollInfo = fn(scrollInfo);
    },
    setShadowStart = (value) => {
      shadowStart = value;
    },
    setShadowEnd = (value) => {
      shadowEnd = value;
    };
  function forceScroll(scrollLeft, target) {
    if (!target) {
      return;
    }
    if (typeof target === "function") {
      target(scrollLeft);
      return;
    }
    const scrollRetryTimeout = scrollRetryTimeoutMap.get(target);
    if (scrollRetryTimeout) {
      clearTimeout(scrollRetryTimeout);
    }
    if (target.scrollLeft !== scrollLeft) {
      target.scrollLeft = scrollLeft;
      // Delay to force scroll position if not sync
      // ref: https://github.com/ant-design/ant-design/issues/37179
      const retryTimeout = setTimeout(() => {
        if (target.scrollLeft !== scrollLeft) {
          target.scrollLeft = scrollLeft;
        }
      }, 0);
      scrollRetryTimeoutMap.set(target, retryTimeout);
    }
  }

  const nativeSourceScroll = ({ currentTarget, scrollLeft }) => {
    const mergedScrollLeft = typeof scrollLeft === "number" ? scrollLeft : currentTarget.scrollLeft;
    const compareTarget = currentTarget || EMPTY_SCROLL_TARGET;
    if (!getScrollTarget() || getScrollTarget() === compareTarget) {
      setScrollTarget(compareTarget);
      forceScroll(mergedScrollLeft, scrollHeaderRef.current);
      forceScroll(mergedScrollLeft, scrollBodyRef.current);
      forceScroll(mergedScrollLeft, scrollSummaryRef.current);
      forceScroll(mergedScrollLeft, stickyRef.current?.setScrollLeft);
    }
    const measureTarget = currentTarget || scrollHeaderRef.current;
    if (measureTarget) {
      const scrollWidth =
        // Should use mergedScrollX in virtual table(useInternalHooks && tailor === true)
        useInternalHooks && tailor && typeof mergedScrollX === "number"
          ? mergedScrollX
          : measureTarget.scrollWidth;
      const clientWidth = measureTarget.clientWidth;
      const absScrollStart = Math.abs(mergedScrollLeft);
      setScrollInfo((ori) => {
        const nextScrollInfo = [absScrollStart, scrollWidth - clientWidth];
        return isEqual(ori, nextScrollInfo) ? ori : nextScrollInfo;
      });
      // There is no space to scroll
      if (scrollWidth === clientWidth) {
        setShadowStart(false);
        setShadowEnd(false);
        return;
      }
      setShadowStart(absScrollStart > 0);
      setShadowEnd(absScrollStart < scrollWidth - clientWidth - 1);
    }
  };
  const sourceScroll = (event) => {
    const value = options.virtualScrollX?.();
    useInternalHooks = tailor = typeof value === "number";
    mergedScrollX = value;
    return nativeSourceScroll(event);
  };
  return {
    scroll(event) {
      if (disposed) throw Error("table: disposed scroll controller");
      sourceScroll(event);
      return { scrollInfo: [...scrollInfo], shadowStart, shadowEnd };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const cleanup of cleanups) cleanup();
      for (const id of pending) timers.clearTimeout(id);
      pending.clear();
    },
  };
}

export function createStickyScrollController(options) {
  if (
    !options ||
    ["body", "container", "scrollbarSize", "onScroll", "onChange"].some(
      (key) => typeof options[key] !== "function",
    )
  )
    throw Error("table: sticky controller requires platform capabilities");
  const initialBody = options.body();
  if (!initialBody?.ownerDocument?.defaultView)
    throw Error("table: sticky controller requires a real scroll body");
  const document = initialBody.ownerDocument,
    window = document.defaultView,
    HTMLElement = window.HTMLElement,
    SVGElement = window.SVGElement;
  const slots = [],
    effects = new Set(),
    ref = { current: undefined },
    prefixCls = options.prefix || "ant-table",
    TableContext = { prefixCls },
    useContext = (value, key) => value[key];
  let cursor = 0,
    disposed = false,
    scheduled = false,
    initialized = false,
    rendered = null,
    published;
  const sameDeps = (a, b) =>
    a !== undefined &&
    b !== undefined &&
    a.length === b.length &&
    a.every((value, index) => Object.is(value, b[index]));
  const schedule = () => {
    if (disposed || scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      if (!disposed) render();
    });
  };
  const useRef = (initial) => {
    const index = cursor++;
    if (!slots[index]) slots[index] = { ref: { current: initial } };
    return slots[index].ref;
  };
  const useState = (initial) => {
    const index = cursor++;
    if (!slots[index])
      slots[index] = { value: typeof initial === "function" ? initial() : initial };
    const slot = slots[index];
    return [
      slot.value,
      (next) => {
        if (disposed) return;
        const value = typeof next === "function" ? next(slot.value) : next;
        if (!Object.is(value, slot.value)) {
          slot.value = value;
          schedule();
        }
      },
    ];
  };
  const useEffect = (callback, deps) => {
    const index = cursor++;
    if (!slots[index]) slots[index] = {};
    const slot = slots[index];
    if (!sameDeps(slot.deps, deps)) {
      slot.next = { callback, deps };
      effects.add(slot);
    }
  };
  const viewOps = {
    createElement(type, props, ...children) {
      return {
        type,
        props: { ...props, children: children.length === 1 ? children[0] : children },
      };
    },
    useRef,
    useState,
    useEffect,
    useImperativeHandle(target, create) {
      target.current = create();
    },
  };
  const getScrollBarSize = () => options.scrollbarSize();
  function isDOM(node) {
    // https://developer.mozilla.org/en-US/docs/Web/API/Element
    // Since XULElement is also subclass of Element, we only need HTMLElement and SVGElement
    return node instanceof HTMLElement || node instanceof SVGElement;
  }

  /**
   * Retrieves a DOM node via a ref, and does not invoke `findDOMNode`.
   */
  function getDOM(node) {
    if (node && typeof node === "object" && isDOM(node.nativeElement)) {
      return node.nativeElement;
    }
    if (isDOM(node)) {
      return node;
    }
    return null;
  }

  // Copy from `rc-component/util/Dom/css.js`
  function getOffset(node) {
    const element = getDOM(node);
    const box = element.getBoundingClientRect();
    const docElem = document.documentElement;
    // < ie8 not support win.pageXOffset, use docElem.scrollLeft instead
    return {
      left:
        box.left +
        (window.pageXOffset || docElem.scrollLeft) -
        (docElem.clientLeft || document.body.clientLeft || 0),
      top:
        box.top +
        (window.pageYOffset || docElem.scrollTop) -
        (docElem.clientTop || document.body.clientTop || 0),
    };
  }

  const raf = (() => {
    let raf = (callback) => +setTimeout(callback, 16);
    let caf = (num) => clearTimeout(num);
    if (typeof window !== "undefined" && "requestAnimationFrame" in window) {
      raf = (callback) => window.requestAnimationFrame(callback);
      caf = (handle) => window.cancelAnimationFrame(handle);
    }
    let rafUUID = 0;
    const rafIds = new Map();
    function cleanup(id) {
      rafIds.delete(id);
    }
    const wrapperRaf = (callback, times = 1) => {
      rafUUID += 1;
      const id = rafUUID;
      function callRef(leftTimes) {
        if (leftTimes === 0) {
          // Clean up
          cleanup(id);
          // Trigger
          callback();
        } else {
          // Next raf
          const realId = raf(() => {
            callRef(leftTimes - 1);
          });
          // Bind real raf id
          rafIds.set(id, realId);
        }
      }
      callRef(times);
      return id;
    };
    wrapperRaf.cancel = (id) => {
      const realId = rafIds.get(id);
      cleanup(id);
      return caf(realId);
    };
    return wrapperRaf;
  })();
  /**
   * Execute code before next frame but async
   */
  function useLayoutState(defaultState) {
    const stateRef = useRef(defaultState);
    const [, forceUpdate] = useState({});
    const lastPromiseRef = useRef(null);
    const updateBatchRef = useRef([]);
    function setFrameState(updater) {
      updateBatchRef.current.push(updater);
      const promise = Promise.resolve();
      lastPromiseRef.current = promise;
      promise.then(() => {
        if (lastPromiseRef.current === promise) {
          const prevBatch = updateBatchRef.current;
          const prevState = stateRef.current;
          updateBatchRef.current = [];
          prevBatch.forEach((batchUpdater) => {
            stateRef.current = batchUpdater(stateRef.current);
          });
          lastPromiseRef.current = null;
          if (prevState !== stateRef.current) {
            forceUpdate({});
          }
        }
      });
    }
    useEffect(
      () => () => {
        lastPromiseRef.current = null;
      },
      [],
    );
    return [stateRef.current, setFrameState];
  }

  const MOUSEUP_EVENT = "mouseup";

  const MOUSEMOVE_EVENT = "mousemove";

  const SCROLL_EVENT = "scroll";

  const RESIZE_EVENT = "resize";

  const StickyScrollBar = (props, ref) => {
    const { scrollBodyRef, onScroll, offsetScroll, container, direction } = props;
    const prefixCls = useContext(TableContext, "prefixCls");
    const bodyScrollWidth = scrollBodyRef.current?.scrollWidth || 0;
    const bodyWidth = scrollBodyRef.current?.clientWidth || 0;
    const scrollBarWidth = bodyScrollWidth && bodyWidth * (bodyWidth / bodyScrollWidth);
    const scrollBarRef = viewOps.useRef(null);
    const [scrollState, setScrollState] = useLayoutState({
      scrollLeft: 0,
      isHiddenScrollBar: true,
    });
    const refState = viewOps.useRef({
      delta: 0,
      x: 0,
    });
    const [isActive, setActive] = viewOps.useState(false);
    const rafRef = viewOps.useRef(null);
    viewOps.useEffect(
      () => () => {
        raf.cancel(rafRef.current);
      },
      [],
    );
    const onMouseUp = () => {
      setActive(false);
    };
    const onMouseDown = (event) => {
      event.persist();
      refState.current.delta = event.pageX - scrollState.scrollLeft;
      refState.current.x = 0;
      setActive(true);
      event.preventDefault();
    };
    const onMouseMove = (event) => {
      // https://developer.mozilla.org/en-US/docs/Web/API/MouseEvent/buttons
      const buttons = (event || window.event)?.buttons;
      if (!isActive || buttons === 0) {
        // If out body mouse up, we can set isActive false when mouse move
        if (isActive) {
          setActive(false);
        }
        return;
      }
      let left = refState.current.x + event.pageX - refState.current.x - refState.current.delta;
      const isRTL = direction === "rtl";
      // Limit scroll range
      left = Math.max(
        isRTL ? scrollBarWidth - bodyWidth : 0,
        Math.min(isRTL ? 0 : bodyWidth - scrollBarWidth, left),
      );
      // Calculate the scroll position and update
      const shouldScroll = !isRTL || Math.abs(left) + Math.abs(scrollBarWidth) < bodyWidth;
      if (shouldScroll) {
        onScroll({
          scrollLeft: (left / bodyWidth) * (bodyScrollWidth + 2),
        });
        refState.current.x = event.pageX;
      }
    };
    const checkScrollBarVisible = () => {
      raf.cancel(rafRef.current);
      rafRef.current = raf(() => {
        if (!scrollBodyRef.current) {
          return;
        }
        const tableOffsetTop = getOffset(scrollBodyRef.current).top;
        const tableBottomOffset = tableOffsetTop + scrollBodyRef.current.offsetHeight;
        const currentClientOffset =
          container === window
            ? document.documentElement.scrollTop + window.innerHeight
            : getOffset(container).top + container.clientHeight;
        if (
          tableBottomOffset - getScrollBarSize() <= currentClientOffset ||
          tableOffsetTop >= currentClientOffset - offsetScroll
        ) {
          setScrollState((state) => ({
            ...state,
            isHiddenScrollBar: true,
          }));
        } else {
          setScrollState((state) => ({
            ...state,
            isHiddenScrollBar: false,
          }));
        }
      });
    };
    const setScrollLeft = (left) => {
      setScrollState((state) => {
        return {
          ...state,
          scrollLeft: (left / bodyScrollWidth) * bodyWidth || 0,
        };
      });
    };
    viewOps.useImperativeHandle(ref, () => ({
      setScrollLeft,
      checkScrollBarVisible,
    }));
    viewOps.useEffect(() => {
      document.body.addEventListener(MOUSEUP_EVENT, onMouseUp, false);
      document.body.addEventListener(MOUSEMOVE_EVENT, onMouseMove, false);
      checkScrollBarVisible();
      return () => {
        document.body.removeEventListener(MOUSEUP_EVENT, onMouseUp);
        document.body.removeEventListener(MOUSEMOVE_EVENT, onMouseMove);
      };
    }, [scrollBarWidth, isActive]);
    // Loop for scroll event check
    viewOps.useEffect(() => {
      if (scrollBodyRef.current) {
        const scrollParents = [];
        let parent = getDOM(scrollBodyRef.current);
        while (parent) {
          scrollParents.push(parent);
          parent = parent.parentElement;
        }
        scrollParents.forEach((p) => {
          p.addEventListener(SCROLL_EVENT, checkScrollBarVisible, false);
        });
        window.addEventListener(RESIZE_EVENT, checkScrollBarVisible, false);
        window.addEventListener(SCROLL_EVENT, checkScrollBarVisible, false);
        container.addEventListener(SCROLL_EVENT, checkScrollBarVisible, false);
        return () => {
          scrollParents.forEach((p) => {
            p.removeEventListener(SCROLL_EVENT, checkScrollBarVisible);
          });
          window.removeEventListener(RESIZE_EVENT, checkScrollBarVisible);
          window.removeEventListener(SCROLL_EVENT, checkScrollBarVisible);
          container.removeEventListener(SCROLL_EVENT, checkScrollBarVisible);
        };
      }
    }, [container]);
    viewOps.useEffect(() => {
      if (!scrollState.isHiddenScrollBar) {
        setScrollState((state) => {
          const bodyNode = scrollBodyRef.current;
          if (!bodyNode) {
            return state;
          }
          return {
            ...state,
            scrollLeft: (bodyNode.scrollLeft / bodyNode.scrollWidth) * bodyNode.clientWidth,
          };
        });
      }
    }, [scrollState.isHiddenScrollBar]);
    if (bodyScrollWidth <= bodyWidth || !scrollBarWidth || scrollState.isHiddenScrollBar) {
      return null;
    }
    return viewOps.createElement(
      "div",
      {
        style: {
          height: getScrollBarSize(),
          width: bodyWidth,
          bottom: offsetScroll,
        },
        className: `${prefixCls}-sticky-scroll`,
      },
      viewOps.createElement("div", {
        onMouseDown: onMouseDown,
        ref: scrollBarRef,
        className: joinClasses(`${prefixCls}-sticky-scroll-bar`, {
          [`${prefixCls}-sticky-scroll-bar-active`]: isActive,
        }),
        style: {
          width: `${scrollBarWidth}px`,
          transform: `translate3d(${scrollState.scrollLeft}px, 0, 0)`,
        },
      }),
    );
  };

  function snapshot() {
    if (rendered === null) return null;
    if (rendered.type !== "div" || rendered.props.children.type !== "div")
      throw Error("table: invalid original sticky scrollbar projection");
    const thumb = rendered.props.children;
    return {
      className: rendered.props.className,
      style: { ...rendered.props.style },
      thumb: { className: thumb.props.className, style: { ...thumb.props.style } },
    };
  }
  function render() {
    if (disposed) return;
    cursor = 0;
    const offsetScroll = stickyInfo(
      options.offsetScroll === undefined ? true : { offsetScroll: options.offsetScroll },
      prefixCls,
    ).offsetScroll;
    rendered = StickyScrollBar(
      {
        scrollBodyRef: {
          get current() {
            return options.body();
          },
        },
        onScroll: options.onScroll,
        offsetScroll,
        container: options.container(),
        direction: options.direction || "ltr",
      },
      ref,
    );
    for (const slot of effects) {
      slot.cleanup?.();
      const next = slot.next;
      slot.deps = next.deps;
      slot.next = undefined;
      slot.cleanup = next.callback();
    }
    effects.clear();
    const plan = snapshot(),
      signature = JSON.stringify(plan);
    if (signature !== published) {
      published = signature;
      if (initialized) options.onChange(plan);
    }
  }
  render();
  initialized = true;
  return {
    sync() {
      if (disposed) throw Error("table: disposed sticky controller");
      render();
    },
    snapshot,
    mouseDown(event) {
      if (disposed || rendered === null) throw Error("table: sticky scrollbar is not visible");
      rendered.props.children.props.onMouseDown({
        pageX: event.pageX,
        preventDefault: () => event.preventDefault(),
        persist: () => {},
      });
    },
    setScrollLeft(left) {
      if (disposed) throw Error("table: disposed sticky controller");
      ref.current.setScrollLeft(left);
    },
    checkScrollBarVisible() {
      if (disposed) throw Error("table: disposed sticky controller");
      ref.current.checkScrollBarVisible();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const slot of slots) slot.cleanup?.();
      effects.clear();
      ref.current = undefined;
    },
  };
}

export function renderContext(plan) {
  const context = { expandedKeys: [...plan.expansion.keys] };
  if (plan.selection && Object.hasOwn(plan.selection, "rawKeys"))
    context.selectedKeys = plan.selection.rawKeys === null ? null : [...plan.selection.rawKeys];
  if (plan.pagination.enabled)
    context.pagination = { current: plan.pagination.current, pageSize: plan.pagination.pageSize };
  return context;
}
export function resolvedSpec(spec, context) {
  validateSpec(spec);
  if (
    !plain(context) ||
    Object.keys(context).some(
      (key) => !["pagination", "expandedKeys", "selectedKeys"].includes(key),
    ) ||
    !Object.hasOwn(context, "expandedKeys") ||
    !Array.isArray(context.expandedKeys) ||
    context.expandedKeys.some((key) => !validKey(key)) ||
    new Set(context.expandedKeys).size !== context.expandedKeys.length
  )
    throw Error("table: invalid render context");
  const hasSelection =
    typeof spec.rowSelection?.renderCell === "function" ||
    typeof spec.rowSelection?.columnTitle === "function";
  if (
    Object.hasOwn(context, "selectedKeys") !== hasSelection ||
    (hasSelection &&
      context.selectedKeys !== null &&
      (!Array.isArray(context.selectedKeys) ||
        context.selectedKeys.some((key) => !validKey(key)) ||
        new Set(context.selectedKeys).size !== context.selectedKeys.length))
  )
    throw Error("table: invalid render selection context");
  const hasPagination = Object.hasOwn(context, "pagination");
  if (hasPagination !== (spec.pagination !== false))
    throw Error("table: render context pagination differs from declaration");
  const result = {
    ...spec,
    expandable: { ...spec.expandable, expandedRowKeys: [...context.expandedKeys] },
  };
  if (hasSelection)
    result.rowSelection = {
      ...spec.rowSelection,
      selectedRowKeys: context.selectedKeys === null ? null : [...context.selectedKeys],
    };
  if (hasPagination) {
    const pagination = context.pagination;
    if (
      !plain(pagination) ||
      Object.keys(pagination).length !== 2 ||
      !Object.hasOwn(pagination, "current") ||
      !Object.hasOwn(pagination, "pageSize") ||
      Object.values(pagination).some((value) => !Number.isSafeInteger(value) || value < 1)
    )
      throw Error("table: invalid render context pagination");
    result.pagination = {
      ...spec.pagination,
      current: pagination.current,
      pageSize: pagination.pageSize,
    };
  }
  return result;
}
