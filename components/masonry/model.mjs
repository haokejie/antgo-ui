export const isNumber = (val) => {
  return typeof val === "number" && !Number.isNaN(val);
};
export const isPlainObject = (val) => {
  return val !== null && typeof val === "object";
};
export const responsiveArray = ["xxxl", "xxl", "xl", "lg", "md", "sm", "xs"];
export function nativeGutter(gutter, screens) {
  const results = [undefined, undefined];
  const normalizedGutter = Array.isArray(gutter) ? gutter : [gutter, undefined];
  // By default use as `xs`
  const mergedScreens = screens || {
    xs: true,
    sm: true,
    md: true,
    lg: true,
    xl: true,
    xxl: true,
    xxxl: true,
  };
  normalizedGutter.forEach((g, index) => {
    if (isPlainObject(g)) {
      for (let i = 0; i < responsiveArray.length; i++) {
        const breakpoint = responsiveArray[i];
        if (mergedScreens[breakpoint] && g[breakpoint] !== undefined) {
          results[index] = g[breakpoint];
          break;
        }
      }
    } else {
      results[index] = g;
    }
  });
  return results;
}
export function nativeColumns(columns, screens) {
  if (!columns) {
    return 3;
  }
  if (isNumber(columns)) {
    return columns;
  }
  // Find first matching responsive breakpoint
  const matchingBreakpoint = responsiveArray.find(
    (breakpoint) => screens[breakpoint] && columns[breakpoint] !== undefined,
  );
  if (matchingBreakpoint) {
    return columns[matchingBreakpoint];
  }
  return columns.xs ?? 1;
}
export function nativePositions(itemHeights, columnCount, verticalGutter) {
  const columnHeights = new Array(columnCount).fill(0);
  const itemPositions = new Map();
  for (let i = 0; i < itemHeights.length; i += 1) {
    const [itemKey, itemHeight, itemColumn] = itemHeights[i];
    let targetColumnIndex =
      itemColumn ?? columnHeights.indexOf(Math.min.apply(Math, Array.from(columnHeights)));
    targetColumnIndex = Math.min(targetColumnIndex, columnCount - 1);
    const top = columnHeights[targetColumnIndex];
    itemPositions.set(itemKey, {
      column: targetColumnIndex,
      top,
    });
    columnHeights[targetColumnIndex] += itemHeight + verticalGutter;
  }
  return [
    itemPositions,
    Math.max(0, Math.max.apply(Math, Array.from(columnHeights)) - verticalGutter),
  ];
}
export const genCssVar = (antCls, component) => {
  const cssPrefix = `--${antCls.replace(/\./g, "")}-${component}-`;
  const varName = (name) => {
    return `${cssPrefix}${name}`;
  };
  const varRef = (name, fallback) => {
    return fallback ? `var(${cssPrefix}${name}, ${fallback})` : `var(${cssPrefix}${name})`;
  };
  return [varName, varRef];
};
export function nativeItemStyle(rootPrefix, horizontalGutter, columnCount, columnIndex, position) {
  const [varName, varRef] = genCssVar(rootPrefix, "masonry");
  const itemStyle = {
    [varName("item-width")]: `calc((100% + ${horizontalGutter}px) / ${columnCount})`,
    insetInlineStart: `calc(${varRef("item-width")} * ${columnIndex})`,
    width: `calc(${varRef("item-width")} - ${horizontalGutter}px)`,
    top: position.top,
    position: "absolute",
  };
  return itemStyle;
}
export const STATUS_ADD = "add";
export const STATUS_KEEP = "keep";
export const STATUS_REMOVE = "remove";
export const STATUS_REMOVED = "removed";
export function wrapKeyToObject(key) {
  let keyObj;
  if (key && typeof key === "object" && "key" in key) {
    keyObj = key;
  } else {
    keyObj = {
      key: key,
    };
  }
  return {
    ...keyObj,
    key: String(keyObj.key),
  };
}
export function parseKeys(keys = []) {
  return keys.map(wrapKeyToObject);
}
export function diffKeys(prevKeys = [], currentKeys = []) {
  let list = [];
  let currentIndex = 0;
  const currentLen = currentKeys.length;
  const prevKeyObjects = parseKeys(prevKeys);
  const currentKeyObjects = parseKeys(currentKeys);
  // Check prev keys to insert or keep
  prevKeyObjects.forEach((keyObj) => {
    let hit = false;
    for (let i = currentIndex; i < currentLen; i += 1) {
      const currentKeyObj = currentKeyObjects[i];
      if (currentKeyObj.key === keyObj.key) {
        // New added keys should add before current key
        if (currentIndex < i) {
          list = list.concat(
            currentKeyObjects.slice(currentIndex, i).map((obj) => ({
              ...obj,
              status: STATUS_ADD,
            })),
          );
          currentIndex = i;
        }
        list.push({
          ...currentKeyObj,
          status: STATUS_KEEP,
        });
        currentIndex += 1;
        hit = true;
        break;
      }
    }
    // If not hit, it means key is removed
    if (!hit) {
      list.push({
        ...keyObj,
        status: STATUS_REMOVE,
      });
    }
  });
  // Add rest to the list
  if (currentIndex < currentLen) {
    list = list.concat(
      currentKeyObjects.slice(currentIndex).map((obj) => ({
        ...obj,
        status: STATUS_ADD,
      })),
    );
  }
  /**
   * Merge same key when it remove and add again:
   *    [1 - add, 2 - keep, 1 - remove] -> [1 - keep, 2 - keep]
   */
  const keys = {};
  list.forEach(({ key }) => {
    keys[key] = (keys[key] || 0) + 1;
  });
  const duplicatedKeys = Object.keys(keys).filter((key) => keys[key] > 1);
  duplicatedKeys.forEach((matchKey) => {
    // Remove `STATUS_REMOVE` node.
    list = list.filter(({ key, status }) => key !== matchKey || status !== STATUS_REMOVE);
    // Update `STATUS_ADD` to `STATUS_KEEP`
    list.forEach((node) => {
      if (node.key === matchKey) {
        node.status = STATUS_KEEP;
      }
    });
  });
  return list;
}
