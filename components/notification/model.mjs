const isNumber = (val) => {
  return typeof val === "number" && !Number.isNaN(val);
};
export function nativeHolderDuration(duration) {
  return isNumber(duration) && duration > 0 ? duration : false;
}
export function nativeOpen(list, config, maxCount) {
  let clone = [...list];
  const index = clone.findIndex((item) => item.key === config.key);
  const innerConfig = {
    ...config,
  };
  if (index >= 0) {
    innerConfig.times = (list[index]?.times ?? 0) + 1;
    clone[index] = innerConfig;
  } else {
    innerConfig.times = 0;
    clone.push(innerConfig);
  }
  if (maxCount && maxCount > 0 && clone.length > maxCount) {
    clone = clone.slice(-maxCount);
  }
  return clone;
}
export function nativePositions(configList, sizeMap, stack, gap = 0) {
  let offsetY = 0;
  let nextTotalHeight = 0;
  const stackThreshold = stack?.threshold ?? 0;
  const nextNotificationPosition = new Map();
  let nextTopNoticeHeight;
  let nextTopNoticeWidth;
  configList
    .slice()
    .reverse()
    .forEach((config, index) => {
      // Walk from newest to oldest so each notice can be positioned after the ones below it.
      const key = String(config.key);
      const height = sizeMap[key]?.height ?? 0;
      const y = stack && index > 0 ? offsetY + (stack.offset ?? 0) - height : offsetY;
      nextNotificationPosition.set(key, y);
      if (index === 0) {
        nextTopNoticeHeight = height;
        nextTopNoticeWidth = sizeMap[key]?.width ?? 0;
      }
      if (!stack || index < stackThreshold) {
        nextTotalHeight = Math.max(nextTotalHeight, y + height);
      }
      if (stack) {
        offsetY = y + height;
      } else {
        offsetY += height + gap;
      }
    });
  return [nextNotificationPosition, nextTotalHeight, nextTopNoticeHeight, nextTopNoticeWidth];
}
export function mergeConfig(...objList) {
  const clone = {};
  objList.forEach((obj) => {
    if (obj) {
      Object.keys(obj).forEach((key) => {
        const value = obj[key];
        if (value !== undefined) {
          clone[key] = value;
        }
      });
    }
  });
  return clone;
}
export function nativeIndex(keys, key) {
  const strKey = String(key);
  const index = keys.findIndex((item) => item.key === strKey);
  if (index === -1) {
    return undefined;
  }
  return keys.length - index - 1;
}
const DEFAULT_OFFSET = 8;
const DEFAULT_THRESHOLD = 3;
export function nativeStack(config) {
  const result = {
    offset: DEFAULT_OFFSET,
    threshold: DEFAULT_THRESHOLD,
  };
  if (config && typeof config === "object") {
    result.offset = config.offset ?? DEFAULT_OFFSET;
    result.threshold = config.threshold ?? DEFAULT_THRESHOLD;
  }
  return [!!config, result];
}
export function nativeDurationMs(duration) {
  const mergedDuration = typeof duration === "number" ? duration : 0;
  const durationMs = Math.max(mergedDuration, 0) * 1000;
  return durationMs;
}
export function nativeSyncPassTime(state, clock) {
  const now = clock;
  const lastRafTime = state.last;
  if (lastRafTime !== null) {
    state.passed += now - lastRafTime;
  }
  state.last = now;
}
export function nativePause(state, clock) {
  nativeSyncPassTime(state, clock);
  state.last = null;
  state.walking = false;
}
export function nativeResume(state, clock, durationMs, onEventUpdate) {
  if (durationMs > 0) {
    state.last = clock;
    state.walking = true;
  } else {
    onEventUpdate(0);
  }
}
export function nativeStep(state, clock, durationMs, onEventUpdate, onEventClose) {
  let rafId;
  nativeSyncPassTime(state, clock);
  if (state.passed >= durationMs) {
    onEventUpdate(1);
    onEventClose();
  } else {
    onEventUpdate(Math.min(state.passed / durationMs, 1));
    rafId = true;
  }
  return rafId === true;
}
export function nativeReset(state, durationMs) {
  state.passed = 0;
  state.walking = durationMs > 0;
}
