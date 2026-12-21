const _CENTER_PLACEHOLDER = {
  left: "50%",
  top: "50%",
  width: 1,
  height: 1,
};
const defaultScrollIntoViewOptions = {
  block: "center",
  inline: "center",
};
function sourceGetPlacement(targetElement, placement, stepPlacement) {
  return stepPlacement ?? placement ?? (targetElement === null ? "center" : "bottom");
}
function isValidNumber(val) {
  return typeof val === "number" && !Number.isNaN(val);
}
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
function isConfigObj(closable) {
  return closable !== null && typeof closable === "object";
}
/**
 * Convert `closable` to ClosableConfig.
 * When `preset` is true, will auto fill ClosableConfig with default value.
 */
function getClosableConfig(closable, closeIcon, preset) {
  if (
    closable === false ||
    (closeIcon === false && (!isConfigObj(closable) || !isReactRenderable(closable.closeIcon)))
  ) {
    return null;
  }
  const mergedCloseIcon = typeof closeIcon !== "boolean" ? closeIcon : undefined;
  if (isConfigObj(closable)) {
    return {
      ...closable,
      closeIcon: closable.closeIcon ?? mergedCloseIcon,
    };
  }
  // When StepClosable no need auto fill, but RootClosable need this.
  return preset || closable || isReactRenderable(closeIcon)
    ? {
        closeIcon: mergedCloseIcon,
      }
    : "empty";
}
function targetElementOf(target) {
  return target === "unresolved" ? undefined : target === "none" ? null : true;
}
export function initialCurrent(defaultCurrent) {
  return defaultCurrent || 0;
}
export function closable(stepClosable, stepCloseIcon, closable, closeIcon) {
  return (() => {
    const stepClosableConfig = getClosableConfig(stepClosable, stepCloseIcon, false);
    const rootClosableConfig = getClosableConfig(closable, closeIcon, true);
    if (stepClosableConfig !== "empty") {
      return stepClosableConfig;
    }
    return rootClosableConfig;
  })();
}
const useClosable = closable;
export function resolve(props, mergedCurrent, internalOpen, targetState) {
  const {
    steps = [],
    mask = true,
    arrow = true,
    placement,
    scrollIntoViewOptions = defaultScrollIntoViewOptions,
    closeIcon,
    closable,
    getPopupContainer,
  } = props;
  const targetElement = targetElementOf(targetState);
  const mergedOpen =
    mergedCurrent < 0 || mergedCurrent >= steps.length ? false : (internalOpen ?? true);
  const {
    placement: stepPlacement,
    arrow: stepArrow,
    mask: stepMask,
    scrollIntoViewOptions: stepScrollIntoViewOptions = defaultScrollIntoViewOptions,
    closeIcon: stepCloseIcon,
    closable: stepClosable,
  } = steps[mergedCurrent] || {};
  const mergedClosable = useClosable(stepClosable, stepCloseIcon, closable, closeIcon);
  const mergedMask = mergedOpen && (stepMask ?? mask);
  const mergedScrollIntoViewOptions = stepScrollIntoViewOptions ?? scrollIntoViewOptions;
  const inlineMode = getPopupContainer === false;
  const mergedPlacement = sourceGetPlacement(targetElement, placement, stepPlacement);
  const mergedArrow = targetElement
    ? typeof stepArrow === "undefined"
      ? arrow
      : stepArrow
    : false;
  const arrowPointAtCenter = typeof mergedArrow === "object" ? mergedArrow.pointAtCenter : false;
  const mergedShowMask = typeof mergedMask === "boolean" ? mergedMask : !!mergedMask;
  const mergedMaskStyle = typeof mergedMask === "boolean" ? undefined : mergedMask;
  return {
    mergedOpen,
    mergedClosable,
    mergedMask,
    mergedScrollIntoViewOptions,
    mergedPlacement,
    mergedArrow,
    arrowPointAtCenter,
    mergedShowMask,
    mergedMaskStyle,
    inlineMode,
  };
}
export function reopen(state, mergedOpen) {
  const next = { ...state },
    result = { state: next },
    openRef = { current: state.wasOpen },
    setMergedCurrent = (value) => {
      result.resetCurrent = value;
    },
    setHasOpened = (value) => {
      next.hasOpened = value;
    };
  (() => {
    if (mergedOpen) {
      if (!openRef.current) {
        setMergedCurrent(0);
      }
      setHasOpened(true);
    }
    openRef.current = mergedOpen;
  })();
  next.wasOpen = openRef.current;
  return result;
}
export function shouldRender(target, hasOpened) {
  const targetElement = targetElementOf(target);
  return !(targetElement === undefined || !hasOpened);
}
export function panelIcon(closable, fallback) {
  return closable?.closeIcon || fallback;
}
export function getPlacement(target, placement, stepPlacement) {
  return sourceGetPlacement(targetElementOf(target), placement, stepPlacement);
}
export function inViewport(rect, viewport) {
  const window = { innerWidth: viewport.innerWidth, innerHeight: viewport.innerHeight },
    document = {
      documentElement: { clientWidth: viewport.clientWidth, clientHeight: viewport.clientHeight },
    };
  function isInViewPort(element) {
    const viewWidth = window.innerWidth || document.documentElement.clientWidth;
    const viewHeight = window.innerHeight || document.documentElement.clientHeight;
    const { top, right, bottom, left } = element.getBoundingClientRect();
    return top >= 0 && left >= 0 && right <= viewWidth && bottom <= viewHeight;
  }
  return isInViewPort({ getBoundingClientRect: () => rect });
}
export function shouldScroll(inlineMode, inView, open) {
  return !inlineMode && !inView && open;
}
export function position(rect, parentRect, inlineMode = false) {
  let posInfo = null;
  const targetElement = rect ? { getBoundingClientRect: () => rect } : null,
    placeholderRef = {
      current: { parentElement: parentRect ? { getBoundingClientRect: () => parentRect } : null },
    },
    setPosInfo = (next) => {
      posInfo = typeof next === "function" ? next(posInfo) : next;
    };
  (() => {
    if (targetElement) {
      const { left, top, width, height } = targetElement.getBoundingClientRect();
      const nextPosInfo = {
        left,
        top,
        width,
        height,
        radius: 0,
      };
      // If `inlineMode` we need cut off parent offset
      if (inlineMode) {
        const parentRect = placeholderRef.current?.parentElement?.getBoundingClientRect();
        if (parentRect) {
          nextPosInfo.left -= parentRect.left;
          nextPosInfo.top -= parentRect.top;
        }
      }
      setPosInfo((origin) => {
        if (JSON.stringify(origin) !== JSON.stringify(nextPosInfo)) {
          return nextPosInfo;
        }
        return origin;
      });
    } else {
      // Not exist target which means we just show in center
      setPosInfo(null);
    }
  })();
  return posInfo;
}
export function gap(posInfo, gap) {
  const getGapOffset = (index) =>
    (Array.isArray(gap?.offset) ? gap?.offset[index] : gap?.offset) ?? 6;
  return (() => {
    if (!posInfo) {
      return posInfo;
    }
    const gapOffsetX = getGapOffset(0);
    const gapOffsetY = getGapOffset(1);
    const gapRadius = isValidNumber(gap?.radius) ? gap?.radius : 2;
    return {
      left: posInfo.left - gapOffsetX,
      top: posInfo.top - gapOffsetY,
      width: posInfo.width + gapOffsetX * 2,
      height: posInfo.height + gapOffsetY * 2,
      radius: gapRadius,
    };
  })();
}
const KeyCode = {
  isEditableTarget: function isEditableTarget(e) {
    const target = e.target;
    if (!(target.isHTMLElement === true)) {
      return false;
    }
    const tagName = target.tagName;
    if (
      tagName === "INPUT" ||
      tagName === "TEXTAREA" ||
      tagName === "SELECT" ||
      target.isContentEditable
    ) {
      return true;
    }
    return false;
  },
};
function changeControls(_mergedCurrent, callbacks, result) {
  const setMergedCurrent = (value) => result.events.push({ type: "setCurrent", value }),
    onChange = callbacks?.change
      ? (current) => result.events.push({ type: "change", current })
      : undefined;
  const onInternalChange = (nextCurrent) => {
    setMergedCurrent(nextCurrent);
    onChange?.(nextCurrent);
  };
  return onInternalChange;
}
export function keyboard(mergedCurrent, total, keyboard, e, onChange = false) {
  const result = { events: [], preventDefault: false },
    steps = Array(total),
    onInternalChange = changeControls(mergedCurrent, { change: onChange }, result);
  e = {
    ...e,
    preventDefault() {
      result.preventDefault = true;
    },
  };
  ((e) => {
    // Ignore keyboard events from input-like elements to avoid interfering when typing
    if (KeyCode.isEditableTarget(e)) {
      return;
    }
    if (keyboard && e.key === "ArrowLeft") {
      if (mergedCurrent > 0) {
        e.preventDefault();
        onInternalChange(mergedCurrent - 1);
      }
      return;
    }
    if (keyboard && e.key === "ArrowRight") {
      if (mergedCurrent < steps.length - 1) {
        e.preventDefault();
        onInternalChange(mergedCurrent + 1);
      }
      return;
    }
  })(e);
  return result;
}
export function eventPlan(action, input) {
  const result = { events: [], preventDefault: false },
    mergedCurrent = input.current,
    keyboard = input.keyboard === undefined ? true : input.keyboard,
    mergedClosable = input.closable === undefined ? {} : input.closable,
    onInternalChange = changeControls(mergedCurrent, input.callbacks, result),
    setMergedOpen = (value) => result.events.push({ type: "setOpen", value }),
    onClose = input.callbacks?.close
      ? (current) => result.events.push({ type: "close", current })
      : undefined,
    onFinish = input.callbacks?.finish ? () => result.events.push({ type: "finish" }) : undefined;
  const handleClose = () => {
    setMergedOpen(false);
    onClose?.(mergedCurrent);
  };
  const handleEscClose = ({ event }) => {
    if (keyboard && mergedClosable !== null) {
      event.preventDefault();
      handleClose();
    }
  };
  if (action === "escape") {
    handleEscClose({
      event: {
        preventDefault() {
          result.preventDefault = true;
        },
      },
    });
    return result;
  }
  const styles = undefined,
    tourClassNames = undefined,
    mergedArrow = false,
    prefixCls = "",
    renderPanel = undefined,
    TourStep = {},
    viewOps = { createElement: (_type, props) => props },
    steps = Array(input.total),
    step = {};
  for (const [name, override] of Object.entries(input.overrides || {}))
    if (override) step[name] = () => result.events.push({ type: "step", name });
  steps[mergedCurrent] = step;
  const getPopupElement = () =>
    viewOps.createElement(
      TourStep,
      Object.assign(
        {
          styles: styles,
          classNames: tourClassNames,
          arrow: mergedArrow,
          key: "content",
          prefixCls: prefixCls,
          total: steps.length,
          renderPanel: renderPanel,
          onPrev: () => {
            onInternalChange(mergedCurrent - 1);
          },
          onNext: () => {
            onInternalChange(mergedCurrent + 1);
          },
          onClose: handleClose,
          current: mergedCurrent,
          onFinish: () => {
            handleClose();
            onFinish?.();
          },
        },
        steps[mergedCurrent],
        {
          closable: mergedClosable,
        },
      ),
    );
  const stepProps = getPopupElement();
  (() => {
    const { current, total, onPrev, onNext, onFinish, onClose } = stepProps,
      nextButtonProps = {
        onClick: input.nextButtonClick
          ? () => result.events.push({ type: "button", name: "next" })
          : undefined,
      },
      prevButtonProps = {
        onClick: input.prevButtonClick
          ? () => result.events.push({ type: "button", name: "prev" })
          : undefined,
      };
    const isLastStep = current === total - 1;
    const prevBtnClick = (e) => {
      onPrev?.();
      prevButtonProps?.onClick?.(e);
    };
    const nextBtnClick = (e) => {
      if (isLastStep) {
        onFinish?.();
      } else {
        onNext?.();
      }
      nextButtonProps?.onClick?.(e);
    };
    if (action === "prev") prevBtnClick();
    else if (action === "next") nextBtnClick();
    else if (action === "close") onClose?.();
    else throw Error("tour: unknown panel action");
  })();
  return result;
}
const COVER_PROPS = {
  fill: "transparent",
  pointerEvents: "auto",
};
export function maskCovers(pos) {
  return [
    Object.assign({}, COVER_PROPS, {
      x: "0",
      y: "0",
      width: "100%",
      height: Math.max(pos.top, 0),
    }),
    Object.assign({}, COVER_PROPS, {
      x: "0",
      y: "0",
      width: Math.max(pos.left, 0),
      height: "100%",
    }),
    Object.assign({}, COVER_PROPS, {
      x: "0",
      y: pos.top + pos.height,
      width: "100%",
      height: `calc(100% - ${pos.top + pos.height}px)`,
    }),
    Object.assign({}, COVER_PROPS, {
      x: pos.left + pos.width,
      y: "0",
      width: `calc(100% - ${pos.left + pos.width}px)`,
      height: "100%",
    }),
  ];
}
