import { classes as joinClasses } from "../../internal/browser/shared/classes.mjs";

// Descriptors prepare finite Go sources. React's runtime and Modal ownership stay outside this module.
const element = (type, props, ...children) => ({
  type: typeof type === "function" ? type.name : type,
  props: {
    ...props,
    ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}),
  },
});
const viewOps = { createElement: element, Fragment: "Fragment", useMemo: (fn) => fn() };
const Modal = "Modal",
  ConfirmDialog = "ConfirmDialog",
  _ConfigProvider = "ConfigProvider",
  Confirm = "ConfirmStyle",
  ModalContextProvider = "ModalContextProvider",
  CancelBtn = "ConfirmCancelBtn",
  OkBtn = "ConfirmOkBtn",
  ActionButton = "ActionButton",
  Button = "Button";
const isFunction = (val) => {
  return typeof val === "function";
};
const isPlainObject = (val) => {
  return val !== null && typeof val === "object";
};
const isThenable = (val) => {
  return isNonNullable(val) && isFunction(val.then);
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
function omit(obj, fields) {
  const clone = Object.assign({}, obj);
  if (Array.isArray(fields)) {
    fields.forEach((key) => {
      delete clone[key];
    });
  }
  return clone;
}
const normalizeMaskConfig = (mask, maskClosable) => {
  let maskConfig = {};
  if (isPlainObject(mask)) {
    // Copy so that filling `closable` below never writes back to the user's `mask` object
    maskConfig = {
      ...mask,
    };
  }
  if (typeof mask === "boolean") {
    maskConfig = {
      enabled: mask,
    };
  }
  if (maskConfig.closable === undefined && maskClosable !== undefined) {
    maskConfig.closable = maskClosable;
  }
  return maskConfig;
};
const getTransitionName = (rootPrefixCls, motion, transitionName) => {
  if (transitionName !== undefined) {
    return transitionName;
  }
  return `${rootPrefixCls}-${motion}`;
};
/**
 * Search for the first non-undefined value in the arguments and return it.
 *
 * ```js
 * const mergedIcon = fallbackProp(propIcon, contextIcon, defaultIcon);
 * ```
 *
 * Note: it is different from `??` operator which skips null
 */
export default function fallbackProp(...args) {
  return args.find((arg) => arg !== undefined);
}
function convertLegacyProps(type) {
  if (type === "danger") {
    return {
      danger: true,
    };
  }
  return {
    type,
  };
}
const CONTAINER_OFFSET = 100;
const CONTAINER_OFFSET_MAX_COUNT = 10;
const CONTAINER_MAX_OFFSET = CONTAINER_OFFSET * CONTAINER_OFFSET_MAX_COUNT;
const CONFIRM_OMIT_SEMANTIC_NAMES = ["body"];
export const DEFAULT_LOCALE = {
  okText: "OK",
  cancelText: "Cancel",
  justOkText: "OK",
};
const CheckCircleFilled = "CheckCircleFilled";
const CloseCircleFilled = "CloseCircleFilled";
const ExclamationCircleFilled = "ExclamationCircleFilled";
const InfoCircleFilled = "InfoCircleFilled";
const withWarn = (props) => {
  return {
    ...props,
    type: "warning",
  };
};
const withInfo = (props) => {
  return {
    ...props,
    type: "info",
  };
};
const withSuccess = (props) => {
  return {
    ...props,
    type: "success",
  };
};
const withError = (props) => {
  return {
    ...props,
    type: "error",
  };
};
const withConfirm = (props) => {
  return {
    ...props,
    type: "confirm",
  };
};
export function nativeTypeConfig(type, props) {
  return {
    warning: withWarn,
    info: withInfo,
    success: withSuccess,
    error: withError,
    confirm: withConfirm,
  }[type](props);
}
export function nativePrepare(config, context = {}) {
  const useComponentConfig = () => context.component ?? {};
  const useLocale = () => [{ ...DEFAULT_LOCALE, ...context.locale }];
  const useToken = () => [null, { zIndexPopupBase: context.zIndexPopupBase ?? 1000 }];
  const ConfirmContent = (props) => {
    const {
      prefixCls,
      icon,
      okText,
      cancelText,
      confirmPrefixCls,
      type,
      okCancel,
      footer,
      // Legacy for static function usage
      locale: staticLocale,
      autoFocusButton,
      focusable,
      contentClassName,
      contentStyle,
      ...restProps
    } = props;
    const { infoIcon, successIcon, errorIcon, warningIcon } = useComponentConfig("modal");
    // Icon
    let mergedIcon = icon;
    // 支持传入 { icon: null } 或 { icon: false } 来隐藏`Modal.confirm`默认的Icon
    if (icon === undefined) {
      switch (type) {
        case "info":
          mergedIcon = fallbackProp(infoIcon, viewOps.createElement(InfoCircleFilled, null));
          break;
        case "success":
          mergedIcon = fallbackProp(successIcon, viewOps.createElement(CheckCircleFilled, null));
          break;
        case "error":
          mergedIcon = fallbackProp(errorIcon, viewOps.createElement(CloseCircleFilled, null));
          break;
        default:
          mergedIcon = fallbackProp(
            warningIcon,
            viewOps.createElement(ExclamationCircleFilled, null),
          );
      }
    }
    // 默认为 true，保持向下兼容
    const mergedOkCancel = okCancel ?? type === "confirm";
    const mergedAutoFocusButton = (() => {
      const base = focusable?.autoFocusButton || autoFocusButton;
      return base || base === null ? base : "ok";
    })();
    const [locale] = useLocale("Modal");
    const mergedLocale = staticLocale || locale;
    // ================== Locale Text ==================
    const okTextLocale = fallbackProp(
      okText,
      mergedOkCancel ? mergedLocale?.okText : mergedLocale?.justOkText,
    );
    const cancelTextLocale = fallbackProp(cancelText, mergedLocale?.cancelText);
    // ================= Context Value =================
    const { closable } = restProps;
    const { onClose } = isPlainObject(closable) ? closable : {};
    const contextValue = {
      autoFocusButton: mergedAutoFocusButton,
      cancelTextLocale,
      okTextLocale,
      mergedOkCancel,
      onClose,
      ...restProps,
    };
    // ====================== Footer Origin Node ======================
    const footerOriginNode = viewOps.createElement(
      viewOps.Fragment,
      null,
      viewOps.createElement(CancelBtn, null),
      viewOps.createElement(OkBtn, null),
    );
    const hasTitle = isReactRenderable(props.title);
    const hasIcon = isReactRenderable(mergedIcon);
    const bodyCls = `${confirmPrefixCls}-body`;
    return {
      mergedIcon,
      mergedOkCancel,
      mergedAutoFocusButton,
      okTextLocale,
      cancelTextLocale,
      contextValue,
      hasTitle,
      hasIcon,
      element: viewOps.createElement(
        "div",
        {
          className: `${confirmPrefixCls}-body-wrapper`,
        },
        viewOps.createElement(
          "div",
          {
            className: joinClasses(bodyCls, {
              [`${bodyCls}-has-title`]: hasTitle,
              [`${bodyCls}-no-icon`]: !hasIcon,
            }),
          },
          mergedIcon,
          viewOps.createElement(
            "div",
            {
              className: `${confirmPrefixCls}-paragraph`,
            },
            hasTitle &&
              viewOps.createElement(
                "span",
                {
                  className: `${confirmPrefixCls}-title`,
                },
                props.title,
              ),
            viewOps.createElement(
              "div",
              {
                className: joinClasses(`${confirmPrefixCls}-content`, contentClassName),
                style: contentStyle,
              },
              props.content,
            ),
          ),
        ),
        footer === undefined || isFunction(footer)
          ? viewOps.createElement(
              ModalContextProvider,
              {
                value: contextValue,
              },
              viewOps.createElement(
                "div",
                {
                  className: `${confirmPrefixCls}-btns`,
                },
                isFunction(footer)
                  ? footer(footerOriginNode, {
                      OkBtn,
                      CancelBtn,
                    })
                  : footerOriginNode,
              ),
            )
          : footer,
        viewOps.createElement(Confirm, {
          prefixCls: prefixCls,
        }),
      ),
    };
  };
  const ConfirmDialog = (props) => {
    const {
      close,
      zIndex,
      maskStyle,
      direction,
      prefixCls,
      wrapClassName,
      rootPrefixCls,
      bodyStyle,
      closable = false,
      onConfirm,
      styles,
      title,
      mask,
      maskClosable,
      okButtonProps,
      cancelButtonProps,
    } = props;
    const { cancelButtonProps: contextCancelButtonProps, okButtonProps: contextOkButtonProps } =
      useComponentConfig("modal");
    const confirmPrefixCls = `${prefixCls}-confirm`;
    const width = props.width || 416;
    const style = props.style || {};
    const semanticStyles = isFunction(styles)
      ? (info) => ({
          body: bodyStyle,
          mask: maskStyle,
          ...styles(info),
        })
      : {
          body: bodyStyle,
          mask: maskStyle,
          ...styles,
        };
    const modalProps = omit(props, ["bodyStyle", "maskStyle"]);
    const classString = joinClasses(
      confirmPrefixCls,
      `${confirmPrefixCls}-${props.type}`,
      {
        [`${confirmPrefixCls}-rtl`]: direction === "rtl",
      },
      props.className,
    );
    // ========================== Mask ==========================
    // 默认为 false，保持旧版默认行为
    const mergedMask = (() => {
      const nextMaskConfig = normalizeMaskConfig(mask, maskClosable);
      nextMaskConfig.closable ??= false;
      return nextMaskConfig;
    })();
    // ========================= zIndex =========================
    const [, token] = useToken();
    const mergedZIndex = (() => {
      if (zIndex !== undefined) {
        return zIndex;
      }
      // Static always use max zIndex
      return token.zIndexPopupBase + CONTAINER_MAX_OFFSET;
    })();
    // ========================= Render =========================
    return viewOps.createElement(Modal, {
      ...modalProps,
      className: classString,
      wrapClassName: joinClasses(
        {
          [`${confirmPrefixCls}-centered`]: !!props.centered,
        },
        wrapClassName,
      ),
      onCancel: () => {
        close?.({
          triggerCancel: true,
        });
        onConfirm?.(false);
      },
      title: title,
      footer: null,
      transitionName: getTransitionName(rootPrefixCls || "", "zoom", props.transitionName),
      maskTransitionName: getTransitionName(rootPrefixCls || "", "fade", props.maskTransitionName),
      mask: mergedMask,
      style: style,
      styles: semanticStyles,
      width: width,
      zIndex: mergedZIndex,
      closable: closable,
      _semanticOmit: CONFIRM_OMIT_SEMANTIC_NAMES,
      _renderSemanticContent: ({ classNames: mergedClassNames, styles: mergedStyles }) =>
        viewOps.createElement(ConfirmContent, {
          ...props,
          confirmPrefixCls: confirmPrefixCls,
          okButtonProps: {
            ...contextOkButtonProps,
            ...okButtonProps,
          },
          cancelButtonProps: {
            ...contextCancelButtonProps,
            ...cancelButtonProps,
          },
          contentClassName: mergedClassNames.body,
          contentStyle: mergedStyles.body,
        }),
    });
  };
  const props =
    context.mode === "static"
      ? nativeStaticProps(config, context)
      : nativeHookProps(config, context);
  const modal = ConfirmDialog(props);
  if (modal.type !== "Modal") throw Error("modal method: original Modal projection missing");
  const contentNode = modal.props._renderSemanticContent({
    classNames: context.classNames ?? {},
    styles: context.styles ?? {},
  });
  const content = ConfirmContent(contentNode.props);
  const callbackNames = [
    "close",
    "onCancel",
    "onOk",
    "onConfirm",
    "onClose",
    "isSilent",
    "afterClose",
    "_renderSemanticContent",
  ];
  const buttonContext = content.contextValue;
  const buttons = {
    ok: buttonPlan("ok", buttonContext),
    cancel: buttonPlan("cancel", buttonContext),
  };
  const contentContext = omit(buttonContext, callbackNames);
  const footer = content.element.props.children[1];
  if (footer?.type === "ModalContextProvider") footer.props.value = contentContext;
  const body = content.element.props.children[0],
    paragraph = body.props.children[1],
    bodyContent = paragraph.props.children[1];
  return {
    modal: omit(modal.props, callbackNames),
    content: {
      icon: content.mergedIcon,
      hasIcon: content.hasIcon,
      hasTitle: content.hasTitle,
      title: contentNode.props.title,
      content: contentNode.props.content,
      footer: contentNode.props.footer,
      defaultFooter: footer?.type === "ModalContextProvider",
      wrapperClassName: content.element.props.className,
      bodyClassName: body.props.className,
      paragraphClassName: paragraph.props.className,
      contentClassName: bodyContent.props.className,
      contentStyle: bodyContent.props.style,
      okCancel: content.mergedOkCancel,
      autoFocusButton: content.mergedAutoFocusButton,
      okText: content.okTextLocale,
      cancelText: content.cancelTextLocale,
      context: contentContext,
      element: content.element,
    },
    buttons,
  };
}
export function nativeStaticProps(config, context = {}) {
  const props = { ...config, open: context.open ?? true };
  const useContext = () => ({
      getPrefixCls: () => context.rootPrefixCls ?? "ant",
      direction: context.direction,
      iconPrefixCls: context.iconPrefixCls,
      theme: context.theme,
      locale: context.locale === undefined ? undefined : { Modal: context.locale },
    }),
    ConfigContext = {};
  const viewOps = { createElement: element };
  const getRootPrefixCls = () => context.staticRootPrefixCls ?? "";
  const getConfirmLocale = () => DEFAULT_LOCALE;
  const wrapper = (props) => {
    const { prefixCls: customizePrefixCls, getContainer, direction } = props;
    const runtimeLocale = getConfirmLocale();
    const config = useContext(ConfigContext);
    const rootPrefixCls = getRootPrefixCls() || config.getPrefixCls();
    // because Modal.config set rootPrefixCls, which is different from other components
    const prefixCls = customizePrefixCls || `${rootPrefixCls}-modal`;
    let mergedGetContainer = getContainer;
    if (mergedGetContainer === false) {
      mergedGetContainer = undefined;
    }
    return viewOps.createElement(ConfirmDialog, {
      ...props,
      rootPrefixCls: rootPrefixCls,
      prefixCls: prefixCls,
      iconPrefixCls: config.iconPrefixCls,
      theme: config.theme,
      direction: direction ?? config.direction,
      locale: config.locale?.Modal ?? runtimeLocale,
      getContainer: mergedGetContainer,
    });
  };
  return wrapper(props).props;
}
export function nativeHookProps(config, context = {}) {
  let cursor = 0;
  const props = { config, afterClose: () => {} };
  const ref = { current: null },
    ConfigContext = {};
  const defaultLocale = { Modal: DEFAULT_LOCALE };
  const useLocale = () => [{ ...DEFAULT_LOCALE, ...context.locale }];
  const viewOps = {
    createElement: element,
    useState: (value) => [cursor++ === 0 ? (context.open ?? true) : value, () => {}],
    useContext: () => ({
      direction: context.direction,
      getPrefixCls: (part) =>
        part ? (context.prefixCls ?? "ant-modal") : (context.rootPrefixCls ?? "ant"),
    }),
    useImperativeHandle: () => {},
  };
  const HookModal = (props, ref) => {
    const { afterClose: hookAfterClose, config, ...restProps } = props;
    const [open, setOpen] = viewOps.useState(true);
    const [innerConfig, setInnerConfig] = viewOps.useState(config);
    const { direction, getPrefixCls } = viewOps.useContext(ConfigContext);
    const prefixCls = getPrefixCls("modal");
    const rootPrefixCls = getPrefixCls();
    const afterClose = () => {
      hookAfterClose();
      innerConfig.afterClose?.();
    };
    const close = (...args) => {
      setOpen(false);
      const triggerCancel = args.some((param) => param?.triggerCancel);
      if (triggerCancel) {
        innerConfig.onCancel?.(() => {}, ...args.slice(1));
      }
    };
    viewOps.useImperativeHandle(ref, () => ({
      destroy: close,
      update: (newConfig) => {
        setInnerConfig((originConfig) => {
          const nextConfig = isFunction(newConfig) ? newConfig(originConfig) : newConfig;
          return {
            ...originConfig,
            ...nextConfig,
          };
        });
      },
    }));
    const mergedOkCancel = innerConfig.okCancel ?? innerConfig.type === "confirm";
    const [contextLocale] = useLocale("Modal", defaultLocale.Modal);
    return viewOps.createElement(ConfirmDialog, {
      prefixCls: prefixCls,
      rootPrefixCls: rootPrefixCls,
      ...innerConfig,
      close: close,
      open: open,
      afterClose: afterClose,
      okText: fallbackProp(
        innerConfig.okText,
        mergedOkCancel ? contextLocale?.okText : contextLocale?.justOkText,
      ),
      direction: innerConfig.direction || direction,
      cancelText: fallbackProp(innerConfig.cancelText, contextLocale?.cancelText),
      ...restProps,
    });
  };
  return HookModal(props, ref).props;
}
export function nativeUpdate(current, patch, mode = "hook") {
  if (mode === "static") {
    let currentConfig = current;
    const scheduleRender = () => {};
    const update = (configUpdate) => {
      if (isFunction(configUpdate)) {
        currentConfig = configUpdate(currentConfig);
      } else {
        currentConfig = {
          ...currentConfig,
          ...configUpdate,
        };
      }
      scheduleRender(currentConfig);
    };
    update(patch);
    return currentConfig;
  }
  let result;
  const setInnerConfig = (callback) => {
    result = callback(current);
  };
  const update = (newConfig) => {
    setInnerConfig((originConfig) => {
      const nextConfig = isFunction(newConfig) ? newConfig(originConfig) : newConfig;
      return {
        ...originConfig,
        ...nextConfig,
      };
    });
  };
  update(patch);
  return result;
}
export function nativeConfirmButton(kind, context) {
  const useContext = () => context,
    ModalContext = {};
  const ConfirmOkBtn = () => {
    const {
      autoFocusButton,
      close,
      isSilent,
      okButtonProps,
      rootPrefixCls,
      okTextLocale,
      okType,
      onConfirm,
      onOk,
      onClose,
    } = useContext(ModalContext);
    return viewOps.createElement(
      ActionButton,
      {
        isSilent: isSilent,
        type: okType || "primary",
        actionFn: onOk,
        close: (...args) => {
          close?.(...args);
          onConfirm?.(true);
          onClose?.();
        },
        autoFocus: autoFocusButton === "ok",
        buttonProps: okButtonProps,
        prefixCls: `${rootPrefixCls}-btn`,
      },
      okTextLocale,
    );
  };
  const ConfirmCancelBtn = () => {
    const {
      autoFocusButton,
      cancelButtonProps,
      cancelTextLocale,
      isSilent,
      mergedOkCancel,
      rootPrefixCls,
      close,
      onCancel,
      onConfirm,
      onClose,
    } = useContext(ModalContext);
    return mergedOkCancel
      ? viewOps.createElement(
          ActionButton,
          {
            isSilent: isSilent,
            actionFn: onCancel,
            close: (...args) => {
              close?.(...args);
              onConfirm?.(false);
              onClose?.();
            },
            autoFocus: autoFocusButton === "cancel",
            buttonProps: cancelButtonProps,
            prefixCls: `${rootPrefixCls}-btn`,
          },
          cancelTextLocale,
        )
      : null;
  };
  return kind === "ok" ? ConfirmOkBtn() : ConfirmCancelBtn();
}
function buttonPlan(kind, context) {
  const node = nativeConfirmButton(kind, context);
  if (!node) return null;
  const button = nativeActionButton({ clicked: false, loading: false }, node.props);
  const plan = omit(button.props, ["ref", "actionFn", "close", "isSilent"]);
  if (!Object.hasOwn(node.props.buttonProps ?? {}, "onClick")) delete plan.onClick;
  return plan;
}
export function nativeActionButton(state, props) {
  let cursor = 0;
  const viewOps = {
    createElement: element,
    useRef: (value) => {
      if (cursor++ !== 0) return { current: value };
      return {
        get current() {
          return state.clicked;
        },
        set current(value) {
          state.clicked = value;
        },
      };
    },
    useEffect: () => {},
  };
  const useState = () => [
    state.loading,
    (value) => {
      state.loading = value;
      props.onLoading?.(value);
    },
  ];
  const NativeActionButton = (props) => {
    const {
      type,
      children,
      prefixCls,
      buttonProps,
      close,
      autoFocus,
      emitEvent,
      isSilent,
      quitOnNullishReturnValue,
      actionFn,
    } = props;
    const { onClick: buttonOnClick, ...restButtonProps } = buttonProps || {};
    const clickedRef = viewOps.useRef(false);
    const buttonRef = viewOps.useRef(null);
    const [loading, setLoading] = useState(false);
    const onInternalClose = (...args) => {
      close?.(...args);
    };
    viewOps.useEffect(() => {
      let timeoutId = null;
      if (autoFocus) {
        timeoutId = setTimeout(() => {
          buttonRef.current?.focus({
            preventScroll: true,
          });
        });
      }
      return () => {
        if (timeoutId) {
          clearTimeout(timeoutId);
        }
      };
    }, [autoFocus]);
    const handlePromiseOnOk = (returnValueOfOnOk) => {
      if (!isThenable(returnValueOfOnOk)) {
        return;
      }
      setLoading(true);
      returnValueOfOnOk.then(
        (...args) => {
          setLoading(false, true);
          onInternalClose.apply(void 0, args);
          clickedRef.current = false;
        },
        (e) => {
          // See: https://github.com/ant-design/ant-design/issues/6183
          setLoading(false, true);
          clickedRef.current = false;
          // Do not throw if is `await` mode
          if (isSilent?.()) {
            return;
          }
          return Promise.reject(e);
        },
      );
    };
    const onClick = (e) => {
      if (clickedRef.current) {
        return;
      }
      clickedRef.current = true;
      if (!actionFn) {
        onInternalClose();
        buttonOnClick?.(e);
        return;
      }
      let returnValueOfOnOk;
      if (emitEvent) {
        returnValueOfOnOk = actionFn(e);
        if (quitOnNullishReturnValue && !isThenable(returnValueOfOnOk)) {
          clickedRef.current = false;
          onInternalClose(e);
          buttonOnClick?.(e);
          return;
        }
      } else if (actionFn.length) {
        returnValueOfOnOk = actionFn(close);
        // https://github.com/ant-design/ant-design/issues/23358
        clickedRef.current = false;
      } else {
        returnValueOfOnOk = actionFn();
        if (!isThenable(returnValueOfOnOk)) {
          onInternalClose();
          buttonOnClick?.(e);
          return;
        }
      }
      buttonOnClick?.(e);
      handlePromiseOnOk(returnValueOfOnOk);
    };
    return viewOps.createElement(
      Button,
      {
        ...convertLegacyProps(type),
        onClick: onClick,
        loading: loading,
        prefixCls: prefixCls,
        ...restButtonProps,
        ref: buttonRef,
      },
      children,
    );
  };
  return NativeActionButton(props);
}
export function nativeActionClick(state, props, event) {
  nativeActionButton(state, props).props.onClick?.(event);
}
export function nativeDestroy(args = []) {
  let open = true,
    cancelArgs;
  const setOpen = (value) => {
    open = value;
  };
  const innerConfig = {
    onCancel: (_close, ...values) => {
      cancelArgs = values;
    },
  };
  const close = (...args) => {
    setOpen(false);
    const triggerCancel = args.some((param) => param?.triggerCancel);
    if (triggerCancel) {
      innerConfig.onCancel?.(() => {}, ...args.slice(1));
    }
  };
  close(...args);
  return { open, cancelArgs };
}
