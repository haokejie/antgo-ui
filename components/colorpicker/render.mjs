import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import {
  AggregationColor,
  decodeColor,
  encodeColor,
  genAlphaColor,
  generateColor,
  getColorAlpha,
  getGradientPercentColor,
  RcColor,
  readColor,
  restoreColor,
  snapshotColor,
} from "../../internal/colorengine/native_gen.mjs";

const useEvent = (fn) => fn,
  FORMAT_HEX = "hex",
  FORMAT_RGB = "rgb",
  FORMAT_HSB = "hsb",
  nativeLocale = {
    presetEmpty: "Empty",
    transparent: "Transparent",
    singleColor: "Single",
    gradientColor: "Gradient",
  };

import { classes as joinClasses } from "../../internal/browser/shared/classes.mjs";

function sourceRoot(props, session, locale) {
  const viewOps = session.viewOps,
    _useMemo = viewOps.useMemo,
    useLocale = () => [locale]; /**
   * Similar to `useState` but will use props value if provided.
   * From React 18, we do not need safe `useState` since it will not throw for unmounted update.
   * This hooks remove the `onChange` & `postState` logic since we only need basic merged state logic.
   */
  function useControlledState(defaultStateValue, value) {
    const [innerValue, setInnerValue] = session.value("useControlledState:458", defaultStateValue);
    const mergedValue = value !== undefined ? value : innerValue;
    session.layout(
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
  /**
   * Combine the `color` and `mode` to make sure sync of state.
   */
  function useModeColor(defaultValue, value, mode) {
    const [locale] = useLocale("ColorPicker");
    // ======================== Base ========================
    // Color
    const [mergedColor, setMergedColor] = session.scope("useModeColor:473", () =>
      useControlledState(defaultValue, value),
    );
    // Mode
    const [modeState, setModeState] = session.value("useModeColor:560", "single");
    const [modeOptionList, modeSet] = (() => {
      const list = (Array.isArray(mode) ? mode : [mode]).filter((m) => m);
      if (!list.length) {
        list.push("single");
      }
      const modes = new Set(list);
      const optionList = [];
      const pushOption = (modeType, localeTxt) => {
        if (modes.has(modeType)) {
          optionList.push({
            label: localeTxt,
            value: modeType,
          });
        }
      };
      pushOption("single", locale.singleColor);
      pushOption("gradient", locale.gradientColor);
      return [optionList, modes];
    })();
    // ======================== Post ========================
    // We need align `mode` with `color` state
    // >>>>> Color
    const [cacheColor, setCacheColor] = session.value("useModeColor:1366", null);
    const setColor = useEvent((nextColor) => {
      setCacheColor(nextColor);
      setMergedColor(nextColor);
    });
    const postColor = (() => {
      const colorObj = generateColor(mergedColor || "");
      // Use `cacheColor` in case the color is `cleared`
      return colorObj.equals(cacheColor) ? cacheColor : colorObj;
    })();
    // >>>>> Mode
    const postMode = (() => {
      if (modeSet.has(modeState)) {
        return modeState;
      }
      return modeOptionList[0]?.value;
    })();
    // ======================= Effect =======================
    // Dynamic update mode when color change
    session.effect("useModeColor:1949", () => {
      setModeState(postColor.isGradient() ? "gradient" : "single");
    }, [postColor]);
    // ======================= Return =======================
    return [postColor, setColor, postMode, setModeState, modeOptionList];
  }
  const {
    mode,
    value,
    defaultValue,
    format,
    defaultFormat,
    open,
    disabled,
    disabledAlpha = false,
    onFormatChange,
    onChange,
    onOpenChange,
    onChangeComplete,
  } = props;
  const mergedDisabled = !!disabled;
  const [internalPopupOpen, setPopupOpen] = session.scope("ColorPicker:3226", () =>
    useControlledState(false, open),
  );
  const popupOpen = !mergedDisabled && internalPopupOpen;
  const [formatValue, setFormatValue] = session.scope("ColorPicker:3357", () =>
    useControlledState(defaultFormat, format),
  );
  const triggerFormatChange = (newFormat) => {
    setFormatValue(newFormat);
    if (formatValue !== newFormat) {
      onFormatChange?.(newFormat);
    }
  };
  const triggerOpenChange = (open) => {
    if (!open || !mergedDisabled) {
      setPopupOpen(open);
      onOpenChange?.(open);
    }
  };
  // ================== Value & Mode =================
  const [mergedColor, setColor, modeState, setModeState, modeOptions] = session.scope(
    "ColorPicker:3825",
    () => useModeColor(defaultValue, value, mode),
  );
  const isAlphaColor = getColorAlpha(mergedColor) < 100;
  // ==================== Change =====================
  // To enhance user experience, we cache the gradient color when switch from gradient to single
  // If user not modify single color, we will use the cached gradient color.
  const [cachedGradientColor, setCachedGradientColor] = session.value("ColorPicker:4238", null);
  const onInternalChangeComplete = (color) => {
    if (onChangeComplete) {
      let changeColor = generateColor(color);
      // ignore alpha color
      if (disabledAlpha && isAlphaColor) {
        changeColor = genAlphaColor(color);
      }
      onChangeComplete(changeColor);
    }
  };
  const onInternalChange = (data, changeFromPickerDrag) => {
    let color = generateColor(data);
    // ignore alpha color
    if (disabledAlpha && isAlphaColor) {
      color = genAlphaColor(color);
    }
    setColor(color);
    setCachedGradientColor(null);
    // Trigger change event
    if (onChange) {
      onChange(color, color.toCssString());
    }
    // Only for drag-and-drop color picking
    if (!changeFromPickerDrag) {
      onInternalChangeComplete(color);
    }
  };
  // =================== Gradient ====================
  const [activeIndex, setActiveIndex] = session.value("ColorPicker:5133", 0);
  const [gradientDragging, setGradientDragging] = session.value("ColorPicker:5202", false);
  // Mode change should also trigger color change
  const onInternalModeChange = (newMode) => {
    setModeState(newMode);
    if (newMode === "single" && mergedColor.isGradient()) {
      setActiveIndex(0);
      onInternalChange(new AggregationColor(mergedColor.getColors()[0].color));
      // Should after `onInternalChange` since it will clear the cached color
      setCachedGradientColor(mergedColor);
    } else if (newMode === "gradient" && !mergedColor.isGradient()) {
      const baseColor = isAlphaColor ? genAlphaColor(mergedColor) : mergedColor;
      onInternalChange(
        new AggregationColor(
          cachedGradientColor || [
            {
              percent: 0,
              color: baseColor,
            },
            {
              percent: 100,
              color: baseColor,
            },
          ],
        ),
      );
    }
  };
  return {
    mergedColor,
    popupOpen,
    internalPopupOpen,
    formatValue,
    modeState,
    modeOptions,
    activeIndex,
    gradientDragging,
    triggerFormatChange,
    triggerOpenChange,
    onInternalChange,
    onInternalChangeComplete,
    onInternalModeChange,
    setActiveIndex,
    setGradientDragging,
  };
}
function panelSources(session, context, locale, background) {
  const viewOps = session.viewOps,
    _useState = viewOps.useState,
    _useEffect = viewOps.useEffect,
    _useMemo = viewOps.useMemo,
    useContext = () => context,
    useLocale = () => [locale],
    useToken = () => [null, { colorBgElevated: background }],
    PanelPickerContext = {},
    Input = "__input",
    InputNumber = "__number",
    Select = "__select",
    Segmented = "__segmented",
    ColorClear = "__clear",
    ColorInput = "__input-group",
    ColorHsbInput = "__hsb",
    ColorRgbInput = "__rgb",
    ColorHexInput = "__hex",
    ColorAlphaInput = "__alpha",
    ColorSteppers = "__stepper",
    GradientColorBar = "__gradient",
    GradientColorSlider = "__gradient-slider",
    RcColorPicker = "__rc-picker",
    ColorSlider = "__color-slider",
    ColorBlock = "__block",
    Collapse = "__collapse";
  /**
   * Similar to `useState` but will use props value if provided.
   * From React 18, we do not need safe `useState` since it will not throw for unmounted update.
   * This hooks remove the `onChange` & `postState` logic since we only need basic merged state logic.
   */
  function useControlledState(defaultStateValue, value) {
    const [innerValue, setInnerValue] = session.value("useControlledState:458", defaultStateValue);
    const mergedValue = value !== undefined ? value : innerValue;
    session.layout(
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
    return session.reducer("useForceUpdate:73", (ori) => ori + 1, 0);
  };
  const getRoundNumber = (value) => Math.round(Number(value || 0));
  const toHexFormat = (value, alpha) =>
    value?.replace(/[^0-9a-f]/gi, "").slice(0, alpha ? 8 : 6) || "";
  const isFunction = (value) => typeof value === "function",
    pickAttrs = () => ({});
  const components = {
    slider: ColorSlider,
  };
  function PanelPickerSource() {
    const panelPickerContext = useContext(PanelPickerContext);
    const {
      mode,
      onModeChange,
      modeOptions,
      prefixCls,
      allowClear,
      value,
      disabledAlpha,
      onChange,
      onClear,
      onChangeComplete,
      activeIndex,
      gradientDragging,
      ...injectProps
    } = panelPickerContext;
    // ============================ Colors ============================
    const colors = (() => {
      if (!value.cleared) {
        return value.getColors();
      }
      return [
        {
          percent: 0,
          color: new AggregationColor(""),
        },
        {
          percent: 100,
          color: new AggregationColor(""),
        },
      ];
    })();
    // ========================= Single Color =========================
    const isSingle = !value.isGradient();
    // We cache the point color in case user drag the gradient point across another one
    const [lockedColor, setLockedColor] = session.value("PanelPicker:1630", value);
    // Use layout effect here since `useEffect` will cause a blink when mouseDown
    session.layout("PanelPicker:1653", () => {
      if (!isSingle) {
        setLockedColor(colors[activeIndex]?.color);
      }
    }, [isSingle, colors, gradientDragging, activeIndex]);
    const activeColor = (() => {
      if (isSingle) {
        return value;
      }
      // Use cache when dragging. User can not operation panel when dragging.
      if (gradientDragging) {
        return lockedColor;
      }
      return colors[activeIndex]?.color;
    })();
    // ========================= Picker Color =========================
    const [pickerColor, setPickerColor] = session.value("PanelPicker:2345", activeColor);
    const [forceSync, setForceSync] = session.scope("PanelPicker:2410", () => useForceUpdate());
    const mergedPickerColor = pickerColor?.equals(activeColor) ? activeColor : pickerColor;
    session.layout("PanelPicker:2518", () => {
      setPickerColor(activeColor);
    }, [forceSync, activeColor?.toHexString()]);
    // ============================ Change ============================
    const fillColor = (nextColor, info) => {
      let submitColor = generateColor(nextColor);
      // Fill alpha color to 100% if origin is cleared color
      if (value.cleared) {
        const rgb = submitColor.toRgb();
        // Auto fill color if origin is `0/0/0` to enhance user experience
        if (!rgb.r && !rgb.g && !rgb.b && info) {
          const { type: infoType, value: infoValue = 0 } = info;
          submitColor = new AggregationColor({
            h: infoType === "hue" ? infoValue : 0,
            s: 1,
            b: 1,
            a: infoType === "alpha" ? infoValue / 100 : 1,
          });
        } else {
          submitColor = genAlphaColor(submitColor);
        }
      }
      if (mode === "single") {
        return submitColor;
      }
      const nextColors = Array.from(colors);
      nextColors[activeIndex] = {
        ...nextColors[activeIndex],
        color: submitColor,
      };
      return new AggregationColor(nextColors);
    };
    const onPickerChange = (colorValue, fromPicker, info) => {
      const nextColor = fillColor(colorValue, info);
      setPickerColor(nextColor.isGradient() ? nextColor.getColors()[activeIndex].color : nextColor);
      onChange(nextColor, fromPicker);
    };
    const onInternalChangeComplete = (nextColor, info) => {
      // Trigger complete event
      onChangeComplete(fillColor(nextColor, info));
      // Back of origin color in case in controlled
      // This will set after `onChangeComplete` to avoid `setState` trigger rerender
      // which will make `fillColor` get wrong `color.cleared` state
      setForceSync();
    };
    const onInputChange = (colorValue) => {
      onChange(fillColor(colorValue));
    };
    // ============================ Render ============================
    // Operation bar
    let operationNode = null;
    const showMode = modeOptions.length > 1;
    if (allowClear || showMode) {
      operationNode = viewOps.createElement(
        "div",
        {
          className: `${prefixCls}-operation`,
        },
        showMode &&
          viewOps.createElement(Segmented, {
            size: "small",
            options: modeOptions,
            value: mode,
            onChange: onModeChange,
          }),
        viewOps.createElement(ColorClear, {
          prefixCls: prefixCls,
          value: value,
          onChange: (clearColor) => {
            onChange(clearColor);
            onClear?.();
          },
          ...injectProps,
        }),
      );
    }
    return {
      node: viewOps.createElement(
        viewOps.Fragment,
        null,
        operationNode,
        viewOps.createElement(GradientColorBar, {
          ...panelPickerContext,
          colors: colors,
        }),
        viewOps.createElement(RcColorPicker, {
          prefixCls: prefixCls,
          value: mergedPickerColor?.toHsb(),
          disabledAlpha: disabledAlpha,
          onChange: (colorValue, info) => {
            onPickerChange(colorValue, true, info);
          },
          onChangeComplete: (colorValue, info) => {
            onInternalChangeComplete(colorValue, info);
          },
          components: components,
        }),
        viewOps.createElement(ColorInput, {
          value: activeColor,
          onChange: onInputChange,
          prefixCls: prefixCls,
          disabledAlpha: disabledAlpha,
          ...injectProps,
        }),
      ),
      colors,
      activeColor,
      mergedPickerColor,
    };
  }
  function sortColors(colors) {
    return Array.from(colors).sort((a, b) => a.percent - b.percent);
  }
  const GradientSource = (props) => {
    const {
      prefixCls,
      mode,
      onChange,
      onChangeComplete,
      onActive,
      activeIndex,
      onGradientDragging,
      colors,
    } = props;
    const isGradient = mode === "gradient";
    // ============================= Colors =============================
    const colorList = colors.map((info) => ({
      percent: info.percent,
      color: info.color.toRgbString(),
    }));
    const values = colorList.map((info) => info.percent);
    // ============================== Drag ==============================
    const colorsRef = session.ref("GradientColorBar:1083", colorList);
    // Record current colors
    const onDragStart = ({ rawValues, draggingIndex, draggingValue }) => {
      if (rawValues.length > colorList.length) {
        // Add new node
        const newPointColor = getGradientPercentColor(colorList, draggingValue);
        const nextColors = Array.from(colorList);
        nextColors.splice(draggingIndex, 0, {
          percent: draggingValue,
          color: newPointColor,
        });
        colorsRef.current = nextColors;
      } else {
        colorsRef.current = colorList;
      }
      onGradientDragging(true);
      onChange(new AggregationColor(sortColors(colorsRef.current)), true);
    };
    // Adjust color when dragging
    const onDragChange = ({ deleteIndex, draggingIndex, draggingValue }) => {
      let nextColors = Array.from(colorsRef.current);
      if (deleteIndex !== -1) {
        nextColors.splice(deleteIndex, 1);
      } else {
        nextColors[draggingIndex] = {
          ...nextColors[draggingIndex],
          percent: draggingValue,
        };
        nextColors = sortColors(nextColors);
      }
      onChange(new AggregationColor(nextColors), true);
    };
    // ============================== Key ===============================
    const onKeyDelete = (index) => {
      if (colorList.length <= 2) {
        return;
      }
      const nextColors = Array.from(colorList);
      nextColors.splice(index, 1);
      if (activeIndex >= nextColors.length) {
        onActive(nextColors.length - 1);
      }
      const nextColor = new AggregationColor(nextColors);
      onChange(nextColor);
      onChangeComplete(nextColor);
    };
    // ============================= Change =============================
    const onInternalChangeComplete = (nextValues) => {
      onChangeComplete(new AggregationColor(colorList));
      // Reset `activeIndex` if out of range
      if (activeIndex >= nextValues.length) {
        onActive(nextValues.length - 1);
      }
      onGradientDragging(false);
    };
    // ============================= Render =============================
    if (!isGradient) {
      return null;
    }
    return viewOps.createElement(GradientColorSlider, {
      min: 0,
      max: 100,
      prefixCls: prefixCls,
      className: `${prefixCls}-gradient-slider`,
      colors: colorList,
      color: null,
      value: values,
      range: true,
      onChangeComplete: onInternalChangeComplete,
      disabled: false,
      type: "gradient",
      // Active
      activeIndex: activeIndex,
      onActive: onActive,
      // Drag
      onDragStart: onDragStart,
      onDragChange: onDragChange,
      onKeyDelete: onKeyDelete,
    });
  };
  const selectOptions = [FORMAT_HEX, FORMAT_HSB, FORMAT_RGB].map((format) => ({
    value: format,
    label: format.toUpperCase(),
  }));
  function InputSource(props) {
    const { prefixCls, format, value, disabledAlpha, onFormatChange, onChange, disabledFormat } =
      props;
    const [colorFormat, setColorFormat] = session.scope("ColorInput:728", () =>
      useControlledState(FORMAT_HEX, format),
    );
    const colorInputPrefixCls = `${prefixCls}-input`;
    const triggerFormatChange = (newFormat) => {
      setColorFormat(newFormat);
      onFormatChange?.(newFormat);
    };
    const steppersNode = (() => {
      const inputProps = {
        value,
        prefixCls,
        onChange,
      };
      switch (colorFormat) {
        case FORMAT_HSB:
          return viewOps.createElement(ColorHsbInput, {
            ...inputProps,
          });
        case FORMAT_RGB:
          return viewOps.createElement(ColorRgbInput, {
            ...inputProps,
          });
        // case FORMAT_HEX:
        default:
          return viewOps.createElement(ColorHexInput, {
            ...inputProps,
          });
      }
    })();
    return {
      node: viewOps.createElement(
        "div",
        {
          className: `${colorInputPrefixCls}-container`,
        },
        !disabledFormat &&
          viewOps.createElement(Select, {
            value: colorFormat,
            variant: "borderless",
            getPopupContainer: (current) => current,
            popupMatchSelectWidth: 68,
            placement: "bottomRight",
            onChange: triggerFormatChange,
            className: `${prefixCls}-format-select`,
            size: "small",
            options: selectOptions,
          }),
        viewOps.createElement(
          "div",
          {
            className: colorInputPrefixCls,
          },
          steppersNode,
        ),
        !disabledAlpha &&
          viewOps.createElement(ColorAlphaInput, {
            prefixCls: prefixCls,
            value: value,
            onChange: onChange,
          }),
      ),
      colorFormat,
    };
  }
  const hexReg = /(^#[\da-f]{6}$)|(^#[\da-f]{8}$)/i;
  const isHexString = (hex) => hexReg.test(`#${hex}`);
  const HexSource = ({ prefixCls, value, onChange }) => {
    const colorHexInputPrefixCls = `${prefixCls}-hex-input`;
    const [hexValue, setHexValue] = session.value("ColorHexInput:447", () =>
      value ? toHexFormat(value.toHexString()) : undefined,
    );
    // Update step value
    session.effect("ColorHexInput:517", () => {
      if (value) {
        setHexValue(toHexFormat(value.toHexString()));
      }
    }, [value]);
    const handleHexChange = (e) => {
      const originValue = e.target.value;
      setHexValue(toHexFormat(originValue));
      if (isHexString(toHexFormat(originValue, true))) {
        onChange?.(generateColor(originValue));
      }
    };
    return viewOps.createElement(Input, {
      className: colorHexInputPrefixCls,
      value: hexValue,
      prefix: "#",
      onChange: handleHexChange,
      size: "small",
    });
  };
  const RgbSource = ({ prefixCls, value, onChange }) => {
    const colorRgbInputPrefixCls = `${prefixCls}-rgb-input`;
    const [internalValue, setInternalValue] = session.value("ColorRgbInput:310", () =>
      generateColor(value || "#000"),
    );
    const rgbValue = value || internalValue;
    const handleRgbChange = (step, type) => {
      const rgb = rgbValue.toRgb();
      rgb[type] = step || 0;
      const genColor = generateColor(rgb);
      setInternalValue(genColor);
      onChange?.(genColor);
    };
    return viewOps.createElement(
      "div",
      {
        className: colorRgbInputPrefixCls,
      },
      viewOps.createElement(ColorSteppers, {
        max: 255,
        min: 0,
        value: Number(rgbValue.toRgb().r),
        prefixCls: prefixCls,
        className: colorRgbInputPrefixCls,
        onChange: (step) => handleRgbChange(Number(step), "r"),
      }),
      viewOps.createElement(ColorSteppers, {
        max: 255,
        min: 0,
        value: Number(rgbValue.toRgb().g),
        prefixCls: prefixCls,
        className: colorRgbInputPrefixCls,
        onChange: (step) => handleRgbChange(Number(step), "g"),
      }),
      viewOps.createElement(ColorSteppers, {
        max: 255,
        min: 0,
        value: Number(rgbValue.toRgb().b),
        prefixCls: prefixCls,
        className: colorRgbInputPrefixCls,
        onChange: (step) => handleRgbChange(Number(step), "b"),
      }),
    );
  };
  const HsbSource = ({ prefixCls, value, onChange }) => {
    const colorHsbInputPrefixCls = `${prefixCls}-hsb-input`;
    const [internalValue, setInternalValue] = session.value("ColorHsbInput:326", () =>
      generateColor(value || "#000"),
    );
    const hsbValue = value || internalValue;
    const handleHsbChange = (step, type) => {
      const hsb = hsbValue.toHsb();
      hsb[type] = type === "h" ? step : (step || 0) / 100;
      const genColor = generateColor(hsb);
      setInternalValue(genColor);
      onChange?.(genColor);
    };
    return viewOps.createElement(
      "div",
      {
        className: colorHsbInputPrefixCls,
      },
      viewOps.createElement(ColorSteppers, {
        max: 360,
        min: 0,
        value: Number(hsbValue.toHsb().h),
        prefixCls: prefixCls,
        className: colorHsbInputPrefixCls,
        formatter: (step) => getRoundNumber(step || 0).toString(),
        onChange: (step) => handleHsbChange(Number(step), "h"),
      }),
      viewOps.createElement(ColorSteppers, {
        max: 100,
        min: 0,
        value: Number(hsbValue.toHsb().s) * 100,
        prefixCls: prefixCls,
        className: colorHsbInputPrefixCls,
        formatter: (step) => `${getRoundNumber(step || 0)}%`,
        onChange: (step) => handleHsbChange(Number(step), "s"),
      }),
      viewOps.createElement(ColorSteppers, {
        max: 100,
        min: 0,
        value: Number(hsbValue.toHsb().b) * 100,
        prefixCls: prefixCls,
        className: colorHsbInputPrefixCls,
        formatter: (step) => `${getRoundNumber(step || 0)}%`,
        onChange: (step) => handleHsbChange(Number(step), "b"),
      }),
    );
  };
  const AlphaSource = ({ prefixCls, value, onChange }) => {
    const colorAlphaInputPrefixCls = `${prefixCls}-alpha-input`;
    const [internalValue, setInternalValue] = session.value("ColorAlphaInput:331", () =>
      generateColor(value || "#000"),
    );
    const alphaValue = value || internalValue;
    const handleAlphaChange = (step) => {
      const hsba = alphaValue.toHsb();
      hsba.a = (step || 0) / 100;
      const genColor = generateColor(hsba);
      setInternalValue(genColor);
      onChange?.(genColor);
    };
    return viewOps.createElement(ColorSteppers, {
      value: getColorAlpha(alphaValue),
      prefixCls: prefixCls,
      formatter: (step) => `${step}%`,
      className: colorAlphaInputPrefixCls,
      onChange: handleAlphaChange,
    });
  };
  const StepperSource = ({
    prefixCls,
    min = 0,
    max = 100,
    value,
    onChange,
    className,
    formatter,
  }) => {
    const colorSteppersPrefixCls = `${prefixCls}-steppers`;
    const [internalValue, setInternalValue] = session.value("ColorSteppers:348", 0);
    const stepValue = !Number.isNaN(value) ? value : internalValue;
    return viewOps.createElement(InputNumber, {
      className: joinClasses(colorSteppersPrefixCls, className),
      min: min,
      max: max,
      value: stepValue,
      formatter: formatter,
      size: "small",
      onChange: (step) => {
        setInternalValue(step || 0);
        onChange?.(step);
      },
    });
  };
  const ClearSource = ({ prefixCls, value, onChange, className, style, disabled }) => {
    const onClick = () => {
      if (disabled) {
        return;
      }
      if (onChange && value && !value.cleared) {
        const hsba = value.toHsb();
        hsba.a = 0;
        const genColor = generateColor(hsba);
        genColor.cleared = true;
        onChange(genColor);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onClick();
      }
    };
    return viewOps.createElement("div", {
      role: "button",
      "aria-label": "Clear color",
      "aria-disabled": disabled || undefined,
      tabIndex: disabled ? -1 : 0,
      className: joinClasses(`${prefixCls}-clear`, className, {
        [`${prefixCls}-clear-disabled`]: disabled,
      }),
      style: style,
      onClick: onClick,
      onKeyDown: onKeyDown,
    });
  };
  const TriggerSource = (props, ref) => {
    const {
      color,
      prefixCls,
      open,
      disabled,
      format,
      className,
      style,
      classNames,
      styles,
      showText,
      activeIndex,
      ...rest
    } = props;
    const colorTriggerPrefixCls = `${prefixCls}-trigger`;
    const colorTextPrefixCls = `${colorTriggerPrefixCls}-text`;
    const colorTextCellPrefixCls = `${colorTextPrefixCls}-cell`;
    const [locale] = useLocale("ColorPicker");
    // ============================== Text ==============================
    const desc = (() => {
      if (!showText) {
        return "";
      }
      if (isFunction(showText)) {
        return showText(color);
      }
      if (color.cleared) {
        return locale.transparent;
      }
      if (color.isGradient()) {
        return color.getColors().map((c, index) => {
          const inactive = activeIndex !== -1 && activeIndex !== index;
          return viewOps.createElement(
            "span",
            {
              key: index,
              className: joinClasses(
                colorTextCellPrefixCls,
                inactive && `${colorTextCellPrefixCls}-inactive`,
              ),
            },
            c.color.toRgbString(),
            " ",
            c.percent,
            "%",
          );
        });
      }
      const hexString = color.toHexString().toUpperCase();
      const alpha = getColorAlpha(color);
      switch (format) {
        case "rgb":
          return color.toRgbString();
        case "hsb":
          return color.toHsbString();
        // case 'hex':
        default:
          return alpha < 100 ? `${hexString.slice(0, 7)},${alpha}%` : hexString;
      }
    })();
    // ============================= Render =============================
    const containerNode = color.cleared
      ? viewOps.createElement(ColorClear, {
          prefixCls: prefixCls,
          className: classNames.body,
          style: styles.body,
          disabled: disabled,
        })
      : viewOps.createElement(ColorBlock, {
          prefixCls: prefixCls,
          color: color.toCssString(),
          className: classNames.body,
          innerClassName: classNames.content,
          style: styles.body,
          innerStyle: styles.content,
        });
    return viewOps.createElement(
      "div",
      {
        ref: ref,
        className: joinClasses(colorTriggerPrefixCls, className, classNames.root, {
          [`${colorTriggerPrefixCls}-active`]: open,
          [`${colorTriggerPrefixCls}-disabled`]: disabled,
        }),
        style: {
          ...styles.root,
          ...style,
        },
        ...pickAttrs(rest),
      },
      containerNode,
      showText &&
        viewOps.createElement(
          "div",
          {
            className: joinClasses(colorTextPrefixCls, classNames.description),
            style: styles.description,
          },
          desc,
        ),
    );
  };
  const genPresetColor = (list) =>
    list.map((value) => ({
      ...value,
      colors: value.colors.map(generateColor),
    }));
  const isBright = (value, bgColorToken) => {
    const { r, g, b, a } = value.toRgb();
    const hsv = new RcColor(value.toRgbString()).onBackground(bgColorToken).toHsv();
    if (a <= 0.5) {
      // Adapted to dark mode
      return hsv.v > 0.5;
    }
    return r * 0.299 + g * 0.587 + b * 0.114 > 192;
  };
  const genCollapsePanelKey = (preset, index) => {
    const mergedKey = preset.key ?? index;
    return `panel-${mergedKey}`;
  };
  const PresetsSource = ({ prefixCls, presets, value: color, onChange }) => {
    const [locale] = useLocale("ColorPicker");
    const [, token] = useToken();
    const presetsValue = genPresetColor(presets);
    const colorPresetsPrefixCls = `${prefixCls}-presets`;
    const activeKeys = presetsValue.reduce((acc, preset, index) => {
      const { defaultOpen = true } = preset;
      if (defaultOpen) {
        acc.push(genCollapsePanelKey(preset, index));
      }
      return acc;
    }, []);
    const handleClick = (colorValue) => {
      onChange?.(colorValue);
    };
    const items = presetsValue.map((preset, index) => ({
      key: genCollapsePanelKey(preset, index),
      label: viewOps.createElement(
        "div",
        {
          className: `${colorPresetsPrefixCls}-label`,
        },
        preset?.label,
      ),
      children: viewOps.createElement(
        "div",
        {
          className: `${colorPresetsPrefixCls}-items`,
        },
        Array.isArray(preset?.colors) && preset.colors?.length > 0
          ? preset.colors.map((presetColor, index) => {
              const colorInst = generateColor(presetColor);
              return viewOps.createElement(ColorBlock, {
                key: `preset-${index}-${presetColor.toHexString()}`,
                color: colorInst.toCssString(),
                prefixCls: prefixCls,
                className: joinClasses(`${colorPresetsPrefixCls}-color`, {
                  [`${colorPresetsPrefixCls}-color-checked`]:
                    presetColor.toCssString() === color?.toCssString(),
                  [`${colorPresetsPrefixCls}-color-bright`]: isBright(
                    presetColor,
                    token.colorBgElevated,
                  ),
                }),
                onClick: () => handleClick(presetColor),
              });
            })
          : viewOps.createElement(
              "span",
              {
                className: `${colorPresetsPrefixCls}-empty`,
              },
              locale.presetEmpty,
            ),
      ),
    }));
    return viewOps.createElement(
      "div",
      {
        className: colorPresetsPrefixCls,
      },
      viewOps.createElement(Collapse, {
        defaultActiveKey: activeKeys,
        ghost: true,
        items: items,
      }),
    );
  };
  const Slider = "__public-slider",
    SliderInternalContext = { Provider: "__slider-provider" },
    UnstableContext = { Provider: "__unstable-provider" };
  const SliderSource = (props) => {
    const {
      prefixCls,
      colors,
      type,
      color,
      range = false,
      className,
      activeIndex,
      onActive,
      onDragStart,
      onDragChange,
      onKeyDelete,
      ...restProps
    } = props;
    const sliderProps = {
      ...restProps,
      track: false,
    };
    // ========================== Background ==========================
    const linearCss = (() => {
      const colorsStr = colors.map((c) => `${c.color} ${c.percent}%`).join(", ");
      return `linear-gradient(90deg, ${colorsStr})`;
    })();
    const pointColor = (() => {
      if (!color || !type) {
        return null;
      }
      if (type === "alpha") {
        return color.toRgbString();
      }
      return `hsl(${color.toHsb().h}, 100%, 50%)`;
    })();
    // ======================= Context: Slider ========================
    const onInternalDragStart = useEvent(onDragStart);
    const onInternalDragChange = useEvent(onDragChange);
    const unstableContext = {
      onDragStart: onInternalDragStart,
      onDragChange: onInternalDragChange,
    };
    // ======================= Context: Render ========================
    const handleRender = useEvent((ori, info) => {
      const { onFocus, style, className: handleCls, onKeyDown } = ori.props;
      // Point Color
      const mergedStyle = {
        ...style,
      };
      if (type === "gradient") {
        mergedStyle.background = getGradientPercentColor(colors, info.value);
      }
      return viewOps.cloneElement(ori, {
        onFocus: (e) => {
          onActive?.(info.index);
          onFocus?.(e);
        },
        style: mergedStyle,
        className: joinClasses(handleCls, {
          [`${prefixCls}-slider-handle-active`]: activeIndex === info.index,
        }),
        onKeyDown: (e) => {
          if ((e.key === "Delete" || e.key === "Backspace") && onKeyDelete) {
            onKeyDelete(info.index);
          }
          onKeyDown?.(e);
        },
      });
    });
    const sliderContext = {
      direction: "ltr",
      handleRender,
    };
    // ============================ Render ============================
    return viewOps.createElement(
      SliderInternalContext.Provider,
      {
        value: sliderContext,
      },
      viewOps.createElement(
        UnstableContext.Provider,
        {
          value: unstableContext,
        },
        viewOps.createElement(Slider, {
          ...sliderProps,
          className: joinClasses(className, `${prefixCls}-slider`),
          tooltip: {
            open: false,
          },
          range: {
            editable: range,
            minCount: 2,
          },
          styles: {
            rail: {
              background: linearCss,
            },
            handle: pointColor
              ? {
                  background: pointColor,
                }
              : {},
          },
          classNames: {
            rail: `${prefixCls}-slider-rail`,
            handle: `${prefixCls}-slider-handle`,
          },
        }),
      ),
    );
  };
  return {
    PanelPickerSource,
    GradientSource,
    InputSource,
    HexSource,
    RgbSource,
    HsbSource,
    AlphaSource,
    StepperSource,
    ClearSource,
    TriggerSource,
    PresetsSource,
    SliderSource,
  };
}
function rcSources(session) {
  const viewOps = session.viewOps,
    _useMemo = viewOps.useMemo,
    _useRef = viewOps.useRef,
    _forwardRef = (fn) => fn,
    Color = RcColor,
    ColorPickerPrefixCls = "rc-color-picker",
    ColorBlock = "__block",
    Picker = "__palette",
    Slider = "__rc-slider",
    Handler = "__handler",
    Palette = "__palette-bg",
    Transform = "__transform",
    useComponent = () => [Slider],
    _extends = Object.assign;
  /**
   * Similar to `useState` but will use props value if provided.
   * From React 18, we do not need safe `useState` since it will not throw for unmounted update.
   * This hooks remove the `onChange` & `postState` logic since we only need basic merged state logic.
   */
  function useControlledState(defaultStateValue, value) {
    const [innerValue, setInnerValue] = session.value("useControlledState:458", defaultStateValue);
    const mergedValue = value !== undefined ? value : innerValue;
    session.layout(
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
  const generateColor = (color) => {
    if (color instanceof Color) {
      return color;
    }
    return new Color(color);
  };
  const defaultColor = generateColor("#1677ff");
  const calculateColor = (props) => {
    const { offset, targetRef, containerRef, color, type } = props;
    const { width, height } = containerRef.current.getBoundingClientRect();
    const { width: targetWidth, height: targetHeight } = targetRef.current.getBoundingClientRect();
    const centerOffsetX = targetWidth / 2;
    const centerOffsetY = targetHeight / 2;
    const saturation = (offset.x + centerOffsetX) / width;
    const bright = 1 - (offset.y + centerOffsetY) / height;
    const hsb = color.toHsb();
    const alphaOffset = saturation;
    const hueOffset = ((offset.x + centerOffsetX) / width) * 360;
    if (type) {
      switch (type) {
        case "hue":
          return generateColor({
            ...hsb,
            h: Math.max(hueOffset, 0),
          });
        case "alpha":
          return generateColor({
            ...hsb,
            a: Math.max(alphaOffset, 0),
          });
      }
    }
    return generateColor({
      h: hsb.h,
      s: Math.max(saturation, 0),
      b: Math.min(bright, 1),
      a: hsb.a,
    });
  };
  const calcOffset = (color, type) => {
    const hsb = color.toHsb();
    switch (type) {
      case "hue":
        return {
          x: (hsb.h / 360) * 100,
          y: 50,
        };
      case "alpha":
        return {
          x: color.a * 100,
          y: 50,
        };
      // Picker panel
      default:
        return {
          x: hsb.s * 100,
          y: (1 - hsb.b) * 100,
        };
    }
  };
  const useColorState = (defaultValue, value) => {
    const [mergedValue, setValue] = session.scope("useColorState:213", () =>
      useControlledState(defaultValue, value),
    );
    const color = generateColor(mergedValue);
    return [color, setValue];
  };
  function useColorDrag(props) {
    const {
      targetRef,
      containerRef,
      direction,
      onDragChange,
      onDragChangeComplete,
      calculate,
      color,
      disabledDrag,
    } = props;
    const [offsetValue, setOffsetValue] = session.value("useColorDrag:669", {
      x: 0,
      y: 0,
    });
    const mouseMoveRef = session.ref("useColorDrag:728", null);
    const mouseUpRef = session.ref("useColorDrag:763", null);
    // Always get position from `color`
    session.effect("useColorDrag:777", () => {
      setOffsetValue(calculate());
    }, [color]);
    session.effect(
      "useColorDrag:884",
      () => () => {
        document.removeEventListener("mousemove", mouseMoveRef.current);
        document.removeEventListener("mouseup", mouseUpRef.current);
        document.removeEventListener("touchmove", mouseMoveRef.current);
        document.removeEventListener("touchend", mouseUpRef.current);
        mouseMoveRef.current = null;
        mouseUpRef.current = null;
      },
      [],
    );
    const updateOffset = (e) => {
      const { pageX, pageY } = getPosition(e);
      const { x: rectX, y: rectY, width, height } = containerRef.current.getBoundingClientRect();
      const { width: targetWidth, height: targetHeight } =
        targetRef.current.getBoundingClientRect();
      const centerOffsetX = targetWidth / 2;
      const centerOffsetY = targetHeight / 2;
      const offsetX = Math.max(0, Math.min(pageX - rectX, width)) - centerOffsetX;
      const offsetY = Math.max(0, Math.min(pageY - rectY, height)) - centerOffsetY;
      const calcOffset = {
        x: offsetX,
        y: direction === "x" ? offsetValue.y : offsetY,
      };
      // Exclusion of boundary cases
      if ((targetWidth === 0 && targetHeight === 0) || targetWidth !== targetHeight) {
        return false;
      }
      onDragChange?.(calcOffset);
    };
    const onDragMove = (e) => {
      e.preventDefault();
      updateOffset(e);
    };
    const onDragStop = (e) => {
      e.preventDefault();
      document.removeEventListener("mousemove", mouseMoveRef.current);
      document.removeEventListener("mouseup", mouseUpRef.current);
      document.removeEventListener("touchmove", mouseMoveRef.current);
      document.removeEventListener("touchend", mouseUpRef.current);
      mouseMoveRef.current = null;
      mouseUpRef.current = null;
      onDragChangeComplete?.();
    };
    const onDragStart = (e) => {
      // https://github.com/ant-design/ant-design/issues/43529
      document.removeEventListener("mousemove", mouseMoveRef.current);
      document.removeEventListener("mouseup", mouseUpRef.current);
      if (disabledDrag) {
        return;
      }
      updateOffset(e);
      document.addEventListener("mousemove", onDragMove);
      document.addEventListener("mouseup", onDragStop);
      document.addEventListener("touchmove", onDragMove);
      document.addEventListener("touchend", onDragStop);
      mouseMoveRef.current = onDragMove;
      mouseUpRef.current = onDragStop;
    };
    return [offsetValue, onDragStart];
  }
  const HUE_COLORS = [
    {
      color: "rgb(255, 0, 0)",
      percent: 0,
    },
    {
      color: "rgb(255, 255, 0)",
      percent: 17,
    },
    {
      color: "rgb(0, 255, 0)",
      percent: 33,
    },
    {
      color: "rgb(0, 255, 255)",
      percent: 50,
    },
    {
      color: "rgb(0, 0, 255)",
      percent: 67,
    },
    {
      color: "rgb(255, 0, 255)",
      percent: 83,
    },
    {
      color: "rgb(255, 0, 0)",
      percent: 100,
    },
  ];
  function RcPickerSource(props, ref) {
    const {
      value,
      defaultValue,
      prefixCls = ColorPickerPrefixCls,
      onChange,
      onChangeComplete,
      className,
      style,
      panelRender,
      disabledAlpha = false,
      disabled = false,
      components,
    } = props;
    // ========================== Components ==========================
    const [Slider] = useComponent(components);
    // ============================ Color =============================
    const [colorValue, setColorValue] = session.scope("ColorPicker:1575", () =>
      useColorState(defaultValue || defaultColor, value),
    );
    const alphaColor = colorValue.setA(1).toRgbString();
    // ============================ Events ============================
    const handleChange = (data, type) => {
      if (!value) {
        setColorValue(data);
      }
      onChange?.(data, type);
    };
    // Convert
    const getHueColor = (hue) => new Color(colorValue.setHue(hue));
    const getAlphaColor = (alpha) => new Color(colorValue.setA(alpha / 100));
    // Slider change
    const onHueChange = (hue) => {
      handleChange(getHueColor(hue), {
        type: "hue",
        value: hue,
      });
    };
    const onAlphaChange = (alpha) => {
      handleChange(getAlphaColor(alpha), {
        type: "alpha",
        value: alpha,
      });
    };
    // Complete
    const onHueChangeComplete = (hue) => {
      if (onChangeComplete) {
        onChangeComplete(getHueColor(hue));
      }
    };
    const onAlphaChangeComplete = (alpha) => {
      if (onChangeComplete) {
        onChangeComplete(getAlphaColor(alpha));
      }
    };
    // ============================ Render ============================
    const mergeCls = joinClasses(`${prefixCls}-panel`, className, {
      [`${prefixCls}-panel-disabled`]: disabled,
    });
    const sharedSliderProps = {
      prefixCls,
      disabled,
      color: colorValue,
    };
    const defaultPanel = viewOps.createElement(
      viewOps.Fragment,
      null,
      viewOps.createElement(
        Picker,
        Object.assign(
          {
            onChange: handleChange,
          },
          sharedSliderProps,
          {
            onChangeComplete: onChangeComplete,
          },
        ),
      ),
      viewOps.createElement(
        "div",
        {
          className: `${prefixCls}-slider-container`,
        },
        viewOps.createElement(
          "div",
          {
            className: joinClasses(`${prefixCls}-slider-group`, {
              [`${prefixCls}-slider-group-disabled-alpha`]: disabledAlpha,
            }),
          },
          viewOps.createElement(
            Slider,
            Object.assign({}, sharedSliderProps, {
              type: "hue",
              colors: HUE_COLORS,
              min: 0,
              max: 359,
              value: colorValue.getHue(),
              onChange: onHueChange,
              onChangeComplete: onHueChangeComplete,
            }),
          ),
          !disabledAlpha &&
            viewOps.createElement(
              Slider,
              Object.assign({}, sharedSliderProps, {
                type: "alpha",
                colors: [
                  {
                    percent: 0,
                    color: "rgba(255, 0, 4, 0)",
                  },
                  {
                    percent: 100,
                    color: alphaColor,
                  },
                ],
                min: 0,
                max: 100,
                value: colorValue.a * 100,
                onChange: onAlphaChange,
                onChangeComplete: onAlphaChangeComplete,
              }),
            ),
        ),
        viewOps.createElement(ColorBlock, {
          color: colorValue.toRgbString(),
          prefixCls: prefixCls,
        }),
      ),
    );
    return {
      node: viewOps.createElement(
        "div",
        {
          className: mergeCls,
          style: style,
          ref: ref,
        },
        typeof panelRender === "function" ? panelRender(defaultPanel) : defaultPanel,
      ),
      colorValue,
    };
  }
  function PaletteSource({ color, onChange, prefixCls, onChangeComplete, disabled }) {
    const pickerRef = session.ref("Picker:403");
    const transformRef = session.ref("Picker:436");
    const colorRef = session.ref("Picker:465", color);
    const onDragChange = useEvent((offsetValue) => {
      const calcColor = calculateColor({
        offset: offsetValue,
        targetRef: transformRef,
        containerRef: pickerRef,
        color,
      });
      colorRef.current = calcColor;
      onChange(calcColor);
    });
    const [offset, dragStartHandle] = session.scope("Picker:778", () =>
      useColorDrag({
        color,
        containerRef: pickerRef,
        targetRef: transformRef,
        calculate: () => calcOffset(color),
        onDragChange,
        onDragChangeComplete: () => onChangeComplete?.(colorRef.current),
        disabledDrag: disabled,
      }),
    );
    return {
      node: viewOps.createElement(
        "div",
        {
          ref: pickerRef,
          className: `${prefixCls}-select`,
          onMouseDown: dragStartHandle,
          onTouchStart: dragStartHandle,
        },
        viewOps.createElement(
          Palette,
          {
            prefixCls: prefixCls,
          },
          viewOps.createElement(
            Transform,
            {
              x: offset.x,
              y: offset.y,
              ref: transformRef,
            },
            viewOps.createElement(Handler, {
              color: color.toRgbString(),
              prefixCls: prefixCls,
            }),
          ),
          viewOps.createElement("div", {
            className: `${prefixCls}-saturation`,
            style: {
              backgroundColor: `hsl(${color.toHsb().h},100%, 50%)`,
              backgroundImage:
                "linear-gradient(0deg, #000, transparent),linear-gradient(90deg, #fff, hsla(0, 0%, 100%, 0))",
            },
          }),
        ),
      ),
      pickerRef,
      transformRef,
      colorRef,
      onDragChange,
      onComplete: () => onChangeComplete?.(colorRef.current),
    };
  }
  return { RcPickerSource, PaletteSource, calcOffset, calculateColor };
}
const rootOpenSlot = "root/ColorPicker:3226/useControlledState:458",
  rootFormatSlot = "root/ColorPicker:3357/useControlledState:458";
const slotLabels = {
  "useControlledState:458": "[innerValue, setInnerValue]",
  "useControlledState:551": "layout",
  "useModeColor:560": "[modeState, setModeState]",
  "useModeColor:1366": "[cacheColor, setCacheColor]",
  "useModeColor:1949": "effect",
  "ColorPicker:4238": "[cachedGradientColor, setCachedGradientColor]",
  "ColorPicker:5133": "[activeIndex, setActiveIndex]",
  "ColorPicker:5202": "[gradientDragging, setGradientDragging]",
  "useForceUpdate:73": "useForceUpdate",
  "PanelPicker:1630": "[lockedColor, setLockedColor]",
  "PanelPicker:1653": "PanelPicker",
  "PanelPicker:2345": "[pickerColor, setPickerColor]",
  "PanelPicker:2518": "PanelPicker",
  "GradientColorBar:1083": "colorsRef",
  "ColorHexInput:447": "[hexValue, setHexValue]",
  "ColorHexInput:517": "ColorHexInput",
  "ColorRgbInput:310": "[internalValue, setInternalValue]",
  "ColorHsbInput:326": "[internalValue, setInternalValue]",
  "ColorAlphaInput:331": "[internalValue, setInternalValue]",
  "ColorSteppers:348": "[internalValue, setInternalValue]",
  "useColorDrag:669": "[offsetValue, setOffsetValue]",
  "useColorDrag:728": "mouseMoveRef",
  "useColorDrag:763": "mouseUpRef",
  "useColorDrag:777": "effect",
  "useColorDrag:884": "effect",
  "Picker:403": "pickerRef",
  "Picker:436": "transformRef",
  "Picker:465": "colorRef",
};
const plain = (value) =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const descriptors = {
  Fragment: "__fragment",
  createElement(type, props, ...children) {
    return { type, props: { ...props, children: children.length === 1 ? children[0] : children } };
  },
  cloneElement(node, props) {
    return { ...node, props: { ...node.props, ...props } };
  },
};
function nodes(node, type, result = []) {
  if (Array.isArray(node)) for (const value of node) nodes(value, type, result);
  else if (node && typeof node === "object") {
    if (node.type === type) result.push(node);
    nodes(node.props?.children, type, result);
  }
  return result;
}
const first = (node, type) => nodes(node, type)[0];
function rgbaSnapshot(color) {
  const value = Object.create(AggregationColor.prototype);
  value.metaColor = color;
  value.cleared = false;
  return snapshotColor(value);
}
function encoded(value, signature = false, depth = 0) {
  if (depth > 64) throw Error("color-picker: state nesting limit");
  if (value instanceof AggregationColor)
    return { t: "color", v: encodeColor(snapshotColor(value)) };
  if (value instanceof RcColor) return { t: "rc", v: encodeColor(rgbaSnapshot(value)) };
  if (value === undefined) return { t: "u" };
  if (typeof value === "number") return { t: "n", v: computedValue(value) };
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (Array.isArray(value))
    return { t: "a", v: value.map((item) => encoded(item, signature, depth + 1)) };
  if (plain(value))
    return {
      t: "o",
      v: Object.entries(value).map(([key, item]) => [key, encoded(item, signature, depth + 1)]),
    };
  if (signature && typeof value === "function") return { t: "function" };
  throw Error("color-picker: unsupported hook state");
}
function decoded(value, budget = { left: 200000 }, depth = 0) {
  if (--budget.left < 0 || depth > 64) throw Error("color-picker: state nesting limit");
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (!plain(value) || typeof value.t !== "string")
    throw Error("color-picker: invalid state marker");
  const exact = (keys) => {
    if (Object.keys(value).length !== keys.length || keys.some((key) => !Object.hasOwn(value, key)))
      throw Error("color-picker: invalid state marker fields");
  };
  if (value.t === "u") {
    exact(["t"]);
    return undefined;
  }
  if (["n", "color", "rc"].includes(value.t)) {
    exact(["t", "v"]);
    if (value.t === "n") {
      const number = readComputed(value.v);
      if (typeof number !== "number") throw Error("color-picker: invalid number state");
      return number;
    }
    const snapshot = decodeColor(value.v);
    if (snapshot == null) throw Error("color-picker: missing state color");
    const color = restoreColor(snapshot);
    return value.t === "color" ? color : color.metaColor;
  }
  if (value.t === "a") {
    exact(["t", "v"]);
    if (!Array.isArray(value.v)) throw Error("color-picker: invalid array state");
    return value.v.map((item) => decoded(item, budget, depth + 1));
  }
  if (value.t === "o") {
    exact(["t", "v"]);
    if (!Array.isArray(value.v)) throw Error("color-picker: invalid object state");
    const seen = new Set();
    return Object.fromEntries(
      value.v.map((item) => {
        if (
          !Array.isArray(item) ||
          item.length !== 2 ||
          typeof item[0] !== "string" ||
          seen.has(item[0])
        )
          throw Error("color-picker: invalid object state fields");
        seen.add(item[0]);
        return [item[0], decoded(item[1], budget, depth + 1)];
      }),
    );
  }
  throw Error("color-picker: unknown state marker");
}
const signature = (value) => JSON.stringify(encoded(value, true));
function host(memory) {
  let prefix = "",
    dirty = false,
    pending = [];
  const transient = new Map(),
    used = new Set(),
    meta = memory.__effects ?? {};
  memory.__effects = meta;
  const full = (key) => prefix + key;
  const h = {
    get dirty() {
      return dirty;
    },
    used,
    reset() {
      dirty = false;
      pending = [];
      used.clear();
    },
    scope(name, fn) {
      const before = prefix;
      prefix += `${name}/`;
      try {
        return fn();
      } finally {
        prefix = before;
      }
    },
    value(name, initial) {
      const key = full(name);
      used.add(key);
      if (!Object.hasOwn(memory, key))
        memory[key] = typeof initial === "function" ? initial() : initial;
      return [
        memory[key],
        (next) => {
          const value = typeof next === "function" ? next(memory[key]) : next;
          if (signature(value) !== signature(memory[key])) {
            memory[key] = value;
            dirty = true;
          }
        },
      ];
    },
    reducer(name, fn, initial) {
      const [value, set] = h.value(name, initial);
      return [value, (action) => set((previous) => fn(previous, action))];
    },
    ref(name, initial) {
      const key = full(name),
        label = slotLabels[name];
      if (["pickerRef", "transformRef", "mouseMoveRef", "mouseUpRef"].includes(label)) {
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
      used.add(key);
      if (!Object.hasOwn(memory, key)) memory[key] = initial;
      return {
        get current() {
          return memory[key];
        },
        set current(value) {
          memory[key] = value;
        },
      };
    },
    effect(name, fn, deps) {
      h.queue(name, fn, deps, false);
    },
    layout(name, fn, deps) {
      h.queue(name, fn, deps, true);
    },
    queue(name, fn, deps, layout) {
      const key = full(name),
        sig = signature(deps);
      used.add(key);
      if (deps === undefined || meta[key]?.signature !== sig)
        pending.push({ key, fn, sig, layout, mount: meta[key] === undefined });
    },
    drain() {
      for (const item of pending.sort((a, b) => Number(b.layout) - Number(a.layout))) {
        meta[item.key] = { signature: item.sig };
        item.fn(item.mount);
      }
    },
    prune() {
      for (const key of Object.keys(memory))
        if (!key.startsWith("__") && !used.has(key)) delete memory[key];
      for (const key of Object.keys(meta)) if (!used.has(key)) delete meta[key];
    },
  };
  h.viewOps = { ...descriptors, useMemo: (fn) => fn(), useCallback: (fn) => fn };
  return h;
}
function validateSpec(spec) {
  if (!plain(spec)) throw Error("color-picker: invalid spec");
  for (const name of ["value", "defaultValue"]) if (spec[name] != null) readColor(spec[name]);
  for (const name of ["format", "defaultFormat"])
    if (spec[name] !== undefined && !["hex", "rgb", "hsb"].includes(spec[name]))
      throw Error("color-picker: invalid format");
  if (spec.mode !== undefined) {
    const modes = Array.isArray(spec.mode) ? spec.mode : [spec.mode];
    if (modes.some((mode) => !["single", "gradient"].includes(mode)))
      throw Error("color-picker: invalid mode");
  }
  for (const name of [
    "open",
    "disabled",
    "disabledAlpha",
    "allowClear",
    "disabledFormat",
    "showText",
    "destroyOnHidden",
  ])
    if (spec[name] !== undefined && typeof spec[name] !== "boolean")
      throw Error("color-picker: invalid boolean spec");
  if (spec.presets !== undefined) {
    if (!Array.isArray(spec.presets)) throw Error("color-picker: invalid presets");
    for (const group of spec.presets) {
      if (!plain(group) || !Array.isArray(group.colors))
        throw Error("color-picker: invalid preset group");
      group.colors.forEach(readColor);
      if (group.colors.length && typeof spec.background !== "string")
        throw Error("color-picker: presets require their resolved background token");
    }
  }
  return spec;
}
function renderSource(memory, spec, h, effects = [], forcePanel = false) {
  const prefixCls = spec.prefixCls || "ant-color-picker",
    locale = { ...nativeLocale, ...spec.locale },
    callback = spec.callbacks || {},
    props = {
      ...spec,
      prefixCls,
      value: spec.value == null ? spec.value : restoreColor(spec.value),
      defaultValue: spec.defaultValue == null ? spec.defaultValue : restoreColor(spec.defaultValue),
      onChange: callback.change
        ? (color, css) => effects.push({ type: "change", color: snapshotColor(color), css })
        : undefined,
      onChangeComplete: callback.changeComplete
        ? (color) => effects.push({ type: "changeComplete", color: snapshotColor(color) })
        : undefined,
      onClear: callback.clear ? () => effects.push({ type: "clear" }) : undefined,
      onFormatChange: callback.format
        ? (format) => effects.push({ type: "format", format })
        : undefined,
      onOpenChange: callback.open ? (open) => effects.push({ type: "open", open }) : undefined,
    };
  const root = h.scope("root", () => sourceRoot(props, h, locale));
  if (root.popupOpen) memory.__panelMounted = true;
  if (memory.__panelMounted === undefined) memory.__panelMounted = false;
  const context = {
      prefixCls,
      value: root.mergedColor,
      mode: root.modeState,
      modeOptions: root.modeOptions,
      onModeChange: root.onInternalModeChange,
      onChange: root.onInternalChange,
      onChangeComplete: root.onInternalChangeComplete,
      onClear: props.onClear,
      allowClear: !!spec.allowClear,
      disabled: !!spec.disabled,
      disabledAlpha: !!spec.disabledAlpha,
      format: root.formatValue,
      onFormatChange: root.triggerFormatChange,
      activeIndex: root.activeIndex,
      onActive: root.setActiveIndex,
      gradientDragging: root.gradientDragging,
      onGradientDragging: root.setGradientDragging,
      disabledFormat: !!spec.disabledFormat,
    },
    source = panelSources(h, context, locale, spec.background),
    trigger = h.scope("trigger", () =>
      source.TriggerSource({
        color: root.mergedColor,
        prefixCls,
        open: root.popupOpen,
        disabled: !!spec.disabled,
        showText: !!spec.showText,
        format: root.formatValue,
        activeIndex: root.popupOpen ? root.activeIndex : -1,
        classNames: {},
        styles: {},
      }),
    );
  const api = { root, trigger, prefixCls, source, steppers: new Map(), context };
  if (!memory.__panelMounted && !forcePanel) return api;
  const panel = h.scope("panel", () => source.PanelPickerSource()),
    gradientNode = first(panel.node, "__gradient"),
    gradient = h.scope("gradient", () => source.GradientSource(gradientNode.props)),
    inputNode = first(panel.node, "__input-group"),
    inputApi = h.scope("input", () => source.InputSource(inputNode.props)),
    input = inputApi.node,
    clearNode = first(panel.node, "__clear"),
    clear = clearNode ? h.scope("clear", () => source.ClearSource(clearNode.props)) : undefined;
  const rc = rcSources(h),
    rcNode = first(panel.node, "__rc-picker"),
    rcApi = h.scope("rc", () => rc.RcPickerSource(rcNode.props)),
    rcView = rcApi.node,
    paletteNode = first(rcView, "__palette"),
    palette = h.scope("palette", () => rc.PaletteSource(paletteNode.props));
  const field = first(input, "__hex") || first(input, "__rgb") || first(input, "__hsb"),
    fieldType = { __hex: "hex", __rgb: "rgb", __hsb: "hsb" }[field.type],
    fieldView = h.scope(fieldType, () => {
      if (fieldType !== "hex" || spec.value === undefined)
        return { hex: source.HexSource, rgb: source.RgbSource, hsb: source.HsbSource }[fieldType](
          field.props,
        );
      // useModeColor recomputes postColor when a complete HEX proposal changes
      // cacheColor. Its new identity reruns ColorHexInput's value effect even when
      // the controlled color is unchanged. An incomplete draft never calls onChange.
      return source.HexSource({
        ...field.props,
        onChange: (color) => {
          field.props.onChange(color);
          for (const key of Object.keys(memory.__effects))
            if (key.startsWith("hex/")) delete memory.__effects[key];
        },
      });
    });
  const numberNodes = nodes(fieldView, "__stepper"),
    channels = fieldType === "rgb" ? ["r", "g", "b"] : ["h", "s", "b"];
  numberNodes.forEach((node, index) => {
    const slot = `${fieldType}:${channels[index]}`,
      view = h.scope(`step:${slot}`, () => source.StepperSource(node.props));
    api.steppers.set(slot, view.props);
  });
  const alphaNode = first(input, "__alpha");
  if (alphaNode) {
    const alpha = h.scope("alpha", () => source.AlphaSource(alphaNode.props));
    const view = h.scope("step:alpha:a", () => source.StepperSource(alpha.props));
    api.steppers.set("alpha:a", view.props);
  }
  const sliders = nodes(rcView, "__rc-slider").map((node) => {
    const value = h.scope(`slider:${node.props.type}`, () =>
      source.SliderSource({ ...node.props, value: [node.props.value] }),
    );
    return { props: node.props, view: first(value, "__public-slider") };
  });
  const gradientSlider = gradient
    ? h.scope("slider:gradient", () => source.SliderSource(gradient.props))
    : undefined;
  let presets, presetValues;
  if (Array.isArray(spec.presets)) {
    presetValues = spec.presets.map((group) => ({
      ...group,
      colors: group.colors.map(restoreColor),
    }));
    presets = h.scope("presets", () =>
      source.PresetsSource({
        prefixCls,
        value: root.mergedColor,
        presets: presetValues,
        onChange: root.onInternalChange,
      }),
    );
  }
  return {
    ...api,
    panel,
    gradient,
    input,
    inputApi,
    fieldType,
    fieldView,
    clear,
    rcView,
    palette,
    sliders,
    gradientSlider,
    presets,
    presetValues,
    rcApi,
  };
}
function execute(memory, spec, effects = [], forcePanel = false) {
  const h = host(memory);
  let api;
  for (let count = 0; count < 20; count++) {
    h.reset();
    api = renderSource(memory, spec, h, effects, forcePanel);
    h.prune();
    h.drain();
    if (!h.dirty) return api;
  }
  throw Error("color-picker: source effects did not settle");
}
function output(memory) {
  return {
    version: 1,
    memory: Object.fromEntries(Object.entries(memory).map(([key, value]) => [key, encoded(value)])),
  };
}
export function initial(spec) {
  validateSpec(spec);
  const memory = {};
  execute(memory, spec);
  return output(memory);
}
function shape(memory) {
  return JSON.stringify({
    mounted: memory.__panelMounted,
    keys: Object.keys(memory)
      .filter((key) => !key.startsWith("__"))
      .sort(),
    effects: Object.keys(memory.__effects).sort(),
  });
}
function getPosition(e) {
  const obj = "touches" in e ? e.touches[0] : e;
  const scrollXOffset =
    document.documentElement.scrollLeft || document.body.scrollLeft || window.pageXOffset;
  const scrollYOffset =
    document.documentElement.scrollTop || document.body.scrollTop || window.pageYOffset;
  return {
    pageX: obj.pageX - scrollXOffset,
    pageY: obj.pageY - scrollYOffset,
  };
}

export {
  AggregationColor,
  decoded,
  encodeColor,
  execute,
  first,
  getPosition,
  host,
  nodes,
  output,
  plain,
  RcColor,
  readColor,
  renderSource,
  rgbaSnapshot,
  rootFormatSlot,
  rootOpenSlot,
  shape,
  slotLabels,
  snapshotColor,
  validateSpec,
};
