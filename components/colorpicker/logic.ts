import type { ColorPickerConfig, SemanticState } from "../../internal/browser/generated/protocol";
import type { ComponentContext } from "../../internal/browser/runtime/lifecycle";
import { readComputed } from "../../internal/browser/shared/computed";
import { isRecord } from "../../internal/browser/shared/schema";
import { quote, semanticCSS } from "../../internal/browser/shared/semantic-styles";
import { cssValue } from "../../internal/browser/theme/css";
import { construct, decodeColor } from "../../internal/colorengine/native_gen.mjs";
import {
  type Format,
  initial,
  type Mode,
  type Presentation,
  presentation,
  readState,
  resolvedSpec,
  type Spec,
} from "./native_gen.mjs";

const formats = new Set(["hex", "rgb", "hsb"]);
export function colorLocale(value: unknown): NonNullable<Spec["locale"]> {
  if (!isRecord(value)) throw Error("colorpicker: invalid locale");
  const { singleColor, gradientColor, transparent, presetEmpty } = value;
  if (
    typeof singleColor !== "string" ||
    typeof gradientColor !== "string" ||
    typeof transparent !== "string" ||
    typeof presetEmpty !== "string"
  )
    throw Error("colorpicker: incomplete locale");
  return { singleColor, gradientColor, transparent, presetEmpty };
}

function format(raw: unknown): Format | undefined {
  if (raw === undefined) return;
  if (typeof raw !== "string" || !formats.has(raw)) throw Error("colorpicker: invalid format");
  return raw as Format;
}
export function spec(
  c: ColorPickerConfig,
  context?: Pick<ComponentContext, "models">,
  background = c.background,
): Spec {
  if (c.mode.some((mode) => mode !== "single" && mode !== "gradient"))
    throw Error("colorpicker: invalid mode");
  const locale = colorLocale(c.locale);
  const model = c.binding && context ? context.models.source(c.binding).value : c.value;
  const open = c.openBinding && context ? context.models.read(c.openBinding, "boolean") : c.open;
  if (typeof open !== "boolean") throw Error("colorpicker: invalid open value");
  const off = c.disabled || !!(c.disabledWhen && context?.models.condition(c.disabledWhen));
  const result: Spec = {
    mode: c.mode as Mode[],
    disabled: off,
    disabledAlpha: c.disabledAlpha,
    destroyOnHidden: c.destroyOnHidden,
    disabledFormat: c.disabledFormat,
    allowClear: c.allowClear,
    showText: c.showText,
    prefixCls: c.prefix,
    background,
    locale,
    callbacks: {
      change: !!c.binding || !!c.onChange,
      changeComplete: !!c.onChangeComplete,
      clear: !!c.onClear,
      format: !!c.onFormatChange,
      open: !!c.openBinding || !!c.onOpenChange,
    },
  };
  const color = decodeColor(model);
  if (c.controlled) {
    if (color !== undefined) result.value = color;
  } else if (color !== undefined) result.defaultValue = color;
  const declaredDefault = decodeColor(c.defaultValue);
  if (declaredDefault !== undefined) result.defaultValue = declaredDefault;
  if (c.openControlled) result.open = open;
  const f = format(readComputed(c.format)),
    df = format(readComputed(c.defaultFormat));
  if (f !== undefined) result.format = f;
  if (df !== undefined) result.defaultFormat = df;
  if (c.presets !== undefined)
    result.presets = c.presets.map((group) => {
      if (typeof group.key !== "string" && typeof group.key !== "number")
        throw Error("colorpicker: invalid preset key");
      return {
        key: group.key,
        colors: group.colors.map((color) => construct(decodeColor(color))),
        ...(group.defaultOpen === undefined ? {} : { defaultOpen: group.defaultOpen }),
      };
    });
  return result;
}
export function preparedSpec(c: ColorPickerConfig): Spec {
  const s = spec(c);
  return c.renderContext === undefined ? s : resolvedSpec(s, c.renderContext);
}
export function semantics(c: ColorPickerConfig, disabled = c.disabled): SemanticState {
  const state = c.semantics.find((state) => state.key === (disabled ? "disabled" : "normal"));
  if (!state) throw Error("colorpicker: missing semantic state");
  return state;
}
export function stylePlan(id: string, c: ColorPickerConfig) {
  return semanticCSS(
    id,
    c.semantics.map((state) => ({
      ...state,
      classNames: Object.fromEntries(
        Object.entries(state.classNames).filter(
          ([part]) => part !== "popup.root" && part !== "popup.container",
        ),
      ),
      styles: state.styles.filter(
        (style) => style.part !== "popup.root" && style.part !== "popup.container",
      ),
    })),
    ["root", "body", "content", "description"],
    {
      ownedParts: true,
      ownerWeight: 8,
    },
  );
}
export function geometryStyle(id: string, ui: Presentation): string {
  const owner = `[data-antgo-colorpicker-owner="${quote(id)}"]`,
    css: string[] = [];
  const rule = (part: string, declarations: string) => {
    css.push(`[data-antgo-colorpicker-${part}]${owner}{${declarations}}`);
  };
  rule("trigger-color", `background:${cssValue(ui.trigger.css)};`);
  rule("panel-color", `background:${cssValue(ui.panel.palette.color)};`);
  rule("palette-body", "position:relative;");
  rule(
    "transform",
    `position:absolute;left:${cssValue(`${ui.panel.palette.offset.x}%`)};top:${cssValue(`${ui.panel.palette.offset.y}%`)};z-index:1;transform:translate(-50%, -50%);`,
  );
  rule("handler", `background-color:${cssValue(ui.panel.palette.color)};`);
  rule(
    "saturation",
    `background-color:${cssValue(ui.panel.palette.background)};background-image:linear-gradient(0deg, #000, transparent),linear-gradient(90deg, #fff, hsla(0, 0%, 100%, 0));`,
  );
  for (const [group, preset] of ui.panel.presets.entries())
    for (const [index, color] of preset.colors.entries())
      css.push(
        `[data-antgo-colorpicker-preset-color="${quote(`${group}:${index}`)}"]${owner}{background:${cssValue(color.css)};}`,
      );
  return css.join("");
}
export function prepare(input: { config: ColorPickerConfig; disabled?: boolean }) {
  const c = input.config,
    sp = preparedSpec(c);
  if (input.disabled !== undefined) sp.disabled = input.disabled;
  const state = c.renderState === undefined ? initial(sp) : readState(c.renderState, sp),
    ui = presentation(state, sp);
  const formats: Record<string, typeof ui.panel.input> = {};
  for (const format of ["hex", "rgb", "hsb"] as const) {
    // The current panel already owns this input. Other projections validate
    // and settle their own state inside presentation().
    formats[format] =
      ui.panel.input.field === format
        ? ui.panel.input
        : presentation(state, { ...sp, format }).panel.input;
  }
  return {
    state,
    ui,
    formats,
    semantic: semantics(c, !!sp.disabled),
    styleCSS: stylePlan(`${c.triggerId}-root`, c),
    geometryCSS: geometryStyle(c.triggerId, ui),
  };
}
export function validateContext(raw: unknown) {
  if (!isRecord(raw)) throw Error("colorpicker: invalid render context");
  return raw;
}
