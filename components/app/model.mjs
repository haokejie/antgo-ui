import { classes } from "../../internal/browser/shared/classes.mjs";

// A fragment carries the three holders but cannot receive DOM props or a ref.
export function nativePrepare(props = {}, context = {}) {
  const { component = "div", style, className, rootClassName, message, notification } = props;
  const prefixCls = props.prefixCls || context.prefixCls || "ant-app";
  const hasWrapper = component !== false;
  const hasRootProps = Boolean(
    className || rootClassName || style || context.className || context.style,
  );
  const warnings = [];
  if (!hasWrapper && context.cssVarClass && hasRootProps) {
    warnings.push(
      "When using cssVar, ensure `component` is assigned a valid React component string.",
    );
  }
  if (!hasWrapper && context.hasRef) {
    warnings.push(
      "`ref` is not supported when `component` is `false`. Please provide a valid `component` instead.",
    );
  }
  const rootProps = hasWrapper
    ? {
        className: classes(
          context.className,
          context.hashClass,
          prefixCls,
          className,
          rootClassName,
          context.cssVarClass,
          context.direction === "rtl" && `${prefixCls}-rtl`,
        ),
        style: { ...context.style, ...style },
      }
    : {};
  return {
    prefixCls,
    component,
    hasWrapper,
    rootProps,
    hasRootProps,
    styleOrder: Object.keys(rootProps.style ?? {}),
    mergedConfig: {
      message: { ...context.appConfig?.message, ...message },
      notification: { ...context.appConfig?.notification, ...notification },
    },
    warnings,
    holderOrder: ["modal", "message", "notification"],
  };
}
