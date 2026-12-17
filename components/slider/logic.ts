import type {
  Codec,
  ComputedValue,
  Expression,
  JSONValue,
  SemanticState,
  SemanticStyle,
} from "../../internal/browser/generated/protocol";
import { readComputed } from "../../internal/browser/shared/computed";
import { evaluateExpression, validateExpression } from "../../internal/browser/shared/expression";
import { isRecord } from "../../internal/browser/shared/schema";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import { logicalValue } from "../../internal/browser/shared/sparse";
import {
  chooseValue,
  type Direction,
  type Disabled,
  dotValues,
  dragCache,
  dragMetrics,
  dragValues,
  getDirectionStyle,
  getIndex,
  keyOffset,
  makeDisabled,
  makeOffset,
  normalizeValues,
  type Offset,
  trackPosition,
  trackValues,
} from "./native_gen.mjs";

export type SliderValue = number | number[] | null | undefined;
export type SliderOptions = {
  min: number;
  max: number;
  step: number | null;
  range: boolean;
  editable: boolean;
  draggableTrack: boolean;
  minCount: number;
  maxCount?: number;
  count?: number;
  disabled: Disabled;
  allowCross: boolean;
  included: boolean;
  track: boolean;
  pushable: number | false | null;
  vertical: boolean;
  reverse: boolean;
  dots: boolean;
  startPoint?: number;
  marks: { value: number; style: SemanticStyle }[];
  handleStyles: SemanticStyle[];
  trackStyles: SemanticStyle[];
  railStyle: SemanticStyle;
  dotStyles: { value: number; normal: SemanticStyle; active: SemanticStyle }[];
  ariaValueText: Expression[];
  ariaValueTextSingle: boolean;
};
export type SliderDragChange = {
  rawValues: number[];
  deleteIndex: number;
  draggingIndex: number;
  draggingValue: number | undefined;
};
export type SliderEvent = { kind: "before" | "change" | "after" | "complete"; value: SliderValue };
export function sliderValue(raw: unknown): SliderValue {
  if (raw === undefined || raw === null || (typeof raw === "number" && Number.isFinite(raw)))
    return raw;
  if (Array.isArray(raw) && raw.every((n) => typeof n === "number" && Number.isFinite(n)))
    return [...raw];
  throw Error("slider: value must be a finite number, number array, null or undefined");
}
export const directionOf = (options: Pick<SliderOptions, "vertical" | "reverse">): Direction => {
  if (options.vertical) return options.reverse ? "ttb" : "btt";
  return options.reverse ? "rtl" : "ltr";
};
const same = (a: number[], b: number[]) => a.length === b.length && a.every((n, i) => n === b[i]);
export function createSliderState(
  options: SliderOptions,
  value: SliderValue,
  defaultValue: SliderValue,
  callbacks?: { dragChange?: (info: SliderDragChange) => void },
) {
  let controlled = value !== undefined;
  let current = controlled ? value : defaultValue;
  let disabled: Disabled = options.disabled;
  let dragIndex = -1,
    dragValue: number | undefined,
    draggingDelete = false,
    dragActive = false;
  let origin: number[] = [],
    cache: number[] = [];
  const isDisabled = (index: number) => makeDisabled(disabled)[0](index);
  const offsets = () =>
    makeOffset(
      options.min,
      options.max,
      options.step,
      options.marks,
      options.allowCross,
      options.pushable,
      isDisabled,
    );
  const raw = () =>
    normalizeValues(current, options.range, options.min, options.count, offsets()[0]);
  const disabledState = () => makeDisabled(disabled)[1](raw());
  const editable = () => options.editable && !disabledState()[1];
  const triggerValue = (values: number[]): SliderValue => (options.range ? [...values] : values[0]);
  const change = (values: number[], events: SliderEvent[]) => {
    const sorted = [...values].sort((a, b) => a - b);
    if (!same(sorted, raw())) events.push({ kind: "change", value: triggerValue(sorted) });
    if (!controlled) current = options.range ? sorted : sorted[0];
  };
  const finish = (events: SliderEvent[]) => {
    const value = triggerValue(raw());
    events.push({ kind: "after", value }, { kind: "complete", value });
  };
  return {
    raw,
    editable,
    isDisabled,
    disabledState,
    values: () => (!dragActive ? raw() : dragCache(raw(), cache, editable())),
    dragging: () => ({ index: dragIndex, value: dragValue, remove: draggingDelete }),
    format: (value: number) => offsets()[0](value),
    external(value: SliderValue, off: Disabled): void {
      controlled = value !== undefined;
      if (controlled) current = value;
      disabled = off;
    },
    triggerValue,
    choose(
      value: number,
    ): { events: SliderEvent[]; index: number; values: number[]; value: SliderValue } | null {
      const chosen = chooseValue(
        offsets()[0](value),
        disabledState()[0],
        raw(),
        options.min,
        options.max,
        options.pushable,
        isDisabled,
        editable(),
        options.maxCount,
        options.range,
        options.count,
        offsets()[1],
      );
      if (!chosen) return null;
      const events: SliderEvent[] = [{ kind: "before", value: chosen.nextValue }];
      change(chosen.values, events);
      return { events, index: chosen.focusIndex, values: chosen.values, value: chosen.nextValue };
    },
    offset(index: number, offset: Offset): SliderEvent[] {
      if (disabledState()[0] || isDisabled(index)) return [];
      const next = offsets()[1](raw(), offset, index);
      const events: SliderEvent[] = [{ kind: "before", value: triggerValue(raw()) }];
      change(next.values, events);
      return events;
    },
    key(
      index: number,
      code: number,
    ): { events: SliderEvent[]; value?: number; deleted?: boolean } | null {
      const offset = keyOffset(directionOf(options), code);
      if (offset === undefined || disabledState()[0] || isDisabled(index)) return null;
      if (offset === "delete") {
        if (!editable() || raw().length <= options.minCount) return null;
        const next = raw().filter((_, i) => i !== index);
        const events: SliderEvent[] = [{ kind: "before", value: triggerValue(next) }];
        change(next, events);
        return { events, deleted: true };
      }
      const next = offsets()[1](raw(), offset, index);
      const events: SliderEvent[] = [{ kind: "before", value: triggerValue(raw()) }];
      change(next.values, events);
      return { events, value: next.value };
    },
    finish(): SliderEvent[] {
      const events: SliderEvent[] = [];
      finish(events);
      return events;
    },
    start(index: number, before = true, values = raw()): SliderEvent[] {
      dragIndex = index;
      dragActive = true;
      origin = [...values];
      cache = [...values];
      dragValue = origin[index];
      draggingDelete = false;
      return before ? [{ kind: "before", value: triggerValue(raw()) }] : [];
    },
    move(x: number, y: number, width: number, height: number): SliderEvent[] {
      if (!dragActive) return [];
      const metrics = dragMetrics(
        directionOf(options),
        x,
        y,
        width,
        height,
        editable(),
        options.minCount,
        cache,
      );
      const next = dragValues(
        dragIndex,
        metrics.percent,
        metrics.remove,
        origin,
        cache,
        options.min,
        options.max,
        offsets()[0],
        offsets()[1],
        isDisabled,
      );
      if (!next) return [];
      cache = next.cache;
      if (next.value !== undefined) dragValue = next.value;
      draggingDelete = metrics.remove;
      const events: SliderEvent[] = [];
      change(next.values, events);
      callbacks?.dragChange?.({
        rawValues: [...next.cache],
        deleteIndex: metrics.remove ? dragIndex : -1,
        draggingIndex: dragIndex,
        draggingValue: next.value,
      });
      return events;
    },
    end(): { events: SliderEvent[]; index: number } {
      const events: SliderEvent[] = [];
      finish(events);
      const index = raw().lastIndexOf(dragValue as number);
      dragIndex = -1;
      draggingDelete = false;
      dragActive = false;
      return { events, index };
    },
    snapshot(): JSONValue {
      return {
        current: current === undefined ? { undefined: true } : current,
        dragIndex,
        dragActive,
        dragValue: dragValue === undefined ? null : dragValue,
        draggingDelete,
        origin: [...origin],
        cache: [...cache],
      };
    },
    restore(snapshot: unknown): void {
      if (
        !isRecord(snapshot) ||
        typeof snapshot.dragIndex !== "number" ||
        !Number.isInteger(snapshot.dragIndex) ||
        typeof snapshot.draggingDelete !== "boolean" ||
        typeof snapshot.dragActive !== "boolean" ||
        !Array.isArray(snapshot.origin) ||
        !Array.isArray(snapshot.cache) ||
        !snapshot.origin.every((n) => typeof n === "number" && Number.isFinite(n)) ||
        !snapshot.cache.every((n) => typeof n === "number" && Number.isFinite(n)) ||
        !(
          snapshot.dragValue === null ||
          (typeof snapshot.dragValue === "number" && Number.isFinite(snapshot.dragValue))
        )
      )
        throw Error("slider: invalid state snapshot");
      const value =
        isRecord(snapshot.current) && snapshot.current.undefined === true
          ? undefined
          : sliderValue(snapshot.current);
      if (!controlled) current = value;
      dragIndex = snapshot.dragIndex;
      dragValue = snapshot.dragValue ?? undefined;
      dragActive = snapshot.dragActive;
      draggingDelete = snapshot.draggingDelete;
      origin = [...snapshot.origin];
      cache = [...snapshot.cache];
    },
  };
}

// 几何、旧style与语义style合成一份有序计划，空值确实删除前层声明。
export function mergeStyle(part: string, ...layers: (SemanticStyle | undefined)[]): SemanticStyle {
  const properties: Record<string, string> = {},
    order: string[] = [],
    numbers = new Set<string>();
  for (const layer of layers) {
    if (!layer) continue;
    for (const name of layer.order ?? Object.keys(layer.properties).sort()) {
      if (!Object.hasOwn(properties, name)) order.push(name);
      properties[name] = layer.properties[name] ?? "";
      if (layer.numberProperties?.includes(name)) numbers.add(name);
      else numbers.delete(name);
    }
  }
  return { part, properties, order, numberProperties: order.filter((name) => numbers.has(name)) };
}
const legacyStyle = (styles: SemanticStyle[], index: number) =>
  styles[0]?.part === "all" ? styles[0] : styles[index];
const geometry = (part: string, properties: Record<string, string>): SemanticStyle => ({
  part,
  properties,
  order: Object.keys(properties),
});
export type Layout = {
  values: number[];
  disabled: boolean;
  editable: boolean;
  direction: Direction;
  tracks: { start: number; end: number }[];
  dots: { value: number; active: boolean }[];
  marks: { value: number; active: boolean }[];
  styles: SemanticState[];
  parts: string[];
  css: string;
  ariaTexts: (string | null)[];
};
export function layout(
  owner: string,
  options: SliderOptions,
  values: number[],
  state: SemanticState,
  disabled: Disabled,
  helper?: number,
  rawValues = values,
): Layout {
  const direction = directionOf(options),
    [, getDisabledState] = makeDisabled(disabled);
  const sorted = [...values].sort((a, b) => a - b);
  const start = options.range ? sorted[0] : options.min,
    end = sorted.at(-1);
  const active = (value: number) =>
    options.included && start !== undefined && end !== undefined && value >= start && value <= end;
  const tracks =
    options.track && options.included
      ? trackValues(rawValues, options.range, options.startPoint, options.min)
      : [];
  const dotList = dotValues(
    options.marks,
    options.dots,
    options.min,
    options.max,
    options.step,
  ).map((value) => ({ value, active: active(value) }));
  const styles: SemanticStyle[] = [],
    partNames = ["root", "rail"];
  const publicStyle = (part: string) => state.styles.find((s) => s.part === part);
  const add = (part: string, ...layers: (SemanticStyle | undefined)[]) => {
    partNames.push(part);
    styles.push(mergeStyle(part, ...layers));
  };
  styles.push(
    mergeStyle("root", publicStyle("root")),
    mergeStyle("rail", options.railStyle, publicStyle("rail")),
  );
  for (const [i, track] of tracks.entries())
    add(
      `track-${i}`,
      geometry("", trackPosition(direction, track.start, track.end, options.min, options.max)),
      legacyStyle(options.trackStyles, i),
      publicStyle("track"),
    );
  if (tracks.length && (state.classNames.tracks || publicStyle("tracks")))
    add(
      "tracks-layout",
      geometry(
        "",
        trackPosition(
          direction,
          tracks[0]?.start ?? 0,
          tracks.at(-1)?.end ?? 0,
          options.min,
          options.max,
        ),
      ),
      publicStyle("tracks"),
    );
  for (const [i, dot] of dotList.entries()) {
    const extra = options.dotStyles.find((s) => s.value === dot.value);
    add(
      `dot-${i}`,
      geometry("", getDirectionStyle(direction, dot.value, options.min, options.max)),
      extra?.normal,
      dot.active ? extra?.active : undefined,
    );
  }
  for (const [i, value] of values.entries())
    add(
      `handle-${i}`,
      geometry("", getDirectionStyle(direction, value, options.min, options.max)),
      legacyStyle(options.handleStyles, i),
      publicStyle("handle"),
    );
  for (const [i, mark] of options.marks.entries())
    add(
      `mark-${i}`,
      geometry("", getDirectionStyle(direction, mark.value, options.min, options.max)),
      mark.style,
    );
  if (helper !== undefined)
    add(
      "helper",
      geometry("", getDirectionStyle(direction, helper, options.min, options.max)),
      publicStyle("handle"),
      geometry("", { visibility: "hidden", "pointer-events": "none" }),
    );
  const expanded = [{ key: state.key, classNames: {}, styles }];
  return {
    values,
    disabled: getDisabledState(values)[0],
    editable: options.editable && !getDisabledState(values)[1],
    direction,
    tracks,
    dots: dotList,
    marks: options.marks.map((m) => ({ value: m.value, active: active(m.value) })),
    styles: expanded,
    parts: partNames,
    css: prepareSemanticStyle(owner, expanded, partNames, { ownedParts: true, ownerWeight: 8 }).css,
    ariaTexts: values.map((value, index) => {
      const expression = getIndex(options.ariaValueText, options.ariaValueTextSingle ? 0 : index);
      if (!expression) return null;
      const text = evaluateExpression(expression, { value });
      if (typeof text !== "string")
        throw Error("slider: ariaValueText formatter must return a string");
      return text;
    }),
  };
}
export type WireOptions = Omit<SliderOptions, "step" | "pushable"> & {
  step: ComputedValue;
  pushable: ComputedValue;
  value?: JSONValue;
  defaultValue?: JSONValue;
  valueCodec: Codec;
  changeCodec: Codec;
};
export function optionsFromWire(c: WireOptions): SliderOptions {
  const step = readComputed(c.step),
    pushable = readComputed(c.pushable);
  if (
    !(step === null || typeof step === "number") ||
    !(pushable === false || pushable === null || typeof pushable === "number")
  )
    throw Error("slider: invalid numeric configuration");
  for (const expression of c.ariaValueText) validateExpression(expression, false);
  return { ...c, step, pushable };
}
export function tooltipText(
  value: number | undefined,
  formatter?: Expression,
): string | number | boolean | null | undefined {
  if (!formatter) return value === undefined ? "" : value.toString();
  const result = evaluateExpression(formatter, { value });
  if (
    result === undefined ||
    result === null ||
    typeof result === "string" ||
    typeof result === "boolean" ||
    typeof result === "number"
  )
    return result;
  throw Error("slider: tooltip formatter must return scalar content");
}
export function prepareSSR(input: {
  id: string;
  options: WireOptions;
  disabled: Disabled;
  state: SemanticState;
}): Layout {
  const options = optionsFromWire(input.options);
  const value = sliderValue(logicalValue(input.options.valueCodec, input.options.value));
  const defaultValue = sliderValue(
    logicalValue(input.options.changeCodec, input.options.defaultValue),
  );
  const state = createSliderState(options, value, defaultValue);
  state.external(value, input.disabled);
  return layout(input.id, options, state.raw(), input.state, input.disabled);
}
