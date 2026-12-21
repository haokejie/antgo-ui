/** Format the value in the range of [min, max] */
/** Format value align with step */
/** Format value align with step & marks */
/**
 * Get the effective moving range for a handle.
 * Disabled handles are treated as fixed anchors, and `pushable` is applied as the gap
 * that enabled handles must keep away from those anchors.
 */
export const getDisabledBoundaryValues = (
  values,
  valueIndex,
  min,
  max,
  pushable,
  isHandleDisabled,
) => {
  const pushGap = typeof pushable === "number" ? pushable : 0;
  let minBound = min;
  let maxBound = max;
  for (let i = valueIndex - 1; i >= 0; i -= 1) {
    if (isHandleDisabled(i)) {
      minBound = values[i] + pushGap;
      break;
    }
  }
  for (let i = valueIndex + 1; i < values.length; i += 1) {
    if (isHandleDisabled(i)) {
      maxBound = values[i] - pushGap;
      break;
    }
  }
  return [minBound, maxBound];
};
/**
 * Find the nearest enabled handle that can accept the target value.
 * A handle is only considered when the target value falls inside its disabled-anchor
 * boundaries, so clicking outside an enabled segment becomes a no-op.
 */
export const getClosestEnabledHandleIndex = (
  values,
  targetValue,
  min,
  max,
  pushable,
  isHandleDisabled,
) => {
  let closestIndex = -1;
  let closestDist = max - min;
  values.forEach((value, index) => {
    if (isHandleDisabled(index)) {
      return;
    }
    const [minBound, maxBound] = getDisabledBoundaryValues(
      values,
      index,
      min,
      max,
      pushable,
      isHandleDisabled,
    );
    if (minBound <= targetValue && targetValue <= maxBound) {
      const dist = Math.abs(targetValue - value);
      if (dist <= closestDist) {
        closestDist = dist;
        closestIndex = index;
      }
    }
  });
  return closestIndex;
};
export function makeOffset(min, max, step, markList, allowCross, pushable, isHandleDisabled) {
  const formatRangeValue = (val) => Math.max(min, Math.min(max, val));
  const formatStepValue = (val) => {
    if (step !== null) {
      const stepValue = min + Math.round((formatRangeValue(val) - min) / step) * step;
      // Cut number in case to be like 0.30000000000000004
      const getDecimal = (num) => (String(num).split(".")[1] || "").length;
      const maxDecimal = Math.max(getDecimal(step), getDecimal(max), getDecimal(min));
      const fixedValue = Number(stepValue.toFixed(maxDecimal));
      return min <= fixedValue && fixedValue <= max ? fixedValue : null;
    }
    return null;
  };
  const formatValue = (val) => {
    const formatNextValue = formatRangeValue(val);
    // List align values
    const alignValues = markList.map((mark) => mark.value);
    if (step !== null) {
      alignValues.push(formatStepValue(val));
    }
    // min & max
    alignValues.push(min, max);
    // Align with marks
    let closeValue = alignValues[0];
    let closeDist = max - min;
    alignValues.forEach((alignValue) => {
      const dist = Math.abs(formatNextValue - alignValue);
      if (dist <= closeDist) {
        closeValue = alignValue;
        closeDist = dist;
      }
    });
    return closeValue;
  };
  // ========================== Offset ==========================
  // Single Value
  const offsetValue = (values, offset, valueIndex, mode = "unit") => {
    if (typeof offset === "number") {
      let nextValue;
      const originValue = values[valueIndex];
      // Only used for `dist` mode
      const targetDistValue = originValue + offset;
      // Compare next step value & mark value which is best match
      let potentialValues = [];
      markList.forEach((mark) => {
        potentialValues.push(mark.value);
      });
      // Min & Max
      potentialValues.push(min, max);
      // In case origin value is align with mark but not with step
      potentialValues.push(formatStepValue(originValue));
      // Put offset step value also
      const sign = offset > 0 ? 1 : -1;
      if (mode === "unit") {
        potentialValues.push(formatStepValue(originValue + sign * step));
      } else {
        potentialValues.push(formatStepValue(targetDistValue));
      }
      // Find close one
      potentialValues = potentialValues
        .filter((val) => val !== null)
        // Remove reverse value
        .filter((val) => (offset < 0 ? val <= originValue : val >= originValue));
      if (mode === "unit") {
        // `unit` mode can not contain itself
        potentialValues = potentialValues.filter((val) => val !== originValue);
      }
      const compareValue = mode === "unit" ? originValue : targetDistValue;
      nextValue = potentialValues[0];
      let valueDist = Math.abs(nextValue - compareValue);
      potentialValues.forEach((potentialValue) => {
        const dist = Math.abs(potentialValue - compareValue);
        if (dist < valueDist) {
          nextValue = potentialValue;
          valueDist = dist;
        }
      });
      // Out of range will back to range
      if (nextValue === undefined) {
        return offset < 0 ? min : max;
      }
      // `dist` mode
      if (mode === "dist") {
        return nextValue;
      }
      // `unit` mode may need another round
      if (Math.abs(offset) > 1) {
        const cloneValues = [...values];
        cloneValues[valueIndex] = nextValue;
        return offsetValue(cloneValues, offset - sign, valueIndex, mode);
      }
      return nextValue;
    } else if (offset === "min") {
      return min;
    } else if (offset === "max") {
      return max;
    }
    // Unreachable since `offset` is typed as number | 'min' | 'max'.
    return max;
  };
  /** Same as `offsetValue` but return `changed` mark to tell value changed */
  const offsetChangedValue = (values, offset, valueIndex, mode = "unit") => {
    const originValue = values[valueIndex];
    const nextValue = offsetValue(values, offset, valueIndex, mode);
    return {
      value: nextValue,
      changed: nextValue !== originValue,
    };
  };
  const needPush = (startValue, endValue) => {
    const dist = endValue - startValue;
    // Aligned decimal values can subtract to just below the configured gap.
    const tolerance =
      Number.EPSILON *
      Math.max(Math.abs(startValue), Math.abs(endValue), Math.abs(Number(pushable)));
    return (
      (pushable === null && dist === 0) ||
      (typeof pushable === "number" && dist < pushable - tolerance)
    );
  };
  // Values
  const offsetValues = (values, offset, valueIndex, mode = "unit") => {
    const nextValues = values.map(formatValue);
    const originValue = nextValues[valueIndex];
    const [minBound, maxBound] = getDisabledBoundaryValues(
      nextValues,
      valueIndex,
      min,
      max,
      pushable,
      isHandleDisabled,
    );
    const nextValue = offsetValue(nextValues, offset, valueIndex, mode);
    nextValues[valueIndex] = nextValue;
    if (minBound <= maxBound) {
      nextValues[valueIndex] = Math.max(minBound, Math.min(maxBound, nextValues[valueIndex]));
    } else {
      nextValues[valueIndex] = originValue;
    }
    if (allowCross === false) {
      // >>>>> Allow Cross
      const pushNum = pushable || 0;
      // ============ AllowCross ===============
      if (valueIndex > 0 && nextValues[valueIndex - 1] !== originValue) {
        nextValues[valueIndex] = Math.max(
          nextValues[valueIndex],
          nextValues[valueIndex - 1] + pushNum,
        );
      }
      if (valueIndex < nextValues.length - 1 && nextValues[valueIndex + 1] !== originValue) {
        nextValues[valueIndex] = Math.min(
          nextValues[valueIndex],
          nextValues[valueIndex + 1] - pushNum,
        );
      }
    } else if (typeof pushable === "number" || pushable === null) {
      // >>>>> Pushable
      // =============== Push ==================
      // >>>>>> Basic push
      // End values
      for (let i = valueIndex + 1; i < nextValues.length; i += 1) {
        if (isHandleDisabled(i)) {
          break;
        }
        let changed = true;
        while (needPush(nextValues[i - 1], nextValues[i]) && changed) {
          ({ value: nextValues[i], changed } = offsetChangedValue(nextValues, 1, i));
        }
        const [, itemMaxBound] = getDisabledBoundaryValues(
          nextValues,
          i,
          min,
          max,
          pushable,
          isHandleDisabled,
        );
        nextValues[i] = Math.min(nextValues[i], itemMaxBound);
      }
      // Start values
      for (let i = valueIndex; i > 0; i -= 1) {
        if (isHandleDisabled(i - 1)) {
          break;
        }
        let changed = true;
        while (needPush(nextValues[i - 1], nextValues[i]) && changed) {
          ({ value: nextValues[i - 1], changed } = offsetChangedValue(nextValues, -1, i - 1));
        }
        const [itemMinBound] = getDisabledBoundaryValues(
          nextValues,
          i - 1,
          min,
          max,
          pushable,
          isHandleDisabled,
        );
        nextValues[i - 1] = Math.max(nextValues[i - 1], itemMinBound);
      }
      // >>>>> Revert back to safe push range
      // End to Start
      for (let i = nextValues.length - 1; i > 0; i -= 1) {
        if (isHandleDisabled(i) || isHandleDisabled(i - 1)) {
          continue;
        }
        let changed = true;
        while (needPush(nextValues[i - 1], nextValues[i]) && changed) {
          ({ value: nextValues[i - 1], changed } = offsetChangedValue(nextValues, -1, i - 1));
        }
        const [itemMinBound] = getDisabledBoundaryValues(
          nextValues,
          i - 1,
          min,
          max,
          pushable,
          isHandleDisabled,
        );
        nextValues[i - 1] = Math.max(nextValues[i - 1], itemMinBound);
      }
      // Start to End
      for (let i = 0; i < nextValues.length - 1; i += 1) {
        if (isHandleDisabled(i) || isHandleDisabled(i + 1)) {
          continue;
        }
        let changed = true;
        while (needPush(nextValues[i], nextValues[i + 1]) && changed) {
          ({ value: nextValues[i + 1], changed } = offsetChangedValue(nextValues, 1, i + 1));
        }
        const [, itemMaxBound] = getDisabledBoundaryValues(
          nextValues,
          i + 1,
          min,
          max,
          pushable,
          isHandleDisabled,
        );
        nextValues[i + 1] = Math.min(nextValues[i + 1], itemMaxBound);
      }
    }
    return {
      value: nextValues[valueIndex],
      values: nextValues,
    };
  };
  return [formatValue, offsetValues];
}
export function makeRange(range) {
  return (() => {
    if (range === true || !range) {
      return [!!range, false, false, 0];
    }
    const { editable, draggableTrack, minCount, maxCount } = range;
    return [true, !!editable, !editable && !!draggableTrack, minCount || 0, maxCount];
  })();
}
export function makeDisabled(rawDisabled) {
  const isHandleDisabled = (index) => {
    if (typeof rawDisabled === "boolean") {
      return rawDisabled;
    }
    return rawDisabled[index] ?? false;
  };
  const getDisabledState = (rawValues) => {
    if (typeof rawDisabled === "boolean") {
      return [rawDisabled, rawDisabled && rawValues.length > 0];
    }
    return [
      rawValues.length > 0 && rawValues.every((_, index) => isHandleDisabled(index)),
      rawValues.some((_, index) => isHandleDisabled(index)),
    ];
  };
  return (() => [isHandleDisabled, getDisabledState])();
}
export function normalizeValues(mergedValue, rangeEnabled, mergedMin, count, formatValue) {
  const valueList =
    mergedValue === null || mergedValue === undefined
      ? []
      : Array.isArray(mergedValue)
        ? mergedValue
        : [mergedValue];
  const [val0 = mergedMin] = valueList;
  let returnValues = mergedValue === null ? [] : [val0];
  // Format as range
  if (rangeEnabled) {
    returnValues = [...valueList];
    // When count provided or value is `undefined`, we fill values
    if (count || mergedValue === undefined) {
      const pointCount = count !== undefined && count >= 0 ? count + 1 : 2;
      returnValues = returnValues.slice(0, pointCount);
      // Fill with count
      while (returnValues.length < pointCount) {
        returnValues.push(returnValues[returnValues.length - 1] ?? mergedMin);
      }
    }
    returnValues.sort((a, b) => a - b);
  }
  // Align in range
  returnValues.forEach((val, index) => {
    returnValues[index] = formatValue(val);
  });
  return returnValues;
}
export function trackValues(values, range, startPoint, min) {
  if (!range) {
    // null value do not have track
    if (values.length === 0) {
      return [];
    }
    const startValue = startPoint ?? min;
    const endValue = values[0];
    return [
      {
        start: Math.min(startValue, endValue),
        end: Math.max(startValue, endValue),
      },
    ];
  }
  // Multiple
  const list = [];
  for (let i = 0; i < values.length - 1; i += 1) {
    list.push({
      start: values[i],
      end: values[i + 1],
    });
  }
  return list;
}
export function dotValues(marks, dots, min, max, step) {
  const dotSet = new Set();
  // Add marks
  marks.forEach((mark) => {
    dotSet.add(mark.value);
  });
  // Fill dots
  if (dots && step !== null) {
    let current = min;
    while (current <= max) {
      dotSet.add(current);
      current += step;
    }
  }
  return Array.from(dotSet);
}
export function getOffset(value, min, max) {
  return (value - min) / (max - min);
}
export function getDirectionStyle(direction, value, min, max) {
  const offset = getOffset(value, min, max);
  const positionStyle = {};
  switch (direction) {
    case "rtl":
      positionStyle.right = `${offset * 100}%`;
      positionStyle.transform = "translateX(50%)";
      break;
    case "btt":
      positionStyle.bottom = `${offset * 100}%`;
      positionStyle.transform = "translateY(50%)";
      break;
    case "ttb":
      positionStyle.top = `${offset * 100}%`;
      positionStyle.transform = "translateY(-50%)";
      break;
    default:
      positionStyle.left = `${offset * 100}%`;
      positionStyle.transform = "translateX(-50%)";
      break;
  }
  return positionStyle;
}
/** Return index value if is list or return value directly */
export function getIndex(value, index) {
  return Array.isArray(value) ? value[index] : value;
}
export function trackPosition(direction, start, end, min, max) {
  const offsetStart = getOffset(start, min, max);
  const offsetEnd = getOffset(end, min, max);
  const positionStyle = {};
  switch (direction) {
    case "rtl":
      positionStyle.right = `${offsetStart * 100}%`;
      positionStyle.width = `${offsetEnd * 100 - offsetStart * 100}%`;
      break;
    case "btt":
      positionStyle.bottom = `${offsetStart * 100}%`;
      positionStyle.height = `${offsetEnd * 100 - offsetStart * 100}%`;
      break;
    case "ttb":
      positionStyle.top = `${offsetStart * 100}%`;
      positionStyle.height = `${offsetEnd * 100 - offsetStart * 100}%`;
      break;
    default:
      positionStyle.left = `${offsetStart * 100}%`;
      positionStyle.width = `${offsetEnd * 100 - offsetStart * 100}%`;
  }
  return positionStyle;
}
const KeyCode = {
  LEFT: 37,
  UP: 38,
  RIGHT: 39,
  DOWN: 40,
  HOME: 36,
  END: 35,
  PAGE_UP: 33,
  PAGE_DOWN: 34,
  BACKSPACE: 8,
  DELETE: 46,
};
export function keyOffset(direction, code) {
  let offset;
  const valueIndex = 0,
    onDelete = () => {
      offset = "delete";
    }; // Change the value
  switch (code) {
    case KeyCode.LEFT:
      offset = direction === "ltr" || direction === "btt" ? -1 : 1;
      break;
    case KeyCode.RIGHT:
      offset = direction === "ltr" || direction === "btt" ? 1 : -1;
      break;
    // Up is plus
    case KeyCode.UP:
      offset = direction !== "ttb" ? 1 : -1;
      break;
    // Down is minus
    case KeyCode.DOWN:
      offset = direction !== "ttb" ? -1 : 1;
      break;
    case KeyCode.HOME:
      offset = "min";
      break;
    case KeyCode.END:
      offset = "max";
      break;
    case KeyCode.PAGE_UP:
      offset = 2;
      break;
    case KeyCode.PAGE_DOWN:
      offset = -2;
      break;
    case KeyCode.BACKSPACE:
    case KeyCode.DELETE:
      onDelete?.(valueIndex);
      break;
  }
  return offset;
}
export function completionKey(code) {
  let result = false;
  const onChangeComplete = () => {
    result = true;
  };
  switch (code) {
    case KeyCode.LEFT:
    case KeyCode.RIGHT:
    case KeyCode.UP:
    case KeyCode.DOWN:
    case KeyCode.HOME:
    case KeyCode.END:
    case KeyCode.PAGE_UP:
    case KeyCode.PAGE_DOWN:
      onChangeComplete?.();
      break;
  }
  return result;
}
export function chooseValue(
  newValue,
  disabled,
  rawValues,
  mergedMin,
  mergedMax,
  mergedPush,
  isHandleDisabled,
  effectiveRangeEditable,
  maxCount,
  rangeEnabled,
  count,
  offsetValues,
) {
  const getTriggerValue = (values) => (rangeEnabled ? values : values[0]);
  if (!disabled) {
    const valueIndex = rawValues.length
      ? getClosestEnabledHandleIndex(
          rawValues,
          newValue,
          mergedMin,
          mergedMax,
          mergedPush,
          isHandleDisabled,
        )
      : 0;
    if (valueIndex === -1) {
      return;
    }
    const cloneNextValues = [...rawValues];
    let valueBeforeIndex = 0;
    const valueDist = rawValues.length
      ? Math.abs(newValue - rawValues[valueIndex])
      : mergedMax - mergedMin;
    rawValues.forEach((val, index) => {
      if (val < newValue) {
        valueBeforeIndex = index;
      }
    });
    let focusIndex;
    let valueOffset = 0;
    if (!rawValues.length) {
      cloneNextValues.push(newValue);
      focusIndex = 0;
    } else if (
      effectiveRangeEditable &&
      valueDist !== 0 &&
      (!maxCount || rawValues.length < maxCount)
    ) {
      cloneNextValues.splice(valueBeforeIndex + 1, 0, newValue);
      focusIndex = valueBeforeIndex + 1;
    } else {
      valueOffset = newValue - rawValues[valueIndex];
      focusIndex = valueIndex;
    }
    if (rawValues.length) {
      // Keep track clicks consistent with drag and keyboard constraints.
      const { values: nextValues } = offsetValues(cloneNextValues, valueOffset, focusIndex, "dist");
      cloneNextValues.splice(0, cloneNextValues.length, ...nextValues);
    }
    if (rangeEnabled && !rawValues.length && count === undefined) {
      cloneNextValues.push(newValue);
    }
    const nextValue = getTriggerValue(cloneNextValues);
    return { values: cloneNextValues, focusIndex, nextValue };
  }
  return null;
}
export function dragValues(
  valueIndex,
  offsetPercent,
  deleteMark,
  originValues,
  cacheValues,
  min,
  max,
  formatValue,
  offsetValues,
  isHandleDisabled,
) {
  let result = null;
  const flushValues = (values, value, remove) => {
    result = {
      cache: values,
      value,
      values: remove ? values.filter((_, index) => index !== valueIndex) : values,
    };
  };
  if (valueIndex === -1) {
    // >>>> Dragging on the track
    // Defensive: should not happen as Tracks/index.tsx blocks this when any handle is disabled
    if (originValues.some((_, index) => isHandleDisabled(index))) {
      return;
    }
    const startValue = originValues[0];
    const endValue = originValues[originValues.length - 1];
    const maxStartOffset = min - startValue;
    const maxEndOffset = max - endValue;
    // Get valid offset
    let offset = offsetPercent * (max - min);
    offset = Math.max(offset, maxStartOffset);
    offset = Math.min(offset, maxEndOffset);
    // Use first value to revert back of valid offset (like steps marks)
    const formatStartValue = formatValue(startValue + offset);
    offset = formatStartValue - startValue;
    const cloneCacheValues = originValues.map((val) => val + offset);
    flushValues(cloneCacheValues);
  } else {
    // >>>> Dragging on the handle
    const offsetDist = (max - min) * offsetPercent;
    // Always start with the valueIndex origin value
    const cloneValues = [...cacheValues];
    cloneValues[valueIndex] = originValues[valueIndex];
    const next = offsetValues(cloneValues, offsetDist, valueIndex, "dist");
    flushValues(next.values, next.value, deleteMark);
  }
  return result;
}
export function dragCache(rawValues, cacheValues, editable) {
  const sourceValues = [...rawValues].sort((a, b) => a - b);
  const targetValues = [...cacheValues].sort((a, b) => a - b);
  const counts = {};
  targetValues.forEach((val) => {
    counts[val] = (counts[val] || 0) + 1;
  });
  sourceValues.forEach((val) => {
    counts[val] = (counts[val] || 0) - 1;
  });
  const maxDiffCount = editable ? 1 : 0;
  const diffCount = Object.values(counts).reduce((prev, next) => prev + Math.abs(next), 0);
  return diffCount <= maxDiffCount ? cacheValues : rawValues;
}
export function dragMetrics(
  direction,
  offsetX,
  offsetY,
  width,
  height,
  editable,
  minCount,
  cacheValues,
) {
  const REMOVE_DIST = 130;
  let offSetPercent, removeDist, deleteMark;
  switch (direction) {
    case "btt":
      offSetPercent = -offsetY / height;
      removeDist = offsetX;
      break;
    case "ttb":
      offSetPercent = offsetY / height;
      removeDist = offsetX;
      break;
    case "rtl":
      offSetPercent = -offsetX / width;
      removeDist = offsetY;
      break;
    default:
      offSetPercent = offsetX / width;
      removeDist = offsetY;
  }
  deleteMark = editable
    ? Math.abs(removeDist) > REMOVE_DIST && minCount < cacheValues.length
    : false;
  return { percent: offSetPercent, remove: deleteMark };
}
