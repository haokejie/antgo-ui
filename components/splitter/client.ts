import {
  type JSONValue,
  parseSplitterConfig,
  type ValueBinding,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  type InstanceSnapshot,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { latestFrame } from "../../internal/browser/shared/frame";
import { equalJSON } from "../../internal/browser/shared/json";
import {
  captureLayoutTransitions,
  type LayoutTransition,
  restoreLayoutTransitions,
} from "../../internal/browser/shared/layout-transitions";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { isRecord } from "../../internal/browser/shared/schema";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import { logicalValue, storedValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { createTargetResize } from "../../internal/browser/shared/target-resize";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/splitterstyles/rules.json";
import {
  ariaValue,
  bars,
  collapse,
  constrained,
  type Dimension,
  decodePanels,
  dimension,
  type Moving,
  resize,
  resolveSizes,
} from "./logic";

const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
type Gesture = { index: number; x: number; y: number } | null;
function read(root: HTMLElement, context: ComponentContext) {
  const config = parseSplitterConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    prefix = componentPrefix(root),
    owned = (node: HTMLElement) => node.dataset.antgoSplitterOwner === root.id,
    panels = [
      ...root.querySelectorAll<HTMLElement>(":scope>div[data-antgo-splitter-panel]"),
    ].filter(owned),
    splitBars = [
      ...root.querySelectorAll<HTMLElement>(":scope>div[data-antgo-splitter-bar]"),
    ].filter(owned),
    draggers = splitBars.map((bar, index) => {
      const dragger = bar.querySelector<HTMLElement>(":scope>[data-antgo-splitter-dragger]");
      if (
        !dragger ||
        !owned(dragger) ||
        dragger.dataset.antgoSplitterDragger !== String(index) ||
        dragger.getAttribute("role") !== "separator" ||
        dragger.hasAttribute("tabindex")
      )
        throw Error("splitter: invalid dragger");
      return dragger;
    });
  if (
    !(root instanceof HTMLDivElement) ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoSemanticState !== "static" ||
    root.dataset.antgoSplitterBaseclass === undefined ||
    config.semantics.length !== 1 ||
    config.semantics[0]?.key !== "static" ||
    panels.length !== config.panels.length ||
    splitBars.length !== Math.max(0, panels.length - 1) ||
    panels.some(
      (panel, index) =>
        panel.dataset.antgoSplitterPanel !== String(index) ||
        panel.dataset.antgoSplitterBaseclass === undefined,
    ) ||
    splitBars.some((bar, index) => bar.dataset.antgoSplitterBar !== String(index))
  )
    throw Error("splitter: invalid root or panel ownership");
  decodePanels(config.panels);
  for (const panel of config.panels)
    if (panel.resizableBinding) flag(context, panel.resizableBinding);
  if (config.resetBinding) flag(context, config.resetBinding);
  if (
    config.binding &&
    (!config.valueCodec ||
      !equalJSON(context.models.source(config.binding).codec, config.valueCodec))
  )
    throw Error("splitter: inconsistent sizes codec");
  validateDOMEvents(config.events);
  validatePreparedContent(root);
  return { config, prefix, panels, splitBars, draggers };
}
export const validate = (root: HTMLElement, context: ComponentContext) => {
  read(root, context);
};
function flag(context: ComponentContext, binding: ValueBinding) {
  const { codec, value } = context.models.source(binding);
  if (codec.kind !== "boolean" || codec.nullable || typeof value !== "boolean")
    throw Error("splitter: expected boolean binding");
  return value;
}
const projected = new WeakMap<HTMLElement, LayoutTransition[][]>();
export function project(
  root: HTMLElement,
  _previous: JSONValue | undefined,
  _context: ComponentContext,
  preserve: boolean,
  previousRoot?: HTMLElement,
) {
  projected.delete(root);
  if (!preserve || !previousRoot || root.isConnected || previousRoot === root) return;
  const next = parseSplitterConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (!next.collapseMotion) return;
  const prior = parseSplitterConfig(JSON.parse(previousRoot.dataset.antgoProps ?? ""));
  if (prior.orientation !== next.orientation || prior.panels.length !== next.panels.length) return;
  const effects = [
    ...previousRoot.querySelectorAll<HTMLElement>(":scope > [data-antgo-splitter-panel]"),
  ].map((node) => captureLayoutTransitions(node, ["flex-basis"]));
  if (effects.some((entries) => entries.length)) projected.set(root, effects);
}
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { config: c, prefix, panels, splitBars, draggers } = read(root, context),
      baseItems = decodePanels(c.panels),
      reverse = c.orientation === "horizontal" && c.rtl,
      parts = [
        "root",
        "panel",
        "dragger.default",
        "dragger.active",
        ...panels.map((_, i) => `panel-${i}`),
        ...(c.lazy ? splitBars.map((_, i) => `preview-${i}`) : []),
      ];
    const panelHTML = panels.map((panel, index) => {
        const source = [
          ...root.querySelectorAll<HTMLTemplateElement>(
            ":scope>template[data-antgo-splitter-panel-source]",
          ),
        ].find(
          (node) =>
            node.dataset.antgoSplitterOwner === root.id &&
            node.dataset.antgoSplitterPanelSource === String(index),
        );
        if (source) {
          if (panel.hasChildNodes()) throw Error("splitter: duplicate initial panel body");
          validatePreparedContent(source.content);
          return source.innerHTML;
        }
        return panel.innerHTML;
      }),
      mounted = panels.map((panel) => panel.hasChildNodes()),
      iconHTML = splitBars.map((_, index) => {
        const out: { start?: string; end?: string } = {};
        for (const direction of ["start", "end"] as const) {
          const source = [
            ...root.querySelectorAll<HTMLTemplateElement>(
              ":scope>template[data-antgo-splitter-icon-source]",
            ),
          ].find(
            (node) =>
              node.dataset.antgoSplitterOwner === root.id &&
              node.dataset.antgoSplitterIndex === String(index) &&
              node.dataset.antgoSplitterIconSource === direction,
          );
          if (source) {
            validatePreparedContent(source.content);
            out[direction] = source.innerHTML;
          }
        }
        return out;
      });
    let inner: Dimension[] = baseItems.map((item) => item.defaultSize),
      container: number | undefined,
      moving: Moving = null,
      cache: number[] = [],
      foldCache: (number | undefined)[] = [],
      gesture: Gesture = null,
      offsets = splitBars.map(() => 0),
      lastClicks = splitBars.map(() => 0),
      ready = false,
      busy = false,
      gestures: AbortController | undefined,
      hash = c.hashClass;
    const dynamicPanels = c.panels.some((item) => item.resizableBinding);
    let reset = c.resetBinding && flag(context, c.resetBinding);
    const state = () => {
      let items = baseItems;
      if (c.binding) {
        const source = context.models.source(c.binding),
          value = logicalValue(source.codec, source.value);
        if (
          !Array.isArray(value) ||
          value.length !== panels.length ||
          value.some((size) => !finite(size) || Math.abs(size) > Number.MAX_SAFE_INTEGER)
        )
          throw Error("splitter: sizes binding requires one finite number per panel");
        items = baseItems.map((item, index) => ({ ...item, size: value[index] as number }));
      }
      if (dynamicPanels)
        items = items.map((item, index) => {
          const binding = c.panels[index]?.resizableBinding;
          return binding ? { ...item, resizable: flag(context, binding) } : item;
        });
      const sizes = resolveSizes(items, inner, container);
      return { items, sizes, bars: bars(items, sizes, reverse) };
    };
    const numericSizes = (values: number[]) => {
      if (values.some((value) => !finite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER))
        throw Error("splitter: resize produced non-finite sizes");
      return values;
    };
    const updateSizes = (next: number[]) => {
      inner = [...numericSizes(next)];
      if (c.binding) {
        const source = context.models.source(c.binding);
        context.models.write(c.binding, storedValue(source.codec, next));
      }
    };
    const emit = (name: string, binding: typeof c.onResize, data: JSONValue) => {
      if (binding) context.events.emit(root, `splitter.${name}`, binding, data);
    };
    const prepare = (html: string, within: HTMLElement) => {
      const source = document.createElement("template");
      source.innerHTML = html;
      for (const id of validatePreparedContent(source.content).keys()) {
        const existing = document.getElementById(id);
        if (existing && !within.contains(existing))
          throw Error(`splitter: prepared ID conflicts: ${id}`);
      }
      return source.content;
    };
    const collapsed = (value: Dimension) =>
      value === 0 || (typeof value === "string" && Number.parseFloat(value) === 0);
    const plan = () => {
      const resolved = state(),
        styles = c.semantics.map((state) => ({
          ...state,
          styles: state.styles.map((style) => {
            const match = /^panel-(\d+)$/.exec(style.part),
              preview = /^preview-(\d+)$/.exec(style.part);
            if (!match && !preview) return style;
            const properties = { ...style.properties },
              order = [...(style.order ?? Object.keys(style.properties).sort())];
            const set = (name: string, value: string) => {
              if (!Object.hasOwn(properties, name)) order.push(name);
              properties[name] = value;
            };
            if (match) {
              const size = resolved.sizes.sizes[Number(match[1])];
              if (typeof size === "number" && !Number.isFinite(size))
                throw Error("splitter: invalid panel size");
              let basis: string;
              if (size === undefined) basis = "auto";
              else if (size === null) basis = "";
              else if (typeof size === "number") basis = `${size}px`;
              else basis = size;
              set("flex-basis", basis);
              set("flex-grow", size === undefined ? "1" : "0");
            } else if (preview)
              set(
                `--${c.rootPrefix}-splitter-bar-preview-offset`,
                `${offsets[Number(preview[1])] ?? 0}px`,
              );
            return { ...style, properties, order };
          }),
        }));
      return prepareSemanticStyle(root.id, styles, parts, { ownedParts: true, ownerWeight: 8 });
    };
    const style = plan().own(root);
    owner.cleanup(style.dispose);
    owner.cleanup(context.themes.registerComponentVariables(root, "Splitter", prefix));
    const fold = (index: number, direction: "start" | "end") => {
      const current = state(),
        next = collapse(
          current.items,
          current.sizes.px,
          index,
          direction,
          reverse,
          foldCache,
          container || 0,
        );
      foldCache = next.cache;
      updateSizes(next.sizes);
      paint();
      emit("resize", c.onResize, next.sizes);
      emit("resizeEnd", c.onResizeEnd, next.sizes);
      if (c.onCollapse)
        context.events.emit(root, "splitter.collapse", c.onCollapse, {
          collapsed: next.sizes.map((size) => Math.abs(size) < Number.EPSILON),
          sizes: next.sizes,
        });
    };
    const foldButton = (
      index: number,
      direction: "start" | "end",
      enabled: boolean,
      mode: string,
    ) => {
      const bar = splitBars[index];
      if (!bar) throw Error("splitter: missing bar");
      let node = bar.querySelector<HTMLElement>(
        `:scope>[data-antgo-splitter-collapse="${direction}"]`,
      );
      if (!enabled) {
        if (node) {
          context.destroyOwned(node);
          node.remove();
        }
        return;
      }
      const custom = direction === "start" ? c.customStartIcon : c.customEndIcon;
      if (!node) {
        const source = iconHTML[index]?.[direction];
        if (source === undefined) throw Error("splitter: missing collapse icon source");
        node = document.createElement("div");
        node.dataset.antgoSplitterCollapse = direction;
        node.dataset.antgoSplitterIndex = String(index);
        node.dataset.antgoSplitterOwner = root.id;
        node.setAttribute("role", "button");
        node.tabIndex = 0;
        const locale = context.themes.graph.require(root.dataset.antgoTheme ?? "").settings.locale
          .data.Splitter;
        const label =
          isRecord(locale) && locale[direction === "start" ? "toggleStartPanel" : "toggleEndPanel"];
        if (typeof label !== "string") throw Error("splitter: missing panel toggle label");
        const icon = document.createElement("span");
        icon.className = `${prefix}-bar-collapse-icon ${prefix}-bar-collapse-${direction}`;
        icon.append(prepare(source, node));
        node.setAttribute(
          "aria-label",
          (custom && icon.firstElementChild?.getAttribute("aria-label")) || label,
        );
        node.append(icon);
        const current = node;
        const after =
          direction === "start"
            ? bar.querySelector(":scope>[data-antgo-splitter-collapse='end']")
            : null;
        bar.insertBefore(current, after);
        context.mountOwned(current);
      }
      const visibility =
        mode === "true" ? "always-visible" : mode === "false" ? "always-hidden" : "hover-only";
      node.className = [
        `${prefix}-bar-collapse-bar`,
        `${prefix}-bar-collapse-bar-${direction}`,
        custom ? `${prefix}-bar-collapse-bar-customize` : "",
        `${prefix}-bar-collapse-bar-${visibility}`,
      ]
        .filter(Boolean)
        .join(" ");
    };
    function theme() {
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? ""),
        next = styleHashClass(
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
          "splitter",
          rules.component,
          prefix,
          hash,
          scope.namespace.prefix,
          context,
          c.rootPrefix,
        );
    }
    function paint() {
      const nextReset = c.resetBinding && flag(context, c.resetBinding);
      if (reset !== nextReset) {
        reset = nextReset;
        stopGesture();
        inner = baseItems.map((item) => item.defaultSize);
        cache = [];
        foldCache = [];
        moving = null;
        gesture = null;
        offsets.fill(0);
        lastClicks.fill(0);
      }
      theme();
      style.write(plan());
      const current = state();
      for (const [index, panel] of panels.entries()) {
        const hidden = collapsed(current.sizes.sizes[index]);
        panel.className = [
          panel.dataset.antgoSplitterBaseclass,
          hidden ? `${prefix}-panel-hidden` : "",
          c.collapseMotion && moving === null ? `${prefix}-panel-transition` : "",
        ]
          .filter(Boolean)
          .join(" ");
        if (c.panels[index]?.destroyOnHidden && hidden) {
          if (mounted[index]) {
            if (panel.hasChildNodes()) context.destroyOwned(panel);
            panel.replaceChildren();
            mounted[index] = false;
          }
        } else if (!mounted[index]) {
          panel.append(prepare(panelHTML[index] as string, panel));
          mounted[index] = true;
          if (panel.hasChildNodes()) context.mountOwned(panel);
        }
      }
      for (const [index, dragger] of draggers.entries()) {
        const info = current.bars[index];
        if (!info) throw Error("splitter: missing separator plan");
        dragger.className = [
          `${prefix}-bar-dragger`,
          !info.resizable ? `${prefix}-bar-dragger-disabled` : "",
          moving?.index === index ? `${prefix}-bar-dragger-active` : "",
          c.customDraggerIcon ? `${prefix}-bar-dragger-customize` : "",
          c.semantics[0]?.classNames["dragger.default"],
          moving?.index === index ? c.semantics[0]?.classNames["dragger.active"] : "",
        ]
          .filter(Boolean)
          .join(" ");
        dragger.setAttribute("aria-disabled", String(!info.resizable));
        for (const [name, value] of [
          ["now", info.now],
          ["min", info.min],
          ["max", info.max],
        ] as const)
          dragger.setAttribute(`aria-value${name}`, String(ariaValue(value)));
        const preview = splitBars[index]?.querySelector<HTMLElement>(
          ":scope>[data-antgo-splitter-preview]",
        );
        if (preview)
          preview.className = `${prefix}-bar-preview${offsets[index] ? ` ${prefix}-bar-preview-active` : ""}`;
        foldButton(index, "start", info.startCollapsible, info.showStart);
        foldButton(index, "end", info.endCollapsible, info.showEnd);
      }
      let mask = root.querySelector<HTMLElement>(":scope>[data-antgo-splitter-mask]");
      if (moving !== null && !mask) {
        mask = document.createElement("div");
        mask.dataset.antgoSplitterMask = "true";
        mask.dataset.antgoSplitterOwner = root.id;
        mask.setAttribute("aria-hidden", "true");
        root.append(mask);
      }
      if (moving === null) mask?.remove();
      else if (mask) mask.className = `${prefix}-mask ${prefix}-mask-${c.orientation}`;
    }
    const snapshot = (): JSONValue => ({
      version: 1,
      inner: computedValue(inner),
      container: container ?? null,
      moving: moving ? { ...moving } : null,
      cache: computedValue(cache),
      foldCache: computedValue(foldCache),
      gesture: gesture ? { ...gesture } : null,
      offsets: [...offsets],
      lastClicks: [...lastClicks],
      resize: observer.snapshot(),
    });
    const load = (raw: JSONValue, replaced = false) => {
      if (
        !isRecord(raw) ||
        Object.keys(raw).sort().join() !==
          "cache,container,foldCache,gesture,inner,lastClicks,moving,offsets,resize,version" ||
        raw.version !== 1 ||
        !(raw.container === null || (finite(raw.container) && raw.container > 0)) ||
        !Array.isArray(raw.offsets) ||
        Array.from(raw.offsets).some((n) => !finite(n)) ||
        !Array.isArray(raw.lastClicks) ||
        Array.from(raw.lastClicks).some((n) => !finite(n))
      )
        throw Error("splitter: invalid snapshot");
      const previousOffsets = raw.offsets,
        previousClicks = raw.lastClicks;
      const nextInner = readComputed(raw.inner),
        nextCache = readComputed(raw.cache),
        nextFold = readComputed(raw.foldCache);
      if (
        !Array.isArray(nextInner) ||
        !Array.isArray(nextCache) ||
        !Array.isArray(nextFold) ||
        nextCache.some((n) => typeof n !== "number") ||
        nextFold.some((n) => n !== undefined && typeof n !== "number")
      )
        throw Error("splitter: invalid size snapshot");
      nextInner.forEach(dimension);
      let nextMoving: Moving = null,
        nextGesture: Gesture = null;
      if (raw.moving !== null) {
        if (
          !isRecord(raw.moving) ||
          !Number.isSafeInteger(raw.moving.index) ||
          (raw.moving.index as number) < 0 ||
          typeof raw.moving.confirmed !== "boolean"
        )
          throw Error("splitter: invalid moving separator");
        nextMoving = { index: raw.moving.index as number, confirmed: raw.moving.confirmed };
      }
      if (raw.gesture !== null) {
        if (
          !isRecord(raw.gesture) ||
          !Number.isSafeInteger(raw.gesture.index) ||
          (raw.gesture.index as number) < 0 ||
          !finite(raw.gesture.x) ||
          !finite(raw.gesture.y)
        )
          throw Error("splitter: invalid gesture");
        nextGesture = { index: raw.gesture.index as number, x: raw.gesture.x, y: raw.gesture.y };
      }
      reset = c.resetBinding && flag(context, c.resetBinding);
      inner = nextInner;
      container = raw.container === null ? undefined : raw.container;
      cache = nextCache.map((size) => {
        if (!finite(size)) throw Error("splitter: invalid cached size");
        return size;
      });
      foldCache = nextFold.map((size) => {
        if (size !== undefined && !finite(size)) throw Error("splitter: invalid folded size");
        return size;
      });
      moving = nextMoving;
      offsets = splitBars.map((_, i) => {
        const offset = previousOffsets[i];
        if (offset === undefined) return 0;
        if (!finite(offset)) throw Error("splitter: invalid preview offset");
        return offset;
      });
      lastClicks = splitBars.map((_, i) => {
        const time = previousClicks[i];
        if (time === undefined) return 0;
        if (!finite(time)) throw Error("splitter: invalid click timestamp");
        return time;
      });
      observer.restore(raw.resize);
      stopGesture();
      gesture = nextGesture;
      paint();
      if (replaced) {
        const captured = projected.get(root);
        projected.delete(root);
        if (captured)
          for (const [index, panel] of panels.entries()) {
            const effects = captured[index];
            if (effects)
              restoreLayoutTransitions(root, panel, "data-antgo-splitter-panel", effects);
          }
      }
      bindGesture();
    };
    function transact(action: () => void) {
      if (busy || owner.signal.aborted) return;
      const saved = snapshot(),
        dom = checkpointDOM(root),
        focus = captureFocus(),
        native =
          fixedContents && !root.dataset.antgoForm
            ? context.checkpointNative(
                [c.binding?.model, c.resetBinding?.model].filter((name): name is string => !!name),
              )
            : context.checkpointNative(),
        models = context.models.snapshot(),
        order = context.themes.styleOrder(),
        regions = context.checkpointRegions(root),
        owned = new Map<string, InstanceSnapshot>();
      for (const child of root.children)
        for (const [id, value] of context.captureTree(child)) owned.set(id, value);
      const batch = context.models.batch(),
        publication = context.events.publication();
      busy = true;
      try {
        action();
        batch.commit();
      } catch (error) {
        const errors = [error],
          attempt = (action: () => void) => {
            try {
              action();
            } catch (cause) {
              errors.push(cause);
            }
          };
        stopGesture();
        for (const child of [...root.children]) attempt(() => context.destroyOwned(child));
        attempt(() => context.models.restore(models));
        attempt(regions);
        attempt(dom);
        panels.forEach((panel, index) => {
          mounted[index] = panel.hasChildNodes();
        });
        attempt(() => load(saved));
        for (const child of root.children) attempt(() => context.mountOwned(child));
        attempt(() => context.restoreTree(root, owned));
        attempt(() => batch.rollback());
        attempt(() => context.models.refresh());
        attempt(() => publication.rollback());
        attempt(() => context.themes.restoreStyleOrder(order));
        attempt(() => restoreFocus(focus));
        attempt(native);
        if (errors.length > 1) throw new AggregateError(errors, "splitter: update rollback failed");
        throw error;
      } finally {
        busy = false;
      }
      publication.commit();
    }
    function run(action: () => void) {
      try {
        transact(action);
      } catch (error) {
        context.report(error);
      }
    }
    function stopGesture() {
      gestures?.abort();
      gestures = undefined;
    }
    function move(x: number, y: number) {
      if (!gesture) return;
      const dx = x - gesture.x,
        dy = y - gesture.y,
        current = state(),
        offset = c.orientation === "vertical" ? dy : dx;
      if (c.lazy) {
        const info = current.bars[gesture.index];
        if (!info) throw Error("splitter: missing lazy bounds");
        offsets[gesture.index] = constrained(offset, container || 0, info.now, info.min, info.max);
        paint();
        return;
      }
      const next = resize(
        current.items,
        current.bars,
        cache,
        moving,
        gesture.index,
        reverse ? -offset : offset,
        container || 0,
      );
      moving = next.moving;
      updateSizes(next.sizes);
      paint();
      emit("resize", c.onResize, next.sizes);
    }
    function end() {
      if (!gesture) return;
      if (c.lazy) {
        const current = state(),
          offset = offsets[gesture.index] ?? 0,
          next = resize(
            current.items,
            current.bars,
            cache,
            moving,
            gesture.index,
            reverse ? -offset : offset,
            container || 0,
          );
        moving = next.moving;
        updateSizes(next.sizes);
        offsets[gesture.index] = 0;
        emit("resizeEnd", c.onResizeEnd, next.sizes);
      } else emit("resizeEnd", c.onResizeEnd, numericSizes(state().sizes.px));
      moving = null;
      gesture = null;
      stopGesture();
      paint();
    }
    const fixedContents = baseItems.every(
      (item) => !item.destroyOnHidden && !item.collapseStart && !item.collapseEnd,
    );
    function dragTo(x: number, y: number) {
      if (!gesture || busy || owner.signal.aborted) return;
      if (!fixedContents || c.binding || c.resetBinding) {
        run(() => move(x, y));
        return;
      }
      // Neither panel ownership nor a shared model can change. Resize only
      // updates local geometry and emits its callback after a successful paint.
      const saved = snapshot();
      try {
        move(x, y);
      } catch (error) {
        try {
          load(saved);
        } catch (rollback) {
          context.report(new AggregateError([error, rollback], "splitter: drag rollback failed"));
          return;
        }
        context.report(error);
      }
    }
    function bindGesture() {
      if (!gesture || !draggers[gesture.index] || owner.signal.aborted) return;
      const events = new AbortController();
      gestures = events;
      const pending = latestFrame(
        (point: { pageX: number; pageY: number }) => dragTo(point.pageX, point.pageY),
        events.signal,
      );
      const finish = () => {
        pending.flush();
        if (!events.signal.aborted) run(end);
      };
      window.addEventListener("mousemove", pending.schedule, {
        signal: events.signal,
      });
      window.addEventListener("mouseup", finish, { signal: events.signal });
      window.addEventListener(
        "touchmove",
        (event) => {
          if (event.touches.length === 1) {
            const touch = event.touches[0];
            if (touch) pending.schedule(touch);
          }
        },
        { signal: events.signal },
      );
      window.addEventListener("touchend", finish, { signal: events.signal });
      window.addEventListener("touchcancel", finish, { signal: events.signal });
    }
    function start(index: number, x: number, y: number) {
      const current = state();
      if (!current.bars[index]?.resizable) return;
      stopGesture();
      gesture = { index, x, y };
      cache = [...current.sizes.px];
      moving = { index, confirmed: false };
      paint();
      bindGesture();
      emit("resizeStart", c.onResizeStart, numericSizes(current.sizes.px));
    }
    for (const [index, dragger] of draggers.entries()) {
      dragger.addEventListener(
        "mousedown",
        (event) => {
          event.stopPropagation();
          const now = Date.now(),
            gap = now - (lastClicks[index] ?? 0);
          if (gap > 0 && gap < 300) return;
          run(() => {
            lastClicks[index] = now;
            start(index, event.pageX, event.pageY);
          });
        },
        { signal: owner.signal },
      );
      dragger.addEventListener(
        "touchstart",
        (event) => {
          if (event.touches.length === 1) {
            const touch = event.touches[0];
            if (touch) run(() => start(index, touch.pageX, touch.pageY));
          }
        },
        { signal: owner.signal },
      );
      dragger.addEventListener(
        "dblclick",
        () =>
          run(() => {
            if (c.onDraggerDoubleClick)
              context.events.emit(
                root,
                "splitter.draggerDoubleClick",
                c.onDraggerDoubleClick,
                index,
              );
          }),
        { signal: owner.signal },
      );
    }
    const folding = (event: Event) => {
      if (!(event.target instanceof Element)) return;
      const target = event.target.closest<HTMLElement>("[data-antgo-splitter-collapse]");
      if (!target || target.dataset.antgoSplitterOwner !== root.id) return;
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
      }
      const index = Number(target.dataset.antgoSplitterIndex),
        direction = target.dataset.antgoSplitterCollapse;
      if (
        !Number.isSafeInteger(index) ||
        index < 0 ||
        index >= splitBars.length ||
        (direction !== "start" && direction !== "end")
      )
        throw Error("splitter: invalid collapse action");
      run(() => fold(index, direction));
    };
    root.addEventListener("click", folding, { signal: owner.signal });
    root.addEventListener("keydown", folding, { signal: owner.signal });
    const observer = createTargetResize(root, owner.signal, () =>
      run(() => {
        const rect = root.getBoundingClientRect(),
          measured = c.orientation === "vertical" ? rect.height : rect.width,
          offset = c.orientation === "vertical" ? root.offsetHeight : root.offsetWidth,
          next = offset === Math.round(measured) ? measured : offset;
        if (next !== 0) {
          container = next;
          paint();
        }
      }),
    );
    owner.cleanup(observer.dispose);
    owner.cleanup(stopGesture);
    if (c.binding || dynamicPanels || c.resetBinding)
      owner.cleanup(
        context.models.subscribe(() => {
          if (!ready) return;
          if (busy) {
            if (c.resetBinding && reset !== flag(context, c.resetBinding)) paint();
          } else transact(paint);
        }, [c.binding, c.resetBinding, ...c.panels.map((panel) => panel.resizableBinding)]),
      );
    context.themes.observe(
      root,
      () => {
        if (ready) run(paint);
      },
      { signal: owner.signal, tokens: [] },
    );
    mountDOMEvents(root, c.events, context, owner.signal);
    context.events.devWarning(root, c.warnings);
    return {
      update: () => {
        if (ready) run(paint);
      },
      snapshot,
      restore: load,
      afterMount: () => {
        if (ready) return;
        ready = true;
        paint();
        observer.sync(true);
      },
    };
  });
