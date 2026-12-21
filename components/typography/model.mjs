export const isPlainObject = (val) => {
  return val !== null && typeof val === "object";
};
/**
 * Check if a value is neither `null` nor `undefined`.
 */
export function isNonNullable(value) {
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
export function isReactRenderable(value) {
  return isNonNullable(value) && value !== false && value !== "";
}
export const toList = (val, config = {}) => {
  if (!isNonNullable(val) && config?.skipEmpty) {
    return [];
  }
  return Array.isArray(val) ? val : [val];
};
export const toCopyConfigList = (val) => {
  if (val === false) {
    return [false, false];
  }
  return toList(val);
};
export function getNode(dom, defaultNode, needDom) {
  if (dom === true || dom === undefined) {
    return defaultNode;
  }
  return dom || (needDom && defaultNode);
}
export const isValidText = (val) => ["string", "number"].includes(typeof val);
/**
 * Check for element is native ellipsis
 * ref:
 * - https://github.com/ant-design/ant-design/issues/50143
 * - https://github.com/ant-design/ant-design/issues/50414
 */
export function isEleEllipsis(ele) {
  // Create a new div to get the size
  const childDiv = document.createElement("em");
  ele.appendChild(childDiv);
  // For test case

  const rect = ele.getBoundingClientRect();
  const childRect = childDiv.getBoundingClientRect();
  // Reset
  ele.removeChild(childDiv);
  // Browser zoom can introduce tiny differences between the two DOMRects.
  const horizontalTolerance = 0.001;
  // Range checker
  return (
    // Horizontal out of range
    rect.left - childRect.left > horizontalTolerance ||
    childRect.right - rect.right > horizontalTolerance ||
    // Vertical out of range
    rect.top > childRect.top ||
    childRect.bottom > rect.bottom
  );
}
export const getNodesLen = (nodeList) =>
  nodeList.reduce((totalLen, node) => totalLen + (isValidText(node) ? String(node).length : 1), 0);
export function sliceNodes(nodeList, len) {
  let currLen = 0;
  const currentNodeList = [];
  for (let i = 0; i < nodeList.length; i += 1) {
    // Match to return
    if (currLen === len) {
      return currentNodeList;
    }
    const node = nodeList[i];
    const canCut = isValidText(node);
    const nodeLen = canCut ? String(node).length : 1;
    const nextLen = currLen + nodeLen;
    // Exceed but current not which means we need cut this
    // This will not happen on validate ReactElement
    if (nextLen > len) {
      const restLen = len - currLen;
      currentNodeList.push(String(node).slice(0, restLen));
      return currentNodeList;
    }
    currentNodeList.push(node);
    currLen = nextLen;
  }
  return nodeList;
}
export function mergeConfig(propConfig, templateConfig) {
  const support = Boolean(propConfig);
  const config = {
    ...(support ? templateConfig : null),
    ...(support && isPlainObject(propConfig) ? propConfig : null),
  };
  return [support, config];
}
const DEFAULT_SHIMMER_DURATION = 1;
const DEFAULT_SHIMMER_CONFIG = {
  duration: DEFAULT_SHIMMER_DURATION,
};
export function resolveShimmer(shimmer) {
  const useMergedConfig = mergeConfig;
  // ========================== Shimmer ===========================
  const [enableShimmer, shimmerConfig] = useMergedConfig(shimmer, DEFAULT_SHIMMER_CONFIG);
  const shimmerDuration = shimmerConfig?.duration;
  const [shimmerMotionTime = DEFAULT_SHIMMER_DURATION, shimmerWaitTime = 1] = Array.isArray(
    shimmerDuration,
  )
    ? shimmerDuration
    : [shimmerDuration];
  return enableShimmer ? [shimmerMotionTime, shimmerWaitTime] : null;
}
export function wrapperDecorations(
  { mark, code, underline, delete: del, strong, keyboard, italic },
  content,
  createElement,
) {
  let currentContent = content;
  function wrap(tag, needed) {
    if (!needed) {
      return;
    }
    currentContent = createElement(tag, {}, currentContent);
  }
  wrap("strong", strong);
  wrap("u", underline);
  wrap("del", del);
  wrap("code", code);
  wrap("mark", mark);
  wrap("kbd", keyboard);
  wrap("i", italic);
  return currentContent;
}
export function createNativeCopy(_warning) {
  const execCopy = (text, isHtmlFormat) => {
    let copySuccess = false;
    const onCopy = (event) => {
      event.stopPropagation();
      event.preventDefault();
      event.clipboardData?.clearData();
      event.clipboardData?.setData("text/plain", text);
      if (isHtmlFormat) {
        event.clipboardData?.setData("text/html", text);
      }
      copySuccess = true;
    };
    try {
      document.addEventListener("copy", onCopy, {
        capture: true,
      });
      document.execCommand("copy");
      return copySuccess;
    } catch {
      return false;
    } finally {
      document.removeEventListener("copy", onCopy, {
        capture: true,
      });
    }
  };
  const asyncCopy = async (text, isHtmlFormat) => {
    try {
      if (isHtmlFormat) {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([text], {
              type: "text/html",
            }),
            "text/plain": new Blob([text], {
              type: "text/plain",
            }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(text);
      }
      return true;
    } catch {
      return false;
    }
  };
  async function copy(text, config) {
    if (typeof text !== "string") {
      void 0;
      return false;
    }
    const isHtmlFormat = config?.format === "text/html";
    if (await asyncCopy(text, isHtmlFormat)) {
      return true;
    }
    if (execCopy(text, isHtmlFormat)) {
      return true;
    }
    return false;
  }
  return copy;
}
