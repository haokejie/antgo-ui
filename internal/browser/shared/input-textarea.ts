// Adapted from pinned @rc-component/input 1.3.1 ResizableTextArea and
// calculateNodeHeight (MIT). The latter credits react-textarea-autosize.
import type { InputConfig, JSONValue, SemanticState } from "../generated/protocol";
import type { ComponentContext } from "../runtime/lifecycle";
import { isRecord } from "./schema";
import {
  type OrderedDeclarations,
  ownMutableStyle,
  quote,
  type SemanticOverrides,
} from "./semantic-styles";
import { type Declarations, declarations, propsOf, styleState } from "./style-declarations";

const sizingProperties = [
  "letter-spacing",
  "line-height",
  "padding-top",
  "padding-bottom",
  "font-family",
  "font-weight",
  "font-size",
  "font-variant",
  "text-rendering",
  "text-transform",
  "width",
  "text-indent",
  "padding-left",
  "padding-right",
  "border-width",
  "box-sizing",
  "word-break",
  "white-space",
];

export type TextAreaSizingConfig = Pick<
  InputConfig,
  "textArea" | "semantics" | "affix" | "callerClass" | "allowClear" | "variant"
> & { textAreaPrefix?: string };
export function projectTextArea(
  root: HTMLElement,
  previous: JSONValue | undefined,
  preserve: boolean,
) {
  if (preserve && isRecord(previous) && isRecord(previous.textArea))
    root.dataset.antgoTextareaPreserved = JSON.stringify(previous.textArea);
}

export function mountTextArea(
  root: HTMLElement,
  control: HTMLInputElement | HTMLTextAreaElement,
  config: TextAreaSizingConfig,
  context: ComponentContext,
  signal: AbortSignal,
  writeSemantic: (states: SemanticState[], overrides: SemanticOverrides) => void,
) {
  const area = config.textArea;
  if (!area) return undefined;
  if (!(control instanceof HTMLTextAreaElement)) throw Error("TextArea: requires textarea");
  const input = control;
  const prefix = config.textAreaPrefix ?? root.dataset.antgoPrefix;
  if (!prefix || ((area.minRows !== undefined || area.maxRows !== undefined) && !area.autoSize))
    throw Error("TextArea: invalid sizing declaration");
  const measureSelector = `[data-antgo-textarea-measure="${quote(root.id)}"]`;
  const measureStyle = ownMutableStyle(root, "textarea-measure", `${measureSelector}{}`);
  const rootStyle = styleState("TextArea"),
    nativeStyle = styleState("TextArea");
  let measure: HTMLTextAreaElement | undefined;
  let measureCSS = `${measureSelector}{}`;
  let geometry: Declarations = {};
  let signature: string | undefined;
  let mouseDown = false,
    dirty = false,
    resized = false,
    focused = document.activeElement === input;
  let frame: number | undefined;
  let paddingFrame: number | undefined;
  let paddingStage: 0 | 1 | 2 = 0;
  let transitionPadding: { top: string; bottom: string } | undefined;
  let generation = 0;
  let lastSize = [-1, -1, -1, -1];
  let skipInitial = false;
  let observer: ResizeObserver | undefined;
  signal.addEventListener(
    "abort",
    () => {
      generation++;
      observer?.disconnect();
      if (frame !== undefined) cancelAnimationFrame(frame);
      if (paddingFrame !== undefined) cancelAnimationFrame(paddingFrame);
      measure?.remove();
      measureStyle.dispose();
    },
    { once: true },
  );
  const paint = (apply = true) => {
    const state = config.semantics.find((state) => state.key === root.dataset.antgoSemanticState);
    if (!state) throw Error("TextArea: missing semantic state");
    const hasClass = (value: string | undefined, name: string) =>
      (value ?? "").split(/\s+/).includes(name);
    const mouseClass = `${prefix}-mouse-active`,
      dirtyClass = `${prefix}-textarea-affix-wrapper-resize-dirty`;
    let callerMouse = hasClass(state.classNames.textarea, mouseClass);
    if (!config.affix)
      callerMouse ||=
        hasClass(config.callerClass, mouseClass) ||
        hasClass(state.classNames.root, mouseClass) ||
        root.dataset.antgoCssVar === mouseClass;
    input.classList.toggle(mouseClass, mouseDown || callerMouse);
    const callerDirty =
      hasClass(config.callerClass, dirtyClass) ||
      hasClass(state.classNames.root, dirtyClass) ||
      (!config.affix && hasClass(state.classNames.textarea, dirtyClass)) ||
      root.dataset.antgoCssVar === dirtyClass;
    context.themes.componentClass(root, dirtyClass, dirty || callerDirty);
    input.dataset.antgoTextareaMouseActive = String(input.classList.contains(mouseClass));
    root.dataset.antgoTextareaResizeDirty = String(root.classList.contains(dirtyClass));
    const outer = state.styles.find((style) => style.part === "root");
    const inner = state.styles.find((style) => style.part === "textarea");
    if (!outer || !inner) throw Error("TextArea: missing semantic parts");
    if (apply) {
      const rootProps = propsOf(outer);
      const pure = !area.autoSize && !area.legacyShowCount && !config.allowClear;
      if (resized && !pure) rootProps.height = "auto";
      if (config.affix) {
        rootStyle.apply(rootProps);
        nativeStyle.apply({ ...propsOf(inner), ...(area.autoSize ? geometry : {}) });
      } else nativeStyle.apply({ ...rootProps, ...(area.autoSize ? geometry : {}) });
    }
    const nativeDeclarations = () => {
      const result = nativeStyle.ordered();
      if (transitionPadding) {
        for (const [name, value] of [
          ["padding-top", transitionPadding.top],
          ["padding-bottom", transitionPadding.bottom],
          ["transition-property", "none"],
        ]) {
          if (name === undefined || value === undefined)
            throw Error("TextArea: missing transition padding");
          result.declarations.push([name, value, ""]);
          if (!result.order.includes(name)) result.order.push(name);
        }
      }
      return result;
    };
    const replacements = new Map<string, OrderedDeclarations>();
    replacements.set("root", config.affix ? rootStyle.ordered() : nativeDeclarations());
    if (config.affix) replacements.set("textarea", nativeDeclarations());
    writeSemantic(config.semantics, new Map([[state.key, replacements]]));
    measureStyle.write(measureCSS);
  };
  const measureHeight = () => {
    if (!area.autoSize || signal.aborted) return;
    if (!measure) {
      measure = document.createElement("textarea");
      measure.dataset.antgoTextareaMeasure = root.id;
      measure.tabIndex = -1;
      measure.setAttribute("aria-hidden", "true");
      measure.inert = true;
      document.body.append(measure);
    }
    const computed = getComputedStyle(input);
    const padding = parseFloat(computed.paddingTop) + parseFloat(computed.paddingBottom);
    const border = parseFloat(computed.borderTopWidth) + parseFloat(computed.borderBottomWidth);
    const sizing = sizingProperties
      .map((name) => `${name}:${computed.getPropertyValue(name)};`)
      .join("");
    measureCSS = `${measureSelector}{${sizing}min-height:0!important;max-height:none!important;height:0!important;visibility:hidden!important;overflow:hidden!important;position:absolute!important;z-index:-1000!important;top:0!important;right:0!important;pointer-events:none!important;}`;
    const wrap = input.getAttribute("wrap");
    if (wrap) measure.setAttribute("wrap", wrap);
    else measure.removeAttribute("wrap");
    measureStyle.write(measureCSS);
    measure.value = input.value || input.placeholder || "";
    let height = measure.scrollHeight;
    if (computed.boxSizing === "border-box") height += border;
    else if (computed.boxSizing === "content-box") height -= padding;
    const next: Declarations = { height: "", "overflow-y": null, resize: "none" };
    if (area.minRows !== undefined || area.maxRows !== undefined) {
      measure.value = " ";
      const rowHeight = measure.scrollHeight - padding;
      const rowSize = (rows: number) =>
        rowHeight * rows + (computed.boxSizing === "border-box" ? padding + border : 0);
      if (area.minRows !== undefined) {
        const min = rowSize(area.minRows);
        height = Math.max(min, height);
        if (min) next["min-height"] = `${min}px`;
      }
      if (area.maxRows !== undefined) {
        const max = rowSize(area.maxRows);
        if (height <= max) next["overflow-y"] = "hidden";
        height = Math.min(max, height);
        if (max) next["max-height"] = `${max}px`;
      }
    }
    next.height = `${height}px`;
    geometry = next;
    paint();
  };
  const schedule = () => {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      frame = undefined;
      try {
        measureHeight();
      } catch (error) {
        context.report(error);
      }
    });
  };
  input.addEventListener(
    "mousedown",
    () => {
      mouseDown = true;
      paint();
    },
    { signal },
  );
  document.addEventListener(
    "mouseup",
    () => {
      if (mouseDown) {
        mouseDown = false;
        paint();
      }
    },
    { signal },
  );
  // Antd and Rc TextArea always install their internal resize handlers, even
  // when the caller has no OnResize and autoSize is false.
  observer = new ResizeObserver(() => {
    const rect = input.getBoundingClientRect();
    const next = [
      Math.floor(rect.width),
      Math.floor(rect.height),
      input.offsetWidth,
      input.offsetHeight,
    ];
    if (next.every((n, i) => n === lastSize[i])) return;
    lastSize = next;
    const captured = generation;
    queueMicrotask(() => {
      if (signal.aborted || captured !== generation || !input.isConnected) return;
      try {
        if (area.onResize)
          context.events.emit(root, "input.textarea-resize", area.onResize, {
            width: next[0] as number,
            height: next[1] as number,
          });
        if (config.affix && mouseDown && getComputedStyle(input).resize === "both") dirty = true;
        nativeStyle.capture(input.style);
        if (config.affix) rootStyle.capture(root.style);
        if (nativeStyle.ordered().order.includes("height") || input.style.height) resized = true;
        paint();
        if (area.autoSize) schedule();
      } catch (error) {
        context.report(error);
      }
    });
  });
  const releasePadding = (stage: 1 | 2 = 1) => {
    if (paddingFrame !== undefined) cancelAnimationFrame(paddingFrame);
    paddingStage = stage;
    paddingFrame = requestAnimationFrame(() => {
      paddingFrame = undefined;
      if (signal.aborted) return;
      // A reconstructed element needs its first painted frame to establish the
      // native CSS transition's starting style before releasing that style.
      if (stage === 1) {
        releasePadding(2);
        return;
      }
      paddingStage = 0;
      transitionPadding = undefined;
      try {
        paint(false);
        observer?.observe(input);
      } catch (error) {
        context.report(error);
      }
    });
  };
  const restore = (value: unknown, native = true, resumeObserver = true) => {
    if (
      !isRecord(value) ||
      typeof value.mouseDown !== "boolean" ||
      typeof value.dirty !== "boolean" ||
      typeof value.resized !== "boolean" ||
      typeof value.focused !== "boolean" ||
      typeof value.affix !== "boolean" ||
      typeof value.variant !== "string" ||
      typeof value.paddingTop !== "string" ||
      typeof value.paddingBottom !== "string" ||
      (value.transitionPadding !== null &&
        (!isRecord(value.transitionPadding) ||
          typeof value.transitionPadding.top !== "string" ||
          typeof value.transitionPadding.bottom !== "string")) ||
      ![0, 1, 2].includes(value.paddingStage as number) ||
      (value.paddingStage === 0) !== (value.transitionPadding === null) ||
      (value.signature !== null && typeof value.signature !== "string") ||
      typeof value.pending !== "boolean" ||
      typeof value.measureCSS !== "string" ||
      !Array.isArray(value.lastSize) ||
      value.lastSize.length !== 4 ||
      value.lastSize.some((n) => typeof n !== "number" || !Number.isFinite(n))
    )
      throw Error("TextArea: invalid resize snapshot");
    mouseDown = value.mouseDown;
    dirty = value.dirty;
    resized = value.resized;
    focused = value.focused;
    if (native && value.affix === config.affix) {
      generation++;
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      if (paddingFrame !== undefined) cancelAnimationFrame(paddingFrame);
      paddingFrame = undefined;
      transitionPadding =
        value.transitionPadding === null
          ? undefined
          : (value.transitionPadding as { top: string; bottom: string });
      paddingStage = value.paddingStage as 0 | 1 | 2;
      if (paddingStage) {
        observer?.disconnect();
        releasePadding(paddingStage);
      } else if (resumeObserver) observer?.observe(input);
      geometry = declarations(value.geometry, "TextArea");
      for (const name of Object.keys(geometry))
        if (!["height", "min-height", "max-height", "overflow-y", "resize"].includes(name))
          throw Error("TextArea: invalid autoSize snapshot");
      measureCSS = value.measureCSS;
      rootStyle.restore(value.rootStyle);
      nativeStyle.restore(value.nativeStyle);
      lastSize = value.lastSize as number[];
      signature = value.signature ?? undefined;
      if (value.pending) schedule();
    }
    paint(!native);
  };
  const preserved = root.dataset.antgoTextareaPreserved;
  if (preserved !== undefined) {
    const previous = JSON.parse(preserved) as unknown;
    restore(previous, true, false);
    skipInitial = isRecord(previous) && previous.affix === config.affix;
    // Native borderless removes the border immediately and transitions its
    // compensating padding. Retain that real CSS starting point across a
    // stable Region's reconstructed native slot; ResizeObserver still measures
    // the actual element, including its intermediate content-box notification.
    if (
      isRecord(previous) &&
      previous.affix === false &&
      !config.affix &&
      !area.autoSize &&
      previous.variant !== config.variant &&
      config.variant === "borderless"
    ) {
      paint();
      const computed = getComputedStyle(input);
      const properties = computed.transitionProperty.split(",").map((value) => value.trim());
      const durations = computed.transitionDuration.split(",");
      const delays = computed.transitionDelay.split(",");
      const seconds = (value: string): number => {
        const time = Number.parseFloat(value);
        if (!Number.isFinite(time)) throw Error("TextArea: invalid computed transition time");
        return value.trim().endsWith("ms") ? time / 1000 : time;
      };
      const animates = (axis: "top" | "bottom") => {
        const matching = new Set(["all", "padding", `padding-${axis}`]);
        if (computed.writingMode === "horizontal-tb") {
          matching.add("padding-block");
          matching.add(axis === "top" ? "padding-block-start" : "padding-block-end");
        }
        let index = -1;
        properties.forEach((property, current) => {
          if (matching.has(property)) index = current;
        });
        // CSS uses the last matching property; other lists repeat to its length.
        return (
          index >= 0 &&
          seconds(durations[index % durations.length] as string) +
            seconds(delays[index % delays.length] as string) >
            0
        );
      };
      const top = animates("top") ? (previous.paddingTop as string) : computed.paddingTop;
      const bottom = animates("bottom")
        ? (previous.paddingBottom as string)
        : computed.paddingBottom;
      if (top !== computed.paddingTop || bottom !== computed.paddingBottom) {
        transitionPadding = { top, bottom };
        paint(false);
        input.getBoundingClientRect();
        releasePadding();
      }
    }
    delete root.dataset.antgoTextareaPreserved;
  }
  if (!transitionPadding) observer.observe(input);
  return {
    focused: () => focused,
    focus: (next: boolean) => {
      focused = next;
    },
    update(value: string) {
      if (skipInitial) {
        skipInitial = false;
        return;
      }
      paint();
      // Match native layout-effect dependencies. Placeholder/style/size-only
      // prop changes wait for an actual bbox resize or another effect trigger.
      const next = JSON.stringify([value, area.minRows, area.maxRows, area.autoSize]);
      if (signature !== next) {
        signature = next;
        if (area.autoSize) measureHeight();
      }
    },
    snapshot: () => {
      nativeStyle.capture(input.style);
      if (config.affix) rootStyle.capture(root.style);
      const computed = getComputedStyle(input);
      return {
        variant: config.variant,
        paddingTop: computed.paddingTop,
        paddingBottom: computed.paddingBottom,
        transitionPadding: transitionPadding ?? null,
        paddingStage,
        affix: config.affix,
        focused,
        mouseDown,
        dirty,
        resized,
        geometry,
        signature: signature ?? null,
        pending: frame !== undefined,
        lastSize,
        measureCSS,
        rootStyle: rootStyle.snapshot(),
        nativeStyle: nativeStyle.snapshot(),
      };
    },
    restore,
  };
}
