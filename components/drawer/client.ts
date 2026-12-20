import { checkpointEscapes, ownEscape } from "../../internal/browser/floating/escape";
import {
  type Binding,
  type JSONValue,
  parseDrawerConfig,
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
import {
  domSnapshot,
  mountElementDOMEvents,
  validateDOMEvents,
} from "../../internal/browser/shared/dom-events";
import {
  captureFocus,
  captureFocusBookmark,
  type FocusBookmark,
  parseFocusBookmark,
  restoreFocus,
  restoreFocusBookmark,
} from "../../internal/browser/shared/focus";
import { registerFocusControl } from "../../internal/browser/shared/focus-control";
import { registerFocusLock } from "../../internal/browser/shared/focus-lock";
import { latestFrame } from "../../internal/browser/shared/frame";
import { equalJSON } from "../../internal/browser/shared/json";
import { linkPortal, logicalContains } from "../../internal/browser/shared/logical-tree";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { findDOMID, findPopupHost } from "../../internal/browser/shared/roots";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownScrollLock } from "../../internal/browser/shared/scroll-lock";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import { logicalValue, storedValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { registerZIndex, resolveZIndex } from "../../internal/browser/shared/z-index";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/drawerstyles/rules.json";
import { attachPanel } from "../watermark/context";
import { parentDrawer, registerDrawer } from "./context";
import { type Dimension, decode, dimension, pushTransform, resized, size } from "./logic";
import { createDrawerMotion } from "./motion";

const parts = [
  "root",
  "mask",
  "header",
  "title",
  "extra",
  "section",
  "body",
  "footer",
  "wrapper",
  "dragger",
  "close",
  "content",
];
const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
type Gesture = { position: number; size: number } | null;
function read(root: HTMLElement, context: ComponentContext) {
  const c = parseDrawerConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    prefix = componentPrefix(root),
    source = root.querySelector<HTMLTemplateElement>(":scope>template[data-antgo-drawer-template]");
  if (
    !(root instanceof HTMLSpanElement) ||
    root.dataset.antgoDrawerSource !== root.id ||
    source?.dataset.antgoDrawerTemplate !== root.id ||
    c.semantics.length !== 2 ||
    c.semantics[0]?.key !== "false" ||
    c.semantics[1]?.key !== "true"
  )
    throw Error("drawer: invalid source ownership");
  if (
    c.binding &&
    (!c.valueCodec || !equalJSON(c.valueCodec, context.models.source(c.binding).codec))
  )
    throw Error("drawer: inconsistent open codec");
  for (const value of [c.size, c.defaultSize, c.width, c.height, c.pushDistance]) decode(value);
  validatePreparedContent(source.content);
  validateDOMEvents(c.events);
  return { c, prefix, source };
}
export const validate = (root: HTMLElement, context: ComponentContext) => {
  read(root, context);
};
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { c, prefix, source } = read(root, context);
    let portal: HTMLElement | undefined,
      holder: HTMLDivElement | undefined,
      wrapper: HTMLElement | undefined,
      section: HTMLElement | undefined,
      mask: HTMLElement | undefined,
      dragger: HTMLElement | undefined;
    let unlink: (() => void) | undefined,
      unregisterPush: (() => void) | undefined,
      unregisterZ: (() => void) | undefined,
      detachWatermark: (() => void) | undefined,
      releaseVariables: (() => void) | undefined,
      releaseEscape: (() => void) | undefined;
    let lock: ReturnType<typeof registerFocusLock> | undefined,
      portalEvents: AbortController | undefined,
      dragEvents: AbortController | undefined;
    let focusPending = false,
      preserveOpenTrigger = false;
    let current: Dimension,
      gesture: Gesture = null,
      pushed = false,
      pushDirty = false,
      animatedVisible = false,
      ever = false,
      busy = false,
      ready = false,
      disposed = false,
      lastOpen = false,
      parentNotified = false,
      completed = false,
      trigger: HTMLElement | null = null,
      triggerBookmark: FocusBookmark | null = null,
      hash = c.hashClass;
    const scroll = ownScrollLock(root, false);
    owner.cleanup(scroll.dispose);
    const open = () => {
      if (c.binding) {
        const value = logicalValue(
          context.models.source(c.binding).codec,
          context.models.source(c.binding).value,
        );
        if (value !== undefined && value !== null && typeof value !== "boolean")
          throw Error("drawer: open binding requires boolean");
        return Boolean(value);
      }
      return c.open;
    };
    const selected = () => c.semantics[open() ? 1 : 0];
    const parent = () => parentDrawer(root);
    const distance = (): Dimension =>
      c.pushInherited ? (parent()?.distance() ?? decode(c.pushDistance)) : decode(c.pushDistance);
    const actualSize = () =>
      size(
        decode(c.size),
        decode(c.width),
        decode(c.height),
        decode(c.defaultSize),
        current,
        c.placement,
      );
    const horizontal = c.placement === "left" || c.placement === "right";
    const zIndex = () => {
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? "");
      const base = scope.result.token.zIndexPopupBase;
      if (typeof base !== "number") throw Error("drawer: invalid z-index base");
      return resolveZIndex(root, "Drawer", base, c.zIndex);
    };
    const plan = () => {
      const resolved = actualSize(),
        push = pushed ? pushTransform(c.placement, distance()) : "",
        z = zIndex().zIndex;
      const prepend = (
        style: (typeof c.semantics)[number]["styles"][number],
        initial: Record<string, string>,
      ) => {
        const properties = { ...initial, ...style.properties },
          order = Object.keys(initial);
        for (const name of style.order ?? Object.keys(style.properties).sort())
          if (!order.includes(name)) order.push(name);
        return { ...style, properties, order };
      };
      const states = c.semantics.map((state) => ({
        ...state,
        styles: state.styles.map((style) => {
          if (style.part === "wrapper") {
            const initial: Record<string, string> = {};
            if (c.forceRender && !ever && !open()) initial.display = "none";
            if (push) initial.transform = push;
            if (resolved !== undefined && resolved !== null)
              initial[horizontal ? "width" : "height"] =
                typeof resolved === "number" ? `${resolved}px` : resolved;
            return prepend(style, initial);
          }
          if (style.part === "root" && z)
            return {
              ...style,
              properties: { ...style.properties, "z-index": String(z) },
              order: [
                ...(style.order ?? Object.keys(style.properties).sort()).filter(
                  (name) => name !== "z-index",
                ),
                "z-index",
              ],
            };
          return style;
        }),
      }));
      return prepareSemanticStyle(root.id, states, parts, { ownedParts: true, ownerWeight: 8 });
    };
    const semantic = prepareSemanticStyle(root.id, c.semantics, parts, {
      ownedParts: true,
      ownerWeight: 8,
    }).own(root);
    owner.cleanup(semantic.dispose);
    const enabled = () =>
      context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token.motion !== false;
    const maskMotion = createDrawerMotion({
      signal: owner.signal,
      name: () => `${prefix}-mask-motion`,
      enabled,
      commit: (action) =>
        run(() => {
          action();
          paint();
        }),
    });
    const panelMotion = createDrawerMotion({
      signal: owner.signal,
      name: () => `${prefix}-panel-motion-${c.placement}`,
      enabled,
      commit: (action) =>
        run(() => {
          action();
          paint();
        }),
    });
    const emptyMaskMotion = maskMotion.snapshot(),
      emptyPanelMotion = panelMotion.snapshot();
    owner.cleanup(maskMotion.dispose);
    owner.cleanup(panelMotion.dispose);
    const emit = (name: string, binding: Binding | undefined, data: JSONValue) => {
      if (binding) context.events.emit(root, `drawer.${name}`, binding, data);
    };
    function close(event: Event) {
      const target = event.currentTarget;
      const snapshot = domSnapshot(target instanceof Element ? target : root, event);
      if (!(target instanceof Element)) {
        if (!isRecord(snapshot)) throw Error("drawer: invalid close event snapshot");
        snapshot.currentTargetID = "";
      }
      run(() => {
        if (c.binding) {
          const destination = context.models.source(c.binding);
          context.models.write(c.binding, storedValue(destination.codec, false));
          paint();
        }
        emit("close", c.onClose, snapshot);
      });
    }
    function place() {
      if (!portal) return;
      if (c.inline) {
        const parent = root.parentNode;
        if (!parent) throw Error("drawer: missing inline parent");
        // Re-inserting an already placed portal interrupts its CSS motion and focus.
        if (root.nextSibling !== portal) parent.insertBefore(portal, root.nextSibling);
        holder?.remove();
        holder = undefined;
        return;
      }
      const target = c.containerSelector ? findPopupHost(c.containerSelector, root) : null;
      if (target !== null && !(target instanceof HTMLElement))
        throw Error("drawer: container must resolve to HTMLElement");
      if (target) {
        if (portal.parentNode !== target) target.append(portal);
        holder?.remove();
        holder = undefined;
      } else {
        if (!holder) {
          holder = document.createElement("div");
          holder.dataset.antgoDrawerHolder = root.id;
        }
        if (!holder.isConnected) document.body.append(holder);
        if (portal.parentNode !== holder) holder.append(portal);
      }
    }
    function theme() {
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? ""),
        next = styleHashClass(
          scope.namespace.prefix,
          scope.result.effective.hashed ?? true,
          context.themes.development,
        );
      if (portal && next !== hash) {
        if (hash) context.themes.componentClass(portal, hash, false);
        if (next) context.themes.componentClass(portal, next, true);
      }
      hash = next;
      if (!scope.result.effective.zeroRuntime)
        activateStructuralStyle(
          "drawer",
          rules.component,
          prefix,
          hash,
          scope.namespace.prefix,
          context,
          c.rootPrefix,
          c.iconPrefix,
        );
    }
    function stopDrag() {
      dragEvents?.abort();
      dragEvents = undefined;
    }
    function bindDrag() {
      stopDrag();
      if (!gesture || !wrapper) return;
      const events = new AbortController();
      dragEvents = events;
      const pending = latestFrame((event: MouseEvent) => {
        if (!gesture || busy || disposed) return;
        // The portal, motion, focus lock and descendants remain mounted
        // throughout a resize. Only the wrapper dimension changes.
        const previous = current;
        try {
          current = resized(
            gesture.size,
            gesture.position,
            horizontal ? event.clientX : event.clientY,
            c.placement,
            c.maxSize,
          );
          semantic.write(plan());
          emit("resize", c.onResize, current);
        } catch (error) {
          current = previous;
          try {
            semantic.write(plan());
          } catch (rollback) {
            context.report(new AggregateError([error, rollback], "drawer: resize rollback failed"));
            return;
          }
          context.report(error);
        }
      }, events.signal);
      document.addEventListener("mousemove", pending.schedule, { signal: events.signal });
      document.addEventListener(
        "mouseup",
        () => {
          pending.flush();
          if (events.signal.aborted) return;
          run(() => {
            if (!gesture || !wrapper) return;
            gesture = null;
            stopDrag();
            paint();
            const rect = wrapper.getBoundingClientRect();
            emit("resizeEnd", c.onResizeEnd, horizontal ? rect.width : rect.height);
          });
        },
        { signal: events.signal },
      );
    }
    function create() {
      if (portal) return;
      const content = document.importNode(source.content, true);
      const nodes = [...content.children];
      if (
        nodes.length !== 1 ||
        !(nodes[0] instanceof HTMLDivElement) ||
        nodes[0].dataset.antgoDrawerPortal !== root.id
      )
        throw Error("drawer: invalid portal source");
      for (const id of validatePreparedContent(content).keys())
        if (findDOMID(id)) throw Error(`drawer: duplicate prepared ID ${id}`);
      portal = nodes[0];
      wrapper =
        portal.querySelector<HTMLElement>(":scope>[data-antgo-drawer-wrapper]") ?? undefined;
      if (wrapper?.dataset.antgoDrawerWrapper !== root.id) throw Error("drawer: invalid wrapper");
      // Keep the new portal out of layout while its deferred controls
      // register their styles. The panel motion starts after attachment.
      portal.hidden = true;
      try {
        attach();
      } finally {
        portal.hidden = false;
      }
    }
    function attach() {
      if (!portal || !wrapper) throw Error("drawer: missing portal");
      section =
        wrapper.querySelector<HTMLElement>(
          `[data-antgo-drawer-section="${CSS.escape(root.id)}"]`,
        ) ?? undefined;
      // Moving the prepared template node adopts it into the live document.
      place();
      unlink = linkPortal(portal, root);
      unregisterPush = registerDrawer(portal, {
        distance,
        pushed: () => pushed,
        push(value) {
          if (disposed || pushed === value) return;
          if (busy) {
            pushed = value;
            pushDirty = true;
            return;
          }
          transact(() => {
            pushed = value;
            paint();
          });
        },
      });
      unregisterZ = registerZIndex(portal, () => zIndex().context);
      context.themes.apply(portal);
      releaseVariables = context.themes.registerComponentVariables(portal, "Drawer", prefix);
      const events = new AbortController();
      portalEvents = events;
      document.addEventListener(
        "focusin",
        (event) => {
          if (
            section &&
            event.target instanceof HTMLElement &&
            logicalContains(section, event.target)
          )
            lock?.ignoreElement(event.target);
        },
        { signal: events.signal },
      );
      lock = registerFocusLock(portal, { enabled: false });
      if (section) {
        mountElementDOMEvents(section, root, c.events, context, events.signal);
        detachWatermark = attachPanel(section, root);
        const closeButton = section.querySelector<HTMLButtonElement>(
          `[data-antgo-drawer-close="${CSS.escape(root.id)}"]`,
        );
        closeButton?.addEventListener("click", close, { signal: events.signal });
      }
      dragger =
        wrapper.querySelector<HTMLElement>(":scope>[data-antgo-drawer-dragger]") ?? undefined;
      if (c.resizable) {
        if (!dragger) {
          dragger = document.createElement("div");
          dragger.dataset.antgoDrawerDragger = root.id;
          dragger.dataset.antgoSemanticPart = "dragger";
          dragger.dataset.antgoSemanticPartOwner = root.id;
          wrapper.prepend(dragger);
        }
        dragger.addEventListener(
          "mousedown",
          (event) => {
            event.preventDefault();
            event.stopPropagation();
            run(() => {
              if (!wrapper) return;
              const resolved = actualSize(),
                rect = wrapper.getBoundingClientRect(),
                value =
                  typeof resolved === "number" ? resolved : horizontal ? rect.width : rect.height;
              gesture = { position: horizontal ? event.clientX : event.clientY, size: value };
              paint();
              bindDrag();
              emit("resizeStart", c.onResizeStart, value);
            });
          },
          { signal: events.signal },
        );
      }
      if (mask)
        mask.addEventListener(
          "click",
          (event) => {
            if (c.maskClosable && open()) close(event);
          },
          { signal: events.signal },
        );
      context.mountOwned(portal);
    }
    function destroyPortal() {
      if (!portal) return;
      const node = portal,
        errors: unknown[] = [],
        attempt = (action: () => void) => {
          try {
            action();
          } catch (error) {
            errors.push(error);
          }
        };
      attempt(() => lock?.dispose());
      lock = undefined;
      attempt(() => detachWatermark?.());
      detachWatermark = undefined;
      portalEvents?.abort();
      portalEvents = undefined;
      stopDrag();
      attempt(() => context.destroyOwned(node));
      attempt(() => releaseVariables?.());
      releaseVariables = undefined;
      attempt(() => unregisterZ?.());
      unregisterZ = undefined;
      attempt(() => unregisterPush?.());
      unregisterPush = undefined;
      attempt(() => unlink?.());
      unlink = undefined;
      maskMotion.bind(undefined);
      panelMotion.bind(undefined);
      maskMotion.restore(emptyMaskMotion);
      panelMotion.restore(emptyPanelMotion);
      node.remove();
      holder?.remove();
      holder = undefined;
      portal = undefined;
      wrapper = undefined;
      section = undefined;
      mask = undefined;
      dragger = undefined;
      if (errors.length) throw new AggregateError(errors, "drawer: portal cleanup failed");
    }
    function classParts() {
      if (!portal) return;
      const state = selected();
      if (!state) throw Error("drawer: missing semantic state");
      portal.dataset.antgoSemanticState = String(open());
      portal.className = [
        portal.dataset.antgoDrawerBaseclass,
        c.inline ? `${prefix}-inline` : "",
        open() ? `${prefix}-open` : "",
        hash,
        portal.dataset.antgoCssVar,
        state.classNames.root,
      ]
        .filter(Boolean)
        .join(" ");
      for (const node of portal.querySelectorAll<HTMLElement>("[data-antgo-semantic-part]")) {
        if (node.dataset.antgoSemanticPartOwner !== root.id) continue;
        const part = node.dataset.antgoSemanticPart ?? "",
          base = node.dataset.antgoDrawerBaseclass;
        if (base !== undefined)
          node.className = [base, state.classNames[part]].filter(Boolean).join(" ");
      }
      if (wrapper)
        wrapper.className = [
          `${prefix}-content-wrapper`,
          gesture ? `${prefix}-content-wrapper-dragging` : "",
          state.classNames.wrapper,
          ...(!gesture ? panelMotion.classes() : []),
          !panelMotion.displayed() && ever ? `${prefix}-content-wrapper-hidden` : "",
        ]
          .filter(Boolean)
          .join(" ");
      if (mask)
        mask.className = [
          `${prefix}-mask`,
          c.maskBlur ? `${prefix}-mask-blur` : "",
          state.classNames.mask,
          ...maskMotion.classes(),
        ]
          .filter(Boolean)
          .join(" ");
      if (dragger)
        dragger.className = [
          `${prefix}-resizable-dragger`,
          `${prefix}-resizable-dragger-${c.placement}`,
          `${prefix}-resizable-dragger-${horizontal ? "horizontal" : "vertical"}`,
          gesture ? `${prefix}-resizable-dragger-dragging` : "",
          state.classNames.dragger,
        ]
          .filter(Boolean)
          .join(" ");
    }
    function changed() {
      const next = open();
      if (next === lastOpen) {
        if (!parentNotified && c.forceRender) {
          parentNotified = true;
          parent()?.push(next);
        }
        return;
      }
      lastOpen = next;
      completed = false;
      if (next) {
        if (!preserveOpenTrigger) {
          const active = document.activeElement;
          trigger = active instanceof HTMLElement ? active : null;
          triggerBookmark = captureFocusBookmark();
        }
        // Keep the portal alive for leave, even if enter has not finished.
        animatedVisible = true;
        ever = true;
        focusPending = true;
      }
      parentNotified = true;
      parent()?.push(next);
    }
    function finish() {
      if (!portal || panelMotion.classes().length || completed || !ever) return;
      completed = true;
      animatedVisible = open();
      emit("afterOpenChange", c.afterOpenChange, open());
      if (!open() && c.focusTriggerAfterClose) {
        if (trigger && !logicalContains(portal, trigger)) trigger.focus({ preventScroll: true });
        else if (triggerBookmark) restoreFocusBookmark(triggerBookmark);
      }
    }
    function paint() {
      if (disposed) return;
      changed();
      theme();
      semantic.write(plan());
      const visible = open();
      if (
        visible ||
        c.forceRender ||
        (ever && !(c.destroyOnHidden && !animatedVisible && !visible))
      )
        create();
      if (!portal) {
        scroll.sync(false);
        releaseEscape?.();
        releaseEscape = undefined;
        return;
      }
      panelMotion.bind(wrapper);
      panelMotion.sync(visible);
      if (c.mask && visible && !mask) {
        mask = document.createElement("div");
        mask.dataset.antgoDrawerMask = root.id;
        mask.dataset.antgoSemanticPart = "mask";
        mask.dataset.antgoSemanticPartOwner = root.id;
        portal.prepend(mask);
        if (!portalEvents) throw Error("drawer: missing popup event owner");
        mask.addEventListener(
          "click",
          (event) => {
            if (c.maskClosable && open()) close(event);
          },
          { signal: portalEvents.signal },
        );
      }
      maskMotion.bind(mask);
      maskMotion.sync(c.mask && visible);
      classParts();
      panelMotion.afterPaint();
      maskMotion.afterPaint();
      if (mask && !maskMotion.displayed()) {
        maskMotion.bind(undefined);
        mask.remove();
        mask = undefined;
      }
      finish();
      const shouldEscape = visible || animatedVisible || c.forceRender;
      if (shouldEscape && !releaseEscape)
        releaseEscape = ownEscape(root, (event) => {
          if (c.keyboard) {
            event.stopPropagation();
            close(event);
          }
        });
      else if (!shouldEscape && releaseEscape) {
        releaseEscape();
        releaseEscape = undefined;
      }
      lock?.sync(visible && c.focusTrap);
      place();
      scroll.sync(
        c.mask &&
          (visible || animatedVisible) &&
          !c.inline &&
          (holder !== undefined || portal.parentElement === document.body),
      );
      if (focusPending && visible) {
        focusPending = false;
        if (c.autoFocus) portal.focus({ preventScroll: true });
      }
      if (c.destroyOnHidden && !c.forceRender && !visible && !animatedVisible) destroyPortal();
    }
    const snapshot = (): JSONValue => ({
      version: 1,
      current: computedValue(current),
      gesture: gesture ? { ...gesture } : null,
      pushed,
      animatedVisible,
      ever,
      lastOpen,
      completed,
      trigger: triggerBookmark,
      panel: panelMotion.snapshot(),
      mask: maskMotion.snapshot(),
    });
    const load = (raw: JSONValue, restorePush = false) => {
      if (
        !isRecord(raw) ||
        Object.keys(raw).sort().join() !==
          "animatedVisible,completed,current,ever,gesture,lastOpen,mask,panel,pushed,trigger,version" ||
        raw.version !== 1 ||
        [raw.pushed, raw.animatedVisible, raw.ever, raw.lastOpen, raw.completed].some(
          (value) => typeof value !== "boolean",
        )
      )
        throw Error("drawer: invalid snapshot");
      const next = readComputed(raw.current);
      dimension(next);
      let nextGesture: Gesture = null;
      if (raw.gesture !== null) {
        if (
          !isRecord(raw.gesture) ||
          Object.keys(raw.gesture).sort().join() !== "position,size" ||
          !finite(raw.gesture.position) ||
          !finite(raw.gesture.size)
        )
          throw Error("drawer: invalid resize snapshot");
        nextGesture = { position: raw.gesture.position, size: raw.gesture.size };
      }
      const bookmark = raw.trigger === null ? null : parseFocusBookmark(raw.trigger);
      if (raw.trigger !== null && !bookmark) throw Error("drawer: invalid trigger focus snapshot");
      const keepFreshTrigger = !restorePush && raw.lastOpen === false && open() && lastOpen;
      if (!restorePush && !keepFreshTrigger) trigger = null;
      current = next;
      gesture = nextGesture;
      if (restorePush) pushed = raw.pushed as boolean;
      animatedVisible = raw.animatedVisible as boolean;
      ever = raw.ever as boolean;
      lastOpen = raw.lastOpen as boolean;
      completed = raw.completed as boolean;
      if (!keepFreshTrigger) triggerBookmark = bookmark;
      panelMotion.restore(raw.panel);
      maskMotion.restore(raw.mask);
      const before = preserveOpenTrigger;
      preserveOpenTrigger = keepFreshTrigger;
      try {
        paint();
        bindDrag();
      } finally {
        preserveOpenTrigger = before;
      }
    };
    function transact(action: () => void) {
      if (busy || disposed || owner.signal.aborted) return;
      const saved = snapshot(),
        original = portal,
        originalTrigger = trigger,
        originalHolder = holder,
        originalHolderNext = holder?.nextSibling,
        originalParent = portal?.parentNode,
        originalNext = portal?.nextSibling,
        undoDOM = portal ? checkpointDOM(portal) : () => {},
        models = context.models.snapshot(),
        focus = captureFocus(),
        native = context.checkpointNative(),
        escapes = checkpointEscapes(root),
        unlock = lock?.checkpoint(),
        scrollUndo = scroll.checkpoint(),
        order = context.themes.styleOrder(),
        owned = portal ? context.captureTree(portal) : new Map<string, InstanceSnapshot>(),
        regions = portal ? context.checkpointRegions(portal) : () => {},
        pushParent = parent(),
        parentPush = pushParent?.pushed();
      const batch = context.models.batch(),
        publication = context.events.publication();
      busy = true;
      try {
        action();
        if (pushDirty) {
          pushDirty = false;
          paint();
        }
        batch.commit();
      } catch (error) {
        const errors = [error],
          attempt = (run: () => void) => {
            try {
              run();
            } catch (cause) {
              errors.push(cause);
            }
          };
        attempt(() => {
          if (portal && portal !== original) destroyPortal();
        });
        attempt(() => context.models.restore(models));
        attempt(regions);
        if (original) {
          if (originalHolder && !originalHolder.isConnected)
            attempt(() =>
              document.body.insertBefore(
                originalHolder,
                originalHolderNext?.parentNode === document.body ? originalHolderNext : null,
              ),
            );
          if (!original.isConnected && originalParent)
            attempt(() =>
              originalParent.insertBefore(
                original,
                originalNext?.parentNode === originalParent ? originalNext : null,
              ),
            );
          attempt(undoDOM);
          if (portal !== original) {
            portal = original;
            holder = originalHolder;
            wrapper = portal.querySelector<HTMLElement>("[data-antgo-drawer-wrapper]") ?? undefined;
            section = portal.querySelector<HTMLElement>("[data-antgo-drawer-section]") ?? undefined;
            mask = portal.querySelector<HTMLElement>("[data-antgo-drawer-mask]") ?? undefined;
            dragger = portal.querySelector<HTMLElement>("[data-antgo-drawer-dragger]") ?? undefined;
            attempt(attach);
          }
        }
        trigger = originalTrigger;
        attempt(() => load(saved, true));
        if (pushParent && parentPush !== undefined) attempt(() => pushParent.push(parentPush));
        if (portal) attempt(() => context.restoreTree(portal as HTMLElement, owned));
        attempt(() => batch.rollback());
        attempt(() => context.models.refresh());
        attempt(() => publication.rollback());
        attempt(() => context.themes.restoreStyleOrder(order));
        if (unlock) attempt(unlock);
        attempt(scrollUndo);
        attempt(escapes);
        attempt(() => restoreFocus(focus));
        attempt(native);
        if (errors.length > 1) throw new AggregateError(errors, "drawer: rollback failed");
        throw error;
      } finally {
        busy = false;
        pushDirty = false;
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
    owner.cleanup(
      registerFocusControl(root, {
        focus: () => portal?.focus({ preventScroll: true }),
        blur: () => portal?.blur(),
      }),
    );
    owner.cleanup(
      context.models.subscribe(() => {
        if (ready && !busy) transact(paint);
      }, [c.binding]),
    );
    context.themes.observe(
      root,
      () => {
        if (ready) run(paint);
      },
      { signal: owner.signal, tokens: ["motion", "zIndexPopupBase"] },
    );
    owner.cleanup(() => {
      disposed = true;
      releaseEscape?.();
      releaseEscape = undefined;
      if (parentNotified) parent()?.push(false);
      destroyPortal();
    });
    context.events.devWarning(root, c.warnings);
    // The Region enumerates logical descendants before restore. A panel
    // created by restore itself needs its children restored here.
    let needsOwnedRestore = false;
    return {
      update: () => {
        if (ready) run(paint);
      },
      snapshot,
      restore: (raw) => {
        const mounted = portal;
        const previous = busy;
        busy = true;
        try {
          load(raw);
          if (pushDirty) {
            pushDirty = false;
            paint();
          }
          needsOwnedRestore = mounted !== portal;
        } finally {
          busy = previous;
        }
      },
      restoreOwned: (snapshots) => {
        if (!needsOwnedRestore) return;
        needsOwnedRestore = false;
        if (portal) context.restoreTree(portal, snapshots);
      },
      afterMount: () => {
        if (ready) return;
        ready = true;
        run(paint);
      },
    };
  });
