import {
  clippedMeasurementCSS,
  measureAlign,
  watchPopupScroll,
} from "../../internal/browser/floating/measure";
import type {
  Binding,
  DatePickerControl,
  DateValue,
  JSONValue,
  ValueBinding,
} from "../../internal/browser/generated/protocol";
import { parseValueBinding } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
  readDeclaration,
} from "../../internal/browser/runtime/lifecycle";
import { registerButtonParent } from "../../internal/browser/shared/button-parent";
import { computedValue } from "../../internal/browser/shared/computed";
import { createPopupMotion } from "../../internal/browser/shared/css-motion";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import { domSnapshot } from "../../internal/browser/shared/dom-events";
import { fieldChange, fieldValidate, normalize } from "../../internal/browser/shared/fields";
import { captureFocus, isRestoringFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { resolveVariant } from "../../internal/browser/shared/form-variant";
import { registerInputControl } from "../../internal/browser/shared/input-control";
import { linkPortal } from "../../internal/browser/shared/logical-tree";
import { ownNativeInputValue } from "../../internal/browser/shared/native-input-value";
import { calculateOverflow, type OverflowState } from "../../internal/browser/shared/overflow";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownMutableStyle, quote } from "../../internal/browser/shared/semantic-styles";
import { logicalValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { resolveZIndex } from "../../internal/browser/shared/z-index";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import { clockValue } from "../../internal/dateclock/clock";
import { readDateValue } from "../../internal/datevalue/native_gen.mjs";
import {
  eventPlan,
  type Mode,
  type Panel,
  type Action as PanelAction,
} from "../../internal/pickerpanel/native_gen.mjs";
import {
  type ColumnType,
  dateTimeEvent,
  type Panel as TimePanel,
  timeEvent,
  type UnitValue,
} from "../../internal/pickertime/native_gen.mjs";
import rules from "../../internal/schema/datepickerstyles/rules.json";
import links from "../../internal/schema/sharedlinkstyles/rules.json";
import { syncAppearance } from "./appearance";
import { registerDatePicker } from "./control";
import { read } from "./descriptor";
import {
  panel as build,
  emptyOverflow,
  eventValue,
  initialTagLayout,
  modelValue,
  multipleValues,
  nativeValue,
  pickerPlacement,
  popupZIndex,
  rootClasses,
  semantic,
  signature,
  spec,
  tagCount,
  tagKeys,
  tagLayout,
  timePanel,
} from "./logic";
import { bindMaskInput } from "./mask-input";
import {
  type Action,
  type AnyEffect,
  type AnyState,
  initial,
  type MultiplePresentation,
  panelInput,
  pendingFrames,
  placements,
  presentation,
  renderValues,
  timeInput,
  transition,
} from "./native_gen.mjs";
import { focusPanelForModeChange, type PanelSelection, paintDatePanel } from "./panel-view";
import {
  panelFocus,
  pickerFieldSnapshot,
  pickerSource,
  projectPickerField,
  restorePickerOwned,
} from "./picker-owned";
import { bindPresets, presetValues } from "./presets";
import { mountRange } from "./range-client";
import { paintTimeView, releaseTimeColumns, type TimeColumns } from "./time-view";

const json = (value: unknown): JSONValue => JSON.parse(JSON.stringify(value));
const day = (value: DateValue) =>
  JSON.stringify([value.civil?.year, value.civil?.month, value.civil?.day]);
const initialGeometry = "/* DatePicker popup geometry */";
type Row = { node: HTMLTableRowElement; cells: Map<string, HTMLTableCellElement> };
export const identity = (root: HTMLElement) => {
  const input = root.querySelector<HTMLInputElement>(
    ':scope > [data-antgo-part="datepicker-input-holder"] > input[data-antgo-part="datepicker-input"]',
  );
  return input ? input.id : root.id;
};
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  readDeclaration(root, context, read);
};
// Renderer replaces only its own picker, while the named Item remains mounted.
// Project its declared value owner before Form reconciles that replacement.
export function project(
  root: HTMLElement,
  previous: JSONValue | undefined,
  _context: ComponentContext,
  preserve: boolean,
  previousRoot?: HTMLElement,
): void {
  if (
    !preserve ||
    root.dataset.antgoDatepickerRendered !== "true" ||
    !isRecord(previous) ||
    !isRecord(previous.field)
  )
    return;
  const field = previous.field,
    { c, input } = read(root);
  if (!c.renderer || field.bank !== c.renderer.bank || field.version !== c.renderer.version) return;
  if (
    typeof field.form !== "string" ||
    typeof field.item !== "string" ||
    field.control !== (c.multiple || c.range ? root.id : input.id)
  )
    throw Error("datepicker: invalid field ownership snapshot");
  // An explicit incoming declaration always owns its own Form context.
  if (root.dataset.antgoFieldControl || c.binding) return;
  if (
    !previousRoot ||
    previousRoot.dataset.antgoFieldItem !== field.item ||
    previousRoot.dataset.antgoForm !== field.form
  )
    throw Error("datepicker: missing previous Form.Item");
  projectPickerField(root, previousRoot, c);
  c.binding = parseValueBinding(field.binding);
  c.controlled = true;
  root.dataset.antgoForm = field.form;
  root.dataset.antgoFieldItem = field.item;
  root.dataset.antgoFieldControl = field.control;
  root.dataset.antgoProps = JSON.stringify(c);
}
export const mount: Mount = (root, context) => {
  const data = readDeclaration(root, context, read);
  if (data.range) return mountRange(root, context, data);
  return mountSingle(root, context, data);
};
const mountSingle = (
  root: HTMLElement,
  context: ComponentContext,
  data: Extract<ReturnType<typeof read>, { range: false }>,
) =>
  lifecycle((owner) => {
    const { styles, c, prefix, input, sources } = data,
      sheet = styles.own(root),
      geometry = ownMutableStyle(root, "datepicker", initialGeometry);
    owner.cleanup(sheet.dispose);
    owner.cleanup(geometry.dispose);
    owner.cleanup(registerInputControl(root, input));
    let tracked = input.value;
    owner.cleanup(
      ownNativeInputValue(
        input,
        (next) => {
          tracked = next;
        },
        "datepicker",
      ),
    );
    let state = data.preparedState,
      busy = false,
      restoring = false,
      disposed = false,
      ready = false,
      currentEvent: Event | undefined,
      popup: HTMLDivElement | undefined,
      popupEvents: AbortController | undefined,
      unlink: (() => void) | undefined,
      releaseVariables: (() => void) | undefined,
      stopButton: ReturnType<typeof registerButtonParent> | undefined,
      geometryCSS = initialGeometry,
      flips: Record<string, boolean> = {},
      requested = "",
      lastPanel: Panel | undefined,
      rows = new Map<string, Row>(),
      cells = new Map<HTMLElement, PanelSelection>();
    const preparedValues = c.multiple ? renderValues(state, data.preparedSpec) : c.value;
    const retired = new Set<HTMLElement>(),
      openFrames = new Map<string, number>(),
      postPaint: Action[] = [];
    let resizeFrame = 0;
    const tagSheet = c.multiple
      ? ownMutableStyle(root, "tags", initialTagLayout(root.id, c).css)
      : undefined;
    if (tagSheet) owner.cleanup(tagSheet.dispose);
    let overflowState = emptyOverflow(),
      overflowWidth: number | null = null,
      restWidth: number | null = 0,
      previousRestWidth: number | null = 0,
      tagMeasureQueued = false;
    const _tagNodes = new Map<string, HTMLElement>(),
      tagWidths = new Map<unknown, number>();
    const tagObserver = new ResizeObserver(() => scheduleTags());
    owner.cleanup(() => tagObserver.disconnect());

    const timeColumns: TimeColumns = new Map();
    function source(name: string) {
      const html = sources.get(name);
      if (html === undefined) throw Error("datepicker: missing finite source");
      return pickerSource(root, html);
    }
    function bound(binding: ValueBinding) {
      const source = context.models.source(binding);
      return logicalValue(source.codec, source.value);
    }
    function disabled() {
      return c.disabled || !!(c.disabledWhen && context.models.condition(c.disabledWhen));
    }
    function now() {
      return !ready || c.clock.domain === "snapshot" ? c.now : clockValue(Date.now(), c.clock);
    }
    function specification() {
      const base = spec(c);
      base.now = now();
      base.disabled = disabled();
      if (c.binding) {
        if (base.multiple) base.values = multipleValues(bound(c.binding));
        else base.value = nativeValue(bound(c.binding));
      }
      if (c.openBinding) {
        const v = bound(c.openBinding);
        if (typeof v !== "boolean") throw Error("datepicker: invalid open binding");
        base.open = v;
      }
      if (c.modeBinding) {
        const v = bound(c.modeBinding);
        if (
          ![
            "date",
            "month",
            "year",
            "decade",
            "quarter",
            "week",
            ...(c.picker === "time" ? ["time"] : []),
          ].includes(String(v))
        )
          throw Error("datepicker: invalid mode binding");
        base.mode = v as Mode;
      }
      if (c.pickerValueBinding) base.pickerValue = readDateValue(bound(c.pickerValueBinding));
      return base;
    }
    function currentTimeInput() {
      return timeInput(state, specification());
    }
    function emit(name: string, binding: Binding | undefined, data: JSONValue) {
      if (binding) context.events.emit(root, `datepicker.${name}`, binding, data);
    }
    function valueWrite(binding: ValueBinding, value: DateValue | DateValue[] | null) {
      const normalized = normalize(root, context, binding, value);
      context.models.write(binding, normalized.value);
      fieldChange(root, "change", normalized.changed);
      fieldValidate(root);
    }
    function perform(action: Action | readonly Action[]) {
      const result = transition(state, action, specification());
      state = result.state;
      effects(result.effects);
    }
    function effects(list: AnyEffect[]) {
      for (const effect of list) {
        switch (effect.type) {
          case "change": {
            const value = eventValue(effect.value, c.multiple === true);
            if (c.binding) valueWrite(c.binding, value);
            emit("change", c.onChange, {
              value: json(value),
              dateString: computedValue(effect.dateString),
            });
            break;
          }
          case "calendarChange": {
            const value = json(eventValue(effect.value, c.multiple === true));
            emit("calendarChange", c.onCalendarChange, {
              value,
              dateString: computedValue(effect.dateString),
            });
            if (c.picker === "time" && !c.multiple && c.onSelect)
              emit("select", c.onSelect, { value });
            break;
          }
          case "ok":
            emit("ok", c.onOk, { value: json(eventValue(effect.value, c.multiple === true)) });
            break;
          case "openChange":
            if (c.openBinding) context.models.write(c.openBinding, effect.open);
            emit("openChange", c.onOpenChange, { open: effect.open });
            break;
          case "pickerValueChange":
            if (c.pickerValueBinding) context.models.write(c.pickerValueBinding, effect.value);
            emit("pickerValueChange", c.onPickerValueChange, {
              value: json(effect.value),
              source: effect.source,
              mode: effect.mode,
            });
            break;
          case "panelChange":
            if (c.modeBinding) context.models.write(c.modeBinding, effect.mode);
            emit("panelChange", c.onPanelChange, {
              value: json(modelValue(effect.value)),
              mode: effect.mode,
            });
            break;
          case "focus":
            input.focus({ preventScroll: effect.preventScroll ?? false });
            break;
          case "focusEvent":
          case "blurEvent": {
            if (currentEvent) {
              const target =
                currentEvent.target instanceof HTMLElement ? currentEvent.target : input;
              emit(
                effect.type === "focusEvent" ? "focus" : "blur",
                effect.type === "focusEvent" ? c.onFocus : c.onBlur,
                domSnapshot(target, currentEvent),
              );
            }
            break;
          }
          case "clear":
            emit("clear", c.onClear, {});
            break;
          case "cancelOpen":
          case "cancelInput": {
            const kind = effect.type === "cancelOpen" ? "open" : "input",
              key = `${kind}:${effect.id}`;
            const frame = openFrames.get(key);
            if (frame !== undefined) cancelAnimationFrame(frame);
            openFrames.delete(key);
            break;
          }
          case "scheduleOpen":
          case "scheduleInput": {
            const id = effect.id,
              kind = effect.type === "scheduleOpen" ? "open" : "input",
              key = `${kind}:${id}`;
            const frame = requestAnimationFrame(() => {
              openFrames.delete(key);
              run(() => perform({ type: kind === "open" ? "openFrame" : "inputFrame", id }));
            });
            openFrames.set(key, frame);
            break;
          }
          case "popupClosed":
            postPaint.push({ type: "popupClosed" });
            break;
        }
      }
    }
    function attached(target: EventTarget | null) {
      return target instanceof Node && (root.contains(target) || !!popup?.contains(target));
    }
    const motion = createPopupMotion({
      signal: owner.signal,
      name: () => `${c.rootPrefix}-slide-up`,
      enabled: () =>
        context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token.motion !== false,
      prepare: () => align(true),
      end: () => {
        if (state.open) {
          for (const column of timeColumns.values()) column.control.settleScroll();
        }
        return true;
      },
      commit: (work) => run(work),
    });
    owner.cleanup(motion.dispose);
    const selector = `[data-antgo-datepicker-popup="${quote(root.id)}"]`.repeat(2),
      measurement = clippedMeasurementCSS(selector);
    function align(prepare = false) {
      if (!popup || !state.open) return;
      // Trigger measures its unscaled prepare surface, then freezes alignment
      // until the real motion ends. The start class intentionally has scale(0).
      if (motion.classes().length && !prepare) return;
      const placement = pickerPlacement(c.placement);
      const stretch = `${selector}{min-width:${root.offsetWidth}px}`;
      geometry.write(geometryCSS + measurement + stretch);
      const measured = measureAlign(popup, root, placement, flips, (extra) =>
        geometry.write(geometryCSS + measurement + stretch + extra),
      );
      if (!measured) return;
      const offset = measured;
      const placementName = Object.entries(placements).find(
        ([, info]) =>
          info.points[0] === measured.align.points?.[0] &&
          info.points[1] === measured.align.points?.[1],
      )?.[0];
      if (placementName === undefined) throw Error("datepicker: unknown aligned placement");
      popup.dataset.antgoDatepickerPlacement = placementName;
      popup.className = popupClasses();
      geometryCSS = `${selector}{left:${offset.left}px;top:${offset.top}px;right:auto;bottom:auto;min-width:${root.offsetWidth}px;--arrow-x:${offset.arrowX}px;--arrow-y:${offset.arrowY}px}`;
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? ""),
        token = scope.result.components.DatePicker?.zIndexPopup;
      if (typeof token !== "number") throw Error("datepicker: missing popup z-index");
      const custom = popupZIndex(c, state.mode, disabled()),
        z = resolveZIndex(root, "DatePicker", token, custom).zIndex;
      if (z !== undefined) geometryCSS += `${selector}{z-index:${z}}`;
      geometry.write(geometryCSS + measurement);
    }
    function attachPopup() {
      if (popup) return;
      popup = document.createElement("div");
      popup.dataset.antgoDatepickerPopup = root.id;
      popup.dataset.antgoDatepickerStyle = root.id;
      popup.dataset.antgoTheme = root.dataset.antgoTheme ?? "";
      popup.dataset.antgoCssVar = root.dataset.antgoCssVar ?? "";
      popup.dataset.antgoReset = "false";
      popup.dataset.antgoThemeContextOnly = "true";
      popup.dataset.antgoSemanticPart = "popup.root";
      popup.dataset.antgoSemanticPartOwner = root.id;
      popup.append(source("panel"));
      const host =
        (c.container ? document.querySelector(c.container) : null) ??
        (c.containerFallback ? document.getElementById(c.containerFallback) : null) ??
        document.body;
      if (!(host instanceof HTMLElement)) throw Error("datepicker: unsupported popup container");
      popupEvents = new AbortController();
      unlink = linkPortal(popup, root);
      motion.bind(popup);
      motion.sync(state.open);
      popup.className = popupClasses();
      host.append(popup);
      context.themes.apply(popup);
      releaseVariables = context.themes.registerComponentVariables(
        popup,
        "DatePicker",
        `${prefix}-css-var`,
      );
      if (c.presets?.length) {
        const value = (index: number) => {
          const first = presetValues(c, index, now())[0];
          if (!first) throw Error("datepicker: preset is missing its value");
          return first;
        };
        bindPresets(
          popup,
          popupEvents.signal,
          (index, event) => run(() => perform({ type: "preset", value: value(index) }), event),
          (index, event) =>
            run(
              () =>
                perform({
                  type: "hover",
                  value: index === null ? null : value(index),
                  source: "preset",
                }),
              event,
            ),
        );
      }
      popup.addEventListener(
        "focusin",
        (e) => {
          if (e.target instanceof HTMLElement && isRestoringFocus(e.target)) return;
          run(() => perform({ type: "focus", source: "panel" }), e);
        },
        { signal: popupEvents.signal },
      );
      popup.addEventListener(
        "focusout",
        (e) =>
          run(
            () =>
              perform({
                type: "blur",
                source: "panel",
                relatedInternal: attached(e.relatedTarget),
                disabledTarget:
                  e.target instanceof HTMLElement && e.target.hasAttribute("disabled"),
              }),
            e,
          ),
        { signal: popupEvents.signal },
      );
      popup.addEventListener(
        "click",
        (e) => {
          const target = e.target instanceof Element ? e.target : undefined,
            cell = target?.closest<HTMLElement>("td[data-antgo-datepicker-value]"),
            unit = target?.closest<HTMLElement>("li[data-antgo-datepicker-time-unit]"),
            header = target?.closest<HTMLElement>("[data-antgo-datepicker-header]"),
            view = target?.closest<HTMLElement>("[data-antgo-datepicker-view]");
          if (unit) {
            if (!unit.classList.contains(`${prefix}-time-panel-cell-disabled`))
              run(() => timeAction(unit, "select"), e);
          } else if (cell) {
            const plan = cells.get(cell);
            if (plan && !plan.disabled) run(() => selectCell(plan.value), e);
          } else if (header && !(header instanceof HTMLButtonElement && header.disabled)) {
            const key = header.dataset.antgoDatepickerHeader;
            run(() => panelAction({ type: "header", key: key as "prev" }), e);
          } else if (view) {
            focusPanelForModeChange(view);
            const plan = lastPanel?.header.views.find(
              (v) => v.key === view.dataset.antgoDatepickerView,
            );
            if (plan?.mode)
              run(
                () =>
                  panelAction({
                    type: "mode",
                    mode: plan.mode as Mode,
                    ...(plan.value ? { value: plan.value } : {}),
                  }),
                e,
              );
          } else if (target?.closest('button[data-antgo-part="datepicker-now"]:enabled'))
            run(() => perform({ type: "now" }), e);
          else if (target?.closest('button[data-antgo-part="datepicker-ok"]:enabled'))
            run(() => perform({ type: "confirm" }), e);
        },
        { signal: popupEvents.signal },
      );
      popup.addEventListener(
        "mouseover",
        (e) => {
          const target =
            e.target instanceof Element
              ? e.target.closest<HTMLElement>("td[data-antgo-datepicker-value]")
              : null;
          if (!target || (e.relatedTarget instanceof Node && target.contains(e.relatedTarget)))
            return;
          const cell = cells.get(target);
          if (cell && !cell.disabled) run(() => hoverDate(cell.value), e);
        },
        { signal: popupEvents.signal },
      );
      popup.addEventListener(
        "mouseout",
        (e) => {
          const target =
            e.target instanceof Element
              ? e.target.closest<HTMLElement>("td[data-antgo-datepicker-value]")
              : null;
          if (!target || (e.relatedTarget instanceof Node && target.contains(e.relatedTarget)))
            return;
          const cell = cells.get(target);
          if (cell && !cell.disabled)
            run(() => perform({ type: "hover", value: null, source: "cell" }), e);
        },
        { signal: popupEvents.signal },
      );
      popup.addEventListener(
        "dblclick",
        (e) => {
          const target =
            e.target instanceof Element
              ? e.target.closest<HTMLElement>("td[data-antgo-datepicker-value]")
              : null;
          const unit =
            e.target instanceof Element
              ? e.target.closest<HTMLElement>("li[data-antgo-datepicker-time-unit]")
              : null;
          if (unit && !unit.classList.contains(`${prefix}-time-panel-cell-disabled`))
            run(() => timeAction(unit, "doubleClick"), e);
          else if (target && c.needConfirm) {
            const cell = cells.get(target);
            if (cell && !cell.disabled && cell.doubleClick !== false)
              run(() => perform({ type: "confirm" }), e);
          }
        },
        { signal: popupEvents.signal },
      );
      for (const name of ["mouseover", "mouseout"] as const)
        popup.addEventListener(
          name,
          (e) => {
            const unit =
              e.target instanceof Element
                ? e.target.closest<HTMLElement>("li[data-antgo-datepicker-time-unit]")
                : null;
            if (!unit || (e.relatedTarget instanceof Node && unit.contains(e.relatedTarget)))
              return;
            run(() => timeAction(unit, name === "mouseover" ? "hover" : "leave"), e);
          },
          { signal: popupEvents.signal },
        );
      context.mountOwned(popup);
      const ok = popup.querySelector<HTMLElement>(`[id="${CSS.escape(root.id)}-ok"]`);
      if (ok)
        stopButton = registerButtonParent(ok, {
          owner: root,
          disabled: () => presentation(state, specification()).okDisabled,
          click: () => run(() => perform({ type: "confirm" })),
        });
    }
    function popupClasses() {
      const s = semantic(c, state.mode, disabled());
      return [
        `${prefix}-dropdown`,
        !state.open && !motion.displayed() && `${prefix}-dropdown-hidden`,
        c.hashClass,
        root.dataset.antgoCssVar,
        `${prefix}-css-var`,
        c.rootClass,
        s.classNames["popup.root"],
        c.rtl && `${prefix}-dropdown-rtl`,
        `${prefix}-dropdown-placement-${popup?.dataset.antgoDatepickerPlacement ?? c.placement}`,
        ...motion.classes(),
      ]
        .filter(Boolean)
        .join(" ");
    }
    function removePopup() {
      const old = popup;
      if (!old) return;
      popup = undefined;
      popupEvents?.abort();
      popupEvents = undefined;
      stopButton?.();
      stopButton = undefined;
      releaseTimeColumns(timeColumns);
      old.remove();
      context.destroyOwned(old);
      unlink?.();
      unlink = undefined;
      releaseVariables?.();
      releaseVariables = undefined;
      rows.clear();
      cells.clear();
      lastPanel = undefined;
    }
    function selectCell(value: DateValue) {
      if (c.showTime && state.mode === "date") {
        const events = dateTimeEvent(currentTimeInput(), { type: "select", value });
        const actions: Action[] = [];
        for (const event of events)
          if (event.type === "select" && event.value)
            actions.push(...selectionActions(event.value));
        if (actions.length) perform(actions);
        return;
      }
      perform(selectionActions(value));
    }
    function selectionActions(value: DateValue): Action[] {
      const sp = specification();
      const t =
        c.picker === "time"
          ? eventPlan(
              { ...currentTimeInput(), picker: "time", mode: "time" },
              { type: "select", value },
            )
          : eventPlan(panelInput(state, sp), { type: "select", value });
      const actions: Action[] = [];
      for (const event of t.events) {
        if (event.type === "select" && event.value)
          actions.push({ type: "select", value: event.value, mode: state.mode });
        else if (event.type === "pickerValueChange" && event.value)
          actions.push({ type: "pickerValue", value: event.value });
        else if (event.type === "panelChange" && event.mode)
          actions.push({
            type: "mode",
            mode: event.mode,
            ...(event.value ? { value: event.value } : {}),
          });
      }
      return actions;
    }
    function hoverDate(value: DateValue) {
      if (c.showTime && state.mode === "date") {
        const events = dateTimeEvent(currentTimeInput(), { type: "hover", value });
        const actions: Action[] = [];
        for (const event of events)
          if (event.type === "hover")
            actions.push({ type: "hover", value: event.value, source: "cell" });
        if (actions.length) perform(actions);
      } else perform({ type: "hover", value, source: "cell" });
    }
    function timeAction(node: HTMLElement, type: "select" | "hover" | "leave" | "doubleClick") {
      const column = node.closest<HTMLElement>("[data-antgo-datepicker-time-column]")?.dataset
        .antgoDatepickerTimeColumn as ColumnType;
      const value = JSON.parse(node.dataset.antgoDatepickerTimeUnit ?? "") as UnitValue;
      applyTime(column, type, value);
    }
    function applyTime(
      column: ColumnType,
      type: "select" | "hover" | "leave" | "doubleClick",
      value: UnitValue,
    ) {
      // Hiding a retained column can reset its scroll position. Its delayed
      // callback must not replace the value that was just confirmed.
      if (!state.open) return;
      const events = timeEvent(
          currentTimeInput(),
          type === "leave" ? { type, column } : { type, column, value },
        ),
        actions: Action[] = [];
      for (const event of events) {
        if (event.type === "select" && event.value) actions.push(...selectionActions(event.value));
        else if (event.type === "hover")
          actions.push({ type: "hover", value: event.value, source: "cell" });
        else if (event.type === "doubleClick" && c.needConfirm) actions.push({ type: "confirm" });
      }
      if (actions.length) perform(actions);
    }
    function panelAction(action: PanelAction) {
      const t = eventPlan(panelInput(state, specification()), action);
      const actions: Action[] = [];
      for (const event of t.events) {
        if (event.type === "pickerValueChange" && event.value)
          actions.push({ type: "pickerValue", value: event.value });
        else if (event.type === "panelChange" && event.mode)
          actions.push({
            type: "mode",
            mode: event.mode,
            ...(event.value ? { value: event.value } : {}),
          });
      }
      if (actions.length) perform(actions);
    }
    function retire(node: HTMLElement) {
      node.remove();
      retired.add(node);
      context.events.afterCommit(() => {
        if (!retired.delete(node)) return;
        context.destroyOwned(node);
      });
    }
    function mark(node: HTMLElement, part: string) {
      node.dataset.antgoSemanticPart = part;
      node.dataset.antgoSemanticPartOwner = root.id;
    }
    function paintPanel(plan: Panel) {
      if (!popup) return;
      lastPanel = plan;
      if (c.picker === "time") {
        paintTime(timePanel(c, state, specification()));
        paintFooter();
        return;
      }
      const body = popup.querySelector<HTMLElement>("[data-antgo-datepicker-panel]");
      if (!body) throw Error("datepicker: missing live panel");
      const next = paintDatePanel(body, plan, {
        panelIndex: 0,
        hasSource: (name) => sources.has(name),
        prefix,
        c,
        s: semantic(c, state.mode, disabled()),
        rows,
        context,
        mark,
        source,
        retire,
        order,
      });
      rows = next.rows;
      cells = next.cells;
      paintTime(timePanel(c, state, specification()));
      paintFooter();
    }
    function paintTime(plan: TimePanel | null) {
      paintTimeView(
        {
          popup,
          c,
          prefix,
          context,
          s: semantic(c, state.mode, disabled()),
          timeColumns,
          source,
          retire,
          mark,
          run,
          applyTime,
          order,
        },
        plan,
      );
    }
    function paintFooter() {
      if (!popup) return;
      const ui = presentation(state, specification()),
        today = popup.querySelector<HTMLButtonElement>('[data-antgo-part="datepicker-now"]'),
        customOK = popup.querySelector<HTMLButtonElement>('[data-antgo-part="datepicker-ok"]');
      if (customOK) customOK.disabled = ui.okDisabled;
      if (today) {
        today.hidden = !ui.popupShowNow;
        today.disabled = ui.nowDisabled;
      }
      stopButton?.sync();
    }
    function tagCloseNode(value: DateValue) {
      const close = document.createElement("span");
      close.className = `${prefix}-selection-item-remove`;
      close.append(source("remove-icon"));
      close.dataset.antgoDatepickerTagRemove = signature(value);
      return close;
    }
    function tagDefault(label: string, value: DateValue | undefined, closable: boolean) {
      const tag = document.createElement("span");
      tag.className = `${prefix}-selection-item`;
      tag.title = label;
      const text = document.createElement("span");
      text.className = `${prefix}-selection-item-content`;
      text.textContent = label;
      tag.append(text);
      if (closable && value) {
        tag.append(tagCloseNode(value));
      }
      return tag;
    }
    function tagProjection(ui: MultiplePresentation) {
      const keys = tagKeys(ui.tags.map((tag) => tag.value));
      return ui.tags.map((tag, index) => ({ ...tag, contentKey: keys[index] as string }));
    }
    function paintTags(ui: MultiplePresentation) {
      const overflow = root.querySelector<HTMLElement>("[data-antgo-datepicker-overflow]");
      if (!overflow) throw Error("datepicker: missing multiple overflow");
      if (c.renderer?.tag && frameKey() !== serverFrameKey()) {
        requestRenderer();
        return;
      }
      const tags = tagProjection(ui),
        layout = tagLayout(
          root.id,
          tags,
          c.maxTagCount === undefined ? undefined : tagCount(c.maxTagCount),
          overflowWidth,
          overflowState,
        );
      const old = new Map(
          [...overflow.children]
            .filter((n): n is HTMLElement => n instanceof HTMLElement)
            .map((node) => [node.dataset.antgoDatepickerOverflowSlot ?? "", node]),
        ),
        ordered: HTMLElement[] = [],
        added: HTMLElement[] = [];
      for (const item of layout.items) {
        let node = old.get(item.contentKey);
        old.delete(item.contentKey);
        const record = c.tags?.find((tag) => tag.key === item.contentKey);
        if (!node) {
          node = document.createElement("div");
          node.className = `${prefix}-selection-overflow-item`;
          node.dataset.antgoDatepickerOverflowSlot = item.contentKey;
          if (record) node.append(source(record.source));
          else {
            if (c.renderer?.tag) throw Error("datepicker: tag renderer source is missing");
            node.append(tagDefault(item.label, item.value, item.closable));
          }
          added.push(node);
        } else if (!record) {
          const tag = node.firstElementChild;
          if (tag instanceof HTMLElement) {
            tag.title = item.label;
            const text = tag.querySelector(`.${prefix}-selection-item-content`);
            if (text) text.textContent = item.label;
            let close = tag.querySelector<HTMLElement>("[data-antgo-datepicker-tag-remove]");
            if (!item.closable) close?.remove();
            else if (!close) {
              close = tagCloseNode(item.value);
              tag.append(close);
            }
            if (close) close.dataset.antgoDatepickerTagRemove = signature(item.value);
          }
        }
        if (item.hidden) node.setAttribute("aria-hidden", "true");
        else node.removeAttribute("aria-hidden");
        ordered.push(node);
        if (c.maxTagCount === "responsive") tagObserver.observe(node);
      }
      if (layout.restLabel !== undefined) {
        let rest = old.get("rest");
        old.delete("rest");
        if (!rest) {
          rest = document.createElement("div");
          rest.className = `${prefix}-selection-overflow-item ${prefix}-selection-overflow-item-rest`;
          rest.dataset.antgoDatepickerOverflowSlot = "rest";
          rest.append(tagDefault(layout.restLabel, undefined, false));
        }
        const tag = rest.firstElementChild as HTMLElement;
        tag.title = layout.restLabel;
        const text = tag.querySelector(`.${prefix}-selection-item-content`);
        if (text) text.textContent = layout.restLabel;
        if (layout.restHidden) rest.setAttribute("aria-hidden", "true");
        else rest.removeAttribute("aria-hidden");
        ordered.push(rest);
        if (c.maxTagCount === "responsive") tagObserver.observe(rest);
      }
      order(overflow, ordered);
      for (const node of old.values()) {
        tagObserver.unobserve(node);
        retire(node);
      }
      for (const node of added) context.mountOwned(node);
      tagSheet?.write(layout.css);
      const selector = root.querySelector<HTMLElement>("[data-antgo-datepicker-selector]");
      if (!selector) throw Error("datepicker: missing selector");
      let placeholder = selector.querySelector<HTMLElement>("[data-antgo-datepicker-placeholder]");
      if (!ui.tags.length) {
        if (!placeholder) {
          placeholder = document.createElement("span");
          placeholder.className = `${prefix}-selection-placeholder`;
          placeholder.dataset.antgoDatepickerPlaceholder = "";
          selector.append(placeholder);
        }
        placeholder.textContent = c.placeholder;
      } else placeholder?.remove();
      if (c.maxTagCount === "responsive") tagObserver.observe(overflow);
    }
    function scheduleTags() {
      if (disposed || !c.multiple || c.maxTagCount !== "responsive" || tagMeasureQueued) return;
      tagMeasureQueued = true;
      queueMicrotask(() => {
        tagMeasureQueued = false;
        if (disposed || !root.isConnected) return;
        run(() => {
          if (c.renderer?.tag && frameKey() !== serverFrameKey()) return;
          const ui = presentation(state, specification());
          if (!("multiple" in ui && ui.multiple)) return;
          const overflow = root.querySelector<HTMLElement>("[data-antgo-datepicker-overflow]");
          if (!overflow) return;
          overflowWidth = overflow.clientWidth;
          tagWidths.clear();
          const tags = tagProjection(ui);
          for (const node of overflow.children)
            if (node instanceof HTMLElement) {
              const key = node.dataset.antgoDatepickerOverflowSlot;
              if (key === "rest") {
                const next = node.offsetWidth;
                if (next !== restWidth) {
                  previousRestWidth = restWidth;
                  restWidth = next;
                }
              } else {
                const tag = tags.find((t) => t.contentKey === key);
                if (tag) tagWidths.set(tag.key, node.offsetWidth);
              }
            }
          const plan = tagLayout(root.id, tags, "responsive", overflowWidth, overflowState).plan;
          overflowState = calculateOverflow(
            {
              mergedData: plan.mergedData,
              dataCount: tags.length,
              containerWidth: overflowWidth,
              itemWidths: tagWidths,
              getKey: (tag) => tag.key,
              previousRestWidth,
              restWidth,
              prefixWidth: 0,
              suffixWidth: 0,
              suffix: false,
              fullySSR: false,
            },
            overflowState,
          );
        });
      });
    }
    function serverFrameKey() {
      return signature({
        mode: c.mode,
        pickerValue: c.pickerValue,
        value: preparedValues,
        day: day(c.now),
        ...(c.renderer?.tag ? { tagDisabled: c.renderer.tagDisabled ?? c.disabled } : {}),
      });
    }
    function renderValue() {
      return state.multiple ? renderValues(state, specification()) : modelValue(state.calendar);
    }
    function frameKey() {
      return signature({
        mode: state.mode,
        pickerValue: state.pickerValue,
        value: renderValue(),
        day: day(now()),
        ...(c.renderer?.tag ? { tagDisabled: disabled() } : {}),
      });
    }
    function requestRenderer() {
      const key = frameKey();
      if (requested === key || !c.renderer) return;
      requested = key;
      const r = c.renderer;
      context.events.afterCommit(() => {
        if (disposed || requested !== key) return;
        context.events.emit(root, "datepicker.render", r.binding, {
          version: r.version,
          ...(c.multiple ? { values: json(renderValue()) } : { value: json(renderValue()) }),
          ...(c.renderer?.tag ? { disabled: disabled() } : {}),
          ...(c.multiple
            ? {
                valueKind: state.representation.kind,
                ...(state.representation.zone ? { valueZone: state.representation.zone } : {}),
                ...(state.representation.offsetSeconds !== undefined
                  ? { valueOffsetSeconds: state.representation.offsetSeconds }
                  : {}),
              }
            : {}),
          pickerValue: json(state.pickerValue),
          mode: state.mode,
          now: json(now()),
        });
      });
    }
    function paint() {
      syncAppearance(c, context.models, flips);
      if (disposed) return;
      const theme = context.themes.graph.require(root.dataset.antgoTheme ?? ""),
        status = root.dataset.antgoFieldStatus ?? c.status,
        variant = c.variantSource
          ? resolveVariant(
              root,
              c.variantSource,
              theme.settings,
              c.picker === "time" ? "timePicker" : "datePicker",
              context.parentOf,
            )
          : c.variant,
        s = semantic(c, state.mode, disabled());
      c.hashClass = styleHashClass(
        theme.namespace.prefix,
        theme.result.effective.hashed ?? true,
        context.themes.development,
      );
      if (!theme.result.effective.zeroRuntime)
        activateStructuralStyle(
          "datepicker",
          links.component + rules.component,
          prefix,
          c.hashClass,
          theme.namespace.prefix,
          context,
          c.rootPrefix,
          c.iconPrefix,
        );
      root.className = rootClasses(
        prefix,
        c,
        state,
        s,
        root.dataset.antgoCssVar,
        disabled(),
        status,
        variant,
      );
      root.dataset.antgoSemanticState = s.key;
      if (!c.multiple) {
        input.disabled = disabled();
        input.readOnly = c.inputReadOnly;
        input.setAttribute("aria-invalid", String(state.invalid));
        input.className = s.classNames.input ?? "";
      }
      if (input.value !== state.text) input.value = state.text;
      tracked = input.value;
      let clear: HTMLElement | undefined =
        root.querySelector<HTMLElement>('[data-antgo-part="datepicker-clear"]') ?? undefined;
      const ui = presentation(state, specification()),
        showClear = ui.showClear;
      if ("multiple" in ui && ui.multiple) {
        if (input.value !== ui.inputValue) input.value = ui.inputValue;
        paintTags(ui);
      }
      if (input.defaultValue !== input.value) input.defaultValue = input.value;
      maskSelection?.(ui.maskSelection);

      root
        .querySelector('[data-antgo-part="datepicker-input-holder"]')
        ?.classList.toggle(`${prefix}-input-placeholder`, ui.helped);
      if (showClear && !clear) {
        const fragment = source("clear");
        clear =
          fragment.querySelector<HTMLElement>('[data-antgo-part="datepicker-clear"]') ?? undefined;
        (c.multiple
          ? root
          : root.querySelector('[data-antgo-part="datepicker-input-holder"]')
        )?.append(fragment);
        if (clear) context.mountOwned(clear);
      } else if (!showClear && clear) {
        retire(clear);
        clear = undefined;
      }
      if (clear)
        clear.className = [`${prefix}-clear`, s.classNames.suffix].filter(Boolean).join(" ");
      if (state.open) attachPopup();
      else releaseTimeColumns(timeColumns);
      motion.sync(state.open);
      if (popup) {
        popup.className = popupClasses();

        popup.dataset.antgoSemanticState = s.key;
        if (state.open) {
          const server = serverFrameKey();
          if (c.renderer && frameKey() !== server) requestRenderer();
          else paintPanel(build(c, state, specification()));
          align();
        }
        motion.afterPaint();
      }
    }
    function snapshot(): JSONValue {
      const field = pickerFieldSnapshot(root, c);
      return {
        version: 1,
        ...(field ? { field } : {}),
        state: json(state),
        tracked,
        popupMounted: popup !== undefined,
        panelFocus: panelFocus(popup),
        motion: motion.snapshot(),
        requested,
        geometry: geometryCSS,
        flips: json(flips),
        overflow: json({
          state: overflowState,
          width: overflowWidth,
          restWidth,
          previousRestWidth,
          widths: [...tagWidths],
        }),
      };
    }
    function restore(saved: JSONValue) {
      if (
        !isRecord(saved) ||
        saved.version !== 1 ||
        !isRecord(saved.state) ||
        saved.state.version !== 1 ||
        typeof saved.tracked !== "string" ||
        typeof saved.geometry !== "string" ||
        typeof saved.requested !== "string" ||
        !isRecord(saved.flips)
      )
        throw Error("datepicker: invalid snapshot");
      for (const frame of openFrames.values()) cancelAnimationFrame(frame);
      openFrames.clear();
      state = saved.state as unknown as AnyState;
      tracked = saved.tracked;
      geometryCSS = saved.geometry;
      requested = saved.requested;
      flips = saved.flips as Record<string, boolean>;
      if (isRecord(saved.overflow)) {
        const o = saved.overflow;
        if (isRecord(o.state)) overflowState = o.state as unknown as OverflowState;
        tagWidths.clear();
        if (Array.isArray(o.widths))
          for (const row of o.widths)
            if (
              Array.isArray(row) &&
              row.length === 2 &&
              typeof row[0] === "string" &&
              typeof row[1] === "number" &&
              Number.isFinite(row[1])
            )
              tagWidths.set(row[0], row[1]);
        overflowWidth = typeof o.width === "number" ? o.width : null;
        restWidth = typeof o.restWidth === "number" ? o.restWidth : null;
        previousRestWidth = typeof o.previousRestWidth === "number" ? o.previousRestWidth : null;
      }
      motion.restore(saved.motion);
      state = transition(state, { type: "sync" }, specification()).state;
      paint();
      effects(pendingFrames(state));
    }
    function checkpoint(models: boolean, owned = true) {
      const saved = snapshot(),
        dom = checkpointDOM(root),
        oldPopup = popup,
        pop = popup ? checkpointDOM(popup) : undefined,
        oldRows = new Map(rows),
        oldCells = new Map(cells),
        oldRetired = new Set(retired),
        children = owned && popup ? context.captureTree(popup) : undefined,
        focus = captureFocus(),
        savedModels = models ? context.models.snapshot() : undefined;
      return () => {
        restoring = true;
        try {
          if (savedModels) context.models.restore(savedModels);
          if (popup && popup !== oldPopup) removePopup();
          dom();
          pop?.();
          rows = oldRows;
          cells = oldCells;
          for (const node of [...retired]) if (!oldRetired.has(node)) retired.delete(node);
          restore(saved);
          if (children && popup) {
            context.mountOwned(popup);
            context.restoreTree(popup, children);
          }
          restoreFocus(focus);
        } finally {
          restoring = false;
        }
      };
    }
    function transaction(work: () => void, event?: Event) {
      if (disposed) return;
      const previous = currentEvent;
      currentEvent = event ?? previous;
      if (busy) {
        try {
          work();
        } finally {
          currentEvent = previous;
        }
        return;
      }
      const undo = checkpoint(true),
        batch = context.models.batch(),
        publication = context.events.publication();
      busy = true;
      try {
        work();
        perform({ type: "sync" });
        paint();
        while (postPaint.length) {
          const action = postPaint.shift();
          if (action) perform(action);
          paint();
        }
        batch.commit();
      } catch (error) {
        const errors = [error];
        for (const rollback of [() => batch.rollback(), undo, () => publication.rollback()])
          try {
            rollback();
          } catch (e) {
            errors.push(e);
          }
        throw errors.length === 1
          ? error
          : new AggregateError(errors, "datepicker: rollback failed");
      } finally {
        busy = false;
        currentEvent = previous;
      }
      publication.commit();
    }
    function run(work: () => void, event?: Event) {
      try {
        transaction(work, event);
      } catch (error) {
        context.report(error);
      }
    }
    if (!c.multiple) {
      input.addEventListener(
        "input",
        (e) => {
          if (tracked === input.value) return;
          tracked = input.value;
          run(() => perform({ type: "input", text: input.value }), e);
        },
        { signal: owner.signal },
      );
      input.addEventListener(
        "focus",
        (e) => {
          if (!isRestoringFocus(input)) run(() => perform({ type: "focus", source: "input" }), e);
        },
        { signal: owner.signal },
      );
      input.addEventListener(
        "blur",
        (e) => {
          if (!isRestoringFocus(input))
            run(
              () =>
                perform({
                  type: "blur",
                  source: "input",
                  relatedInternal: attached(e.relatedTarget),
                }),
              e,
            );
        },
        { signal: owner.signal },
      );
      input.addEventListener(
        "keydown",
        (e) => {
          if (e.key === "Escape" && state.open) {
            e.stopPropagation();
            if (e.isComposing) return;
          }
          run(() => perform({ type: "key", key: e.key, defaultPrevented: e.defaultPrevented }), e);
        },
        { signal: owner.signal },
      );
    }
    const maskSelection =
      c.formatMask && !c.multiple
        ? bindMaskInput(input, owner.signal, (action, event) => run(() => perform(action), event))
        : undefined;
    root.addEventListener(
      "mousedown",
      (e) => {
        if (e.target !== input) e.preventDefault();
      },
      { signal: owner.signal },
    );
    root.addEventListener(
      "click",
      (e) => {
        const remove =
          e.target instanceof Element
            ? e.target.closest<HTMLElement>("[data-antgo-datepicker-tag-remove]")
            : null;
        if (c.multiple && remove) {
          e.stopPropagation();
          if (!disabled())
            run(
              () =>
                perform({
                  type: "tagRemove",
                  value: readDateValue(JSON.parse(remove.dataset.antgoDatepickerTagRemove ?? "")),
                }),
              e,
            );
          return;
        }
        if (
          e.target instanceof Element &&
          e.target.closest('[data-antgo-part="datepicker-clear"]')
        ) {
          e.stopPropagation();
          run(() => perform({ type: "clear" }), e);
        } else
          run(
            () => perform({ type: "click", focusedWithin: root.contains(document.activeElement) }),
            e,
          );
      },
      { signal: owner.signal },
    );
    document.addEventListener(
      "pointerdown",
      (e) => {
        // An always-open controlled panel cannot accept or report an outside
        // close. Avoid repainting it twice (pointerdown and the delayed close).
        if (c.openControlled && c.open && !c.openBinding && !c.onOpenChange) return;
        if (state.open && !attached(e.target)) run(() => perform({ type: "open", open: false }), e);
      },
      { signal: owner.signal, capture: true },
    );
    const schedule = () => {
      if (resizeFrame || !state.open) return;
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = 0;
        align();
      });
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(root);
    owner.cleanup(() => observer.disconnect());
    globalThis.addEventListener("resize", schedule, { signal: owner.signal });
    watchPopupScroll(root, schedule, owner.signal, () => popup);
    owner.cleanup(
      registerDatePicker(root, {
        prepare(command: DatePickerControl) {
          const undo = checkpoint(false);
          return {
            commit() {
              transaction(() => {
                if (command.action === "focus")
                  input.focus({ preventScroll: command.preventScroll ?? false });
                else if (command.action === "blur") input.blur();
                else if (command.action === "remove") {
                  if (!c.multiple) throw Error("datepicker: remove requires multiple");
                  if (!disabled())
                    perform({ type: "tagRemove", value: command.value as DateValue });
                } else if (command.action === "open")
                  perform({ type: "open", open: command.open as boolean });
                else if (command.action === "pickerValue")
                  perform({ type: "pickerValue", value: command.value as DateValue });
                else perform({ type: "mode", mode: command.mode as Mode });
              });
            },
            rollback: undo,
          };
        },
      }),
    );
    owner.cleanup(
      context.models.subscribe(() => {
        if (!busy && !restoring) run(() => perform({ type: "sync" }));
      }, [
        c.binding,
        c.openBinding,
        c.modeBinding,
        c.pickerValueBinding,
        c.disabledWhen,
        c.sizeBinding,
        c.placementBinding,
      ]),
    );
    owner.cleanup(
      context.themes.registerComponentVariables(root, "DatePicker", `${prefix}-css-var`),
    );
    owner.cleanup(() => {
      disposed = true;
      if (resizeFrame) cancelAnimationFrame(resizeFrame);
      for (const frame of openFrames.values()) cancelAnimationFrame(frame);
      openFrames.clear();
      removePopup();
      for (const node of retired) context.destroyOwned(node);
      retired.clear();
    });
    paint();
    ready = true;
    if (c.clock.domain === "browser") {
      const live = specification();
      if (c.clockCursors?.[0]) live.pickerValue = live.now;
      state = initial(live);
      paint();
    }
    return {
      update: () => run(() => perform({ type: "sync" })),
      snapshot,
      restore,
      restoreOwned: (snapshots) =>
        restorePickerOwned(
          c.multiple || c.range ? root.id : input.id,
          snapshots,
          () => popup,
          attachPopup,
          context.restoreTree,
        ),
      autoFocus: c.autoFocus ? input : undefined,
      native: { snapshot, restore, checkpoint: () => checkpoint(false, false) },
    };
  });
function order(parent: Node, nodes: readonly Node[]) {
  const desired = new Set(nodes);
  for (const node of [...parent.childNodes]) if (!desired.has(node)) parent.removeChild(node);
  nodes.forEach((node, index) => {
    if (parent.childNodes[index] !== node)
      parent.insertBefore(node, parent.childNodes[index] ?? null);
  });
}
