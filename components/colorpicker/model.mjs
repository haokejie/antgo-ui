import {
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
} from "./render.mjs";

export { initial } from "./render.mjs";

import { stateShapes } from "./layouts_gen.mjs";

function checkSlot(key, value) {
  const name = key.slice(key.lastIndexOf("/") + 1),
    label = slotLabels[name] || "";
  if (!Object.hasOwn(slotLabels, name)) throw Error("color-picker: unknown hook slot");
  const fail = () => {
      throw Error(`color-picker: invalid hook state ${label}`);
    },
    color = (nullable = true) => {
      if (!(value instanceof AggregationColor) && !(nullable && value == null)) fail();
    };
  if (label.includes("modeState")) {
    if (!["single", "gradient"].includes(value)) fail();
  } else if (label.includes("activeIndex") || label === "useForceUpdate") {
    if (!Number.isSafeInteger(value)) fail();
  } else if (label.includes("gradientDragging")) {
    if (typeof value !== "boolean") fail();
  } else if (label.includes("hexValue")) {
    if (value !== undefined && typeof value !== "string") fail();
  } else if (
    ["cacheColor", "cachedGradientColor", "lockedColor", "pickerColor"].some(
      (name) => label === name || label.startsWith(`[${name},`),
    )
  )
    color();
  else if (label === "colorsRef") {
    if (
      !Array.isArray(value) ||
      value.some(
        (stop) =>
          !plain(stop) ||
          Object.keys(stop).length !== 2 ||
          typeof stop.color !== "string" ||
          !Number.isFinite(stop.percent),
      )
    )
      fail();
  } else if (label === "colorRef") {
    if (!(value instanceof RcColor)) fail();
  } else if (label.includes("offsetValue")) {
    if (
      !plain(value) ||
      Object.keys(value).length !== 2 ||
      !Number.isFinite(value.x) ||
      !Number.isFinite(value.y)
    )
      fail();
  } else if (label.includes("internalValue")) {
    if (key.startsWith("step:")) {
      if (typeof value !== "number") fail();
    } else color(false);
  } else if (label.includes("innerValue")) {
    if (key.startsWith("root/")) {
      if (key.includes("/useModeColor:")) color();
      else if (key === rootOpenSlot) {
        if (value !== undefined && typeof value !== "boolean") fail();
      } else if (key === rootFormatSlot) {
        if (value !== undefined && !["hex", "rgb", "hsb"].includes(value)) fail();
      } else fail();
    } else if (key.startsWith("input/")) {
      if (value !== undefined && !["hex", "rgb", "hsb"].includes(value)) fail();
    } else if (key.startsWith("rc/")) {
      if (
        value !== undefined &&
        !(value instanceof RcColor) &&
        !(
          plain(value) &&
          Object.keys(value).length === 4 &&
          ["h", "s", "b", "a"].every((name) => Number.isFinite(value[name]))
        )
      )
        fail();
    } else fail();
  } else fail();
}
export function readState(value, spec) {
  validateSpec(spec);
  if (
    !plain(value) ||
    Object.keys(value).length !== 2 ||
    value.version !== 1 ||
    !plain(value.memory)
  )
    throw Error("color-picker: invalid state envelope");
  const memory = {},
    budget = { left: 200000 };
  for (const [key, raw] of Object.entries(value.memory)) {
    const item = decoded(raw, budget);
    if (key === "__panelMounted") {
      if (typeof item !== "boolean") throw Error("color-picker: invalid panel mount state");
    } else if (key === "__effects") {
      if (!plain(item)) throw Error("color-picker: invalid effect state");
      for (const [effect, state] of Object.entries(item)) {
        if (
          !Object.hasOwn(slotLabels, effect.slice(effect.lastIndexOf("/") + 1)) ||
          !plain(state) ||
          Object.keys(state).length !== 1 ||
          typeof state.signature !== "string"
        )
          throw Error("color-picker: invalid effect marker");
        let deps;
        try {
          deps = decoded(JSON.parse(state.signature), budget);
        } catch {
          throw Error("color-picker: invalid effect dependency signature");
        }
        if (!Array.isArray(deps)) throw Error("color-picker: invalid effect dependencies");
      }
    } else checkSlot(key, item);
    memory[key] = item;
  }
  if (
    !Object.hasOwn(memory, "__panelMounted") ||
    !Object.hasOwn(memory, "__effects") ||
    !stateShapes.has(shape(memory))
  )
    throw Error("color-picker: incomplete or unknown source frontier");
  execute(memory, spec);
  return output(memory);
}
function memoryFor(state, spec) {
  const checked = readState(state, spec);
  return Object.fromEntries(
    Object.entries(checked.memory).map(([key, value]) => [key, decoded(value)]),
  );
}
const text = (value) =>
  value == null || typeof value === "boolean"
    ? ""
    : typeof value === "string" || typeof value === "number"
      ? String(value)
      : Array.isArray(value)
        ? value.map(text).join("")
        : text(value.props?.children);
function toPresentation(api, mounted) {
  const { root, prefixCls } = api,
    color = snapshotColor(root.mergedColor),
    textNode = nodes(api.trigger, "div").find((node) =>
      node.props.className?.includes(`${prefixCls}-trigger-text`),
    ),
    segments = textNode
      ? Array.isArray(textNode.props.children)
        ? textNode.props.children
        : [textNode.props.children]
      : [],
    trigger = {
      css: root.mergedColor.toCssString(),
      cleared: root.mergedColor.cleared,
      text: segments.map((node) => ({
        text: text(node),
        inactive: typeof node === "object" && !!node?.props?.className?.includes("-inactive"),
      })),
    };
  const sliders = api.sliders,
    makeSlider = (item) => ({
      value: item.props.value,
      min: item.props.min,
      max: item.props.max,
      colors: item.props.colors,
      pointColor: item.view.props.styles.handle.background || null,
    }),
    palette = api.palette.node,
    paletteBackground = nodes(palette, "div").find((node) =>
      node.props.className?.endsWith("-saturation"),
    )?.props.style,
    transform = first(palette, "__transform"),
    field = api.fieldType === "hex" ? first(api.fieldView, "__input") : undefined,
    formatSelect = first(api.input, "__select"),
    presetCollapse = api.presets ? first(api.presets, "__collapse") : undefined;
  const p = {
    color,
    encodedColor: encodeColor(color),
    open: root.popupOpen,
    ...(root.formatValue === undefined ? {} : { format: root.formatValue }),
    mode: root.modeState,
    modeOptions: root.modeOptions,
    activeIndex: root.activeIndex,
    gradientDragging: root.gradientDragging,
    panelMounted: mounted,
    trigger,
    panel: {
      ...(api.panel.activeColor ? { color: snapshotColor(api.panel.activeColor) } : {}),
      ...(api.panel.mergedPickerColor
        ? { pickerColor: snapshotColor(api.panel.mergedPickerColor) }
        : {}),
      rcColor: rgbaSnapshot(api.rcApi.colorValue),
      colors: api.panel.colors.map((stop) => ({
        color: snapshotColor(stop.color),
        percent: stop.percent,
      })),
      palette: {
        color: first(palette, "__handler").props.color,
        background: paletteBackground.backgroundColor,
        offset: { x: transform.props.x, y: transform.props.y },
      },
      hue: makeSlider(sliders.find((item) => item.props.type === "hue")),
      ...(sliders.some((item) => item.props.type === "alpha")
        ? { alpha: makeSlider(sliders.find((item) => item.props.type === "alpha")) }
        : {}),
      input: {
        ...(api.inputApi.colorFormat === undefined ? {} : { format: api.inputApi.colorFormat }),
        field: api.fieldType,
        ...(field ? { hex: field.props.value } : {}),
        steppers: Array.from(api.steppers, ([slot, props]) => ({
          slot,
          value: props.value,
          min: props.min,
          max: props.max,
          text: props.formatter ? props.formatter(props.value) : String(props.value),
        })),
        showFormat: !!formatSelect,
      },
      gradient: {
        visible: !!api.gradient,
        values: api.gradient?.props.value || [],
        colors: api.gradient?.props.colors || [],
        activeIndex: root.activeIndex,
        rail: api.gradientSlider
          ? first(api.gradientSlider, "__public-slider").props.styles.rail.background
          : "",
      },
      clear: { visible: !!api.clear, disabled: !!api.clear?.props["aria-disabled"] },
      presets: (presetCollapse?.props.items || []).map((item, groupIndex) => ({
        key: String(item.key),
        defaultOpen: presetCollapse.props.defaultActiveKey.includes(item.key),
        colors: nodes(item.children, "__block").map((node, colorIndex) => ({
          color: snapshotColor(api.presetValues[groupIndex].colors[colorIndex]),
          css: node.props.color,
          checked: node.props.className.includes("-color-checked"),
          bright: node.props.className.includes("-color-bright"),
          key: String(node.props.key),
        })),
      })),
    },
  };
  return p;
}
export function presentation(state, spec) {
  const memory = memoryFor(state, spec),
    mounted = memory.__panelMounted,
    api = execute(memory, spec, [], true);
  return toPresentation(api, mounted);
}
export function formatStepper(state, spec, slot, value) {
  const memory = memoryFor(state, spec),
    api = execute(memory, spec, [], true),
    props = api.steppers.get(slot);
  if (!props) throw Error("color-picker: unavailable stepper");
  return props.formatter ? props.formatter(value) : String(value);
}
export function transition(state, actions, spec) {
  const memory = memoryFor(state, spec),
    effects = [],
    h = host(memory);
  h.reset();
  const api = renderSource(memory, spec, h, effects, false);
  for (const action of Array.isArray(actions) ? actions : [actions]) {
    if (action.type === "sync") continue;
    if (action.type === "open") api.root.triggerOpenChange(action.open);
    else if (action.type === "mode") api.root.onInternalModeChange(action.mode);
    else if (action.type === "format") {
      if (!api.input) throw Error("color-picker: unavailable format input");
      first(api.input, "__select")?.props.onChange(action.format);
    } else if (action.type === "active") api.root.setActiveIndex(action.index);
    else if (action.type === "panelDestroyed") {
      if (spec.destroyOnHidden && !api.root.popupOpen) memory.__panelMounted = false;
    } else {
      if (!api.panel) throw Error("color-picker: panel is not mounted");
      if (action.type === "clear") api.clear?.props.onClick();
      else if (action.type === "hex") {
        const input = first(api.fieldView, "__input");
        if (!input) throw Error("color-picker: hex input unavailable");
        input.props.onChange({ target: { value: action.text } });
      } else if (action.type === "step") {
        const props = api.steppers.get(action.slot);
        if (!props) throw Error("color-picker: stepper unavailable");
        props.onChange(action.value);
      } else if (action.type === "preset") {
        const item = first(api.presets, "__collapse")?.props.items[action.group],
          block = nodes(item?.children, "__block")[action.index];
        if (!block) throw Error("color-picker: preset unavailable");
        block.props.onClick();
      } else if (action.type === "hue" || action.type === "alpha") {
        const slider = api.sliders.find((item) => item.props.type === action.type);
        if (!slider) throw Error("color-picker: slider unavailable");
        slider.props[action.complete ? "onChangeComplete" : "onChange"](action.value);
      } else if (action.type === "palette") {
        if (action.complete) api.palette.onComplete();
        else {
          api.palette.pickerRef.current = { getBoundingClientRect: () => action.container };
          api.palette.transformRef.current = { getBoundingClientRect: () => action.target };
          api.palette.onDragChange(action.offset);
        }
      } else if (action.type === "paletteComplete") api.palette.onComplete();
      else if (action.type === "gradientStart") api.gradient?.props.onDragStart(action);
      else if (action.type === "gradientChange") api.gradient?.props.onDragChange(action);
      else if (action.type === "gradientComplete")
        api.gradient?.props.onChangeComplete(action.values);
      else if (action.type === "gradientDelete") api.gradient?.props.onKeyDelete(action.index);
      else throw Error("color-picker: unsupported action");
    }
  }
  execute(memory, spec, effects);
  const next = output(memory);
  return { state: next, presentation: presentation(next, spec), effects };
}
export function renderContext(value) {
  return {
    color: readColor(value.color),
    open: value.open,
    ...(value.format === undefined ? {} : { format: value.format }),
  };
}
export function resolvedSpec(spec, context) {
  validateSpec(spec);
  if (
    !plain(context) ||
    Object.keys(context).some((key) => !["color", "open", "format"].includes(key)) ||
    !Object.hasOwn(context, "color") ||
    typeof context.open !== "boolean" ||
    (context.format !== undefined && !["hex", "rgb", "hsb"].includes(context.format))
  )
    throw Error("color-picker: invalid render context");
  return { ...spec, value: readColor(context.color), open: context.open, format: context.format };
}
export function dragOffset(input) {
  const e = {},
    getPosition = () => input.point,
    containerRef = { current: { getBoundingClientRect: () => input.container } },
    targetRef = { current: { getBoundingClientRect: () => input.target } },
    direction = input.direction,
    offsetValue = input.previous;
  let result = false;
  const onDragChange = (value) => {
    result = value;
  };
  const { pageX, pageY } = getPosition(e);
  const { x: rectX, y: rectY, width, height } = containerRef.current.getBoundingClientRect();
  const { width: targetWidth, height: targetHeight } = targetRef.current.getBoundingClientRect();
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
  return result;
}
export function mountPaletteDrag(input) {
  const ownerDocument = input.container.ownerDocument,
    registered = new Set(),
    document = {
      addEventListener(type, listener) {
        ownerDocument.addEventListener(
          type,
          listener,
          type === "touchmove" ? { passive: false } : undefined,
        );
        registered.add({ type, listener });
      },
      removeEventListener(type, listener) {
        ownerDocument.removeEventListener(type, listener);
        for (const record of registered)
          if (record.type === type && record.listener === listener) registered.delete(record);
      },
    },
    containerRef = {
      get current() {
        return input.container;
      },
    },
    targetRef = {
      get current() {
        return input.target;
      },
    },
    mouseMoveRef = { current: null },
    mouseUpRef = { current: null },
    direction = undefined,
    offsetValue = {
      x: 0,
      y: 0,
    },
    onDragChange = input.change,
    onDragChangeComplete = input.complete;
  function sourceHandlers(disabledDrag) {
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
    return onDragStart;
  }
  let disposed = false;
  const start = (event) => {
    if (!disposed) sourceHandlers(input.disabled())(event);
  };
  input.container.addEventListener("mousedown", start);
  input.container.addEventListener("touchstart", start);
  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      input.container.removeEventListener("mousedown", start);
      input.container.removeEventListener("touchstart", start);
      (() => {
        document.removeEventListener("mousemove", mouseMoveRef.current);
        document.removeEventListener("mouseup", mouseUpRef.current);
        document.removeEventListener("touchmove", mouseMoveRef.current);
        document.removeEventListener("touchend", mouseUpRef.current);
        mouseMoveRef.current = null;
        mouseUpRef.current = null;
      })();
      for (const { type, listener } of registered)
        ownerDocument.removeEventListener(type, listener);
      registered.clear();
    },
  };
}
