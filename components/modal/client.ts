import { checkpointEscapes, ownEscape } from "../../internal/browser/floating/escape";
import {
  type Binding,
  type JSONValue,
  parseModalConfig,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  type InstanceSnapshot,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { registerButtonParent } from "../../internal/browser/shared/button-parent";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { createPopupMotion } from "../../internal/browser/shared/css-motion";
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
import { equalJSON } from "../../internal/browser/shared/json";
import { linkPortal, logicalContains } from "../../internal/browser/shared/logical-tree";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { findDOMID, findPopupHost, focusedElement } from "../../internal/browser/shared/roots";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownScrollLock } from "../../internal/browser/shared/scroll-lock";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import { logicalValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { registerZIndex, resolveZIndex } from "../../internal/browser/shared/z-index";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/modalstyles/rules.json";
import links from "../../internal/schema/sharedlinkstyles/rules.json";
import { attachPanel } from "../watermark/context";
import { observeMousePosition } from "./click-position";
import { breakpoints, decode, normalAction, scalar, transformOrigin } from "./logic";
import { observeModalParent, readModalParent } from "./service-parent";

const publicParts = [
  "root",
  "header",
  "body",
  "footer",
  "container",
  "title",
  "wrapper",
  "mask",
  "close",
];
const parts = [...publicParts, "panel"];
function read(root: HTMLElement, context: ComponentContext) {
  const c = parseModalConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    prefix = componentPrefix(root),
    source = root.querySelector<HTMLTemplateElement>(":scope>template[data-antgo-modal-template]");
  if (
    !(root instanceof HTMLSpanElement) ||
    !root.hidden ||
    root.dataset.antgoModalSource !== root.id ||
    source?.dataset.antgoModalTemplate !== root.id ||
    c.semantics.length !== 2 ||
    c.semantics[0]?.key !== "false" ||
    c.semantics[1]?.key !== "true"
  )
    throw Error("modal: invalid source");
  if (
    c.binding &&
    (!c.valueCodec || !equalJSON(c.valueCodec, context.models.source(c.binding).codec))
  )
    throw Error("modal: inconsistent binding codec");
  decode(c.width);
  decode(c.height);
  for (const [name, value] of Object.entries(c.responsiveWidth)) {
    if (!breakpoints.includes(name as (typeof breakpoints)[number]))
      throw Error("modal: unknown width breakpoint");
    decode(value);
  }
  validateDOMEvents(c.events);
  validatePreparedContent(source.content);
  return { c, prefix, source };
}
export const validate = (root: HTMLElement, context: ComponentContext) => {
  read(root, context);
};
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { c, prefix, source } = read(root, context),
      html = source.innerHTML,
      mouse = observeMousePosition(root.ownerDocument);
    let portal: HTMLElement | undefined,
      holder: HTMLDivElement | undefined,
      wrapper: HTMLElement | undefined,
      panel: HTMLElement | undefined,
      mask: HTMLElement | undefined;
    let unlink: (() => void) | undefined,
      unregisterZ: (() => void) | undefined,
      releaseVariables: (() => void) | undefined,
      watermark: (() => void) | undefined,
      releaseEscape: (() => void) | undefined,
      events: AbortController | undefined,
      lock: ReturnType<typeof registerFocusLock> | undefined;
    const buttonParents: (() => void)[] = [];
    let ever = false,
      animated = false,
      lastOpen = false,
      completed = false,
      busy = false,
      ready = false,
      disposed = false,
      hash = c.hashClass,
      origin = "",
      openingPoint: ReturnType<typeof mouse.read> = null,
      mouseDown = false,
      restoreTrigger = false;
    let methodFocusTask: ReturnType<typeof setTimeout> | undefined;
    const clearMethodFocus = () => {
      if (methodFocusTask !== undefined) clearTimeout(methodFocusTask);
      methodFocusTask = undefined;
    };
    owner.cleanup(clearMethodFocus);
    let trigger: HTMLElement | null = null,
      bookmark: FocusBookmark | null = null;
    const scroll = ownScrollLock(root, false);
    owner.cleanup(scroll.dispose);
    const parent = () => {
      const actual = readModalParent(root);
      if (c.parent && !actual) throw Error("modal: missing service parent");
      return actual;
    };
    const open = () => {
      const service = parent();
      if (service) return service.frame().open;
      if (!c.binding) return c.open;
      const source = context.models.source(c.binding),
        value = logicalValue(source.codec, source.value);
      if (value !== undefined && value !== null && typeof value !== "boolean")
        throw Error("modal: Bind requires boolean");
      return Boolean(value);
    };
    const zIndex = () => {
      const base = context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token
        .zIndexPopupBase;
      if (typeof base !== "number") throw Error("modal: invalid z-index token");
      return resolveZIndex(root, "Modal", base, c.zIndex);
    };
    const emit = (name: string, binding: Binding | undefined, value: JSONValue) => {
      if (binding) context.events.emit(root, `modal.${name}`, binding, value);
    };
    const motionEnabled = () =>
      context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token.motion !== false;
    const maskMotion = createPopupMotion({
      signal: owner.signal,
      name: () => c.maskTransitionName,
      enabled: motionEnabled,
      commit: (action) =>
        run(() => {
          action();
          paint();
        }),
    });
    const prepareOrigin = () => {
      if (!panel) return;
      const doc = panel.ownerDocument,
        win = doc.defaultView;
      if (!win) throw Error("modal: missing window");
      origin = transformOrigin(c.mousePosition ?? openingPoint, panel.getBoundingClientRect(), {
        x: win.scrollX,
        y: win.scrollY,
      });
      semantics.write(plan());
    };
    const panelMotion = createPopupMotion({
      signal: owner.signal,
      name: () => c.transitionName,
      enabled: motionEnabled,
      prepare: prepareOrigin,
      commit: (action) =>
        run(() => {
          action();
          paint();
        }),
    });
    const emptyPanel = panelMotion.snapshot(),
      emptyMask = maskMotion.snapshot();
    owner.cleanup(panelMotion.dispose);
    owner.cleanup(maskMotion.dispose);
    const selected = () => c.semantics[open() ? 1 : 0];
    const plan = () => {
      const z = zIndex().zIndex,
        visible = open();
      const prepend = (
        style: (typeof c.semantics)[number]["styles"][number],
        before: Record<string, string>,
        after: Record<string, string> = {},
      ) => {
        const properties = { ...before, ...style.properties },
          order = Object.keys(before);
        for (const name of style.order ?? Object.keys(style.properties).sort())
          if (!order.includes(name)) order.push(name);
        for (const [name, value] of Object.entries(after)) {
          const old = order.indexOf(name);
          if (old >= 0) order.splice(old, 1);
          order.push(name);
          properties[name] = value;
        }
        return { ...style, properties, order };
      };
      const states = c.semantics.map((state) => ({
        ...state,
        styles: state.styles.map((style) => {
          if (style.part === "wrapper")
            return prepend(style, z !== undefined ? { "z-index": String(z) } : {}, {
              display: animated ? "" : "none",
            });
          if (style.part === "mask")
            return prepend(style, z !== undefined ? { "z-index": String(z) } : {});
          if (style.part === "panel") {
            const after: Record<string, string> = {};
            for (const [point, value] of Object.entries(c.responsiveWidth)) {
              after[`--${prefix}-${point}-width`] = scalar(decode(value));
            }
            if (origin) after["transform-origin"] = origin;
            const width = decode(c.width),
              height = decode(c.height);
            if (width !== undefined) after.width = scalar(width);
            if (height !== undefined) after.height = scalar(height);
            return prepend(
              style,
              !visible && !panelMotion.displayed() ? { display: "none" } : {},
              after,
            );
          }
          return style;
        }),
      }));
      return prepareSemanticStyle(root.id, states, parts, { ownedParts: true, ownerWeight: 8 });
    };
    const semantics = prepareSemanticStyle(root.id, c.semantics, parts, {
      ownedParts: true,
      ownerWeight: 8,
    }).own(root);
    owner.cleanup(semantics.dispose);
    function theme() {
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? ""),
        next = styleHashClass(
          scope.namespace.prefix,
          scope.result.effective.hashed ?? true,
          context.themes.development,
        );
      if (next !== hash) {
        for (const node of [portal, panel])
          if (node) {
            if (hash) context.themes.componentClass(node, hash, false);
            if (next) context.themes.componentClass(node, next, true);
          }
        hash = next;
      }
      if (!scope.result.effective.zeroRuntime) {
        if (c.parent)
          activateStructuralStyle(
            "modal-confirm",
            rules.confirm,
            prefix,
            hash,
            scope.namespace.prefix,
            context,
            c.rootPrefix,
            c.iconPrefix,
          );
        activateStructuralStyle(
          "modal",
          links.component + rules.component,
          prefix,
          hash,
          scope.namespace.prefix,
          context,
          c.rootPrefix,
          c.iconPrefix,
          scope,
        );
      }
    }
    function place() {
      if (!portal) return;
      if (c.inline) {
        const parent = root.parentNode;
        if (!parent) throw Error("modal: missing inline parent");
        parent.insertBefore(portal, root.nextSibling);
        holder?.remove();
        holder = undefined;
        return;
      }
      const target = c.containerSelector ? findPopupHost(c.containerSelector, root) : null;
      if (target !== null && !(target instanceof HTMLElement))
        throw Error("modal: container must be HTMLElement");
      if (target) {
        if (portal.parentNode !== target) target.append(portal);
        holder?.remove();
        holder = undefined;
      } else {
        if (!holder) {
          holder = document.createElement("div");
          holder.dataset.antgoModalHolder = root.id;
          document.body.append(holder);
        }
        if (portal.parentNode !== holder) holder.append(portal);
      }
    }
    function eventData(event: Event, target: EventTarget | null): JSONValue {
      const value = domSnapshot(target instanceof Element ? target : root, event);
      if (!(target instanceof Element)) {
        if (!isRecord(value)) throw Error("modal: invalid event snapshot");
        value.currentTargetID = "";
      }
      return value;
    }
    function action(
      kind: "ok" | "cancel",
      event: MouseEvent | KeyboardEvent,
      target: EventTarget | null,
    ) {
      const service = parent();
      if (service) {
        service.action(kind, event, target);
        paint();
        return;
      }
      normalAction(
        kind,
        c.confirmLoading,
        () => emit(kind, kind === "ok" ? c.onOk : c.onCancel, eventData(event, target)),
        () => emit("closableClose", c.onClosableClose, {}),
      );
    }
    function attach() {
      if (!portal) throw Error("modal: missing portal");
      wrapper = portal.querySelector<HTMLElement>(":scope>[data-antgo-modal-wrapper]") ?? undefined;
      panel =
        wrapper?.querySelector<HTMLElement>(
          `:scope>[data-antgo-modal-panel="${CSS.escape(root.id)}"]`,
        ) ?? undefined;
      if (wrapper?.dataset.antgoModalWrapper !== root.id || !panel)
        throw Error("modal: invalid actual panel");
      place();
      events = new AbortController();
      const signal = events.signal;
      unregisterZ = registerZIndex(portal, () => zIndex().context);
      releaseVariables = context.themes.registerComponentVariables(
        portal,
        "Modal",
        `${prefix}-css-var`,
      );
      lock = registerFocusLock(panel, { enabled: false });
      panel.addEventListener(
        "focusin",
        (event) => {
          if (event.target instanceof HTMLElement) lock?.ignoreElement(event.target);
        },
        { signal },
      );
      mountElementDOMEvents(panel, root, c.events, context, signal);
      const actualPanel = panel,
        actualWrapper = wrapper;
      panel
        .querySelector<HTMLButtonElement>(`[data-antgo-modal-close="${CSS.escape(root.id)}"]`)
        ?.addEventListener(
          "click",
          (event) => {
            if (!c.closeDisabled) run(() => action("cancel", event, event.currentTarget));
          },
          { signal },
        );
      actualWrapper.addEventListener(
        "mousedown",
        (event) => {
          mouseDown = event.target === actualWrapper;
        },
        { signal },
      );
      actualWrapper.addEventListener(
        "click",
        (event) => {
          if (c.maskClosable && mouseDown && event.target === actualWrapper)
            run(() => action("cancel", event, actualWrapper));
        },
        { signal },
      );
      for (const button of panel.querySelectorAll<HTMLElement>("[data-antgo-modal-action]")) {
        if (button.dataset.antgoModalOwner !== root.id) continue;
        const kind = button.dataset.antgoModalAction;
        if (kind !== "ok" && kind !== "cancel") throw Error("modal: invalid Button action");
        buttonParents.push(
          registerButtonParent(button, {
            owner: root,
            ...(c.parent ? { afterClick: true } : {}),
            click: (event) => {
              if (
                (kind === "ok" && c.okOverride) ||
                (kind === "cancel" && c.parent?.cancelOverride)
              )
                return;
              transact(() => action(kind, event, button));
            },
          }),
        );
      }
      // place() first adopts the finite source into its actual document. The
      // logical owner must then exist before child controllers read Form/theme.
      unlink = linkPortal(portal, root);
      context.mountOwned(portal);
      const autoFocusButton = parent()?.frame().autoFocusButton;
      if (autoFocusButton === "ok" || autoFocusButton === "cancel") {
        clearMethodFocus();
        methodFocusTask = setTimeout(() => {
          methodFocusTask = undefined;
          if (!signal.aborted && open())
            panel
              ?.querySelector<HTMLElement>(`[data-antgo-modal-action="${autoFocusButton}"]`)
              ?.focus({ preventScroll: true });
        }, 0);
        signal.addEventListener("abort", clearMethodFocus, { once: true });
      }
      watermark = attachPanel(
        panel.querySelector<HTMLElement>(
          `:scope>.${CSS.escape(prefix)}-render, :scope>.${CSS.escape(prefix)}-container`,
        ) ?? actualPanel,
        root,
      );
    }
    function create() {
      if (portal) return;
      const template = document.createElement("template");
      template.innerHTML = html;
      const nodes = [...template.content.children];
      if (
        nodes.length !== 1 ||
        !(nodes[0] instanceof HTMLDivElement) ||
        nodes[0].dataset.antgoModalPortal !== root.id
      )
        throw Error("modal: invalid portal declaration");
      for (const id of validatePreparedContent(template.content).keys())
        if (findDOMID(id)) throw Error(`modal: duplicate prepared ID ${id}`);
      portal = nodes[0];
      attach();
    }
    function destroyPortal() {
      if (!portal) return;
      const node = portal,
        errors: unknown[] = [];
      const attempt = (work: () => void) => {
        try {
          work();
        } catch (error) {
          errors.push(error);
        }
      };
      attempt(() => lock?.dispose());
      lock = undefined;
      for (const cleanup of buttonParents.splice(0)) attempt(cleanup);
      events?.abort();
      events = undefined;
      attempt(() => watermark?.());
      watermark = undefined;
      attempt(() => context.destroyOwned(node));
      attempt(() => releaseVariables?.());
      releaseVariables = undefined;
      attempt(() => unregisterZ?.());
      unregisterZ = undefined;
      attempt(() => unlink?.());
      unlink = undefined;
      panelMotion.bind(undefined);
      maskMotion.bind(undefined);
      panelMotion.restore(emptyPanel);
      maskMotion.restore(emptyMask);
      node.remove();
      holder?.remove();
      holder = undefined;
      portal = wrapper = panel = mask = undefined;
      if (errors.length) throw new AggregateError(errors, "modal: portal cleanup failed");
    }
    function classes() {
      if (!portal || !panel) return;
      const state = selected();
      if (!state) throw Error("modal: missing finite state");
      portal.dataset.antgoSemanticState = String(open());
      portal.className = [
        portal.dataset.antgoModalBaseclass,
        hash,
        portal.dataset.antgoCssVar,
        `${prefix}-css-var`,
        state.classNames.root,
      ]
        .filter(Boolean)
        .join(" ");
      for (const node of portal.querySelectorAll<HTMLElement>("[data-antgo-semantic-part]")) {
        if (node.dataset.antgoSemanticPartOwner !== root.id) continue;
        const part = node.dataset.antgoSemanticPart ?? "",
          base = node.dataset.antgoModalBaseclass;
        if (base !== undefined)
          node.className = [base, state.classNames[part]].filter(Boolean).join(" ");
      }
      panel.className = [panel.dataset.antgoModalBaseclass, hash, ...panelMotion.classes()]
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
    }
    function finish() {
      if (!portal || !panel || panelMotion.classes().length || completed || !ever) return;
      completed = true;
      if (open()) {
        if (!logicalContains(wrapper as HTMLElement, focusedElement() ?? document.body))
          panel.focus({ preventScroll: true });
      } else {
        if (c.mask && c.focusTriggerAfterClose) {
          if (trigger) trigger.focus({ preventScroll: true });
          else if (bookmark) restoreFocusBookmark(bookmark);
          trigger = null;
          bookmark = null;
        }
        if (animated) {
          emit("closableAfterClose", c.afterClosableClose, {});
          emit("afterClose", c.afterClose, {});
          parent()?.afterClose();
        }
      }
      animated = open();
      emit("afterOpenChange", c.afterOpenChange, open());
    }
    function paint() {
      if (disposed) return;
      const visible = open(),
        entering = visible && visible !== lastOpen;
      if (visible !== lastOpen) {
        lastOpen = visible;
        completed = false;
        if (visible) {
          openingPoint = mouse.read();
          if (!restoreTrigger) {
            const active = focusedElement();
            trigger = active instanceof HTMLElement ? active : null;
            bookmark = captureFocusBookmark();
          }
          ever = true;
          animated = true;
          mouseDown = false;
        }
      }
      theme();
      if (visible || c.forceRender || (ever && !(c.destroyOnHidden && !animated))) create();
      if (!portal) {
        scroll.sync(false);
        releaseEscape?.();
        releaseEscape = undefined;
        semantics.write(plan());
        return;
      }
      place();
      panelMotion.bind(panel);
      panelMotion.sync(visible);
      if (c.mask && visible && !mask) {
        mask = document.createElement("div");
        mask.dataset.antgoModalMask = root.id;
        mask.dataset.antgoSemanticPart = "mask";
        mask.dataset.antgoSemanticPartOwner = root.id;
        // Caller MaskAttrs are already on the prepared template source.
        const attributes = root.querySelector<HTMLTemplateElement>(
          ":scope>template[data-antgo-modal-mask-template]",
        )?.content.firstElementChild;
        if (attributes)
          for (const attr of attributes.attributes)
            if (!attr.name.startsWith("data-antgo-")) mask.setAttribute(attr.name, attr.value);
        portal.prepend(mask);
      }
      maskMotion.bind(mask);
      maskMotion.sync(c.mask && visible);
      classes();
      semantics.write(plan());
      // rc-motion still runs onAppearPrepare/onEnterPrepare without CSS motion.
      if (entering && (!c.transitionName || !motionEnabled())) prepareOrigin();
      panelMotion.afterPaint();
      maskMotion.afterPaint();
      if (mask && !maskMotion.displayed()) {
        maskMotion.bind(undefined);
        mask.remove();
        mask = undefined;
      }
      const wasAnimated = animated;
      finish();
      if (animated !== wasAnimated) semantics.write(plan());
      const portalOpen = visible || animated || c.forceRender;
      if (portalOpen && !releaseEscape)
        releaseEscape = ownEscape(root, (event) => {
          if (c.keyboard) {
            event.stopPropagation();
            run(() => action("cancel", event, event.currentTarget));
          }
        });
      else if (!portalOpen && releaseEscape) {
        releaseEscape();
        releaseEscape = undefined;
      }
      const fixed = wrapper ? getComputedStyle(wrapper).position === "fixed" : false;
      lock?.sync(visible && fixed && c.focusTrap);
      scroll.sync(
        c.scrollLock &&
          (visible || animated) &&
          !c.inline &&
          (holder !== undefined || portal.parentElement === document.body),
      );
      if (c.destroyOnHidden && !c.forceRender && !visible && !animated) destroyPortal();
    }
    const snapshot = (): JSONValue => ({
      version: 1,
      ever,
      animated,
      lastOpen,
      completed,
      origin,
      trigger: bookmark,
      panel: panelMotion.snapshot(),
      mask: maskMotion.snapshot(),
    });
    function load(raw: JSONValue, rollback = false) {
      clearMethodFocus();
      if (
        !isRecord(raw) ||
        raw.version !== 1 ||
        [raw.ever, raw.animated, raw.lastOpen, raw.completed].some(
          (value) => typeof value !== "boolean",
        ) ||
        typeof raw.origin !== "string"
      )
        throw Error("modal: invalid snapshot");
      const nextBookmark = raw.trigger === null ? null : parseFocusBookmark(raw.trigger);
      if (raw.trigger !== null && !nextBookmark) throw Error("modal: invalid focus snapshot");
      const freshlyOpened = !rollback && raw.lastOpen === false && open() && lastOpen;
      if (!freshlyOpened) {
        ever = raw.ever as boolean;
        animated = raw.animated as boolean;
        lastOpen = raw.lastOpen as boolean;
        completed = raw.completed as boolean;
        bookmark = nextBookmark;
        trigger = null;
      }
      origin = raw.origin;
      panelMotion.restore(raw.panel);
      maskMotion.restore(raw.mask);
      restoreTrigger = true;
      try {
        paint();
      } finally {
        restoreTrigger = false;
      }
    }
    function transact(action: () => void) {
      if (busy || disposed || owner.signal.aborted) return;
      const saved = snapshot(),
        restoreParent = parent()?.checkpoint(),
        original = portal,
        originalHolder = holder,
        originalParent = portal?.parentNode,
        originalNext = portal?.nextSibling,
        originalHolderNext = holder?.nextSibling,
        originalTrigger = trigger,
        dom = portal ? checkpointDOM(portal) : () => {},
        models = context.models.snapshot(),
        focus = captureFocus(),
        native = context.checkpointNative(),
        escapes = checkpointEscapes(root),
        unlock = lock?.checkpoint(),
        scrollUndo = scroll.checkpoint(),
        order = context.themes.styleOrder(),
        owned = portal ? context.captureTree(portal) : new Map<string, InstanceSnapshot>(),
        regions = portal ? context.checkpointRegions(portal) : () => {};
      const batch = context.models.batch(),
        publication = context.events.publication();
      busy = true;
      try {
        action();
        batch.commit();
      } catch (error) {
        restoreParent?.();
        const errors = [error],
          attempt = (work: () => void) => {
            try {
              work();
            } catch (cause) {
              errors.push(cause);
            }
          };
        if (portal && portal !== original) attempt(destroyPortal);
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
          attempt(dom);
          if (portal !== original) {
            portal = original;
            holder = originalHolder;
            attempt(attach);
          }
        }
        trigger = originalTrigger;
        attempt(() => load(saved, true));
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
        if (errors.length > 1) throw new AggregateError(errors, "modal: rollback failed");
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
    owner.cleanup(
      registerFocusControl(root, {
        focus: () => panel?.focus({ preventScroll: true }),
        blur: () => panel?.blur(),
      }),
    );
    owner.cleanup(
      context.models.subscribe(() => {
        if (ready && !busy) transact(paint);
      }),
    );
    document.addEventListener(
      "antgo:theme-change",
      () => {
        if (ready) run(paint);
      },
      { signal: owner.signal },
    );
    owner.cleanup(() => {
      disposed = true;
      releaseEscape?.();
      releaseEscape = undefined;
      destroyPortal();
    });
    owner.cleanup(
      observeModalParent(root, () => {
        if (ready) transact(paint);
      }),
    );
    paint();
    ready = true;
    // The Region enumerates logical descendants before restore. A panel
    // created by restore itself needs its children restored here.
    let needsOwnedRestore = false;
    return {
      update: () => transact(paint),
      snapshot,
      restore: (value) => {
        const mounted = portal;
        transact(() => load(value));
        needsOwnedRestore = mounted !== portal;
      },
      restoreOwned: (snapshots) => {
        if (!needsOwnedRestore) return;
        needsOwnedRestore = false;
        if (portal) context.restoreTree(portal, snapshots);
      },
      afterMount: () => {
        if (ready) transact(paint);
      },
    };
  });
