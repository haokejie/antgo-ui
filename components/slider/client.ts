import {
  type Binding,
  type JSONValue,
  parseSliderConfig,
  parseTooltipConfig,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import {
  domSnapshot,
  mountDOMEvents,
  validateDOMEvents,
} from "../../internal/browser/shared/dom-events";
import { fieldChange, fieldValidate, normalize } from "../../internal/browser/shared/fields";
import { captureFocus, isRestoringFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { registerFocusControl } from "../../internal/browser/shared/focus-control";
import { latestFrame } from "../../internal/browser/shared/frame";
import { equalJSON } from "../../internal/browser/shared/json";
import { isRecord } from "../../internal/browser/shared/schema";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import {
  observeSliderParent,
  readSliderParent,
  readSliderParentValue,
} from "../../internal/browser/shared/slider-parent";
import { logicalValue, storedValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { registerTooltipParent } from "../../internal/browser/shared/tooltip-parent";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import links from "../../internal/schema/sharedlinkstyles/rules.json";
import rules from "../../internal/schema/sliderstyles/rules.json";
import {
  createSliderState,
  directionOf,
  layout,
  mergeStyle,
  optionsFromWire,
  type SliderDragChange,
  type SliderEvent,
  sliderValue,
  tooltipText,
} from "./logic";
import { completionKey, getIndex } from "./native_gen.mjs";

function read(root: HTMLElement, context: ComponentContext) {
  const raw = parseSliderConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  const disabled = raw.disabled;
  if (
    !(
      typeof disabled === "boolean" ||
      (Array.isArray(disabled) && disabled.every((v): v is boolean => typeof v === "boolean"))
    )
  )
    throw Error("slider: invalid disabled flags");
  for (const condition of raw.handleDisabledWhen ?? []) context.models.condition(condition);
  const c = { ...raw, disabled };
  const source = root.nextElementSibling;
  if (
    !(source instanceof HTMLTemplateElement) ||
    source.dataset.antgoSliderTooltips !== root.id ||
    root.dataset.antgoSliderBaseclass === undefined ||
    root.dataset.antgoSemanticOwner !== root.id ||
    c.semantics.length !== 2 ||
    !c.semantics.some((s) => s.key === "normal") ||
    !c.semantics.some((s) => s.key === "disabled")
  )
    throw Error("slider: invalid prepared ownership");
  if (c.binding && !equalJSON(c.valueCodec, context.models.source(c.binding).codec))
    throw Error("slider: binding codec mismatch");
  validateDOMEvents(c.events);
  const options = optionsFromWire(c);
  return { c, options, source, prefix: componentPrefix(root) };
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  read(root, context);
};

type Tip = {
  node: HTMLElement;
  source: HTMLTemplateElement;
  parent: ReturnType<typeof registerTooltipParent>;
  index: number | null;
};
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { c, options, source, prefix } = read(root, context);
    const prop = () => {
      const parent = readSliderParentValue(root);
      if (parent) return sliderValue(parent.value);
      return sliderValue(
        logicalValue(c.valueCodec, c.binding ? context.models.source(c.binding).value : c.value),
      );
    };
    const off = () =>
      root.hasAttribute("data-antgo-form-pending") ||
      !!(c.disabledWhen && context.models.condition(c.disabledWhen));
    const disabled = () => {
      if (off() || c.disabled === true) return true;
      if (c.handleDisabledWhen)
        return c.handleDisabledWhen.map((condition) => context.models.condition(condition));
      return c.disabled;
    };
    let dragChange: SliderDragChange | undefined;
    const parentClasses = new WeakMap<HTMLElement, string[]>();
    const state = createSliderState(
      options,
      prop(),
      sliderValue(logicalValue(c.changeCodec, c.defaultValue)),
      {
        dragChange: (info) => {
          dragChange = info;
        },
      },
    );
    const stateKey = () => (off() ? "disabled" : "normal");
    const semantic = () => {
      const value = c.semantics.find((s) => s.key === stateKey());
      if (!value) throw Error("slider: missing semantic state");
      return value;
    };
    // Browser mode emits just the root style. Claim that exact stylesheet
    // before the first paint supplies tracks, marks and handles.
    const initial = () => {
      if (root.dataset.antgoRenderMode !== "browser")
        return layout(root.id, options, state.values(), semantic(), disabled());
      const shell = c.semantics.find((s) => s.key === root.dataset.antgoSemanticState);
      if (!shell) throw Error("slider: missing initial semantic state");
      const styles = shell.styles.filter((style) => style.part === "root");
      return { styles: [{ key: shell.key, classNames: {}, styles }], parts: ["root"] };
    };
    const plan = initial();
    const style = prepareSemanticStyle(root.id, plan.styles, plan.parts, {
      ownedParts: true,
      ownerWeight: 8,
    }).own(root);
    owner.cleanup(style.dispose);
    let ready = false,
      busy = false,
      publishingVersion: number | undefined,
      painting = false,
      repaint = false,
      hash = c.hashClass;
    let hover = false,
      focused = false,
      locked = false,
      active = -1,
      activeVisible = false;
    let dragOrigin: { x: number; y: number; touch: HTMLElement | null } | null = null;
    let dragEvents: AbortController | undefined;
    const delayed = new Map<string, number>();
    const pendingDelay = new Map<string, boolean>();
    const tips = new Map<HTMLElement, Tip>();
    let helper: Tip | undefined;
    const handles = () =>
      Array.from(root.querySelectorAll<HTMLElement>("[data-antgo-slider-handle]")).filter(
        (n) => n.dataset.antgoSliderOwner === root.id,
      );
    const marks = Array.from(root.querySelectorAll<HTMLElement>("[data-antgo-slider-mark]")).filter(
      (n) => n.dataset.antgoSliderOwner === root.id,
    );
    const prototype = source.content.querySelector<HTMLElement>(
      `[data-antgo-slider-helper="${CSS.escape(root.id)}"]`,
    );
    if (!prototype || !(prototype.nextElementSibling instanceof HTMLTemplateElement))
      throw Error("slider: missing framework tooltip prototype");
    const prototypeSource = prototype.nextElementSibling;
    const updateTip = (tip: Tip) => {
      tip.parent.sync();
      const value = tip.index === null ? state.values()[active] : state.values()[tip.index];
      if (value === undefined && !c.tooltipActiveHandle)
        throw Error("slider: detached tooltip handle");
    };
    const tipOpen = () =>
      c.tooltipEnabled && (!!c.tooltipOpen || ((hover || focused) && c.tooltipOpen !== false));
    const register = (
      node: HTMLElement,
      tipSource: HTMLTemplateElement,
      index: number | null,
    ): Tip => {
      const tip: Tip = {
        node,
        source: tipSource,
        index,
        parent: registerTooltipParent(tipSource, {
          open: () => tipOpen() && !(index === null && state.dragging().remove),
          title: () =>
            c.tooltipEnabled
              ? tooltipText(state.values()[index ?? active], c.tooltipFormatter)
              : null,
        }),
      };
      tips.set(node, tip);
      return tip;
    };
    const registerExisting = () => {
      for (const node of handles()) {
        const index = Number(node.dataset.antgoSliderHandle),
          sibling = node.nextElementSibling;
        if (!c.tooltipActiveHandle) {
          if (
            !(sibling instanceof HTMLTemplateElement) ||
            sibling.dataset.antgoTooltipSource !== sibling.id
          )
            throw Error("slider: missing handle tooltip source");
          if (!tips.has(node)) register(node, sibling, index);
        }
      }
    };
    registerExisting();
    const destroyTip = (tip: Tip) => {
      tip.parent.dispose();
      tips.delete(tip.node);
      context.destroyOwned(tip.source);
      tip.source.remove();
      tip.node.remove();
    };
    const cloneTip = (index: number | null): Tip => {
      // 这里只复制库自有空handle和标量标题，里面没有业务Go节点。
      const node = prototype.cloneNode(true),
        next = prototypeSource.cloneNode(true);
      if (!(node instanceof HTMLElement) || !(next instanceof HTMLTemplateElement))
        throw Error("slider: invalid tooltip prototype");
      const name = index === null ? "active" : `item-${index}`;
      const id = `${root.id}-tip-${name}`,
        trigger = `${id}-trigger`;
      const config = parseTooltipConfig(JSON.parse(next.dataset.antgoProps ?? ""));
      config.triggerId = trigger;
      config.contentId = `${id}-content`;
      next.id = id;
      next.dataset.antgoTooltipSource = id;
      next.dataset.antgoStateKey = id;
      next.dataset.antgoProps = JSON.stringify(config);
      node.id = trigger;
      node.dataset.antgoTooltipTrigger = id;
      node.dataset.antgoSemanticOwner = trigger;
      node.dataset.antgoSemanticPartOwner = root.id;
      node.dataset.antgoSliderOwner = root.id;
      if (index === null) {
        node.dataset.antgoSliderHelper = root.id;
        node.dataset.antgoSemanticPart = "helper";
        node.removeAttribute("data-antgo-slider-handle");
      } else {
        node.dataset.antgoSliderHandle = String(index);
        node.dataset.antgoSemanticPart = `handle-${index}`;
        node.removeAttribute("data-antgo-slider-helper");
        node.removeAttribute("aria-hidden");
      }
      const marker = root.querySelector<HTMLElement>("[data-antgo-slider-mark-owner]");
      root.insertBefore(node, marker);
      root.insertBefore(next, marker);
      const tip = register(node, next, index);
      context.mountOwned(next);
      return tip;
    };
    const focusHandle = (index: number) => handles()[index]?.focus();
    const planNode = (tag: string, part: string, className: string): HTMLElement => {
      const node = document.createElement(tag);
      node.className = className.trim();
      node.dataset.antgoSemanticPart = part;
      node.dataset.antgoSemanticPartOwner = root.id;
      node.dataset.antgoSliderOwner = root.id;
      return node;
    };
    const theme = () => {
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? "");
      const next = styleHashClass(
        scope.namespace.prefix,
        scope.result.effective.hashed ?? true,
        context.themes.development,
      );
      if (hash !== next) {
        if (hash) context.themes.componentClass(root, hash, false);
        if (next) context.themes.componentClass(root, next, true);
        hash = next;
      }
      if (!scope.result.effective.zeroRuntime)
        activateStructuralStyle(
          "slider",
          links.component + rules.component,
          prefix,
          hash,
          scope.namespace.prefix,
          context,
          c.rootPrefix,
          c.iconPrefix,
        );
    };
    const paint = () => {
      if (painting) {
        repaint = true;
        return;
      }
      painting = true;
      try {
        state.external(prop(), disabled());
        const values = state.values(),
          sem = semantic(),
          drag = state.dragging();
        const plan = layout(
          root.id,
          options,
          values,
          sem,
          disabled(),
          activeVisible && c.tooltipActiveHandle ? values[active] : undefined,
          state.raw(),
        );
        const parent = readSliderParent(root),
          railStyle = parent?.rail?.(),
          styleState = plan.styles[0];
        if (!styleState) throw Error("slider: missing layout style state");
        if (railStyle) {
          const index = styleState.styles.findIndex((style) => style.part === "rail");
          if (index !== undefined && index >= 0) {
            const style = styleState.styles[index];
            if (style) styleState.styles[index] = mergeStyle("rail", style, railStyle);
          }
        }
        root.dataset.antgoSemanticState = sem.key;
        const classes = [
          root.dataset.antgoSliderBaseclass ?? "",
          hash,
          sem.classNames.root ?? "",
          root.dataset.antgoCssVar ?? "",
          `${prefix}-${c.vertical ? "vertical" : "horizontal"}`,
        ];
        if (plan.disabled) classes.push(`${prefix}-disabled`);
        if (c.rtl) classes.push(`${prefix}-rtl`);
        if (locked) classes.push(`${prefix}-lock`);
        if (c.marks.length) classes.push(`${prefix}-with-marks`);
        root.className = classes.filter(Boolean).join(" ");
        const rail = root.firstElementChild;
        if (!(rail instanceof HTMLElement) || rail.dataset.antgoSemanticPart !== "rail")
          throw Error("slider: missing rail");
        rail.className = [`${prefix}-rail`, sem.classNames.rail].filter(Boolean).join(" ");
        const step = root.querySelector<HTMLElement>("[data-antgo-slider-step]");
        if (!step) throw Error("slider: missing steps");
        for (const node of root.querySelectorAll<HTMLElement>(
          "[data-antgo-slider-track],[data-antgo-slider-tracks]",
        ))
          node.remove();
        if (plan.parts.includes("tracks-layout")) {
          const node = planNode(
            "div",
            "tracks-layout",
            `${prefix}-tracks ${sem.classNames.tracks ?? ""}`,
          );
          node.dataset.antgoSliderTracks = "true";
          root.insertBefore(node, step);
        }
        for (let i = 0; i < plan.tracks.length; i++) {
          const classes = [`${prefix}-track`, sem.classNames.track ?? ""];
          if (c.range) classes.push(`${prefix}-track-${i + 1}`);
          if (c.draggableTrack && !state.disabledState()[1])
            classes.push(`${prefix}-track-draggable`);
          const node = planNode("div", `track-${i}`, classes.filter(Boolean).join(" "));
          node.dataset.antgoSliderTrack = String(i);
          root.insertBefore(node, step);
        }
        step.replaceChildren(
          ...plan.dots.map((dot, i) => {
            const node = planNode(
              "span",
              `dot-${i}`,
              `${prefix}-dot${dot.active ? ` ${prefix}-dot-active` : ""}`,
            );
            node.dataset.antgoSliderDot = String(i);
            return node;
          }),
        );
        let nodes = handles();
        for (let i = nodes.length - 1; i >= values.length; i--) {
          const node = nodes[i];
          if (!node) continue;
          const tip = tips.get(node);
          if (tip) destroyTip(tip);
          else node.remove();
        }
        nodes = handles();
        for (let i = nodes.length; i < values.length; i++) {
          if (!c.tooltipActiveHandle) cloneTip(i);
          else {
            const node = planNode("div", `handle-${i}`, `${prefix}-handle`);
            node.dataset.antgoSliderHandle = String(i);
            node.id = `${root.id}-handle-${i}`;
            root.insertBefore(node, helper?.node ?? marks[0]?.parentElement ?? null);
          }
        }
        for (const [i, node] of handles().entries()) {
          const classes = [`${prefix}-handle`];
          if (c.range) classes.push(`${prefix}-handle-${i + 1}`);
          if (drag.index === i) classes.push(`${prefix}-handle-dragging`);
          if (drag.index === i && drag.remove) classes.push(`${prefix}-handle-dragging-delete`);
          if (state.isDisabled(i)) classes.push(`${prefix}-handle-disabled`);
          if (sem.classNames.handle) classes.push(sem.classNames.handle);
          // Tooltip只附加自己的open class，值更新不删除该类。
          const openClass = [...node.classList].filter(
            (name) =>
              !name.startsWith(`${prefix}-handle`) &&
              !c.semantics.some((s) => (s.classNames.handle ?? "").split(/\s+/).includes(name)),
          );
          const custom = parent?.handle?.(i, values[i] as number),
            oldClasses = parentClasses.get(node) ?? [];
          node.className = [
            ...classes,
            ...openClass.filter((name) => !oldClasses.includes(name)),
            custom?.className,
          ]
            .filter(Boolean)
            .join(" ");
          parentClasses.set(node, (custom?.className ?? "").split(/\s+/).filter(Boolean));
          if (custom?.style) {
            const parts = [`handle-${i}`];
            // The hidden active handle anchors the tooltip and mirrors the
            // physical handle's current color, including after dragging.
            if (activeVisible && c.tooltipActiveHandle && i === active) parts.push("helper");
            for (const part of parts) {
              const index = styleState.styles.findIndex((style) => style.part === part);
              const original = styleState.styles[index];
              if (!original) throw Error(`slider: missing ${part} style`);
              styleState.styles[index] = mergeStyle(part, original, custom.style);
            }
          }
          node.setAttribute("role", "slider");
          node.setAttribute("aria-valuemin", String(c.min));
          node.setAttribute("aria-valuemax", String(c.max));
          node.setAttribute("aria-valuenow", String(values[i]));
          node.setAttribute("aria-disabled", String(state.isDisabled(i)));
          node.setAttribute("aria-orientation", c.vertical ? "vertical" : "horizontal");
          const tab = getIndex(c.tabIndex, i);
          if (!state.isDisabled(i) && tab !== null && tab !== undefined)
            node.setAttribute("tabindex", String(tab));
          else node.removeAttribute("tabindex");
          for (const [name, value] of [
            ["aria-label", getIndex(c.ariaLabel, i)],
            ["aria-labelledby", getIndex(c.ariaLabelledBy, i)],
            ["aria-describedby", getIndex(c.ariaDescribedBy, i)],
            ["aria-required", c.ariaRequired],
            ["aria-valuetext", plan.ariaTexts[i]],
          ] as const) {
            if (value !== null && value !== undefined) node.setAttribute(name, String(value));
            else if (name === "aria-valuetext" || !root.dataset.antgoForm)
              node.removeAttribute(name);
          }
        }
        for (const [i, node] of marks.entries())
          node.classList.toggle(`${prefix}-mark-text-active`, !!plan.marks[i]?.active);
        if (c.tooltipActiveHandle && activeVisible) {
          helper ??= cloneTip(null);
          helper.node.className = [
            `${prefix}-handle`,
            sem.classNames.handle ?? "",
            drag.index !== -1 ? `${prefix}-handle-dragging` : "",
            drag.remove ? `${prefix}-handle-dragging-delete` : "",
          ]
            .filter(Boolean)
            .join(" ");
        } else if (helper) {
          destroyTip(helper);
          helper = undefined;
        }
        style.write(
          prepareSemanticStyle(root.id, plan.styles, plan.parts, {
            ownedParts: true,
            ownerWeight: 8,
          }),
        );
        for (const tip of tips.values()) updateTip(tip);
      } finally {
        painting = false;
      }
    };
    const snapshot = (): JSONValue => ({
      state: state.snapshot(),
      hover,
      focused,
      locked,
      active,
      activeVisible,
      pending: Object.fromEntries(pendingDelay),
      pointer: dragOrigin
        ? {
            x: dragOrigin.x,
            y: dragOrigin.y,
            touchIndex: dragOrigin.touch
              ? Number(dragOrigin.touch.dataset.antgoSliderHandle ?? -1)
              : null,
          }
        : null,
    });
    const load = (raw: unknown, sync = true) => {
      if (
        !isRecord(raw) ||
        Object.keys(raw).length !== 8 ||
        typeof raw.hover !== "boolean" ||
        typeof raw.focused !== "boolean" ||
        typeof raw.locked !== "boolean" ||
        typeof raw.active !== "number" ||
        !Number.isInteger(raw.active) ||
        typeof raw.activeVisible !== "boolean" ||
        !isRecord(raw.pending) ||
        Object.entries(raw.pending).some(
          ([key, value]) =>
            !["hover", "focused", "locked", "document-up"].includes(key) ||
            typeof value !== "boolean",
        )
      )
        throw Error("slider: invalid snapshot");
      state.restore(raw.state);
      hover = raw.hover;
      focused = raw.focused;
      locked = raw.locked;
      active = raw.active;
      activeVisible = raw.activeVisible;
      stopDrag();
      for (const frame of delayed.values()) cancelAnimationFrame(frame);
      delayed.clear();
      pendingDelay.clear();
      for (const [name, value] of Object.entries(raw.pending)) {
        if (typeof value !== "boolean") throw Error("slider: invalid pending state");
        if (name === "document-up") queueDocumentUp();
        else if (name === "hover" || name === "focused" || name === "locked") delay(name, value);
      }
      if (raw.pointer !== null) {
        const pointer = raw.pointer;
        if (
          !isRecord(pointer) ||
          Object.keys(pointer).length !== 3 ||
          typeof pointer.x !== "number" ||
          !Number.isFinite(pointer.x) ||
          typeof pointer.y !== "number" ||
          !Number.isFinite(pointer.y) ||
          !(
            pointer.touchIndex === null ||
            (typeof pointer.touchIndex === "number" && Number.isInteger(pointer.touchIndex))
          )
        )
          throw Error("slider: invalid native pointer snapshot");
        const touch =
          pointer.touchIndex === null
            ? null
            : pointer.touchIndex === -1
              ? root.querySelector<HTMLElement>("[data-antgo-slider-track]")
              : handles()[pointer.touchIndex];
        if (pointer.touchIndex !== null && !touch) throw Error("slider: missing touch drag target");
        listenDrag({ x: pointer.x, y: pointer.y, touch: touch ?? null });
      }
      if (sync) state.external(prop(), disabled());
      paint();
    };
    const refresh = () => {
      if (!ready) return;
      if (busy || painting) {
        repaint = true;
        return;
      }
      theme();
      paint();
      if (repaint) {
        repaint = false;
        refresh();
      }
    };
    const transaction = (action: () => void) => {
      if (owner.signal.aborted) return;
      if (busy) {
        action();
        repaint = true;
        return;
      }
      const saved = snapshot(),
        models = context.models.snapshot(),
        batch = context.models.batch(),
        publication = context.events.publication();
      const dom = checkpointDOM(root),
        focus = captureFocus(),
        native = c.binding ? context.checkpointNative([c.binding.model]) : undefined;
      const savedTips = [...tips.values()].map((tip) => ({
        tip,
        saved: context.captureTree(tip.source),
        regions: context.checkpointRegions(tip.source),
      }));
      busy = true;
      try {
        action();
        paint();
        publishingVersion = c.binding ? context.models.version(c.binding.model) : undefined;
        batch.commit();
      } catch (error) {
        const errors: unknown[] = [error],
          attempt = (run: () => void) => {
            try {
              run();
            } catch (e) {
              errors.push(e);
            }
          };
        attempt(() => batch.rollback());
        attempt(() => context.models.restore(models));
        for (const tip of [...tips.values()]) attempt(() => destroyTip(tip));
        attempt(dom);
        helper = undefined;
        for (const { tip, saved, regions } of savedTips) {
          attempt(regions);
          const restored = register(tip.node, tip.source, tip.index);
          if (tip.index === null) helper = restored;
          attempt(() => context.mountOwned(tip.source));
          attempt(() => context.restoreTree(tip.source, saved));
        }
        attempt(() => load(saved, false));
        attempt(() => context.models.refresh());
        attempt(() => publication.rollback());
        attempt(() => restoreFocus(focus));
        if (native) attempt(native);
        repaint = false;
        throw errors.length === 1 ? error : new AggregateError(errors, "slider: rollback failed");
      } finally {
        publishingVersion = undefined;
        busy = false;
      }
      publication.commit();
      if (repaint) {
        repaint = false;
        refresh();
      }
    };
    const report = (action: () => void) => {
      try {
        transaction(action);
      } catch (error) {
        context.report(error);
      }
    };
    const emit = (events: SliderEvent[]) => {
      for (const event of events) {
        let binding: Binding | undefined;
        if (event.kind === "before") binding = c.onBeforeChange;
        else if (event.kind === "change") {
          const parent = readSliderParent(root);
          if (parent) parent.change?.(event.value);
          else if (c.binding) {
            const normalized = normalize(root, context, c.binding, event.value);
            context.models.write(c.binding, normalized.value);
            state.external(prop(), disabled());
            fieldChange(root, "change", normalized.changed);
          } else fieldChange(root, "change");
          binding = c.onChange;
        } else if (event.kind === "after") binding = c.onAfterChange;
        else {
          binding = c.onChangeComplete;
          readSliderParent(root)?.complete?.(event.value);
          delay("locked", false);
        }
        if (binding) {
          const value = storedValue(c.changeCodec, event.value);
          if (value === undefined)
            throw Error("slider: native undefined callback requires value.Value");
          context.events.emit(root, `slider.${event.kind}`, binding, {
            value,
          });
        }
        if (event.kind === "change" && !readSliderParent(root)) fieldValidate(root);
      }
    };
    const delay = (name: "hover" | "focused" | "locked", value: boolean, immediately = false) => {
      const previous = delayed.get(name);
      if (previous !== undefined) cancelAnimationFrame(previous);
      delayed.delete(name);
      pendingDelay.delete(name);
      const set = () => {
        if (name === "hover") hover = value;
        else if (name === "focused") focused = value;
        else locked = value;
      };
      if (immediately) set();
      else {
        pendingDelay.set(name, value);
        delayed.set(
          name,
          requestAnimationFrame(() => {
            delayed.delete(name);
            pendingDelay.delete(name);
            report(set);
          }),
        );
      }
    };
    // Desktop browsers can omit the TouchEvent constructor entirely.
    const isTouch = (event: Event): event is TouchEvent => "targetTouches" in event;
    const point = (event: MouseEvent | TouchEvent) => {
      const value = isTouch(event) ? event.targetTouches[0] : event;
      if (!value) throw Error("slider: missing native pointer");
      return { x: value.pageX, y: value.pageY };
    };
    const stopDrag = () => {
      dragEvents?.abort();
      dragEvents = undefined;
      dragOrigin = null;
    };
    const listenDrag = (origin: { x: number; y: number; touch: HTMLElement | null }) => {
      dragOrigin = origin;
      const control = new AbortController();
      dragEvents = control;
      const target = dragOrigin.touch ?? document;
      const pending = latestFrame((next: { x: number; y: number }) => {
        if (!dragOrigin) return;
        const origin = dragOrigin;
        report(() => {
          const box = root.getBoundingClientRect();
          dragChange = undefined;
          emit(state.move(next.x - origin.x, next.y - origin.y, box.width, box.height));
          if (dragChange) readSliderParent(root)?.dragChange?.(dragChange);
        });
      }, control.signal);
      const move = (event: Event) => {
        if (!(event instanceof MouseEvent || isTouch(event)) || !dragOrigin) return;
        if (event.cancelable) event.preventDefault();
        pending.schedule(point(event));
      };
      const end = (event: Event) => {
        if (event.cancelable && isTouch(event)) event.preventDefault();
        pending.flush();
        if (control.signal.aborted) return;
        report(() => {
          const remove = state.dragging().remove;
          const result = state.end();
          if (remove) activeVisible = false;
          stopDrag();
          emit(result.events);
          paint();
          focusHandle(result.index);
        });
      };
      if (dragOrigin.touch) {
        target.addEventListener("touchmove", move, { passive: false, signal: control.signal });
        target.addEventListener("touchend", end, { signal: control.signal });
        target.addEventListener("touchcancel", end, { signal: control.signal });
      } else {
        document.addEventListener("mousemove", move, { passive: false, signal: control.signal });
        document.addEventListener("mouseup", end, { capture: true, signal: control.signal });
      }
    };
    const startDrag = (
      event: MouseEvent | TouchEvent,
      index: number,
      before = true,
      values = state.raw(),
      touchTarget?: HTMLElement,
    ) => {
      event.stopPropagation();
      if (state.isDisabled(index)) return;
      stopDrag();
      if (isTouch(event) && !touchTarget) throw Error("slider: missing actual touch target");
      emit(state.start(index, before, values));
      readSliderParent(root)?.dragStart?.({
        rawValues: [...values],
        draggingIndex: index,
        draggingValue: values[index],
      });
      listenDrag({
        ...point(event),
        touch: isTouch(event) ? (touchTarget ?? null) : null,
      });
    };
    const handleOf = (event: Event): HTMLElement | null => {
      if (!(event.target instanceof Element)) return null;
      const node = event.target.closest<HTMLElement>("[data-antgo-slider-handle]");
      return node?.dataset.antgoSliderOwner === root.id ? node : null;
    };
    root.addEventListener(
      "mousedown",
      (event) =>
        report(() => {
          const handle = handleOf(event);
          if (handle) {
            delay("focused", true, true);
            delay("locked", true, true);
            startDrag(event, Number(handle.dataset.antgoSliderHandle));
            return;
          }
          const mark =
            event.target instanceof Element
              ? event.target.closest<HTMLElement>("[data-antgo-slider-mark]")
              : null;
          if (mark?.dataset.antgoSliderOwner === root.id) {
            event.stopPropagation();
            return;
          }
          const track =
            event.target instanceof Element
              ? event.target.closest<HTMLElement>("[data-antgo-slider-track]")
              : null;
          if (track && c.draggableTrack && !state.disabledState()[1]) {
            startDrag(event, -1);
            return;
          }
          event.preventDefault();
          const box = root.getBoundingClientRect(),
            direction = directionOf(options);
          let percent = (event.clientX - box.left) / box.width;
          if (direction === "rtl") percent = (box.right - event.clientX) / box.width;
          else if (direction === "btt") percent = (box.bottom - event.clientY) / box.height;
          else if (direction === "ttb") percent = (event.clientY - box.top) / box.height;
          const next = state.choose(c.min + percent * (c.max - c.min));
          if (!next) return;
          // Native handles refs still describe the previous render during mousedown.
          const existingHandle = handles()[next.index];
          emit(next.events);
          paint();
          if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
          existingHandle?.focus();
          startDrag(event, next.index, false, next.values);
        }),
      { signal: owner.signal },
    );
    root.addEventListener(
      "touchstart",
      (event) =>
        report(() => {
          const handle = handleOf(event);
          if (handle)
            startDrag(event, Number(handle.dataset.antgoSliderHandle), true, state.raw(), handle);
          else {
            const track =
              event.target instanceof Element
                ? event.target.closest<HTMLElement>("[data-antgo-slider-track]")
                : null;
            if (
              track?.dataset.antgoSliderOwner === root.id &&
              c.draggableTrack &&
              !state.disabledState()[1]
            )
              startDrag(event, -1, true, state.raw(), track);
          }
        }),
      { passive: true, signal: owner.signal },
    );
    root.addEventListener(
      "click",
      (event) =>
        report(() => {
          const mark =
            event.target instanceof Element
              ? event.target.closest<HTMLElement>("[data-antgo-slider-mark]")
              : null;
          if (mark?.dataset.antgoSliderOwner !== root.id) return;
          const value = c.marks[Number(mark.dataset.antgoSliderMark)]?.value;
          if (value === undefined) throw Error("slider: invalid mark index");
          const next = state.choose(value);
          if (next) {
            emit(next.events);
            emit([
              { kind: "after", value: next.value },
              { kind: "complete", value: next.value },
            ]);
          }
        }),
      { signal: owner.signal },
    );
    root.addEventListener(
      "mouseover",
      (event) => {
        const handle = handleOf(event);
        if (
          !handle ||
          (event.relatedTarget instanceof Node && handle.contains(event.relatedTarget))
        )
          return;
        report(() => {
          active = Number(handle.dataset.antgoSliderHandle);
          activeVisible = true;
          delay("hover", true, true);
        });
      },
      { signal: owner.signal },
    );
    root.addEventListener(
      "mouseout",
      (event) => {
        const handle = handleOf(event);
        if (
          !handle ||
          (event.relatedTarget instanceof Node && handle.contains(event.relatedTarget))
        )
          return;
        report(() => delay("hover", false));
      },
      { signal: owner.signal },
    );
    root.addEventListener(
      "focusin",
      (event) =>
        report(() => {
          const handle = handleOf(event);
          if (!handle) return;
          active = Number(handle.dataset.antgoSliderHandle);
          readSliderParent(root)?.active?.(active);
          activeVisible = true;
          delay("focused", true, true);
          if (!isRestoringFocus(handle) && c.onFocus)
            context.events.emit(root, "slider.focus", c.onFocus, domSnapshot(handle, event));
        }),
      { signal: owner.signal },
    );
    root.addEventListener(
      "focusout",
      (event) =>
        report(() => {
          const handle = handleOf(event);
          if (!handle) return;
          // React detaches a removed handle before its native removal blur fires.
          if (painting && Number(handle.dataset.antgoSliderHandle) >= state.values().length) return;
          delay("focused", false);
          fieldChange(root, "blur");
          if (!isRestoringFocus(handle) && c.onBlur)
            context.events.emit(root, "slider.blur", c.onBlur, domSnapshot(handle, event));
        }),
      { signal: owner.signal },
    );
    root.addEventListener(
      "keydown",
      (event) =>
        report(() => {
          const handle = handleOf(event);
          if (!handle) return;
          const index = Number(handle.dataset.antgoSliderHandle);
          if (event.key === "Delete" || event.key === "Backspace")
            readSliderParent(root)?.keyDelete?.(index);
          if (!c.keyboard) return;
          const result = state.key(index, event.which || event.keyCode);
          if (!result) return;
          if (!result.deleted) event.preventDefault();
          emit(result.events);
          paint();
          if (result.deleted) {
            activeVisible = false;
            focusHandle(Math.max(0, index - 1));
          } else if (result.value !== undefined) {
            const values = state.raw();
            focusHandle(values[index] === result.value ? index : values.indexOf(result.value));
          }
        }),
      { signal: owner.signal },
    );
    root.addEventListener(
      "keyup",
      (event) =>
        report(() => {
          if (handleOf(event) && completionKey(event.which || event.keyCode)) emit(state.finish());
        }),
      { signal: owner.signal },
    );
    const queueDocumentUp = () => {
      // Releasing the mouse elsewhere cannot clear an already idle handle.
      if (!focused && !pendingDelay.get("focused")) return;
      const key = "document-up",
        previous = delayed.get(key);
      if (previous !== undefined) cancelAnimationFrame(previous);
      pendingDelay.set(key, false);
      delayed.set(
        key,
        requestAnimationFrame(() => {
          delayed.delete(key);
          pendingDelay.delete(key);
          report(() => delay("focused", false));
        }),
      );
    };
    document.addEventListener("mouseup", queueDocumentUp, { capture: true, signal: owner.signal });
    mountDOMEvents(root, c.events, context, owner.signal);
    owner.cleanup(
      registerFocusControl(root, {
        focus: () => focusHandle(0),
        blur: () => {
          if (
            root.contains(document.activeElement) &&
            document.activeElement instanceof HTMLElement
          )
            document.activeElement.blur();
        },
      }),
    );
    owner.cleanup(() => {
      stopDrag();
      for (const frame of delayed.values()) cancelAnimationFrame(frame);
      delayed.clear();
      pendingDelay.clear();
      for (const tip of tips.values()) tip.parent.dispose();
      tips.clear();
    });
    owner.cleanup(
      observeSliderParent(root, () => {
        if (!ready || owner.signal.aborted) return;
        if (busy) {
          paint();
          return;
        }
        // The transaction itself paints after applying the parent state.
        transaction(() => {});
      }),
    );
    owner.cleanup(
      context.models.subscribe(
        (changes) => {
          // The transaction painted its normalized value before publication.
          // A follow-up write by another listener must still be reflected.
          if (
            c.binding &&
            changes.size === 1 &&
            changes.get(c.binding.model) === "internal" &&
            publishingVersion === context.models.version(c.binding.model)
          )
            return;
          refresh();
        },
        [c.binding, c.disabledWhen, ...(c.handleDisabledWhen ?? [])],
      ),
    );
    context.themes.observe(root, refresh, { signal: owner.signal, tokens: [] });
    return {
      beforeMount() {
        if (!ready) {
          theme();
          paint();
        }
      },
      afterMount() {
        if (!ready) {
          ready = true;
          registerExisting();
          for (const tip of tips.values()) updateTip(tip);
        } else registerExisting();
      },
      update: refresh,
      snapshot,
      restore: load,
      native: { snapshot, restore: load },
      autoFocus: c.autoFocus ? handles()[0] : undefined,
    };
  });
