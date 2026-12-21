import { classes as joinClasses } from "../../internal/browser/shared/classes.mjs";

export {
  mergeConfig,
  nativeDurationMs,
  nativeIndex,
  nativeOpen,
  nativePause,
  nativePositions,
  nativeReset,
  nativeResume,
  nativeStack,
  nativeStep,
  nativeSyncPassTime,
} from "../notification/model.mjs";

import { nativeStack } from "../notification/model.mjs";

// This element descriptor prepares finite Go icon sources; it is not a React runtime.
const viewOps = {
  useMemo: (fn) => fn(),
  createElement: (type, props, ...children) => ({
    type,
    props: {
      ...props,
      ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}),
    },
  }),
};

const isFunction = (val) => {
  return typeof val === "function";
};
const isPlainObject = (val) => {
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
function unit(num) {
  if (typeof num === "number") {
    return `${num}px`;
  }
  return num;
}
function getPlacementOffsetStyle(top, bottom) {
  return {
    ...(isNonNullable(top) && {
      "--notification-top": unit(top),
    }),
    ...(isNonNullable(bottom) && {
      "--notification-bottom": unit(bottom),
    }),
  };
}
function getMotion(prefixCls, transitionName) {
  return {
    motionName: transitionName ?? `${prefixCls}-fade`,
  };
}
export const mergeClassNames = (schema = {}, ...classNames) => {
  return classNames
    .filter((item) => Boolean(item))
    .reduce((acc, cur) => {
      // Loop keys of the current classNames
      Object.keys(cur).forEach((key) => {
        const keySchema = schema[key];
        const curVal = cur[key];
        if (keySchema) {
          if (isPlainObject(curVal)) {
            // Loop fill
            acc[key] = mergeClassNames(keySchema, acc[key], curVal);
          } else {
            // Convert string to object structure
            const { _default: defaultField } = keySchema;
            if (defaultField) {
              acc[key] = acc[key] || {};
              acc[key][defaultField] = joinClasses(acc[key][defaultField], curVal);
            }
          }
        } else {
          // Flatten fill
          acc[key] = joinClasses(acc[key], curVal);
        }
      });
      return acc;
    }, {});
};
const useSemanticClassNames = (schema, ...classNames) => {
  return mergeClassNames.apply(void 0, [schema].concat(classNames));
};
export const mergeStyles = (...styles) => {
  return styles
    .filter((item) => Boolean(item))
    .reduce((acc, cur = {}) => {
      Object.keys(cur).forEach((key) => {
        acc[key] = {
          ...acc[key],
          ...cur[key],
        };
      });
      return acc;
    }, {});
};
const useSemanticStyles = (...styles) => {
  return mergeStyles.apply(void 0, styles);
};
const useSemanticRootStyle = (style, key = "root") => {
  return style
    ? {
        [key]: style,
      }
    : undefined;
};
export const resolveStyleOrClass = (value, info) => {
  return isFunction(value) ? value(info) : value;
};
const useMergeSemantic = (classNamesList, stylesList, info, schema) => {
  const resolvedClassNamesList = classNamesList.map((classNames) =>
    classNames ? resolveStyleOrClass(classNames, info) : undefined,
  );
  const resolvedStylesList = stylesList.map((styles) =>
    styles ? resolveStyleOrClass(styles, info) : undefined,
  );
  const mergedClassNames = useSemanticClassNames.apply(
    void 0,
    [schema].concat(Array.from(resolvedClassNamesList)),
  );
  const mergedStyles = useSemanticStyles.apply(void 0, Array.from(resolvedStylesList));
  return (() => {
    if (!schema) {
      return [mergedClassNames, mergedStyles];
    }
    return [fillObjectBySchema(mergedClassNames, schema), fillObjectBySchema(mergedStyles, schema)];
  })();
};
const fillObjectBySchema = () => {
  throw Error("message: nested semantic schema is unsupported");
};
const useStackConfig = (stackConfig, defaultStackConfig) =>
  (() => {
    const mergedStackConfig = stackConfig ?? defaultStackConfig;
    if (!mergedStackConfig) {
      return false;
    }
    return {
      ...(isPlainObject(defaultStackConfig) ? defaultStackConfig : {}),
      ...(isPlainObject(mergedStackConfig) ? mergedStackConfig : {}),
    };
  })();
const DEFAULT_OFFSET = 8;
const DEFAULT_DURATION = 3;
const DEFAULT_STACK_CONFIG = false;
const InfoCircleFilled = "InfoCircleFilled";
const CheckCircleFilled = "CheckCircleFilled";
const CloseCircleFilled = "CloseCircleFilled";
const ExclamationCircleFilled = "ExclamationCircleFilled";
const LoadingOutlined = "LoadingOutlined";
export const TypeIcon = {
  info: viewOps.createElement(InfoCircleFilled, null),
  success: viewOps.createElement(CheckCircleFilled, null),
  error: viewOps.createElement(CloseCircleFilled, null),
  warning: viewOps.createElement(ExclamationCircleFilled, null),
  loading: viewOps.createElement(LoadingOutlined, null),
};
const getMessageIcon = (type, icon) =>
  isReactRenderable(icon) ? icon : (type && TypeIcon[type]) || null;

export { getMessageIcon as nativeGetMessageIcon };
export function nativePrepare(context = {}) {
  const props = context.props ?? {};
  const useComponentConfig = () => ({
    getPrefixCls: () => context.prefixCls ?? "ant-message",
    direction: context.direction,
  });
  const ConfigContext = {};
  const viewOps = { useContext: () => ({ message: context.message }) };
  const {
    // Placement
    top,
    // Config
    prefixCls: staticPrefixCls,

    maxCount,
    duration = DEFAULT_DURATION,
    // Style
    rtl,
    classNames,
    styles,
    // Motion
    transitionName,
    // UI
    pauseOnHover = true,
    stack,
    // Life Cycle
  } = props;
  const { getPrefixCls, direction } = useComponentConfig("message");
  const { message } = viewOps.useContext(ConfigContext);
  const prefixCls = staticPrefixCls || getPrefixCls("message");
  // Use useMergeSemantic to merge classNames and styles
  const contextStyleRoot = useSemanticRootStyle(message?.style);
  const [mergedClassNames, mergedStyles] = useMergeSemantic(
    [message?.classNames, classNames],
    [message?.styles, contextStyleRoot, styles],
    {
      props: props,
    },
  );
  // =============================== Style ===============================
  const getStyle = () => getPlacementOffsetStyle(top ?? DEFAULT_OFFSET);
  const getClassName = () =>
    joinClasses({
      [`${prefixCls}-rtl`]: rtl ?? direction === "rtl",
    });
  // ============================== Motion ===============================
  const getNotificationMotion = () => getMotion(prefixCls, transitionName);
  // =============================== Stack ===============================
  const stackConfig = useStackConfig(stack, DEFAULT_STACK_CONFIG);
  const [stackEnabled, stackSettings] = nativeStack(stackConfig);
  return {
    prefixCls,
    duration,
    pauseOnHover,
    maxCount,
    style: getStyle(),
    className: getClassName(),
    motion: getNotificationMotion(),
    closable: false,
    classNames: mergedClassNames,
    styles: mergedStyles,
    stack: stackConfig,
    stackEnabled,
    stackSettings,
    threshold: stackSettings.threshold,
  };
}
export function nativeTypeOpen(type, jointContent, duration, onClose) {
  const open = (config) => config;

  let config;
  if (isPlainObject(jointContent) && "content" in jointContent) {
    config = jointContent;
  } else {
    config = {
      content: jointContent,
    };
  }
  // Params
  let mergedDuration;
  let mergedOnClose;
  if (isFunction(duration)) {
    mergedOnClose = duration;
  } else {
    mergedDuration = duration;
    mergedOnClose = onClose;
  }
  const mergedConfig = {
    onClose: mergedOnClose,
    duration: mergedDuration,
    ...config,
    type,
  };
  return open(mergedConfig);
}
export function nativePrepareOpen(config, context = {}) {
  let keyIndex = context.keyIndex ?? 0,
    opened;
  const messageConfig = context.messageConfig ?? {};
  const holderRef = {
    current: {
      prefixCls: context.prefixCls ?? "ant-message",
      message: context.message,
      open: (value) => {
        opened = value;
      },
    },
  };
  const close = () => {};
  const wrapPromiseFn = (callback) => {
    callback(() => {});
    return opened;
  };
  const open = (config) => {
    const { open: originOpen, prefixCls, message } = holderRef.current;
    const contextClassName = message?.className || {};
    const noticePrefixCls = `${prefixCls}-notice`;
    const {
      content,
      icon,
      type,
      key,
      className,
      style,
      onClose,
      classNames: configClassNames = {},
      styles = {},
      ...restConfig
    } = config;
    let mergedKey = key;
    if (!isNonNullable(mergedKey)) {
      keyIndex += 1;
      mergedKey = `antd-message-${keyIndex}`;
    }
    const contextConfig = {
      ...messageConfig,
      ...config,
    };
    const semanticClassNames = resolveStyleOrClass(configClassNames, {
      props: contextConfig,
    });
    const semanticStyles = resolveStyleOrClass(styles, {
      props: contextConfig,
    });
    const iconNode = getMessageIcon(type, icon);
    const typeIconCls = type ? `${noticePrefixCls}-icon-${type}` : undefined;
    return wrapPromiseFn((resolve) => {
      originOpen({
        ...restConfig,
        key: mergedKey,
        icon: iconNode,
        title: content,
        classNames: {
          ...semanticClassNames,
          wrapper: joinClasses(type && `${prefixCls}-${type}`, semanticClassNames?.wrapper),
          icon: joinClasses(typeIconCls, semanticClassNames?.icon),
        },
        styles: semanticStyles,
        placement: "top",
        className: joinClasses(
          {
            [`${noticePrefixCls}-${type}`]: type,
          },
          className,
          contextClassName,
        ),
        style,
        onClose: () => {
          onClose?.();
          resolve();
        },
      });
      // Return close function
      return () => {
        close(mergedKey);
      };
    });
  };
  open(config);
  const { onClose, ...notice } = opened;
  return { config: notice, keyIndex };
}
export function nativePurePanel(props, context = {}) {
  const useComponentConfig = () => ({
    getPrefixCls: () => context.prefixCls ?? "ant-message",
    ...context.message,
  });
  const useCSSVarCls = () => context.rootClass ?? "";
  const useStyle = () => [context.hashClass ?? "", context.cssVarClass ?? ""];
  const PurePanelStyle = "PurePanelStyle",
    RcNotification = "Notification";
  const panel = (props) => {
    const {
      prefixCls: staticPrefixCls,
      className,
      style,
      type,
      icon,
      content,
      classNames: messageClassNames,
      styles,
      ...restProps
    } = props;
    const {
      getPrefixCls,
      className: contextClassName,
      style: contextStyle,
      classNames: contextClassNames,
      styles: contextStyles,
    } = useComponentConfig("message");
    const prefixCls = staticPrefixCls || getPrefixCls("message");
    const noticePrefixCls = `${prefixCls}-notice`;
    const rootCls = useCSSVarCls(prefixCls);
    const [hashId, cssVarCls] = useStyle(prefixCls, rootCls);
    const [mergedClassNames, mergedStyles] = useMergeSemantic(
      [contextClassNames, messageClassNames],
      [contextStyles, styles],
      {
        props: props,
      },
    );
    const iconNode = getMessageIcon(type, icon);
    const typeIconCls = type ? `${noticePrefixCls}-icon-${type}` : undefined;
    const rcClassNames = {
      wrapper: joinClasses(type && `${prefixCls}-${type}`, mergedClassNames.wrapper),
      icon: joinClasses(typeIconCls, mergedClassNames.icon),
      title: mergedClassNames.title,
    };
    const rcStyles = {
      wrapper: mergedStyles.wrapper,
      icon: mergedStyles.icon,
      title: mergedStyles.title,
    };
    return viewOps.createElement(
      "div",
      {
        className: joinClasses(
          `${noticePrefixCls}-pure-panel`,
          hashId,
          className,
          cssVarCls,
          rootCls,
          mergedClassNames.root,
        ),
        style: mergedStyles.root,
      },
      viewOps.createElement(PurePanelStyle, {
        prefixCls: prefixCls,
      }),
      viewOps.createElement(RcNotification, {
        ...restProps,
        prefixCls: prefixCls,
        className: contextClassName,
        style: {
          ...contextStyle,
          ...style,
        },
        duration: null,
        icon: iconNode,
        title: content,
        classNames: rcClassNames,
        styles: rcStyles,
      }),
    );
  };
  return panel(props);
}
