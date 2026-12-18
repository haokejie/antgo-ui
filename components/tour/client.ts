import { ownEscape } from "../../internal/browser/floating/escape";
import { measureAlign } from "../../internal/browser/floating/measure";
import { nativePlacements } from "../../internal/browser/floating/placements";
import type {
  Binding,
  JSONValue,
  TourStep,
  ValueBinding,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { readNumberBinding } from "../../internal/browser/shared/binding";
import { registerButtonParent } from "../../internal/browser/shared/button-parent";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { linkPortal } from "../../internal/browser/shared/logical-tree";
import { findDOMID, findPopupHost } from "../../internal/browser/shared/roots";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownScrollLock } from "../../internal/browser/shared/scroll-lock";
import { ownMutableStyle, quote } from "../../internal/browser/shared/semantic-styles";
import { logicalValue, storedValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { registerZIndex, resolveZIndex } from "../../internal/browser/shared/z-index";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import sharedLinks from "../../internal/schema/sharedlinkstyles/rules.json";
import rules from "../../internal/schema/tourstyles/rules.json";
import { read, sharedParts } from "./descriptor";
import { gapConfig, sourceProps, stylePlan } from "./logic";
import {
  eventPlan,
  gap,
  getPlacement,
  inViewport,
  keyboard,
  maskCovers,
  type Position,
  position,
  type ReopenState,
  reopen,
  resolve,
  shouldScroll,
  type Event as TourEvent,
} from "./native_gen.mjs";

type Group = {
  mask: HTMLDivElement;
  drawMask: (s: TourStep, pos: Position | null) => void;
  placeholder: HTMLDivElement;
  popup: HTMLDivElement;
  parts: Map<string, HTMLElement>;
  wrappers: HTMLDivElement[];
  host: HTMLElement;
  unlinks: (() => void)[];
  stops: (() => void)[];
  step: number;
  disposed: boolean;
};
const initialCSS = "/* Tour geometry */";
function readGap(c: ReturnType<typeof read>["c"], context: ComponentContext) {
  const v = c.gap;
  if (v.radiusBinding) v.radius = readNumberBinding(context.models, v.radiusBinding);
  if (v.offsetXBinding) v.offsetX = readNumberBinding(context.models, v.offsetXBinding);
  if (v.offsetYBinding) v.offsetY = readNumberBinding(context.models, v.offsetYBinding);
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  readGap(read(root).c, context);
};
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { c, prefix, sources, shared } = read(root),
      sheet = stylePlan(root.id, c).own(root),
      geometry = ownMutableStyle(root, "tour", initialCSS),
      locker = ownScrollLock(root, false);
    owner.cleanup(sheet.dispose);
    owner.cleanup(geometry.dispose);
    owner.cleanup(locker.dispose);
    let innerCurrent = c.current,
      innerOpen = c.open,
      group: Group | undefined,
      busy = false,
      restoring = false,
      disposed = false,
      frame: number | undefined,
      releaseEscape: (() => void) | undefined,
      geometryCSS = initialCSS;
    let reopening: ReopenState = { wasOpen: merged().mergedOpen, hasOpened: merged().mergedOpen };
    const retired = new Set<Group>();
    const selector = (role: string) => `[data-antgo-tour-${role}="${quote(root.id)}"]`.repeat(4),
      popupSelector = selector("popup"),
      maskSelector = selector("mask"),
      placeholderSelector = selector("placeholder");
    const measurementCSS = `${popupSelector}[data-antgo-floating-measure="start"]{left:0!important;top:0!important;right:auto!important;bottom:auto!important;overflow:hidden!important}${popupSelector}[data-antgo-floating-measure="mirror"]{left:auto!important;top:auto!important;right:0!important;bottom:0!important;overflow:hidden!important}`;
    const document = root.ownerDocument;
    const win: Window = (() => {
      const actual = document.defaultView;
      if (!actual) throw Error("tour: missing window");
      return actual;
    })();
    function bound(binding: ValueBinding) {
      const source = context.models.source(binding);
      return logicalValue(source.codec, source.value);
    }
    function current() {
      const value = c.currentBinding
        ? bound(c.currentBinding)
        : c.currentControlled
          ? c.current
          : innerCurrent;
      if (typeof value !== "number" || !Number.isSafeInteger(value))
        throw Error("tour: invalid current source");
      return value;
    }
    function opened() {
      const value = c.openBinding ? bound(c.openBinding) : c.openControlled ? c.open : innerOpen;
      if (value !== undefined && typeof value !== "boolean")
        throw Error("tour: invalid open source");
      return value;
    }
    function step() {
      return c.steps[current()];
    }
    function merged() {
      return resolve(sourceProps(c, step()), current(), opened(), "none");
    }
    function setCurrent(next: number) {
      if (c.currentBinding) {
        const source = context.models.source(c.currentBinding);
        context.models.write(c.currentBinding, storedValue(source.codec, next));
      } else if (!c.currentControlled) innerCurrent = next;
    }
    function setOpen(next: boolean) {
      if (c.openBinding) {
        const source = context.models.source(c.openBinding);
        context.models.write(c.openBinding, storedValue(source.codec, next));
      } else if (!c.openControlled) innerOpen = next;
    }
    function emit(name: string, binding: Binding | undefined, payload: JSONValue) {
      if (binding) context.events.emit(root, `tour.${name}`, binding, payload);
    }
    function applyEvents(events: readonly TourEvent[]) {
      const s = step();
      for (const e of events) {
        if (e.type === "setCurrent") setCurrent(e.value);
        else if (e.type === "setOpen") setOpen(e.value);
        else if (e.type === "change") emit("change", c.onChange, { current: e.current });
        else if (e.type === "close") emit("close", c.onClose, { current: e.current });
        else if (e.type === "finish") emit("finish", c.onFinish, {});
        else if (e.type === "step") emit(e.name, s?.[e.name], {});
      }
    }
    function action(name: "prev" | "next" | "close" | "escape") {
      const s = step();
      if (!s) return;
      const result = eventPlan(name, {
        current: current(),
        total: c.steps.length,
        keyboard: c.keyboard,
        closable: s.closable ? {} : null,
        callbacks: { change: !!c.onChange, close: !!c.onClose, finish: !!c.onFinish },
        overrides: {
          ...(s.onPrev ? { onPrev: true } : {}),
          ...(s.onNext ? { onNext: true } : {}),
          ...(s.onClose ? { onClose: true } : {}),
          ...(s.onFinish ? { onFinish: true } : {}),
        },
      });
      applyEvents(result.events);
    }
    function host() {
      if (c.inline) {
        if (!root.parentElement) throw Error("tour: missing inline parent");
        return root.parentElement;
      }
      const explicit = c.container ? findPopupHost(c.container, root) : null,
        fallback = c.containerFallback ? findDOMID(c.containerFallback) : null,
        result = explicit ?? fallback ?? document.body;
      if (!(result instanceof HTMLElement)) throw Error("tour: container must be an HTMLElement");
      return result;
    }
    function theme(node: HTMLElement, contextOnly: boolean) {
      node.dataset.antgoTheme = root.dataset.antgoTheme ?? "";
      node.dataset.antgoCssVar = root.dataset.antgoCssVar ?? "";
      if (contextOnly) {
        node.dataset.antgoThemeContextOnly = "true";
        node.dataset.antgoReset = "false";
      }
      context.themes.apply(node);
    }
    function nodes(g: Group) {
      return [g.mask, g.placeholder, g.popup];
    }
    function connect(g: Group) {
      if (g.disposed) throw Error("tour: disposed portal");
      if (!g.unlinks.length) for (const node of nodes(g)) g.unlinks.push(linkPortal(node, root));
      for (let i = 0; i < 3; i++) {
        const node = nodes(g)[i];
        if (!node) continue;
        const wrapper = g.wrappers[i];
        if (wrapper) {
          if (!wrapper.isConnected) g.host.append(wrapper);
          if (node.parentElement !== wrapper) wrapper.append(node);
        } else if (node.parentElement !== g.host) g.host.append(node);
      }
    }
    function detach(g: Group, keepTarget = false) {
      if (!g.unlinks.length) return;
      for (const unlink of g.unlinks.splice(0)) unlink();
      const first = keepTarget ? 2 : 0;
      for (const node of nodes(g).slice(first)) node.remove();
      for (const wrapper of g.wrappers.slice(first)) wrapper.remove();
    }
    function destroy(g: Group) {
      if (g.disposed) return;
      g.disposed = true;
      retired.delete(g);
      if (group === g) group = undefined;
      detach(g);
      const errors: unknown[] = [];
      for (const stop of g.stops.reverse())
        try {
          stop();
        } catch (e) {
          errors.push(e);
        }
      try {
        context.destroyOwned(g.popup);
      } catch (e) {
        errors.push(e);
      }
      if (errors.length) throw new AggregateError(errors, "tour: portal cleanup failed");
    }
    function retire(g: Group, keepTarget = false) {
      detach(g, keepTarget);
      retired.add(g);
      context.events.afterCommit(() => {
        if (retired.has(g)) destroy(g);
      });
    }
    function ensure(s: TourStep, index: number) {
      if (group?.step === index) return group;
      const actualHost = host();
      // The target and SVG mask outlive the panel. Detaching either one on
      // a step change cancels the browser's transition between target rects.
      const previous = group?.host === actualHost ? group : undefined;
      const focus = previous?.parts.size ? captureFocus() : null;
      const transfers: [HTMLElement, HTMLElement][] = [];
      if (group) {
        const old = group;
        group = undefined;
        retire(old, previous !== undefined);
      }
      const backdrop = previous?.mask ?? document.createElement("div"),
        g: Group = {
          mask: backdrop,
          drawMask: previous?.drawMask ?? createMask(backdrop),
          placeholder: previous?.placeholder ?? document.createElement("div"),
          popup: document.createElement("div"),
          parts: new Map(),
          wrappers: previous?.wrappers.slice(0, 2) ?? [],
          host: actualHost,
          unlinks: [],
          stops: [],
          step: index,
          disposed: false,
        };
      group = g;
      try {
        for (const role of ["mask", "placeholder", "popup"] as const) {
          const node = g[role];
          node.dataset[`antgoTour${role[0]?.toUpperCase()}${role.slice(1)}`] = root.id;
          if (!c.inline && actualHost === document.body && (!previous || role === "popup"))
            g.wrappers.push(document.createElement("div"));
        }
        g.popup.dataset.antgoTourStyle = "true";
        g.popup.dataset.antgoNativeElement = "true";
        g.popup.id = `${root.id}-popup`;
        g.placeholder.dataset.antgoTourPlaceholder = root.id;
        g.mask.dataset.antgoTourMask = root.id;
        g.popup.dataset.antgoTourPopup = root.id;
        const source = sources.get(s.source);
        if (source === undefined) throw Error("tour: missing panel source");
        const t = document.createElement("template");
        t.innerHTML = source;
        g.popup.append(t.content);
        if (shared.size) {
          g.parts = sharedParts(g.popup, root.id);
          for (const [key, slot] of g.parts) {
            const old = previous?.parts.get(key);
            if (old) {
              slot.replaceChildren();
              transfers.push([old, slot]);
            } else if (!slot.childNodes.length) {
              const source = shared.get(key);
              if (source === undefined) throw Error("tour: missing shared source");
              slot.innerHTML = source;
            }
          }
        }
        classes(g, s, "");
        connect(g);
        theme(g.mask, true);
        theme(g.placeholder, true);
        theme(g.popup, false);
        g.stops.push(context.themes.registerComponentVariables(g.popup, "Tour", prefix));
        g.stops.push(registerZIndex(g.popup, () => layer().context));
        for (const button of g.popup.querySelectorAll<HTMLElement>(
          `[data-antgo-component="button"][data-antgo-tour-action-owner="${quote(root.id)}"]`,
        )) {
          const name = button.dataset.antgoTourAction;
          if (name !== "prev" && name !== "next") throw Error("tour: invalid action Button");
          g.stops.push(
            registerButtonParent(button, {
              owner: root,
              click: () => transaction(() => action(name)),
            }),
          );
        }
        g.popup
          .querySelector<HTMLButtonElement>(
            `button[data-antgo-tour-action="close"][data-antgo-tour-action-owner="${quote(root.id)}"]`,
          )
          ?.addEventListener("click", () => run(() => action("close")), { signal: owner.signal });
        // Mount new controls before moving any existing ones. A rejected
        // mount must leave the previous panel's child lifecycle untouched.
        context.mountOwned(g.popup);
        for (const [old, slot] of transfers) slot.replaceChildren(...old.childNodes);
        if (focus && g.popup.contains(focus.element)) restoreFocus(focus);
        return g;
      } catch (error) {
        try {
          for (const [old, slot] of transfers)
            if (slot.hasChildNodes()) old.replaceChildren(...slot.childNodes);
          destroy(g);
        } catch (cleanup) {
          throw new AggregateError([error, cleanup], "tour: mount and cleanup failed");
        }
        throw error;
      }
    }
    function rootClasses(s: TourStep) {
      return [
        c.rtl && `${prefix}-rtl`,
        c.hashClass,
        root.dataset.antgoCssVar,
        c.callerClass,
        s.maskSemantics.classNames.root,
      ]
        .filter(Boolean)
        .join(" ");
    }
    function classes(g: Group, s: TourStep, placement: string) {
      const shared = rootClasses(s);
      for (const node of nodes(g)) node.dataset.antgoTourStep = String(g.step);
      g.mask.className = [`${prefix}-mask`, shared, s.maskSemantics.classNames.mask]
        .filter(Boolean)
        .join(" ");
      g.placeholder.className = [shared, `${prefix}-target-placeholder`].filter(Boolean).join(" ");
      g.popup.className = [
        prefix,
        shared,
        s.callerClass,
        s.primary && `${prefix}-primary`,
        placement && `${prefix}-placement-${placement}`,
      ]
        .filter(Boolean)
        .join(" ");
    }
    function layer() {
      const token = context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token,
        base = token.zIndexPopupBase;
      if (typeof base !== "number") throw Error("tour: invalid zIndexPopupBase");
      return resolveZIndex(root, "Tour", base, c.zIndex);
    }
    function target(s: TourStep): HTMLElement | null {
      if (!s.target) return null;
      const actual = findDOMID(s.target);
      if (actual !== null && !(actual instanceof HTMLElement))
        throw Error("tour: target must be HTMLElement");
      return actual;
    }
    function targetPosition(g: Group, s: TourStep) {
      const actual = target(s);
      let pos: Position | null = null;
      if (actual) {
        const r = actual.getBoundingClientRect();
        const rawOpen = c.openBinding ? opened() : c.rawOpen;
        if (
          shouldScroll(
            c.inline,
            inViewport(r, {
              innerWidth: win.innerWidth,
              innerHeight: win.innerHeight,
              clientWidth: document.documentElement.clientWidth,
              clientHeight: document.documentElement.clientHeight,
            }),
            rawOpen,
          )
        ) {
          if (s.scroll.boolean !== undefined) actual.scrollIntoView(s.scroll.boolean);
          else actual.scrollIntoView(s.scroll as ScrollIntoViewOptions);
        }
        readGap(c, context);
        pos = gap(
          position(
            actual.getBoundingClientRect(),
            c.inline ? g.placeholder.parentElement?.getBoundingClientRect() : undefined,
            c.inline,
          ),
          gapConfig(c),
        );
      }
      return { actual, pos };
    }
    const svg = (name: string) => document.createElementNS("http://www.w3.org/2000/svg", name);
    function createMask(container: HTMLDivElement) {
      const image = svg("svg"),
        defs = svg("defs"),
        hole = svg("mask"),
        white = svg("rect"),
        fill = svg("rect"),
        id = `${root.id}-mask-hole`;
      hole.id = id;
      const safari = /^((?!chrome|android).)*safari/i.test(win.navigator.userAgent);
      for (const [name, value] of Object.entries({
        x: "0",
        y: "0",
        width: safari ? "100%" : "100vw",
        height: safari ? "100%" : "100vh",
        fill: "white",
      }))
        white.setAttribute(name, value);
      hole.append(white);
      defs.append(hole);
      image.append(defs, fill);
      const cut = svg("rect");
      cut.setAttribute("fill", "black");
      cut.setAttribute("class", `${prefix}-placeholder-animated`);
      const covers: SVGElement[] = [];
      for (const [name, value] of Object.entries({
        x: "0",
        y: "0",
        width: "100%",
        height: "100%",
        mask: `url(#${id})`,
      }))
        fill.setAttribute(name, value);
      return (s: TourStep, pos: Position | null) => {
        if (!s.mask) {
          image.remove();
          return;
        }
        fill.setAttribute("fill", s.maskColor);
        if (!pos) {
          cut.remove();
          for (const cover of covers) cover.remove();
        } else {
          for (const [name, value] of Object.entries({
            x: pos.left,
            y: pos.top,
            rx: pos.radius,
            width: pos.width,
            height: pos.height,
          }))
            cut.setAttribute(name, String(value));
          if (!cut.parentNode) hole.append(cut);
          for (const [index, cover] of maskCovers(pos).entries()) {
            const node = covers[index] ?? svg("rect");
            covers[index] = node;
            for (const [name, value] of Object.entries(cover))
              node.setAttribute(name === "pointerEvents" ? "pointer-events" : name, String(value));
            if (!node.parentNode) image.append(node);
          }
        }
        if (!image.parentNode) container.append(image);
      };
    }
    function align(g: Group, s: TourStep) {
      const { actual, pos } = targetPosition(g, s),
        z = layer().zIndex ?? 1001,
        positioning = c.inline ? "absolute" : "fixed",
        pointer = pos && !c.disabledInteraction ? "none" : "auto";
      let css = `${maskSelector}{position:${positioning};left:0;right:0;top:0;bottom:0;z-index:${z};pointer-events:${pointer}}${maskSelector}>svg{width:100%;height:100%}`;
      const box = pos
        ? `left:${pos.left}px;top:${pos.top}px;width:${pos.width}px;height:${pos.height}px;`
        : `left:50%;top:50%;width:1px;height:1px;`;
      css += `${placeholderSelector}{${box}position:${positioning};pointer-events:none}`;
      const placement = getPlacement(
          actual ? "element" : "none",
          undefined,
          s.placement || undefined,
        ),
        token = context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token;
      const number = (name: string) => {
        const n = token[name];
        if (typeof n !== "number" || !Number.isFinite(n)) throw Error(`tour: invalid ${name}`);
        return n;
      };
      const builtin = nativePlacements(
          number("sizePopupArrow"),
          number("borderRadius"),
          number("marginXXS"),
          actual !== null && s.pointAtCenter,
          true,
        ),
        base = builtin[placement] ?? {
          points: ["cc", "cc"] as [string, string],
          offset: [0, 0] as [number, number],
        };
      const showArrow = !!actual && s.arrow;
      let arrow = g.popup.querySelector<HTMLDivElement>(":scope > [data-antgo-tour-arrow]");
      if (showArrow && !arrow) {
        arrow = document.createElement("div");
        arrow.dataset.antgoTourArrow = "true";
        arrow.className = `${prefix}-arrow`;
        g.popup.prepend(arrow);
      } else if (!showArrow && arrow) {
        arrow.remove();
        arrow = null;
      }
      geometryCSS = `${css}${popupSelector}{left:-9999px;top:-9999px;right:auto;bottom:auto;z-index:${z}}`;
      geometry.write(geometryCSS + measurementCSS);
      const measured = measureAlign(g.popup, g.placeholder, base, {}, (extra) =>
        geometry.write(geometryCSS + measurementCSS + extra),
      );
      if (measured) {
        const points = measured.align.points ?? ["cc", "cc"],
          dynamic = base.dynamicInset;
        let left = `${measured.left}px`,
          top = `${measured.top}px`,
          right = "auto",
          bottom = "auto";
        if (dynamic && points[0]?.[1] === "r") {
          right = `${measured.right}px`;
          left = "auto";
        }
        if (dynamic && points[0]?.[0] === "b") {
          bottom = `${measured.bottom}px`;
          top = "auto";
        }
        css += `${popupSelector}{left:${left};top:${top};right:${right};bottom:${bottom};z-index:${z};--arrow-x:${measured.arrowX}px;--arrow-y:${measured.arrowY}px}`;
        const aligned =
          Object.keys(builtin).find(
            (k) => JSON.stringify(builtin[k]?.points) === JSON.stringify(points),
          ) ?? "";
        classes(g, s, aligned);
        if (arrow && base.autoArrow !== false) {
          const [p, t] = points,
            pt = p?.[0],
            pl = p?.[1],
            tt = t?.[0],
            tl = t?.[1];
          const at =
              pt === tt || !["t", "b"].includes(pt ?? "")
                ? `${measured.arrowY}px`
                : pt === "t"
                  ? "0"
                  : "auto",
            ab = pt !== tt && pt === "b" ? "0" : "auto",
            al =
              pl === tl || !["l", "r"].includes(pl ?? "")
                ? `${measured.arrowX}px`
                : pl === "l"
                  ? "0"
                  : "auto",
            ar = pl !== tl && pl === "r" ? "0" : "auto";
          css += `${popupSelector}>[data-antgo-tour-arrow]{top:${at};bottom:${ab};left:${al};right:${ar}}`;
        }
      }
      geometryCSS = css;
      geometry.write(css);
      g.drawMask(s, pos);
    }
    function paint() {
      if (disposed || owner.signal.aborted) return;
      const resolved = merged(),
        next = reopen(reopening, resolved.mergedOpen);
      reopening = next.state;
      if (next.resetCurrent !== undefined && !c.currentControlled && !c.currentBinding)
        innerCurrent = next.resetCurrent;
      const s = step(),
        visible = merged().mergedOpen && !!s;
      if (!visible) {
        if (group) {
          const old = group;
          group = undefined;
          retire(old);
        }
        locker.sync(false);
        releaseEscape?.();
        releaseEscape = undefined;
        return;
      }
      const g = ensure(s as TourStep, current());
      classes(g, s as TourStep, "");
      align(g, s as TourStep);
      locker.sync(!c.inline && g.host === document.body);
      if (!releaseEscape)
        releaseEscape = ownEscape(root, (event) => {
          const active = step();
          if (c.keyboard && active?.closable) {
            event.preventDefault();
            run(() => action("escape"));
          }
        });
    }
    function snapshot(): JSONValue {
      return {
        version: 1,
        innerCurrent,
        innerOpen: innerOpen ?? null,
        openSet: innerOpen !== undefined,
        currentControlled: c.currentControlled,
        openControlled: c.openControlled,
        reopening: { ...reopening },
      };
    }
    function restore(saved: JSONValue) {
      if (
        !isRecord(saved) ||
        saved.version !== 1 ||
        typeof saved.innerCurrent !== "number" ||
        !Number.isSafeInteger(saved.innerCurrent) ||
        typeof saved.openSet !== "boolean" ||
        !isRecord(saved.reopening) ||
        typeof saved.reopening.wasOpen !== "boolean" ||
        typeof saved.reopening.hasOpened !== "boolean"
      )
        throw Error("tour: invalid snapshot");
      if (!c.currentControlled && saved.currentControlled === false)
        innerCurrent = saved.innerCurrent;
      if (!c.openControlled && saved.openControlled === false) {
        if (saved.openSet && typeof saved.innerOpen !== "boolean")
          throw Error("tour: invalid snapshot open");
        innerOpen = saved.openSet ? (saved.innerOpen as boolean) : undefined;
      }
      reopening = { wasOpen: saved.reopening.wasOpen, hasOpened: saved.reopening.hasOpened };
      paint();
    }
    function checkpoint(withModels: boolean) {
      const saved = snapshot(),
        old = group,
        dom = old ? checkpointDOM(old.popup) : undefined,
        owned = old ? context.captureTree(old.popup) : undefined,
        focus = captureFocus(),
        models = withModels ? context.models.snapshot() : undefined,
        css = geometryCSS,
        lock = locker.checkpoint();
      return () => {
        restoring = true;
        try {
          if (models) context.models.restore(models);
          // Reclaim shared children before disposing a rejected replacement.
          dom?.();
          if (group && group !== old) destroy(group);
          group = old;
          if (old) {
            retired.delete(old);
            connect(old);
          }
          restore(saved);
          if (old && owned) context.restoreTree(old.popup, owned);
          geometryCSS = css;
          geometry.write(css);
          lock();
          restoreFocus(focus);
        } finally {
          restoring = false;
        }
      };
    }
    function transaction(work: () => void) {
      if (disposed || owner.signal.aborted) return;
      if (busy) {
        work();
        return;
      }
      const undo = checkpoint(true),
        batch = context.models.batch(),
        publication = context.events.publication();
      busy = true;
      try {
        work();
        paint();
        batch.commit();
      } catch (error) {
        const errors = [error];
        for (const rollback of [() => batch.rollback(), undo, () => publication.rollback()])
          try {
            rollback();
          } catch (e) {
            errors.push(e);
          }
        throw errors.length === 1 ? error : new AggregateError(errors, "tour: rollback failed");
      } finally {
        busy = false;
      }
      publication.commit();
    }
    function run(work: () => void) {
      try {
        transaction(work);
      } catch (error) {
        context.report(error);
      }
    }
    function schedule() {
      if (frame !== undefined) return;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        run(() => {});
      });
    }
    win.addEventListener(
      "keydown",
      (event) => {
        if (!merged().mergedOpen) return;
        const target = event.target,
          result = keyboard(
            current(),
            c.steps.length,
            c.keyboard,
            {
              key: event.key,
              target: {
                isHTMLElement: target instanceof HTMLElement,
                tagName: target instanceof HTMLElement ? target.tagName : "",
                isContentEditable: target instanceof HTMLElement && target.isContentEditable,
              },
            },
            !!c.onChange,
          );
        if (result.preventDefault) event.preventDefault();
        if (result.events.length) run(() => applyEvents(result.events));
      },
      { signal: owner.signal },
    );
    win.addEventListener("resize", schedule, { signal: owner.signal });
    // An inline, untargeted panel moves with its container when the window scrolls.
    win.addEventListener(
      "scroll",
      () => {
        if (group && (!c.inline || step()?.target)) schedule();
      },
      { signal: owner.signal },
    );
    owner.cleanup(
      context.models.subscribe(() => {
        if (!busy && !restoring) paint();
      }, [
        c.currentBinding,
        c.openBinding,
        c.gap.radiusBinding,
        c.gap.offsetXBinding,
        c.gap.offsetYBinding,
      ]),
    );
    owner.cleanup(() => {
      disposed = true;
      if (frame !== undefined) cancelAnimationFrame(frame);
      releaseEscape?.();
      releaseEscape = undefined;
      if (group) destroy(group);
      for (const old of [...retired]) destroy(old);
    });
    const scope = context.themes.graph.require(root.dataset.antgoTheme ?? "");
    c.hashClass = styleHashClass(
      scope.namespace.prefix,
      scope.result.effective.hashed ?? true,
      context.themes.development,
    );
    if (!scope.result.effective.zeroRuntime)
      activateStructuralStyle(
        "tour",
        sharedLinks.component + rules.component,
        prefix,
        c.hashClass,
        scope.namespace.prefix,
        context,
        c.rootPrefix,
        c.iconPrefix,
      );
    paint();
    // The Region enumerates logical descendants before restore. A panel
    // created by restore itself needs its children restored here.
    let needsOwnedRestore = false;
    return {
      update: paint,
      snapshot,
      restore: (value) => {
        const mounted = group;
        restore(value);
        needsOwnedRestore = mounted !== group;
      },
      restoreOwned: (snapshots) => {
        if (!needsOwnedRestore) return;
        needsOwnedRestore = false;
        if (group) context.restoreTree(group.popup, snapshots);
      },
      native: { snapshot, restore, checkpoint: () => checkpoint(false), change: transaction },
    };
  });
