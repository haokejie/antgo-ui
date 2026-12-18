import { measureAlign, watchPopupScroll } from "../../internal/browser/floating/measure";
import type {
  Binding,
  DatePickerControl,
  DateValue,
  JSONValue,
  ValueBinding,
} from "../../internal/browser/generated/protocol";
import { lifecycle, type Mount } from "../../internal/browser/runtime/lifecycle";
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
import { isRecord } from "../../internal/browser/shared/schema";
import { ownMutableStyle, quote } from "../../internal/browser/shared/semantic-styles";
import { logicalValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { resolveZIndex } from "../../internal/browser/shared/z-index";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import { clockValue } from "../../internal/dateclock/clock";
import type { Action as PanelAction } from "../../internal/pickerpanel/native_gen.mjs";
import {
  type ColumnType,
  dateTimeEvent,
  timeEvent,
  type UnitValue,
} from "../../internal/pickertime/native_gen.mjs";
import rules from "../../internal/schema/datepickerstyles/rules.json";
import links from "../../internal/schema/sharedlinkstyles/rules.json";
import { syncAppearance } from "./appearance";
import { registerDatePicker } from "./control";
import { read } from "./descriptor";
import {
  eventValue,
  modelValue,
  pickerPlacement,
  popupZIndex,
  rootClasses,
  semantic,
  signature,
  stylePlan,
} from "./logic";
import { bindMaskInput } from "./mask-input";
import {
  initialRange,
  type Mode,
  pendingFrames,
  placements,
  type RangeAction,
  type RangeEffect,
  type RangeIndex,
  type RangeSide,
  type RangeState,
  type RangeValue,
  rangeActiveBar,
  rangePanelPlan,
  rangePopupLayout,
  rangePopupRetries,
  rangePresentation,
  rangeRenderContext,
  rangeRenderValues,
  rangeTimeInput,
  transitionRange,
} from "./native_gen.mjs";
import {
  focusPanelForModeChange,
  type PanelRows,
  type PanelSelection,
  paintDatePanel,
} from "./panel-view";
import { panelFocus, pickerFieldSnapshot, pickerSource, restorePickerOwned } from "./picker-owned";
import { bindPresets, presetValues } from "./presets";
import { rangeModes, rangePanels, rangeSpec, rangeTimePanel, rangeValues } from "./range-logic";
import { paintTimeView, releaseTimeColumns, type TimeColumns } from "./time-view";

const json = (value: unknown): JSONValue => JSON.parse(JSON.stringify(value));
const day = (value: DateValue) => [value.civil?.year, value.civil?.month, value.civil?.day];
function order(parent: Node, nodes: readonly Node[]) {
  const desired = new Set(nodes);
  for (const node of [...parent.childNodes]) if (!desired.has(node)) parent.removeChild(node);
  nodes.forEach((node, i) => {
    if (parent.childNodes[i] !== node) parent.insertBefore(node, parent.childNodes[i] ?? null);
  });
}
export const mountRange: Mount = (root, context) =>
  lifecycle((owner) => {
    const { c, prefix, sources } = read(root),
      inputs = [
        ...root.querySelectorAll<HTMLInputElement>("input[data-antgo-datepicker-range-input]"),
      ] as [HTMLInputElement, HTMLInputElement],
      sheet = stylePlan(root.id, c).own(root),
      selector = `[data-antgo-datepicker-popup="${quote(root.id)}"]`.repeat(2),
      measurement = `${selector}[data-antgo-floating-measure="start"]{left:0!important;top:0!important;right:auto!important;bottom:auto!important;overflow:hidden!important}${selector}[data-antgo-floating-measure="mirror"]{left:auto!important;top:auto!important;right:0!important;bottom:0!important;overflow:hidden!important}`,
      geometry = ownMutableStyle(root, "datepicker", "/* RangePicker geometry */"),
      position = ownMutableStyle(root, "range", "/* RangePicker active input */");
    owner.cleanup(sheet.dispose);
    owner.cleanup(geometry.dispose);
    owner.cleanup(position.dispose);
    owner.cleanup(registerInputControl(root, inputs[0]));
    let state = initialRange(rangeSpec(c)),
      busy = false,
      disposed = false,
      restoring = false,
      ready = false,
      popup: HTMLElement | undefined,
      unlink: (() => void) | undefined,
      releaseVariables: (() => void) | undefined,
      popupEvents: AbortController | undefined,
      stopButton: ReturnType<typeof registerButtonParent> | undefined,
      currentEvent: Event | undefined,
      geometryCSS = "/* RangePicker geometry */",
      positionCSS = "/* RangePicker active input */",
      popupPositionCSS = "",
      requested = "",
      resizeFrame = 0,
      popupRetry = 0,
      activeLeft: number | undefined;
    const flips: Record<string, boolean> = {};
    const tracked: [string, string] = [inputs[0].value, inputs[1].value],
      frames = new Map<string, number>(),
      postPaint: RangeAction[] = [],
      retired = new Set<HTMLElement>(),
      rows = new Map<number, PanelRows>(),
      cells = new Map<HTMLElement, { cell: PanelSelection; side: RangeSide }>(),
      timeColumns: TimeColumns = new Map();
    const preparedSpec = rangeSpec(c),
      preparedState = initialRange(preparedSpec);
    for (const i of [0, 1] as const)
      owner.cleanup(
        ownNativeInputValue(
          inputs[i],
          (value) => {
            tracked[i] = value;
          },
          "datepicker",
        ),
      );
    function bound(binding: ValueBinding) {
      const source = context.models.source(binding);
      return logicalValue(source.codec, source.value);
    }
    function now() {
      return !ready || c.clock.domain === "snapshot" ? c.now : clockValue(Date.now(), c.clock);
    }
    function disabled() {
      const dynamic = !!(c.disabledWhen && context.models.condition(c.disabledWhen));
      return (c.disabledPair as [boolean, boolean]).map((value) => value || dynamic) as [
        boolean,
        boolean,
      ];
    }
    function specification(phase: "prepared" | "draft" = "draft") {
      const sp = rangeSpec(c, phase);
      sp.now = now();
      sp.disabled = disabled();
      if (c.binding) sp.values = rangeValues(bound(c.binding));
      if (c.openBinding) {
        const v = bound(c.openBinding);
        if (typeof v !== "boolean") throw Error("datepicker: invalid range open binding");
        sp.open = v;
      }
      if (c.modeBinding) sp.mode = rangeModes(bound(c.modeBinding));
      if (c.pickerValueBinding) sp.pickerValue = rangeValues(bound(c.pickerValueBinding));
      return sp;
    }
    function emit(name: string, binding: Binding | undefined, data: JSONValue) {
      if (binding) context.events.emit(root, `datepicker.${name}`, binding, data);
    }
    function perform(action: RangeAction | readonly RangeAction[]) {
      const result = transitionRange(state, action, specification());
      state = result.state;
      effects(result.effects);
    }
    function effects(list: RangeEffect[]) {
      for (const effect of list)
        switch (effect.type) {
          case "change": {
            const value = eventValue(effect.value, true);
            if (c.binding) {
              const n = normalize(root, context, c.binding, value);
              context.models.write(c.binding, n.value);
              fieldChange(root, "change", n.changed);
              fieldValidate(root);
            }
            emit("change", c.onChange, {
              value: json(value),
              dateString: computedValue(effect.dateString),
            });
            break;
          }
          case "calendarChange":
            emit("calendarChange", c.onCalendarChange, {
              value: json(eventValue(effect.value, true)),
              dateString: computedValue(effect.dateString),
              range: effect.range ?? "start",
            });
            break;
          case "ok":
            emit("ok", c.onOk, { value: json(eventValue(effect.value, true)) });
            break;
          case "panelChange":
            if (c.modeBinding) context.models.write(c.modeBinding, effect.mode);
            emit("panelChange", c.onPanelChange, {
              value: json(eventValue(effect.value, true)),
              mode: json(effect.mode),
            });
            break;
          case "pickerValueChange":
            if (c.pickerValueBinding) context.models.write(c.pickerValueBinding, effect.value);
            emit("pickerValueChange", c.onPickerValueChange, {
              value: json(effect.value),
              mode: json(effect.mode),
              range: effect.range,
              source: effect.source,
            });
            break;
          case "openChange":
            if (c.openBinding) context.models.write(c.openBinding, effect.open);
            emit("openChange", c.onOpenChange, { open: effect.open });
            break;
          case "focus":
            inputs[effect.index].focus({ preventScroll: effect.preventScroll ?? false });
            break;
          case "focusEvent":
          case "blurEvent":
            if (currentEvent) {
              const target =
                currentEvent.target instanceof HTMLElement
                  ? currentEvent.target
                  : inputs[state.activeIndex];
              emit(
                effect.type === "focusEvent" ? "focus" : "blur",
                effect.type === "focusEvent" ? c.onFocus : c.onBlur,
                (() => {
                  const snapshot = domSnapshot(target, currentEvent);
                  if (!isRecord(snapshot) || !("range" in effect))
                    throw Error("datepicker: invalid range focus effect");
                  return { ...snapshot, range: effect.range };
                })(),
              );
            }
            break;
          case "clear":
            emit("clear", c.onClear, {});
            break;
          case "popupClosed":
            postPaint.push({ type: "popupClosed" });
            break;
          case "scheduleOpen":
          case "scheduleInput": {
            const kind = effect.type === "scheduleOpen" ? "open" : "input",
              key = `${kind}:${effect.id}`,
              id = effect.id;
            frames.set(
              key,
              requestAnimationFrame(() => {
                frames.delete(key);
                run(() => perform({ type: kind === "open" ? "openFrame" : "inputFrame", id }));
              }),
            );
            break;
          }
          case "cancelOpen":
          case "cancelInput": {
            const key = `${effect.type === "cancelOpen" ? "open" : "input"}:${effect.id}`,
              frame = frames.get(key);
            if (frame !== undefined) cancelAnimationFrame(frame);
            frames.delete(key);
            break;
          }
        }
    }
    function source(name: string) {
      const html = sources.get(name);
      if (html === undefined) throw Error("datepicker: missing range source");
      return pickerSource(root, html);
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
    function popupClasses() {
      const s = semantic(c, state.mode[state.activeIndex], disabled().every(Boolean));
      return [
        `${prefix}-dropdown`,
        !state.open && !motion.displayed() && `${prefix}-dropdown-hidden`,
        c.hashClass,
        root.dataset.antgoCssVar,
        `${prefix}-css-var`,
        c.rootClass,
        s.classNames["popup.root"],
        `${prefix}-dropdown-range`,
        c.rtl && `${prefix}-dropdown-rtl`,
        `${prefix}-dropdown-placement-${popup?.dataset.antgoDatepickerPlacement ?? c.placement}`,
        ...motion.classes(),
      ]
        .filter(Boolean)
        .join(" ");
    }
    function mark(node: HTMLElement, part: string) {
      node.dataset.antgoSemanticPart = part;
      node.dataset.antgoSemanticPartOwner = root.id;
    }
    function retire(node: HTMLElement) {
      node.remove();
      retired.add(node);
      context.events.afterCommit(() => {
        if (retired.delete(node)) context.destroyOwned(node);
      });
    }
    function attachPopup() {
      if (popup) return;
      popup = document.createElement("div");
      Object.assign(popup.dataset, {
        antgoDatepickerPopup: root.id,
        antgoDatepickerStyle: root.id,
        antgoTheme: root.dataset.antgoTheme ?? "",
        antgoCssVar: root.dataset.antgoCssVar ?? "",
        antgoReset: "false",
        antgoThemeContextOnly: "true",
        antgoSemanticPart: "popup.root",
        antgoSemanticPartOwner: root.id,
      });
      popup.append(source("panel"));
      const host =
        (c.container ? document.querySelector(c.container) : null) ??
        (c.containerFallback ? document.getElementById(c.containerFallback) : null) ??
        document.body;
      if (!(host instanceof HTMLElement)) throw Error("datepicker: unsupported popup container");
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
      popupEvents = new AbortController();
      if (c.presets?.length) {
        const values = (index: number): RangeValue => {
          const [start, end] = presetValues(c, index, now());
          if (!start || !end) throw Error("datepicker: preset is missing a range endpoint");
          return [start, end];
        };
        bindPresets(
          popup,
          popupEvents.signal,
          (index, event) => run(() => perform({ type: "preset", values: values(index) }), event),
          (index, event) =>
            run(
              () =>
                perform({
                  type: "hoverRange",
                  values: index === null ? null : values(index),
                  source: "preset",
                }),
              event,
            ),
        );
      }
      popup.addEventListener(
        "focusin",
        (event) => {
          if (event.target instanceof HTMLElement && isRestoringFocus(event.target)) return;
          run(() => perform({ type: "focus", index: state.activeIndex, source: "panel" }), event);
        },
        { signal: popupEvents.signal },
      );
      popup.addEventListener(
        "focusout",
        (event) =>
          run(
            () =>
              perform({
                type: "blur",
                index: state.activeIndex,
                source: "panel",
                relatedInternal: attached(event.relatedTarget),
                disabledTarget:
                  event.target instanceof HTMLElement && event.target.hasAttribute("disabled"),
              }),
            event,
          ),
        { signal: popupEvents.signal },
      );
      popup.addEventListener(
        "click",
        (event) => {
          const target = event.target instanceof Element ? event.target : undefined,
            cell = target?.closest<HTMLElement>("td[data-antgo-datepicker-value]"),
            unit = target?.closest<HTMLElement>("li[data-antgo-datepicker-time-unit]"),
            header = target?.closest<HTMLElement>("[data-antgo-datepicker-header]"),
            view = target?.closest<HTMLElement>("[data-antgo-datepicker-view]");
          if (unit) {
            if (!unit.classList.contains(`${prefix}-time-panel-cell-disabled`))
              run(() => timeAction(unit, "select"), event);
          } else if (cell) {
            const data = cells.get(cell);
            if (data && !data.cell.disabled) run(() => select(data.cell.value, data.side), event);
          } else if (header && !(header instanceof HTMLButtonElement && header.disabled)) {
            run(
              () =>
                panelAction(
                  { type: "header", key: header.dataset.antgoDatepickerHeader as "prev" },
                  sideOf(header),
                ),
              event,
            );
          } else if (view) {
            focusPanelForModeChange(view);
            const side = sideOf(view),
              plan = rangePanels(c, state, specification())
                .find((p) => p.side === side)
                ?.header.views.find((p) => p.key === view.dataset.antgoDatepickerView);
            if (plan?.mode) {
              const mode = plan.mode;
              run(
                () =>
                  panelAction(
                    { type: "mode", mode, ...(plan.value ? { value: plan.value } : {}) },
                    side,
                  ),
                event,
              );
            }
          } else if (target?.closest('button[data-antgo-part="datepicker-now"]:enabled'))
            run(() => perform({ type: "now" }), event);
          else if (target?.closest('button[data-antgo-part="datepicker-ok"]:enabled'))
            run(() => perform({ type: "confirm" }), event);
        },
        { signal: popupEvents.signal },
      );
      for (const name of ["mouseover", "mouseout"] as const)
        popup.addEventListener(
          name,
          (event) => {
            const target =
              event.target instanceof Element
                ? event.target.closest<HTMLElement>(
                    "td[data-antgo-datepicker-value],li[data-antgo-datepicker-time-unit]",
                  )
                : null;
            if (
              !target ||
              (event.relatedTarget instanceof Node && target.contains(event.relatedTarget))
            )
              return;
            if (target.tagName === "LI")
              run(() => timeAction(target, name === "mouseover" ? "hover" : "leave"), event);
            else {
              const data = cells.get(target);
              if (data && !data.cell.disabled)
                run(
                  () =>
                    perform({
                      type: "hover",
                      value: name === "mouseover" ? data.cell.value : null,
                      source: "cell",
                    }),
                  event,
                );
            }
          },
          { signal: popupEvents.signal },
        );
      popup.addEventListener(
        "dblclick",
        (event) => {
          const target = event.target instanceof Element ? event.target : undefined,
            unit = target?.closest<HTMLElement>("li[data-antgo-datepicker-time-unit]"),
            cell = target?.closest<HTMLElement>("td[data-antgo-datepicker-value]");
          if (unit && !unit.classList.contains(`${prefix}-time-panel-cell-disabled`))
            run(() => timeAction(unit, "doubleClick"), event);
          else if (cell && c.needConfirm) {
            const data = cells.get(cell);
            if (data && !data.cell.disabled && data.cell.doubleClick !== false)
              run(() => perform({ type: "confirm" }), event);
          }
        },
        { signal: popupEvents.signal },
      );
      context.mountOwned(popup);
      const ok = popup.querySelector<HTMLElement>(`[id="${CSS.escape(root.id)}-ok"]`);
      if (ok)
        stopButton = registerButtonParent(ok, {
          owner: root,
          disabled: () => rangePresentation(state, specification()).okDisabled,
          click: () => run(() => perform({ type: "confirm" })),
        });
    }
    function removePopup() {
      const old = popup;
      if (!old) return;
      popup = undefined;
      popupEvents?.abort();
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
    }
    function sideOf(node: HTMLElement): RangeSide {
      return node.closest<HTMLElement>("[data-antgo-datepicker-panel-index]")?.dataset
        .antgoDatepickerPanelIndex === "1"
        ? "right"
        : "left";
    }
    function panelAction(action: PanelAction, side: RangeSide = "left") {
      const actions = rangePanelPlan(state, action, specification(), side);
      if (actions.length) perform(actions);
    }
    function select(value: DateValue, side: RangeSide) {
      if (c.showTime && state.mode[state.activeIndex] === "date") {
        const events = dateTimeEvent(rangeTimeInput(state, specification()), {
          type: "select",
          value,
        });
        for (const event of events)
          if (event.type === "select" && event.value)
            panelAction({ type: "select", value: event.value }, side);
      } else panelAction({ type: "select", value }, side);
    }
    function timeAction(node: HTMLElement, type: "select" | "hover" | "leave" | "doubleClick") {
      const column = node.closest<HTMLElement>("[data-antgo-datepicker-time-column]")?.dataset
        .antgoDatepickerTimeColumn as ColumnType;
      applyTime(column, type, JSON.parse(node.dataset.antgoDatepickerTimeUnit ?? "") as UnitValue);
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
          rangeTimeInput(state, specification()),
          type === "leave" ? { type, column } : { type, column, value },
        ),
        actions: RangeAction[] = [];
      for (const event of events) {
        if (event.type === "select" && event.value)
          actions.push(
            ...rangePanelPlan(state, { type: "select", value: event.value }, specification()),
          );
        else if (event.type === "hover")
          actions.push({ type: "hover", value: event.value, source: "cell" });
        else if (event.type === "doubleClick" && c.needConfirm) actions.push({ type: "confirm" });
      }
      if (actions.length) perform(actions);
    }
    function makePanel(index: number) {
      const fragment = source("panel"),
        panels = [...fragment.querySelectorAll<HTMLElement>("[data-antgo-datepicker-panel]")],
        node = panels[index] ?? panels[0];
      if (!node) throw Error("datepicker: missing range panel source");
      if (!panels[index]) {
        // A single-panel source may later have a second physical range panel.
        for (const button of node.querySelectorAll<HTMLElement>("[data-antgo-datepicker-header]")) {
          const key = `header-${index}-${button.dataset.antgoDatepickerHeader}`;
          if (sources.has(key)) button.replaceChildren(source(key));
        }
      }
      node.dataset.antgoDatepickerPanelIndex = String(index);
      return node;
    }
    function paintPanels() {
      if (!popup) return;
      const sp = specification("prepared"),
        plans = rangePanels(c, state, sp),
        s = semantic(c, state.mode[state.activeIndex], disabled().every(Boolean));
      let layout = popup.querySelector<HTMLElement>(`.${prefix}-panels`);
      const host = popup.querySelector<HTMLElement>(`.${prefix}-panel-layout>div`);
      if (!host) throw Error("datepicker: missing range panel layout");
      if (plans.length > 1 && !layout) {
        layout = document.createElement("div");
        layout.className = `${prefix}-panels`;
        const first = host.querySelector<HTMLElement>("[data-antgo-datepicker-panel]");
        host.prepend(layout);
        if (first) layout.append(first);
      }
      if (plans.length <= 1 && layout) {
        const first = layout.firstElementChild;
        if (first) host.insertBefore(first, layout);
        for (const node of [...layout.children]) if (node instanceof HTMLElement) retire(node);
        layout.remove();
        rows.delete(1);
        layout = null;
      }
      const parent = layout ?? host;
      cells.clear();
      const newPanels: HTMLElement[] = [];
      for (let i = 0; i < Math.max(plans.length, 1); i++) {
        let node = [...parent.children].find(
          (node): node is HTMLElement =>
            node instanceof HTMLElement &&
            node.hasAttribute("data-antgo-datepicker-panel") &&
            node.dataset.antgoDatepickerPanelIndex === String(i),
        );
        if (!node) {
          node = makePanel(i);
          parent.insertBefore(node, parent.firstChild);
          newPanels.push(node);
        }
        node.dataset.antgoDatepickerPanelIndex = String(i);
        const plan = plans[i];
        if (plan) {
          const next = paintDatePanel(node, plan, {
            panelIndex: i,
            hasSource: (name) => sources.has(name),
            prefix,
            c,
            s,
            rows: rows.get(i) ?? new Map(),
            context,
            mark,
            source,
            retire,
            order,
          });
          rows.set(i, next.rows);
          for (const [cell, value] of next.cells) cells.set(cell, { cell: value, side: plan.side });
        }
      }
      const plan = rangeTimePanel(c, state, sp) ?? null;
      paintTimeView(
        { popup, c, prefix, s, context, timeColumns, source, retire, mark, run, applyTime, order },
        plan,
      );
      for (const node of newPanels) context.mountOwned(node);
      const ui = rangePresentation(state, sp),
        today = popup.querySelector<HTMLButtonElement>('[data-antgo-part="datepicker-now"]'),
        customOK = popup.querySelector<HTMLButtonElement>('[data-antgo-part="datepicker-ok"]');
      if (customOK) customOK.disabled = ui.okDisabled;
      if (today) {
        today.disabled = ui.nowDisabled;
      }
      stopButton?.sync();
    }
    function frameKey() {
      return signature({
        mode: state.mode,
        pickerValue: state.pickerValue,
        activeIndex: state.activeIndex,
        value: rangeRenderValues(state, specification()),
        renderContext: rangeRenderContext(state),
        day: day(now()),
      });
    }
    function serverFrameKey() {
      return signature({
        mode: preparedState.mode,
        pickerValue: preparedState.pickerValue,
        activeIndex: preparedState.activeIndex,
        value: rangeRenderValues(preparedState, preparedSpec),
        renderContext: rangeRenderContext(preparedState),
        day: day(c.now),
      });
    }
    function rendererValues(): JSONValue {
      const values = rangeRenderValues(state, specification());
      if (values.length > 2) throw Error("datepicker: invalid source range projection");
      return values.length === 0 ? null : json([modelValue(values[0]), modelValue(values[1])]);
    }
    function requestRenderer() {
      const key = frameKey(),
        r = c.renderer;
      if (!r || requested === key) return;
      requested = key;
      const current = () => !disposed && state.open && requested === key && frameKey() === key;
      context.events.afterCommit(() => {
        if (!current()) return;
        // Selecting the end date can close the panel while the first panel
        // response is in flight. A stale replacement would cancel the new
        // selection's own change, calendar and close callbacks.
        context.events
          .request(
            root,
            "datepicker.render",
            r.binding,
            {
              version: r.version,
              rangeValues: rendererValues(),
              renderContext: json(rangeRenderContext(state)),
              rangePickerValues: json(state.pickerValue),
              rangeModes: json(state.mode),
              activeIndex: state.activeIndex,
              valueKind: state.representation.kind,
              ...(state.representation.zone ? { valueZone: state.representation.zone } : {}),
              ...(state.representation.offsetSeconds !== undefined
                ? { valueOffsetSeconds: state.representation.offsetSeconds }
                : {}),
              now: json(now()),
            },
            current,
          )
          .catch((error: unknown) => {
            if (error instanceof DOMException && error.name === "AbortError" && !current()) return;
            if (requested === key) requested = "";
            context.report(error);
          });
      });
    }
    function align(prepare = false) {
      if (!popup || !state.open || (motion.classes().length && !prepare)) return;
      const placement = pickerPlacement(c.placement);
      const stretch = `${selector}{min-width:${root.offsetWidth}px}`;
      geometry.write(geometryCSS + measurement + stretch);
      const measured = measureAlign(popup, root, placement, flips, (extra) =>
        geometry.write(geometryCSS + measurement + stretch + extra),
      );
      if (!measured) return;
      const name = Object.entries(placements).find(
        ([, value]) => signature(value.points) === signature(measured.align.points),
      )?.[0];
      if (!name) throw Error("datepicker: unknown range aligned placement");
      popup.dataset.antgoDatepickerPlacement = name;
      const z = resolveZIndex(
        root,
        "DatePicker",
        context.themes.graph.require(root.dataset.antgoTheme ?? "").result.components.DatePicker
          ?.zIndexPopup as number,
        popupZIndex(c, state.mode[state.activeIndex], disabled().every(Boolean)),
      ).zIndex;
      geometryCSS = `${selector}{left:${measured.left}px;top:${measured.top}px;--arrow-x:${measured.arrowX}px;--arrow-y:${measured.arrowY}px;min-width:${root.offsetWidth}px;${z === undefined ? "" : `z-index:${z};`}}`;
      geometry.write(geometryCSS + measurement);
      popup.className = popupClasses();
      activePosition();
    }
    function activePosition() {
      const ui = rangePresentation(state, specification()),
        holder = inputs[ui.activeIndex].parentElement;
      if (!holder) return;
      const bar = rangeActiveBar(holder.getBoundingClientRect(), root.getBoundingClientRect());
      if (!bar.activeInfo || bar.style.left === undefined)
        throw Error("datepicker: missing active input geometry");
      if (activeLeft !== bar.activeInfo[0]) {
        activeLeft = bar.activeInfo[0];
        popupRetry = rangePopupRetries;
      }
      const inputStyle = `[id="${quote(root.id)}"]>[data-antgo-datepicker-active-bar]{position:${bar.style.position};width:${bar.style.width}px;left:${bar.style.left}px}`;
      if (popup) {
        const wrapper = popup.querySelector<HTMLElement>(`.${prefix}-range-wrapper`),
          container = popup.querySelector<HTMLElement>(`.${prefix}-panel-container`),
          arrow = popup.querySelector<HTMLElement>(`.${prefix}-range-arrow`);
        if (wrapper && container && arrow) {
          const rect = wrapper.getBoundingClientRect(),
            layout = rangePopupLayout({
              activeInfo: bar.activeInfo,
              containerWidth: container.offsetWidth,
              arrowWidth: arrow.offsetWidth,
              wrapperRect: { left: rect.left, right: rect.right, height: rect.height },
              rtl: c.rtl,
              retryTimes: popupRetry,
            });
          popupRetry = layout.retryTimes;
          // A hidden wrapper has no rect. Keep the last measured offsets until
          // the next visible layout replaces them, as the popup hook does.
          if (layout.arrowOffset !== undefined) {
            popupPositionCSS = `${selector} .${prefix}-range-arrow{left:${layout.arrowOffset}px}`;
            if (layout.containerOffset !== undefined)
              popupPositionCSS += `${selector} .${prefix}-panel-container{margin-${c.rtl ? "right" : "left"}:${layout.containerOffset}px;margin-${c.rtl ? "left" : "right"}:auto}`;
          }
        }
      }
      positionCSS =
        inputStyle +
        popupPositionCSS +
        `${selector} [data-antgo-datepicker-header-hidden="true"]{visibility:hidden}`;
      position.write(positionCSS);
    }
    function paint() {
      syncAppearance(c, context.models, flips);
      const sp = specification(),
        ui = rangePresentation(state, sp),
        s = semantic(c, state.mode[state.activeIndex], disabled().every(Boolean)),
        theme = context.themes.graph.require(root.dataset.antgoTheme ?? "");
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
      const variant = c.variantSource
        ? resolveVariant(root, c.variantSource, theme.settings, "rangePicker", context.parentOf)
        : c.variant;
      root.className = rootClasses(
        prefix,
        c,
        { focused: state.focused, invalid: state.invalid.some(Boolean) },
        s,
        root.dataset.antgoCssVar,
        disabled().every(Boolean),
        root.dataset.antgoFieldStatus ?? c.status,
        variant,
      );
      root.dataset.antgoSemanticState = s.key;
      for (const i of [0, 1] as const) {
        const view = ui.inputs[i],
          input = inputs[i];
        if (input.value !== view.text) input.value = view.text;
        if (input.defaultValue !== input.value) input.defaultValue = input.value;
        tracked[i] = input.value;
        input.disabled = view.disabled;
        input.readOnly = view.readOnly;
        input.size = view.size;
        input.setAttribute("aria-invalid", String(view.invalid));
        input.className = s.classNames.input ?? "";
        maskSelections?.[i]?.(view.maskSelection);
        input.parentElement?.classList.toggle(`${prefix}-input-active`, view.active);
        input.parentElement?.classList.toggle(`${prefix}-input-placeholder`, view.helped);
      }
      let clear = root.querySelector<HTMLElement>('[data-antgo-part="datepicker-clear"]');
      if (ui.showClear && !clear) {
        const fragment = source("clear");
        clear = fragment.querySelector<HTMLElement>('[data-antgo-part="datepicker-clear"]');
        root.append(fragment);
        if (clear) context.mountOwned(clear);
      } else if (!ui.showClear && clear) {
        retire(clear);
        clear = null;
      }
      if (clear)
        clear.className = [`${prefix}-clear`, s.classNames.suffix].filter(Boolean).join(" ");
      if (state.open) attachPopup();
      else releaseTimeColumns(timeColumns);
      motion.sync(state.open);
      if (popup) {
        popup.className = popupClasses();
        popup.dataset.antgoSemanticState = s.key;
        const awaitingSource = state.open && c.renderer && frameKey() !== serverFrameKey();
        if (awaitingSource) {
          popup.setAttribute("aria-busy", "true");
          if (pendingFrames(state).length === 0) requestRenderer();
        } else {
          requested = "";
          popup.removeAttribute("aria-busy");
        }
        if (state.open) {
          if (!awaitingSource) paintPanels();
          align();
        }
        motion.afterPaint();
      }
      activePosition();
    }
    function snapshot(): JSONValue {
      const field = pickerFieldSnapshot(root, c);
      return {
        version: 1,
        state: json(state),
        tracked: json(tracked),
        motion: motion.snapshot(),
        requested,
        popupMounted: popup !== undefined,
        panelFocus: panelFocus(popup),
        geometry: geometryCSS,
        position: positionCSS,
        popupPosition: popupPositionCSS,
        ...(field ? { field } : {}),
      };
    }
    function restore(saved: JSONValue) {
      if (
        !isRecord(saved) ||
        saved.version !== 1 ||
        !isRecord(saved.state) ||
        saved.state.range !== true ||
        typeof saved.geometry !== "string" ||
        typeof saved.popupPosition !== "string" ||
        typeof saved.position !== "string" ||
        typeof saved.requested !== "string" ||
        !Array.isArray(saved.tracked)
      )
        throw Error("datepicker: invalid range snapshot");
      for (const frame of frames.values()) cancelAnimationFrame(frame);
      frames.clear();
      state = saved.state as unknown as RangeState;
      tracked[0] = String(saved.tracked[0]);
      tracked[1] = String(saved.tracked[1]);
      geometryCSS = saved.geometry;
      positionCSS = saved.position;
      popupPositionCSS = saved.popupPosition;
      requested = saved.requested;
      geometry.write(geometryCSS + measurement);
      position.write(positionCSS);
      motion.restore(saved.motion);
      state = transitionRange(state, { type: "sync" }, specification()).state;
      paint();
      effects(pendingFrames(state));
    }
    function checkpoint(models: boolean, owned = true) {
      const saved = snapshot(),
        dom = checkpointDOM(root),
        oldPopup = popup,
        pop = popup ? checkpointDOM(popup) : undefined,
        children = owned && popup ? context.captureTree(popup) : undefined,
        focus = captureFocus(),
        savedModels = models ? context.models.snapshot() : undefined,
        oldRows = new Map(rows),
        oldCells = new Map(cells);
      return () => {
        restoring = true;
        try {
          if (savedModels) context.models.restore(savedModels);
          if (popup && popup !== oldPopup) removePopup();
          dom();
          pop?.();
          rows.clear();
          for (const [key, value] of oldRows) rows.set(key, value);
          cells.clear();
          for (const [key, value] of oldCells) cells.set(key, value);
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
        const errors: unknown[] = [error];
        for (const rollback of [() => batch.rollback(), undo, () => publication.rollback()])
          try {
            rollback();
          } catch (error) {
            errors.push(error);
          }
        throw errors.length === 1
          ? error
          : new AggregateError(errors, "datepicker: range rollback failed");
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
    for (const index of [0, 1] as const) {
      const input = inputs[index];
      input.addEventListener(
        "input",
        (event) => {
          if (tracked[index] === input.value) return;
          tracked[index] = input.value;
          run(() => perform({ type: "input", index, text: input.value }), event);
        },
        { signal: owner.signal },
      );
      input.addEventListener(
        "focus",
        (event) => {
          if (!isRestoringFocus(input))
            run(() => perform({ type: "focus", index, source: "input" }), event);
        },
        { signal: owner.signal },
      );
      input.addEventListener(
        "blur",
        (event) => {
          if (!isRestoringFocus(input))
            run(
              () =>
                perform({
                  type: "blur",
                  index,
                  source: "input",
                  relatedInternal: attached(event.relatedTarget),
                }),
              event,
            );
        },
        { signal: owner.signal },
      );
      input.addEventListener(
        "keydown",
        (event) => {
          if (event.key === "Escape" && state.open) {
            event.stopPropagation();
            if (event.isComposing) return;
          }
          run(
            () =>
              perform({
                type: "key",
                index,
                key: event.key,
                defaultPrevented: event.defaultPrevented,
              }),
            event,
          );
        },
        { signal: owner.signal },
      );
    }
    const maskSelections = c.formatMask
      ? ([0, 1] as const).map((index) =>
          bindMaskInput(inputs[index], owner.signal, (action, event) =>
            run(() => perform({ ...action, index }), event),
          ),
        )
      : undefined;
    root.addEventListener(
      "mousedown",
      (event) => {
        if (!inputs.includes(event.target as HTMLInputElement)) event.preventDefault();
      },
      { signal: owner.signal },
    );
    root.addEventListener(
      "click",
      (event) => {
        if (
          event.target instanceof Element &&
          event.target.closest('[data-antgo-part="datepicker-clear"]')
        ) {
          event.stopPropagation();
          run(() => perform({ type: "clear" }), event);
        } else
          run(
            () => perform({ type: "click", focusedWithin: root.contains(document.activeElement) }),
            event,
          );
      },
      { signal: owner.signal },
    );
    document.addEventListener(
      "pointerdown",
      (event) => {
        if (state.open && !attached(event.target))
          run(() => perform({ type: "open", open: false }), event);
      },
      { signal: owner.signal, capture: true },
    );
    const schedule = () => {
        if (resizeFrame) return;
        resizeFrame = requestAnimationFrame(() => {
          resizeFrame = 0;
          if (state.open) align();
          else activePosition();
        });
      },
      observer = new ResizeObserver(schedule);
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
                const index = (command.index ?? 0) as RangeIndex;
                if (command.action === "focus")
                  inputs[index].focus({ preventScroll: command.preventScroll ?? false });
                else if (command.action === "blur") {
                  inputs[0].blur();
                  inputs[1].blur();
                } else if (command.action === "open")
                  perform({ type: "open", open: command.open as boolean });
                else if (command.action === "pickerValue")
                  perform({ type: "pickerValue", value: command.value as DateValue });
                else if (command.action === "mode")
                  perform({ type: "mode", mode: command.mode as Mode });
                else throw Error("datepicker: range has no tag removal");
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
      for (const frame of frames.values()) cancelAnimationFrame(frame);
      frames.clear();
      removePopup();
      for (const node of retired) context.destroyOwned(node);
      retired.clear();
    });
    busy = true;
    try {
      paint();
    } finally {
      busy = false;
    }
    ready = true;
    if (c.clock.domain === "browser") {
      const live = specification();
      if (c.clockCursors && Array.isArray(live.pickerValue)) {
        for (const index of [0, 1] as const)
          if (c.clockCursors[index]) live.pickerValue[index] = live.now;
      }
      state = initialRange(live);
      paint();
    }
    return {
      update: () => run(() => perform({ type: "sync" })),
      snapshot,
      restore,
      restoreOwned: (snapshots) =>
        restorePickerOwned(root.id, snapshots, () => popup, attachPopup, context.restoreTree),
      autoFocus: c.autoFocus ? inputs[disabled()[0] ? 1 : 0] : undefined,
      native: { snapshot, restore, checkpoint: () => checkpoint(false, false) },
    };
  });
