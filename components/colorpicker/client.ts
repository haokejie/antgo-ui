import {
  type Binding,
  type JSONValue,
  parseValueBinding,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
  readDeclaration,
} from "../../internal/browser/runtime/lifecycle";
import { computedValue } from "../../internal/browser/shared/computed";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import {
  fieldChange,
  fieldValidate,
  normalize,
  projectFieldAssociations,
} from "../../internal/browser/shared/fields";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { latestFrame } from "../../internal/browser/shared/frame";
import { registerInputParent } from "../../internal/browser/shared/input-parent";
import { registerInputNumberParent } from "../../internal/browser/shared/inputnumber-parent";
import { signature } from "../../internal/browser/shared/json";
import { isRecord } from "../../internal/browser/shared/schema";
import { registerSegmentedParent } from "../../internal/browser/shared/segmented-parent";
import { registerSelectParent } from "../../internal/browser/shared/select-parent";
import { ownMutableStyle, ownSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import {
  registerSliderParent,
  type SliderParentValue,
} from "../../internal/browser/shared/slider-parent";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { registerTooltipParent } from "../../internal/browser/shared/tooltip-parent";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import { encodeColor, gradientAt } from "../../internal/colorengine/native_gen.mjs";
import rules from "../../internal/schema/colorpickerstyles/rules.json";
import links from "../../internal/schema/sharedlinkstyles/rules.json";
import { read } from "./descriptor";
import { colorLocale, geometryStyle, preparedSpec, semantics, spec } from "./logic";
import {
  type Action,
  type Effect,
  formatStepper,
  initial,
  mountPaletteDrag,
  presentation,
  readState,
  renderContext,
  type SliderPlan,
  transition,
} from "./native_gen.mjs";
import { paintView } from "./view";

const json = (value: unknown): JSONValue => structuredClone(value) as JSONValue;
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  readDeclaration(root, context, read);
};
export function project(
  root: HTMLElement,
  previous: JSONValue | undefined,
  _context: ComponentContext,
  preserve: boolean,
  previousRoot?: HTMLElement,
): void {
  if (
    !preserve ||
    root.dataset.antgoColorpickerRendered !== "true" ||
    !isRecord(previous) ||
    !isRecord(previous.field)
  )
    return;
  const { c, trigger } = read(root),
    field = previous.field;
  if (!c.renderer || field.bank !== c.renderer.bank || field.version !== c.renderer.version) return;
  if (
    typeof field.form !== "string" ||
    typeof field.item !== "string" ||
    field.control !== c.triggerId
  )
    throw Error("colorpicker: invalid Form ownership snapshot");
  if (root.dataset.antgoFieldControl || c.binding) return;
  if (
    !previousRoot ||
    previousRoot.dataset.antgoFieldItem !== field.item ||
    previousRoot.dataset.antgoForm !== field.form
  )
    throw Error("colorpicker: missing previous Form.Item");
  projectFieldAssociations(trigger, read(previousRoot).trigger);
  c.binding = parseValueBinding(field.binding);
  c.controlled = true;
  for (const node of [root, trigger]) {
    node.dataset.antgoForm = field.form;
    node.dataset.antgoFieldItem = field.item;
    node.dataset.antgoFieldControl = field.control;
  }
  if (field.statusOwner !== undefined) {
    if (typeof field.statusOwner !== "string" || !field.statusOwner)
      throw Error("colorpicker: invalid Form status ownership snapshot");
    if (
      trigger.hasAttribute("data-antgo-colorpicker-trigger") &&
      !trigger.dataset.antgoStatusOwner
    ) {
      trigger.dataset.antgoStatusOwner = field.statusOwner;
      trigger.dataset.antgoHasFeedback = "false";
    }
  }
  root.dataset.antgoProps = JSON.stringify(c);
}
type Child = { sync: () => void; dispose: () => void };
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { styles, c, prefix, source, trigger, sources } = readDeclaration(root, context, read),
      id = c.triggerId;
    if (c.warnings) context.events.devWarning(root, c.warnings);
    owner.cleanup(ownSemanticStyle(root, styles));
    const theme = () => context.themes.graph.require(root.dataset.antgoTheme ?? "");
    const sp = () => {
      const actual = theme(),
        background = actual.result.token.colorBgElevated,
        locale = actual.settings.locale.data.ColorPicker;
      if (typeof background !== "string" || !isRecord(locale))
        throw Error("colorpicker: invalid live theme data");
      return {
        ...spec(c, context, background),
        locale: colorLocale(locale),
      };
    };
    const preparedSp = preparedSpec(c),
      prepared =
        c.renderState === undefined ? initial(preparedSp) : readState(c.renderState, preparedSp),
      preparedFrame = signature(presentation(prepared, preparedSp).encodedColor);
    const geometry = ownMutableStyle(
      root,
      "colorpicker",
      geometryStyle(c.triggerId, presentation(prepared, preparedSp)),
    );
    owner.cleanup(geometry.dispose);
    let state = c.renderState === undefined ? initial(sp()) : readState(c.renderState, sp()),
      ui = presentation(state, sp()),
      busy = false,
      painting = false,
      disposed = false,
      requested = "",
      content: HTMLElement | undefined,
      popup: HTMLElement | undefined,
      palette: ReturnType<typeof mountPaletteDrag> | undefined,
      stopPopupVariables: (() => void) | undefined;
    const children = new Map<HTMLElement, Child>();
    let popupListeners: AbortController | undefined;
    const current = () => presentation(state, sp());
    function field() {
      if (
        !c.binding ||
        !root.dataset.antgoForm ||
        !root.dataset.antgoFieldItem ||
        !root.dataset.antgoFieldControl ||
        !c.renderer
      )
        return;
      return {
        bank: c.renderer.bank,
        version: c.renderer.version,
        form: root.dataset.antgoForm,
        item: root.dataset.antgoFieldItem,
        control: root.dataset.antgoFieldControl,
        binding: c.binding,
        ...(trigger.dataset.antgoStatusOwner
          ? { statusOwner: trigger.dataset.antgoStatusOwner }
          : {}),
      };
    }
    function effects(effects: Effect[]) {
      for (const effect of effects) {
        if (effect.type === "change") {
          let changed = true;
          if (c.binding) {
            const normalized = normalize(root, context, c.binding, effect.color);
            context.models.write(c.binding, normalized.value);
            changed = normalized.changed;
          }
          fieldChange(root, "change", changed);
          emit("change", c.onChange, { value: encodeColor(effect.color), css: effect.css });
          fieldValidate(root);
        } else if (effect.type === "changeComplete")
          emit("complete", c.onChangeComplete, { value: encodeColor(effect.color) });
        else if (effect.type === "clear") emit("clear", c.onClear, {});
        else if (effect.type === "format")
          emit("format", c.onFormatChange, { format: computedValue(effect.format) });
        else if (effect.type === "open") {
          if (c.openBinding) context.models.write(c.openBinding, effect.open);
          emit("open", c.onOpenChange, { open: effect.open });
        }
      }
    }
    function emit(name: string, binding: Binding | undefined, value: JSONValue) {
      if (binding) context.events.emit(root, `colorpicker.${name}`, binding, value);
    }
    function perform(action: Action | readonly Action[]) {
      const result = transition(state, action, sp());
      state = result.state;
      ui = result.presentation;
      effects(result.effects);
    }
    function snapshot(): JSONValue {
      const source = field();
      return json({ version: 1, state, ...(source ? { field: source } : {}) });
    }
    function restore(saved: JSONValue) {
      if (!isRecord(saved) || saved.version !== 1) throw Error("colorpicker: invalid snapshot");
      state = readState(saved.state, sp());
      ui = current();
      paint();
    }
    function checkpoint(withModels: boolean, channels?: HTMLElement[]) {
      const saved = snapshot(),
        oldRequest = requested,
        models = withModels ? context.models.snapshot() : undefined,
        domTrigger = checkpointDOM(trigger),
        oldPopup = popup,
        domPopup = oldPopup ? checkpointDOM(oldPopup) : undefined,
        // A channel move leaves the Popover, format selector and mode
        // selector mounted. Only the input and slider controllers change.
        owned = channels ? undefined : context.captureTree(source),
        channelState = channels?.map((node) => ({ node, saved: context.captureTree(node) })),
        focus = captureFocus();
      return () => {
        if (models) context.models.restore(models);
        requested = oldRequest;
        domTrigger();
        domPopup?.();
        restore(saved);
        if (oldPopup?.isConnected && owned) {
          context.mountOwned(oldPopup);
          context.restoreTree(oldPopup, owned);
        }
        for (const { node, saved } of channelState ?? [])
          if (node.isConnected) context.restoreTree(node, saved);
        restoreFocus(focus);
      };
    }
    function transact(action: Action | readonly Action[], withModels = true) {
      if (disposed) return;
      if (busy) {
        perform(action);
        return;
      }
      const dragging =
        "type" in action &&
        (action.type === "palette" || action.type === "hue" || action.type === "alpha");
      // Form normalization, custom renderers and conditional panels can
      // replace children. Keep the full transaction for those cases.
      const channels =
        dragging &&
        !action.complete &&
        popup &&
        ui.open &&
        ui.mode === "single" &&
        !ui.trigger.cleared &&
        !c.renderer &&
        !c.openBinding &&
        !c.disabledWhen &&
        !root.dataset.antgoForm
          ? [...children.keys()].filter(isChannelControl)
          : undefined;
      const undo = checkpoint(withModels, channels);
      context.events.onRollback(undo);
      const batch = context.models.batch(),
        publication = context.events.publication();
      busy = true;
      try {
        perform(action);
        const synced = transition(state, { type: "sync" }, sp());
        state = synced.state;
        ui = synced.presentation;
        effects(synced.effects);
        if (channels && !synced.effects.length) {
          // The synchronized presentation already reflects the live binding.
          // Updating these controls does not require rebuilding the popup.
          for (const node of channels) children.get(node)?.sync();
          paintPresentation(true);
        } else {
          // The Popover handles its own open proposals. Editing a stop only
          // updates picker controls. ResizeObserver tracks any size changes.
          const type = "type" in action ? action.type : undefined;
          const editingStop =
            type === "active" ||
            type === "gradientStart" ||
            type === "gradientChange" ||
            type === "gradientComplete" ||
            type === "gradientDelete";
          paint(type === "open" || ((dragging || editingStop) && !!popup && ui.open));
        }
        batch.commit();
      } catch (error) {
        const errors = [error];
        for (const rollback of [() => batch.rollback(), undo, () => publication.rollback()])
          try {
            rollback();
          } catch (failure) {
            errors.push(failure);
          }
        throw errors.length === 1
          ? error
          : new AggregateError(errors, "colorpicker: rollback failed");
      } finally {
        busy = false;
      }
      publication.commit();
    }
    const run = (action: Action | readonly Action[]) => {
      try {
        transact(action);
      } catch (error) {
        context.report(error);
      }
    };
    function clone(name: string) {
      const source = sources.get(name);
      if (!source) throw Error(`colorpicker: missing ${name} source`);
      return source.content.cloneNode(true) as DocumentFragment;
    }
    function childRoot(name: string, kind: string): HTMLElement | undefined {
      if (!content) return;
      const node = document.getElementById(`${id}-${name}`);
      if (
        node instanceof HTMLElement &&
        content.contains(node) &&
        node.dataset.antgoComponent === kind
      )
        return node;
      return;
    }
    function own(node: HTMLElement, create: () => Child) {
      if (!children.has(node)) children.set(node, create());
    }
    function disposeWithin(tree: ParentNode) {
      for (const [node, child] of children)
        if (node === tree || tree.contains(node)) {
          child.dispose();
          children.delete(node);
        }
    }
    function rootOfInput(name: string, kind: string) {
      return childRoot(`${name}-root`, kind);
    }
    function numberStep(slot: string) {
      const step = ui.panel.input.steppers.find((step) => step.slot === slot);
      if (!step) throw Error(`colorpicker: absent live stepper ${slot}`);
      return step;
    }
    function registerInputs() {
      const hex = rootOfInput("hex", "input");
      if (hex)
        own(hex, () =>
          registerInputParent(hex, {
            value: () => ui.panel.input.hex,
            change: (text) => transact({ type: "hex", text }),
          }),
        );
      for (const step of ui.panel.input.steppers) {
        const name = step.slot === "alpha:a" ? "alpha-input" : step.slot,
          node = rootOfInput(name, "inputnumber");
        if (node)
          own(node, () =>
            registerInputNumberParent(node, {
              value: () => numberStep(step.slot).value,
              change: (value) => transact({ type: "step", slot: step.slot, value }),
              formatter: (value) => formatStepper(state, sp(), step.slot, value),
            }),
          );
      }
      const format = rootOfInput("format", "selectbox");
      if (format)
        own(format, () =>
          registerSelectParent(format, {
            value: () => ui.panel.input.format,
            change: (raw) => {
              if (raw !== "hex" && raw !== "rgb" && raw !== "hsb")
                throw Error("colorpicker: invalid format selection");
              transact({ type: "format", format: raw });
            },
          }),
        );
      const mode = childRoot("mode", "segmented");
      if (mode)
        own(mode, () =>
          registerSegmentedParent(mode, {
            value: () => ui.mode,
            change: (raw) => {
              if (raw !== "single" && raw !== "gradient")
                throw Error("colorpicker: invalid mode selection");
              transact({ type: "mode", mode: raw });
            },
          }),
        );
    }
    function single(value: SliderParentValue): number {
      if (!Array.isArray(value) || value.length !== 1 || typeof value[0] !== "number")
        throw Error("colorpicker: expected single Slider value");
      return value[0];
    }
    function rail(plan: SliderPlan) {
      return `linear-gradient(90deg, ${plan.colors.map((stop) => `${stop.color} ${stop.percent}%`).join(", ")})`;
    }
    function slider(kind: "hue" | "alpha" | "gradient") {
      const node = childRoot(kind, "slider");
      if (!node) return;
      own(node, () =>
        registerSliderParent(
          node,
          kind === "gradient"
            ? {
                value: () => ui.panel.gradient.values,
                complete: (value) => {
                  if (!Array.isArray(value))
                    throw Error("colorpicker: invalid gradient Slider completion");
                  transact({ type: "gradientComplete", values: value });
                },
                dragStart: (info) => {
                  if (info.draggingValue === undefined)
                    throw Error("colorpicker: absent gradient drag value");
                  transact({
                    type: "gradientStart",
                    rawValues: info.rawValues,
                    draggingIndex: info.draggingIndex,
                    draggingValue: info.draggingValue,
                  });
                },
                dragChange: (info) => {
                  if (info.draggingValue === undefined)
                    throw Error("colorpicker: absent gradient drag value");
                  transact({
                    type: "gradientChange",
                    deleteIndex: info.deleteIndex,
                    draggingIndex: info.draggingIndex,
                    draggingValue: info.draggingValue,
                  });
                },
                active: (index) => transact({ type: "active", index }),
                keyDelete: (index) => transact({ type: "gradientDelete", index }),
                rail: () => ({ part: "rail", properties: { background: ui.panel.gradient.rail } }),
                handle: (index, value) => ({
                  className:
                    index === ui.panel.gradient.activeIndex ? `${prefix}-slider-handle-active` : "",
                  style: {
                    part: "handle",
                    properties: {
                      background: gradientAt({ colors: ui.panel.gradient.colors, percent: value }),
                    },
                  },
                }),
              }
            : {
                value: () => {
                  const plan = kind === "hue" ? ui.panel.hue : ui.panel.alpha;
                  if (!plan) throw Error("colorpicker: missing Slider channel");
                  return [plan.value];
                },
                change: (value) => transact({ type: kind, value: single(value) }),
                complete: (value) => transact({ type: kind, value: single(value), complete: true }),
                rail: () => {
                  const plan = kind === "hue" ? ui.panel.hue : ui.panel.alpha;
                  if (!plan) throw Error("colorpicker: missing Slider channel");
                  return { part: "rail", properties: { background: rail(plan) } };
                },
                handle: () => {
                  const plan = kind === "hue" ? ui.panel.hue : ui.panel.alpha;
                  if (!plan) throw Error("colorpicker: missing Slider channel");
                  return {
                    style: {
                      part: "handle",
                      properties: plan.pointColor === null ? {} : { background: plan.pointColor },
                    },
                  };
                },
              },
        ),
      );
    }
    function mountControls() {
      registerInputs();
      slider("hue");
      if (ui.panel.alpha) slider("alpha");
      if (ui.panel.gradient.visible) slider("gradient");
    }
    function replaceFormat() {
      if (!content) return;
      const holder = content.querySelector<HTMLElement>("[data-antgo-colorpicker-input-format]");
      if (!holder) throw Error("colorpicker: missing input branch");
      if (holder.dataset.antgoColorpickerInputFormat !== ui.panel.input.field) {
        disposeWithin(holder);
        context.destroyOwned(holder);
        holder.replaceChildren(clone(`input-${ui.panel.input.field}`));
        holder.dataset.antgoColorpickerInputFormat = ui.panel.input.field;
        registerInputs();
        context.mountOwned(holder);
      }
    }
    function gradientNodes(): Node[] {
      const node = childRoot("gradient", "slider");
      if (!node) return [];
      const nodes: Node[] = [node],
        next = node.nextSibling;
      if (next instanceof HTMLTemplateElement && next.dataset.antgoSliderTooltips === node.id)
        nodes.push(next);
      return nodes;
    }
    function replaceGradient() {
      if (!content) return;
      const nodes = gradientNodes();
      if (ui.panel.gradient.visible && !nodes.length) {
        const panel = content.querySelector<HTMLElement>("[data-antgo-colorpicker-picker]");
        if (!panel?.parentNode) throw Error("colorpicker: missing physical picker panel");
        const fresh = clone("gradient"),
          inserted = [...fresh.childNodes];
        panel.parentNode.insertBefore(fresh, panel);
        slider("gradient");
        for (const node of inserted) if (node instanceof HTMLElement) context.mountOwned(node);
      } else if (!ui.panel.gradient.visible && nodes.length) {
        for (const node of nodes) {
          if (node instanceof HTMLElement) {
            disposeWithin(node);
            context.destroyOwned(node);
          }
          node.parentNode?.removeChild(node);
        }
      }
    }
    function isChannelControl(node: HTMLElement) {
      const kind = node.dataset.antgoComponent;
      return kind !== "selectbox" && kind !== "segmented";
    }
    function paintPresentation(colorsOnly = false) {
      geometry.write(
        paintView(
          {
            root,
            trigger,
            ...(content ? { content } : {}),
            ...(popup ? { popup } : {}),
            c,
            ui,
            state: semantics(c, !!sp().disabled),
            customText: sources.has("text"),
          },
          colorsOnly,
        ) || "/* ColorPicker presentation */",
      );
    }
    function paint(keepPopup = false) {
      if (disposed || painting) return;
      painting = true;
      try {
        const actual = theme();
        c.hashClass = styleHashClass(
          actual.namespace.prefix,
          actual.result.effective.hashed ?? true,
          context.themes.development,
        );
        if (!actual.result.effective.zeroRuntime)
          activateStructuralStyle(
            "colorpicker",
            links.component + rules.component,
            prefix,
            c.hashClass,
            actual.namespace.prefix,
            context,
            c.rootPrefix,
            c.iconPrefix,
          );
        ui = current();
        if (content) {
          replaceFormat();
          replaceGradient();
          mountControls();
          for (const [node, child] of children) {
            // Channel drags do not change the format or single/gradient mode.
            if (keepPopup && !isChannelControl(node)) continue;
            child.sync();
          }
        }
        // Popover measures its content while synchronizing. Keep the current
        // picker styles in place until paintContent applies the next view.
        if (!keepPopup) popover.sync();
        paintPresentation();
        if (sources.has("text") && signature(ui.encodedColor) !== preparedFrame && c.renderer) {
          const key = signature(ui.encodedColor);
          if (requested !== key) {
            requested = key;
            context.events.afterCommit(() => {
              if (!disposed && requested === key && c.renderer)
                context.events.emit(root, "colorpicker.render", c.renderer.binding, {
                  version: c.renderer.version,
                  state: computedValue(stateSnapshot()),
                  renderContext: computedValue(renderContext(current())),
                });
            });
          }
        }
      } finally {
        painting = false;
      }
    }
    function stateSnapshot() {
      return state;
    }
    function disposePanel() {
      palette?.dispose();
      palette = undefined;
      popupListeners?.abort();
      popupListeners = undefined;
      for (const child of children.values()) child.dispose();
      children.clear();
      stopPopupVariables?.();
      stopPopupVariables = undefined;
      content = undefined;
      popup = undefined;
    }
    function prepareContent(fresh: HTMLElement, overlay: HTMLElement) {
      if (disposed) throw Error("colorpicker: obsolete popup owner");
      if (content !== fresh) disposePanel();
      content = fresh;
      popup = overlay;
      try {
        overlay.dataset.antgoColorpickerVars = "";
        overlay.dataset.antgoColorpickerStyle = "";
        if (!stopPopupVariables)
          stopPopupVariables = context.themes.registerComponentVariables(
            overlay,
            "ColorPicker",
            `${prefix}-css-var`,
          );
        ui = current();
        replaceFormat();
        replaceGradient();
        mountControls();
        const select = fresh.querySelector<HTMLElement>("[data-antgo-colorpicker-palette]"),
          target = fresh.querySelector<HTMLElement>("[data-antgo-colorpicker-transform]");
        if (!select || !target) throw Error("colorpicker: missing palette geometry");
        if (!palette) {
          const pending = latestFrame((offset: { x: number; y: number }) => {
            const area = select.getBoundingClientRect(),
              handle = target.getBoundingClientRect();
            run({
              type: "palette",
              offset,
              container: { width: area.width, height: area.height },
              target: { width: handle.width, height: handle.height },
            });
          });
          const controller = mountPaletteDrag({
            container: select,
            target,
            disabled: () => false,
            change: pending.schedule,
            complete: () => {
              pending.flush();
              run({ type: "paletteComplete" });
            },
          });
          palette = {
            dispose: () => {
              pending.cancel();
              controller.dispose();
            },
          };
        }
        if (!popupListeners) {
          popupListeners = new AbortController();
          const signal = popupListeners.signal;
          fresh.addEventListener(
            "click",
            (event) => {
              const node = event.target instanceof Element ? event.target : null;
              if (!node) return;
              const clear = node.closest<HTMLElement>("[data-antgo-colorpicker-clear]");
              if (clear && clear.dataset.antgoColorpickerClear === id) {
                run({ type: "clear" });
                return;
              }
              const preset = node.closest<HTMLElement>("[data-antgo-colorpicker-preset-group]");
              if (preset)
                run({
                  type: "preset",
                  group: Number(preset.dataset.antgoColorpickerPresetGroup),
                  index: Number(preset.dataset.antgoColorpickerPresetIndex),
                });
            },
            { signal },
          );
          fresh.addEventListener(
            "keydown",
            (event) => {
              if (event.key !== "Enter" && event.key !== " ") return;
              const node =
                event.target instanceof Element
                  ? event.target.closest<HTMLElement>("[data-antgo-colorpicker-clear]")
                  : null;
              if (node?.dataset.antgoColorpickerClear === id) {
                event.preventDefault();
                run({ type: "clear" });
              }
            },
            { signal },
          );
        }
        paintPresentation();
      } catch (error) {
        disposePanel();
        throw error;
      }
    }
    const popover = registerTooltipParent(source, {
      open: () => ui.open,
      change: (open) => transact({ type: "open", open }),
      prepareContent,
      paintContent: (fresh, overlay) => {
        if (content !== fresh || popup !== overlay)
          throw Error("colorpicker: popup presentation belongs to another content owner");
        paintPresentation();
      },
      destroyContent: () => {
        disposePanel();
        if (!disposed) {
          const previous = state;
          context.events.onRollback(() => {
            state = previous;
            ui = current();
          });
          perform({ type: "panelDestroyed" });
        }
      },
    });
    owner.cleanup(popover.dispose);
    const defaultTrigger = trigger.hasAttribute("data-antgo-colorpicker-trigger");
    if (defaultTrigger)
      owner.cleanup(
        context.themes.registerComponentVariables(trigger, "ColorPicker", `${prefix}-css-var`),
      );
    owner.cleanup(
      context.models.subscribe(() => {
        if (!busy) transact({ type: "sync" }, false);
      }, [c.binding, c.openBinding, c.disabledWhen]),
    );
    context.themes.observe(root, () => run({ type: "sync" }), {
      tokens: ["colorBgElevated"],
      signal: owner.signal,
    });
    owner.cleanup(() => {
      disposed = true;
      disposePanel();
    });
    paint();
    return {
      update: () => run({ type: "sync" }),
      snapshot,
      restore,
      native: { snapshot, restore },
    };
  });
