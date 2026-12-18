// Navigation, item visibility and operation menu adapted from @rc-component/tabs 2.0.0 (MIT).

import { measureAlign } from "../../internal/browser/floating/measure";
import {
  type JSONValue,
  parseTabsConfig,
  type TabsConfig,
  type ValueBinding,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  type InstanceSnapshot,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import {
  createAsyncContent,
  validateAsyncContent,
} from "../../internal/browser/shared/async-content";
import { componentPrefix, configuration } from "../../internal/browser/shared/configuration";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import {
  domSnapshot,
  mountDOMEvents,
  validateDOMEvents,
} from "../../internal/browser/shared/dom-events";
import { captureFocus, captureSelections, restoreFocus } from "../../internal/browser/shared/focus";
import { linkPortal, logicalParent } from "../../internal/browser/shared/logical-tree";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  ownMutableStyle,
  ownSemanticStyle,
  quote,
  semanticCSS,
  validateCSSProperty,
} from "../../internal/browser/shared/semantic-styles";
import { sha256 } from "../../internal/browser/shared/sha256";
import { ownSharedStyle, prefixCSS } from "../../internal/browser/shared/shared-styles";
import { cssValue } from "../../internal/browser/theme/css";
import rules from "../../internal/schema/tabsstyles/rules.json";

import { tabMotion } from "./motion";
import { bindTabScroll } from "./scroll";

function owned(root: HTMLElement, name: string): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(`[data-antgo-tabs-${name}]`)].filter(
    (n) => n.closest('[data-antgo-component="tabs"]') === root,
  );
}
function required(root: HTMLElement, name: string): HTMLElement {
  const n = owned(root, name);
  if (n.length !== 1 || n[0]?.getAttribute(`data-antgo-tabs-${name}`) !== root.id)
    throw Error(`tabs: invalid ${name} owner`);
  return n[0] as HTMLElement;
}
function declarations(style: Record<string, string>, order = Object.keys(style)): string {
  if (
    order.length !== Object.keys(style).length ||
    new Set(order).size !== order.length ||
    order.some((k) => !Object.hasOwn(style, k))
  )
    throw Error("tabs: invalid declaration order");
  return order
    .map((k) => {
      const v = style[k];
      if (v === undefined) throw Error("tabs: missing style value");
      validateCSSProperty(k);
      return `${k}:${cssValue(v)};`;
    })
    .join("");
}
function read(root: HTMLElement) {
  const c = parseTabsConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  componentPrefix(root);
  configuration({ prefixCls: c.rootPrefix, iconPrefixCls: c.iconPrefix });
  validateDOMEvents(c.events);
  if (
    root.tagName !== "DIV" ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoSemanticState !== "static" ||
    c.semantics.length !== 1 ||
    c.semantics[0]?.key !== "static"
  )
    throw Error("tabs: invalid root");
  declarations(c.more.style);
  const keys = new Set<string>();
  for (const item of c.items) {
    validateAsyncContent(item.contentSource);
    if (keys.has(item.key)) throw Error("tabs: duplicate key");
    keys.add(item.key);
    declarations(item.style);
  }
  const tabs = owned(root, "tab"),
    buttons = owned(root, "button"),
    sources = [
      ...root.querySelectorAll<HTMLTemplateElement>(":scope > template[data-antgo-tabs-source]"),
    ];
  if (
    tabs.length !== c.items.length ||
    buttons.length !== tabs.length ||
    sources.length !== tabs.length
  )
    throw Error("tabs: item/source count mismatch");
  for (const [i, node] of tabs.entries()) {
    const item = c.items[i],
      button = buttons[i],
      source = sources[i];
    if (
      !item ||
      !button ||
      !source ||
      node.dataset.antgoTabsTab !== String(i) ||
      button.parentElement !== node ||
      button.dataset.antgoTabsButton !== String(i) ||
      source.dataset.antgoTabsSource !== String(i) ||
      source.content.children.length !== 1 ||
      source.content.firstElementChild?.getAttribute("data-antgo-tabs-pane") !== String(i)
    )
      throw Error("tabs: invalid item ownership");
    validatePreparedContent(source.content);
  }
  for (const t of root.querySelectorAll<HTMLTemplateElement>(
    ":scope > template[data-antgo-tabs-menu-source], :scope > template[data-antgo-tabs-overlay]",
  ))
    validatePreparedContent(t.content);
  const menuSources = [
      ...root.querySelectorAll<HTMLTemplateElement>(
        ":scope > template[data-antgo-tabs-menu-source]",
      ),
    ],
    overlays = [
      ...root.querySelectorAll<HTMLTemplateElement>(":scope > template[data-antgo-tabs-overlay]"),
    ];
  if (
    menuSources.length !== c.items.length ||
    menuSources.some((n, i) => n.dataset.antgoTabsMenuSource !== String(i)) ||
    overlays.length !== (c.more.customOverlay ? 1 : 0) ||
    overlays.some((n) => n.dataset.antgoTabsOverlay !== root.id)
  )
    throw Error("tabs: invalid prepared menu ownership");
  for (const overlay of overlays) {
    const controls = overlay.content.querySelectorAll("[data-antgo-tabs-search]");
    if (
      controls.length > 1 ||
      (controls.length &&
        (!overlay.content.querySelector('[role="listbox"][data-menu-list]') ||
          controls[0]?.querySelectorAll("input").length !== 1))
    )
      throw Error("tabs: popup search requires one input and a menu");
  }
  const checkPane = (node: Element | null, i: number) => {
    const item = c.items[i];
    if (
      !node ||
      !item ||
      node.tagName !== "DIV" ||
      node.id !== `${root.id}-panel-${item.key}` ||
      node.getAttribute("role") !== "tabpanel" ||
      node.getAttribute("data-antgo-semantic-part-owner") !== root.id ||
      node.getAttribute("data-antgo-tabs-pane") !== String(i) ||
      node.hasAttribute("data-antgo-component")
    )
      throw Error("tabs: invalid panel ownership");
  };
  for (const [i, node] of sources.entries()) checkPane(node.content.firstElementChild, i);
  const live = new Set<number>();
  for (const node of required(root, "body").children) {
    if (node.getAttribute("data-antgo-tabs-popup") === root.id && logicalParent(node) === root)
      continue;
    const i = Number(node.getAttribute("data-antgo-tabs-pane"));
    if (live.has(i)) throw Error("tabs: duplicate live pane");
    checkPane(node, i);
    live.add(i);
  }
  for (const [i, button] of buttons.entries()) {
    const item = c.items[i];
    if (
      !item ||
      button.getAttribute("role") !== "tab" ||
      button.id !== `${root.id}-tab-${item.key}` ||
      button.getAttribute("aria-controls") !== `${root.id}-panel-${item.key}`
    )
      throw Error("tabs: invalid tab ownership");
  }
  for (const n of ["nav", "wrap", "list", "body", "ink", "more", "operations"]) required(root, n);
  if (
    c.indicator.scale?.min !== undefined &&
    c.indicator.scale.max !== undefined &&
    c.indicator.scale.min > c.indicator.scale.max
  )
    throw Error("tabs: inverted indicator limits");
  if (c.indicator.size !== undefined && c.indicator.scale)
    throw Error("tabs: two indicator size owners");
  for (const actions of [c.more.trigger, c.more.showAction, c.more.hideAction])
    if (actions.some((a) => !["hover", "click", "focus", "contextMenu"].includes(a)))
      throw Error("tabs: invalid More trigger");
  if (c.more.enterDelay < 0 || c.more.leaveDelay < 0) throw Error("tabs: invalid More delay");
  semanticCSS(
    root.id,
    c.semantics,
    [
      "root",
      "item",
      "remove",
      "indicator",
      "body",
      "content",
      "header",
      "popup.root",
      "operations",
    ],
    { ownedParts: true, ownerWeight: 4 },
  );
  return c;
}
function binding(
  context: ComponentContext,
  b: ValueBinding,
  kind: "string" | "boolean",
): string | boolean {
  const s = context.models.source(b);
  if (s.codec.kind !== kind || s.codec.nullable || typeof s.value !== kind)
    throw Error("tabs: invalid model codec");
  return s.value as string | boolean;
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  const c = read(root);
  if (c.binding) binding(context, c.binding, "string");
  if (c.more.binding) binding(context, c.more.binding, "boolean");
};
type Saved = {
  key: string;
  present: boolean;
  controlled: boolean;
  innerKey: string;
  innerPresent: boolean;
  itemKeys: string;
  visited: string[];
  index: number;
  open: boolean;
  selectedKey: string | null;
  transform: number;
  motions: { key: string; state: JSONValue }[];
  popupMotion: JSONValue;
};
function saved(v: unknown): Saved {
  if (
    !isRecord(v) ||
    typeof v.key !== "string" ||
    typeof v.present !== "boolean" ||
    typeof v.controlled !== "boolean" ||
    typeof v.innerKey !== "string" ||
    typeof v.innerPresent !== "boolean" ||
    typeof v.itemKeys !== "string" ||
    !Array.isArray(v.visited) ||
    v.visited.some((x) => typeof x !== "string") ||
    typeof v.index !== "number" ||
    !Number.isInteger(v.index) ||
    typeof v.open !== "boolean" ||
    (v.selectedKey !== null && typeof v.selectedKey !== "string") ||
    typeof v.transform !== "number" ||
    !Array.isArray(v.motions) ||
    v.motions.some((entry) => !isRecord(entry) || typeof entry.key !== "string") ||
    !Number.isFinite(v.transform)
  )
    throw Error("tabs: invalid snapshot");
  return v as Saved;
}
const projected = new WeakMap<HTMLElement, Node[]>();
const retained = new WeakMap<
  HTMLElement,
  {
    descriptor: string;
    state: JSONValue;
    owned: Map<string, InstanceSnapshot>;
    selection: () => void;
    portal: HTMLElement | undefined;
  }
>();
export function project(
  root: HTMLElement,
  previous: JSONValue | undefined,
  context: ComponentContext,
  preserve: boolean,
): void {
  if (root.isConnected) return;
  const c = read(root),
    body = required(root, "body");
  let original = projected.get(root);
  if (!original) {
    original = [...body.childNodes];
    projected.set(root, original);
  }
  body.replaceChildren(...original.map((n) => n.cloneNode(true)));
  let key = c.activeKey,
    present = c.activePresent,
    visited = new Set<string>();
  if (preserve && previous !== undefined) {
    const s = saved(previous);
    if (!c.controlled) {
      key = s.innerKey;
      present = s.innerPresent;
      if (!c.items.some((it) => present && it.key === key)) {
        key = c.items[Math.max(0, Math.min(s.index, c.items.length - 1))]?.key ?? "";
        present = c.items.length > 0;
      }
    }
    visited = new Set(s.visited);
  }
  if (c.binding) key = String(binding(context, c.binding, "string"));
  body.replaceChildren();
  for (const [i, it] of c.items.entries()) {
    if ((present && it.key === key) || it.forceRender || (visited.has(it.key) && !it.destroy)) {
      const source = root.querySelector<HTMLTemplateElement>(
        `:scope > template[data-antgo-tabs-source="${i}"]`,
      );
      if (!source) throw Error("tabs: missing projected pane");
      body.append(source.content.cloneNode(true));
    }
  }
  root.dataset.antgoTabsActive = key;
  root.dataset.antgoTabsPresent = String(present);
}
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const c = read(root),
      prefix = componentPrefix(root),
      sem = c.semantics[0];
    const loadBody = createAsyncContent(root, context, owner.signal);
    if (!sem) throw Error("tabs: missing semantic state");
    const popupSemanticStyle = sem.styles.find((s) => s.part === "popup.root"),
      popupRemoveStyle = sem.styles.find((s) => s.part === "remove");
    owner.cleanup(
      ownSharedStyle(
        root,
        `antgo-tabs-style-${sha256(new TextEncoder().encode(`${prefix}\0${c.rootPrefix}\0${c.iconPrefix}`))}`,
        prefixCSS(rules.parts, prefix, c.iconPrefix, c.rootPrefix),
      ),
    );
    owner.cleanup(
      ownSemanticStyle(
        root,
        semanticCSS(
          root.id,
          c.semantics,
          [
            "root",
            "item",
            "remove",
            "indicator",
            "body",
            "content",
            "header",
            "popup.root",
            "operations",
          ],
          { ownedParts: true, ownerWeight: 4 },
        ),
      ),
    );
    owner.cleanup(context.themes.registerComponentVariables(root, "Tabs", prefix));
    const sheet = ownMutableStyle(root, "tabs", "/* tabs geometry */");
    owner.cleanup(sheet.dispose);
    context.events.devWarning(root, c.warnings);
    mountDOMEvents(root, c.events, context, owner.signal);
    const nav = required(root, "nav"),
      wrap = required(root, "wrap"),
      list = required(root, "list"),
      body = required(root, "body"),
      more = required(root, "more") as HTMLButtonElement,
      operations = required(root, "operations"),
      tabs = owned(root, "tab"),
      buttons = owned(root, "button");
    const sources = [
      ...root.querySelectorAll<HTMLTemplateElement>(":scope > template[data-antgo-tabs-source]"),
    ];
    const panes = () =>
      [...body.children].filter(
        (n): n is HTMLElement => n instanceof HTMLElement && n.hasAttribute("data-antgo-tabs-pane"),
      );
    let active = root.dataset.antgoTabsActive ?? c.activeKey,
      present = root.dataset.antgoTabsPresent
        ? root.dataset.antgoTabsPresent === "true"
        : c.activePresent,
      visited = new Set(panes().map((n) => c.items[Number(n.dataset.antgoTabsPane)]?.key ?? "")),
      innerKey = c.initialKey,
      innerPresent = c.initialPresent,
      activeIndex = c.items.findIndex((it) => present && it.key === active),
      reconciled: string | undefined;
    // The native reset effect depends on visible key, joined item keys and index,
    // not every paint or every inner-state proposal while controlled.
    const itemKeys = c.items.map((it) => it.key).join("_");
    const previousOwner = retained.get(root);
    let reusablePortal =
      previousOwner && previousOwner.descriptor === root.dataset.antgoProps
        ? previousOwner.portal
        : undefined;
    let transform = 0,
      moving = false,
      publishedTransform = 0,
      hidden: number[] = [],
      open = false,
      selected = -1,
      popup: HTMLElement | undefined,
      unlink: (() => void) | undefined,
      surface: (() => void) | undefined,
      css = "",
      popupCSS = "",
      measureCSS = "",
      timer: number | undefined,
      raf = 0,
      busy = false;
    const horizontal = c.placement === "top" || c.placement === "bottom";
    const selector = `[data-antgo-tabs-popup="${quote(root.id)}"]`;
    const actualOpen = () => {
      if (c.more.binding) return Boolean(binding(context, c.more.binding, "boolean"));
      if (c.more.controlled) return c.more.visible;
      return hidden.length > 0 && open;
    };
    const write = () =>
      sheet.write(
        css +
          popupCSS +
          measureCSS +
          (popupMotion.leaving() ? `${selector}{pointer-events:none;}` : "") ||
          "/* tabs geometry */",
      );
    const emit = (name: string, b: TabsConfig["onChange"], value: JSONValue) => {
      if (b) context.events.emit(root, name, b, value);
    };
    const effective = () => {
      if (c.binding) {
        const next = String(binding(context, c.binding, "string"));
        if (!present || next !== active) {
          innerKey = next;
          innerPresent = true;
        }
        active = next;
        present = true;
      }
    };
    const motionEnabled = () =>
      context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token.motion !== false;
    const popupMotion = tabMotion(
      {
        signal: owner.signal,
        name: () => c.more.motion,
        enabled: motionEnabled,
        commit: (action) =>
          guard(() => {
            action();
            paintPopup();
          }),
      },
      false,
    );
    const paneMotions = c.paneAnimated
      ? c.items.map((item) =>
          tabMotion(
            {
              signal: owner.signal,
              name: () => `${prefix}-switch`,
              enabled: motionEnabled,
              appear: () => false,
              commit: (action) =>
                guard(() => {
                  action();
                  panePaint();
                }),
            },
            present && item.key === active,
          ),
        )
      : [];
    const panePaint = () => {
      effective();
      const dependency = JSON.stringify([active, present, itemKeys, activeIndex]);
      if (dependency !== reconciled) {
        let nextIndex = c.items.findIndex((it) => present && it.key === active);
        if (nextIndex < 0) {
          nextIndex = Math.max(0, Math.min(activeIndex, c.items.length - 1));
          const fallback = c.items[nextIndex];
          innerKey = fallback?.key ?? "";
          innerPresent = fallback !== undefined;
        }
        activeIndex = nextIndex;
        reconciled = JSON.stringify([active, present, itemKeys, activeIndex]);
      }
      root.dataset.antgoTabsActive = active;
      root.dataset.antgoTabsPresent = String(present);
      for (const [i, it] of c.items.entries()) {
        const isActive = present && it.key === active;
        let pane = panes().find((n) => n.dataset.antgoTabsPane === String(i));
        tabs[i]?.classList.toggle(`${prefix}-tab-active`, isActive);
        buttons[i]?.setAttribute("aria-selected", String(isActive));
        if (!it.disabled) buttons[i]?.setAttribute("tabindex", isActive ? "0" : "-1");
        tabs[i]
          ?.querySelector("[data-antgo-tabs-remove]")
          ?.setAttribute("tabindex", isActive ? "0" : "-1");
        if (isActive) visited.add(it.key);
        const motion = paneMotions[i];
        motion?.sync(isActive);
        const keep =
          isActive || motion?.displayed() || it.forceRender || (visited.has(it.key) && !it.destroy);
        if (keep && !pane) {
          const fragment = sources[i]?.content.cloneNode(true) as DocumentFragment | undefined;
          if (!fragment) throw Error("tabs: missing pane source");
          for (const id of validatePreparedContent(fragment).keys())
            if (document.getElementById(id)) throw Error(`tabs: prepared ID conflict ${id}`);
          pane = fragment.firstElementChild as HTMLElement;
          const next = panes().find((n) => Number(n.dataset.antgoTabsPane) > i);
          body.insertBefore(fragment, next ?? null);
          context.mountOwned(pane);
        }
        if (!keep && pane) {
          context.destroyOwned(pane);
          pane.remove();
          pane = undefined;
          visited.delete(it.key);
        }
        motion?.paint(pane);
        if (pane) {
          if (isActive) delete pane.dataset.antgoTabsInitialHidden;
          pane.classList.toggle(
            `${prefix}-content-hidden`,
            !isActive && !motion?.leaving() && !pane.hasAttribute("data-antgo-tabs-initial-hidden"),
          );
          pane.classList.toggle(`${prefix}-content-active`, isActive);
          pane.setAttribute("aria-hidden", String(!isActive));
          pane.tabIndex = isActive && it.hasBody ? 0 : -1;
        }
      }
      const item = present ? c.items.find((it) => it.key === active) : undefined;
      const activePane = panes().find((node) => node.getAttribute("aria-hidden") === "false");
      loadBody(item?.contentSource, activePane);
    };
    function transact(run: () => void) {
      if (busy) throw Error("tabs: reentrant transition");
      const oldPopup = popup,
        oldPopupParent = popup?.parentNode,
        oldPopupNext = popup?.nextSibling,
        popupDOM = popup ? checkpointDOM(popup) : undefined,
        popupSnapshots = popup ? context.captureTree(popup) : undefined,
        popupRegions = popup ? context.checkpointRegions(popup) : undefined;
      const old = panes(),
        snap = new Map<string, InstanceSnapshot>(),
        undos = old.map((n) => context.checkpointRegions(n)),
        dom = checkpointDOM(root),
        model = context.models.snapshot(),
        focus = captureFocus(),
        order = context.themes.styleOrder(),
        native = context.checkpointNative(),
        undoMotions = [popupMotion, ...paneMotions].map((motion) => motion.checkpoint()),
        oldCSS = sheet.read(),
        before = {
          active,
          present,
          innerKey,
          innerPresent,
          activeIndex,
          reconciled,
          visited: new Set(visited),
          transform,
          moving,
          publishedTransform,
          hidden: [...hidden],
          open,
          selected,
          css,
          popupCSS,
          measureCSS,
        };
      for (const n of old) for (const [k, s] of context.captureTree(n)) snap.set(k, s);
      const batch = context.models.batch(),
        pub = context.events.publication();
      busy = true;
      try {
        run();
        batch.commit();
      } catch (error) {
        const errors: unknown[] = [error],
          attempt = (f: () => void) => {
            try {
              f();
            } catch (e) {
              errors.push(e);
            }
          };
        // Restore both physical root and its logically owned portal as one transaction.
        if (popup) attempt(closePopup);
        for (const n of panes()) if (!old.includes(n)) attempt(() => context.destroyOwned(n));
        attempt(() => context.models.restore(model));
        for (const undo of undos) attempt(undo);
        attempt(dom);
        ({
          active,
          present,
          innerKey,
          innerPresent,
          activeIndex,
          reconciled,
          visited,
          transform,
          moving,
          publishedTransform,
          hidden,
          open,
          selected,
          css,
          popupCSS,
          measureCSS,
        } = before);
        for (const n of old) {
          attempt(() => context.mountOwned(n));
          attempt(() => context.restoreTree(n, snap));
        }
        if (oldPopup && oldPopupParent) {
          attempt(() => {
            popup = oldPopup;
            oldPopupParent.insertBefore(
              oldPopup,
              oldPopupNext?.parentNode === oldPopupParent ? oldPopupNext : null,
            );
          });
          if (popupRegions) attempt(popupRegions);
          if (popupDOM) attempt(popupDOM);
          attempt(() => attachPopup(oldPopup));
          attempt(() => context.mountOwned(oldPopup));
          if (popupSnapshots) attempt(() => context.restoreTree(oldPopup, popupSnapshots));
        }
        attempt(() => sheet.write(oldCSS));
        for (const undo of undoMotions) attempt(undo);
        attempt(() => batch.rollback());
        attempt(() => context.models.refresh());
        attempt(() => restoreFocus(focus));
        attempt(() => pub.rollback());
        attempt(() => context.themes.restoreStyleOrder(order));
        attempt(native);
        if (errors.length > 1) throw new AggregateError(errors, "tabs: transition rollback failed");
        throw error;
      } finally {
        busy = false;
      }
      pub.commit();
    }
    const chooseUnsafe = (i: number, event: Event) => {
      const it = c.items[i];
      if (!it || it.disabled) return;
      const run = () => {
        emit("tabs.tabClick", c.onTabClick, {
          key: it.key,
          event: domSnapshot(
            event.currentTarget instanceof Element ? event.currentTarget : (buttons[i] ?? root),
            event,
          ),
        });
        const old = active;
        innerKey = it.key;
        innerPresent = true;
        if (c.binding) {
          context.models.write(c.binding, it.key);
        } else if (!c.controlled) {
          active = it.key;
          present = true;
        }
        panePaint();
        if (old !== it.key) {
          emit("tabs.change", c.onChange, { key: it.key });
          emit("card.tabChange", c.cardTabChange, { key: it.key });
        }
        measure(true);
      };
      if (busy) run();
      else transact(run);
    };
    const guard = (run: () => void) => {
      try {
        if (busy) run();
        else transact(run);
      } catch (error) {
        context.report(error);
      }
    };
    const choose = (i: number, event: Event) => {
      if (busy) {
        chooseUnsafe(i, event);
        return;
      }
      try {
        chooseUnsafe(i, event);
      } catch (error) {
        context.report(error);
      }
    };
    const edit = (i: number | undefined, event: Event) => {
      if (c.kind !== "editable-card") return;
      const it = i === undefined ? undefined : c.items[i];
      if (i !== undefined && !it?.removable) return;
      event.preventDefault();
      event.stopPropagation();
      const data: Record<string, JSONValue> = {
        action: i === undefined ? "add" : "remove",
        event: domSnapshot(
          event.currentTarget instanceof Element ? event.currentTarget : root,
          event,
        ),
      };
      if (it) data.key = it.key;
      emit("tabs.edit", c.onEdit, data);
      if (i !== undefined) {
        const enabled = c.items
          .map((it, index) => ({ it, index }))
          .filter((v) => !v.it.disabled && v.index !== i);
        const prev = enabled.filter((v) => v.index < i).at(-1) ?? enabled[0];
        if (prev) buttons[prev.index]?.focus();
      }
    };
    const focusTab = (i: number) => {
      const it = c.items[i];
      if (!it) return;
      buttons[i]?.focus({ preventScroll: true });
      measure(false, i);
    };
    let mouse = false;
    for (const [i, button] of buttons.entries()) {
      tabs[i]?.addEventListener("click", (e) => choose(i, e), { signal: owner.signal });
      button.addEventListener(
        "click",
        (e) => {
          e.stopPropagation();
          choose(i, e);
        },
        { signal: owner.signal },
      );
      button.addEventListener(
        "mousedown",
        () => {
          mouse = true;
        },
        { signal: owner.signal },
      );
      button.addEventListener(
        "mouseup",
        () => {
          mouse = false;
        },
        { signal: owner.signal },
      );
      button.addEventListener(
        "focus",
        () =>
          guard(() => {
            if (!mouse) {
              tabs[i]?.classList.add(`${prefix}-tab-focus`);
              const live = document.createElement("div");
              live.setAttribute("aria-live", "polite");
              live.dataset.antgoTabsLive = root.id;
              live.textContent = `Tab ${i + 1} of ${c.items.filter((it) => !it.disabled).length}`;
              button.prepend(live);
            }
            measure(false, i);
            wrap.scrollTop = 0;
            if (!c.rtl) wrap.scrollLeft = 0;
          }),
        { signal: owner.signal },
      );
      button.addEventListener(
        "blur",
        () => {
          tabs[i]?.classList.remove(`${prefix}-tab-focus`);
          for (const n of button.querySelectorAll("[data-antgo-tabs-live]")) n.remove();
        },
        { signal: owner.signal },
      );
      button.addEventListener(
        "keydown",
        (e) => {
          if (c.items[i]?.disabled) return;
          const enabled = c.items.map((it, index) => ({ it, index })).filter((v) => !v.it.disabled);
          let delta = 0,
            target: number | undefined;
          if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) {
            e.preventDefault();
            if (horizontal) {
              if (e.key === "ArrowLeft") delta = c.rtl ? 1 : -1;
              if (e.key === "ArrowRight") delta = c.rtl ? -1 : 1;
            } else {
              if (e.key === "ArrowUp") delta = -1;
              if (e.key === "ArrowDown") delta = 1;
            }
            if (e.key === "Home") target = enabled[0]?.index;
            if (e.key === "End") target = enabled.at(-1)?.index;
            if (delta && enabled.length)
              target =
                enabled[
                  (enabled.findIndex((v) => v.index === i) + delta + enabled.length) %
                    enabled.length
                ]?.index;
            if (target !== undefined) focusTab(target);
          } else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            choose(i, e);
          } else if (e.key === "Delete" || e.key === "Backspace") edit(i, e);
        },
        { signal: owner.signal },
      );
      tabs[i]?.addEventListener(
        "mousedown",
        (e) => {
          if (e.button === 1) edit(i, e);
        },
        { signal: owner.signal },
      );
    }
    for (const n of owned(root, "remove"))
      n.addEventListener("click", (e) => edit(Number(n.dataset.antgoTabsRemove), e), {
        signal: owner.signal,
      });
    for (const n of owned(root, "add"))
      n.addEventListener("click", (e) => edit(undefined, e), { signal: owner.signal });
    const dimension = (n: HTMLElement, axis: "width" | "height") => {
      const r = n.getBoundingClientRect()[axis],
        v = axis === "width" ? n.offsetWidth : n.offsetHeight;
      return Math.abs(r - v) < 1 ? r : v;
    };
    const values = () => {
      const container = list.getBoundingClientRect();
      const geometry = tabs.map((n) => {
        const r = n.getBoundingClientRect(),
          fractional = Math.abs(r.width - n.offsetWidth) < 1;
        return {
          size: dimension(n, horizontal ? "width" : "height"),
          left: fractional ? r.left - container.left : n.offsetLeft,
          top: fractional ? r.top - container.top : n.offsetTop,
        };
      });
      return geometry.map((n) => {
        let start = n.top;
        if (horizontal) {
          start = n.left;
          if (c.rtl) start = (geometry[0]?.left ?? 0) + (geometry[0]?.size ?? 0) - n.left - n.size;
        }
        return { size: n.size, start };
      });
    };
    function edge(start: boolean): string {
      if (!horizontal) return start ? "top" : "bottom";
      if (c.rtl) return start ? "right" : "left";
      return start ? "left" : "right";
    }
    function measure(scroll = false, focus?: number) {
      if (owner.signal.aborted) return;
      const axis = horizontal ? "width" : "height",
        container =
          dimension(nav, axis) -
          [...nav.children]
            .filter(
              (n): n is HTMLElement =>
                n instanceof HTMLElement && n.classList.contains(`${prefix}-extra-content`),
            )
            .reduce((sum, n) => sum + dimension(n, axis), 0),
        content = dimension(list, axis),
        innerAdd = owned(root, "add").find((n) => n.dataset.antgoTabsAdd === "inline"),
        add = innerAdd ? dimension(innerAdd, axis) : 0,
        needs = Math.floor(container) < Math.floor(content),
        visible = needs ? container - dimension(operations, axis) : container - add,
        total = content - add;
      let offset = c.rtl && horizontal ? transform : -transform;
      const entries = values(),
        target = focus ?? c.items.findIndex((it) => present && it.key === active);
      if (scroll || focus !== undefined) {
        const t = entries[target];
        if (t) {
          if (t.start < offset) offset = t.start;
          else if (t.start + t.size > offset + visible) offset = t.start + t.size - visible;
        }
      }
      offset = Math.max(0, Math.min(offset, Math.max(0, total - visible)));
      transform = c.rtl && horizontal ? offset : -offset;
      if (transform !== publishedTransform) {
        let direction = transform > publishedTransform ? "top" : "bottom";
        if (horizontal) direction = transform > publishedTransform ? "left" : "right";
        publishedTransform = transform;
        emit("tabs.scroll", c.onTabScroll, { direction });
      }
      let start = 0,
        end = entries.length;
      for (let i = 0; i < entries.length; i++) {
        const v = entries[i];
        if (v && Math.floor(v.start + v.size) > Math.floor(offset + visible)) {
          end = i - 1;
          break;
        }
      }
      for (let i = entries.length - 1; i >= 0; i--) {
        const v = entries[i];
        if (v && v.start < offset) {
          start = i + 1;
          break;
        }
      }
      if (start > end) {
        start = 0;
        end = -1;
      }
      const next = c.items.map((_, i) => i).filter((i) => i < start || i > end);
      const changed = String(next) !== String(hidden);
      hidden = next;
      operations.classList.toggle(`${prefix}-nav-operations-hidden`, !hidden.length);

      const esc = quote(root.id),
        listSelector = `[data-antgo-tabs-list="${esc}"]`,
        moreSelector = `[data-antgo-tabs-more="${esc}"]`;
      css =
        `${listSelector}{transform:translate(${horizontal ? transform : 0}px,${horizontal ? 0 : transform}px);}` +
        (moving ? `${listSelector.repeat(4)}{transition:none;}` : "") +
        `${moreSelector}{${hidden.length ? "" : "visibility:hidden;order:1;"}${c.gutter === undefined ? "" : `margin-inline-start:${c.gutter}px;`}}`;
      for (const edge of ["left", "right", "top", "bottom"])
        wrap.classList.remove(`${prefix}-nav-wrap-ping-${edge}`);
      if (offset > 0) wrap.classList.add(`${prefix}-nav-wrap-ping-${edge(true)}`);
      if (offset + visible < total) wrap.classList.add(`${prefix}-nav-wrap-ping-${edge(false)}`);
      // Width is computed by the flex layout. Never write inline styles under CSP.
      const indicator = entries[c.items.findIndex((it) => present && it.key === active)];
      if (indicator) {
        const length = indicator.size;
        let size = c.indicator.size ?? length;
        const rule = c.indicator.scale;
        if (rule) {
          size = length * rule.factor + rule.offset;
          if (rule.min !== undefined) size = Math.max(rule.min, size);
          if (rule.max !== undefined) size = Math.min(rule.max, size);
        }
        const align = c.indicator.align;
        let addition = 0;
        if (align === "center") addition = length / 2;
        else if (align === "end") addition = length;
        const pos = indicator.start + addition;
        let side = "top";
        if (horizontal) side = c.rtl ? "right" : "left";
        let translate = "";
        if (align !== "start") {
          let percent = -100;
          if (align === "center") percent = horizontal && c.rtl ? 50 : -50;
          translate = `transform:translate${horizontal ? "X" : "Y"}(${percent}%);`;
        }
        css += `[data-antgo-tabs-ink="${esc}"]{${side}:${pos}px;${horizontal ? "width" : "height"}:${size}px;${translate}}`;
      }
      for (const [i, it] of c.items.entries()) {
        const itemCSS = declarations(it.style);
        css += `${`[data-antgo-semantic-owner="${esc}"]`.repeat(5)}[data-antgo-semantic-state="static"] [data-antgo-tabs-pane="${i}"][data-antgo-semantic-part-owner="${esc}"]{${itemCSS}}`;
        if (c.gutter !== undefined && horizontal && i > 0)
          css += `${`[data-antgo-semantic-owner="${esc}"]`.repeat(3)}[data-antgo-semantic-state="static"] [data-antgo-tabs-tab="${i}"][data-antgo-semantic-part-owner="${esc}"]{${c.rtl ? "margin-right" : "margin-left"}:${c.gutter}px;}`;
      }
      for (const pane of panes())
        if (pane.hasAttribute("data-antgo-tabs-initial-hidden"))
          css += `${`[data-antgo-semantic-owner="${esc}"]`.repeat(5)}[data-antgo-semantic-state="static"] [data-antgo-tabs-pane="${pane.dataset.antgoTabsPane}"][data-antgo-semantic-part-owner="${esc}"]{display:none;}`;
      css += `[data-antgo-semantic-owner="${esc}"] [data-antgo-tabs-add="inline"]{${hidden.length ? "visibility:hidden;" : ""}}`;
      write();
      if (changed && popup) drawMenu();
      if (actualOpen()) paintPopup();
    }
    // More owns its UI state; it reuses the shared floating geometry and portal/theme authorities.
    const popupState = () => open;
    const requestOpen = (next: boolean, event?: Event) =>
      guard(() => {
        if (next === actualOpen()) return;
        if (timer !== undefined) clearTimeout(timer);
        if (c.more.onOpenChange) {
          emit("tabs.more.openChange", c.more.onOpenChange, { open: next });
        } else if (c.more.onChange) {
          emit("tabs.more.visibleChange", c.more.onChange, { visible: next });
        } else {
          open = next;
        }
        if (c.more.binding) context.models.write(c.more.binding, next);
        if (!open) selected = -1;
        paintPopup();
        if (event && next && c.more.autoFocus)
          (
            searchInput() ??
            popup?.querySelector<HTMLElement>('li:not([hidden]):not([aria-disabled="true"])')
          )?.focus();
      });
    const schedule = (next: boolean, event: Event) => {
      if (timer !== undefined) clearTimeout(timer);
      timer = window.setTimeout(
        () => {
          timer = undefined;
          requestOpen(next, event);
        },
        1000 * (next ? c.more.enterDelay : c.more.leaveDelay),
      );
    };
    const has = (action: string, show: boolean) =>
      [...c.more.trigger, ...(show ? c.more.showAction : c.more.hideAction)].includes(action);
    function attachPopup(node: HTMLElement) {
      unlink = linkPortal(node, root);
      const theme = context.themes.graph.require(root.dataset.antgoTheme ?? "");
      surface = context.themes.captureSurface(
        root,
        node,
        theme.definition.id,
        theme.namespace,
        "Tabs",
        prefix,
        selector,
        "popup",
      );
    }
    function closePopup() {
      const node = popup;
      if (!node) return;
      popup = undefined;
      popupMotion.paint(undefined);
      const releaseSurface = surface,
        releaseLink = unlink;
      surface = undefined;
      unlink = undefined;
      popupCSS = "";
      const errors: unknown[] = [];
      for (const action of [
        () => context.destroyOwned(node),
        () => releaseSurface?.(),
        () => releaseLink?.(),
        () => node.remove(),
        write,
      ]) {
        try {
          action();
        } catch (e) {
          errors.push(e);
        }
      }
      if (errors.length) throw new AggregateError(errors, "tabs: popup cleanup failed");
    }
    owner.cleanup(() => {
      if (timer !== undefined) clearTimeout(timer);
      cancelAnimationFrame(raf);
      closePopup();
    });
    const boundOptions = new WeakSet<HTMLElement>();
    const moreMenu = () =>
      popup?.querySelector<HTMLElement>(`[role="listbox"][id="${quote(root.id)}-more-popup"]`);
    const popupPart = (name: string) => `[data-antgo-tabs-${name}="${quote(root.id)}"]`;
    const searchInput = () =>
      popup?.querySelector<HTMLInputElement>(`${popupPart("search")} input`);
    function updateOptions() {
      if (!popup) return;
      for (const count of popup.querySelectorAll(popupPart("count")))
        count.textContent = String(hidden.length);
      const menu = moreMenu();
      if (!menu) return;
      const needle = searchInput()?.value.toLowerCase() ?? "";
      let matching = 0;
      for (const option of menu.querySelectorAll<HTMLElement>(
        ":scope > [data-antgo-tabs-option]",
      )) {
        option.hidden = !!needle && !(option.textContent ?? "").toLowerCase().includes(needle);
        if (!option.hidden) matching++;
        if (option.hidden && Number(option.dataset.antgoTabsOption) === selected) selected = -1;
      }
      for (const empty of popup.querySelectorAll<HTMLElement>(popupPart("empty")))
        empty.hidden = matching > 0;
      if (selected >= 0 && !hidden.includes(selected)) selected = -1;
      paintSelected();
    }
    function enabledOptions() {
      const menu = moreMenu();
      return hidden.filter(
        (i) =>
          !c.items[i]?.disabled &&
          !menu?.querySelector<HTMLElement>(`:scope > [data-antgo-tabs-option="${i}"]`)?.hidden,
      );
    }
    function bindOption(li: HTMLElement, i: number) {
      if (boundOptions.has(li)) return;
      boundOptions.add(li);
      const it = c.items[i];
      if (!it) throw Error("tabs: invalid retained option");
      li.querySelector("[data-antgo-tabs-menu-remove]")?.addEventListener(
        "click",
        (e) => edit(i, e),
        { signal: owner.signal },
      );
      li.addEventListener(
        "click",
        (e) =>
          guard(() => {
            if (it.disabled) return;
            chooseUnsafe(i, e);
            emit("tabs.more.overlayClick", c.more.onClick, domSnapshot(popup ?? root, e));
            requestOpen(false, e);
          }),
        { signal: owner.signal },
      );
      li.addEventListener(
        "mouseenter",
        () => {
          if (!it.disabled) li.classList.add(`${prefix}-dropdown-menu-item-active`);
        },
        { signal: owner.signal },
      );
      li.addEventListener(
        "mouseleave",
        () => li.classList.remove(`${prefix}-dropdown-menu-item-active`),
        { signal: owner.signal },
      );
    }
    function drawMenu() {
      if (!popup) return;
      const menu = moreMenu();
      if (!menu) {
        updateOptions();
        return;
      }
      const retained = new Map<number, HTMLElement>();
      for (const child of [...menu.children]) {
        if (!(child instanceof HTMLElement)) throw Error("tabs: invalid menu child");
        const i = Number(child.dataset.antgoTabsOption);
        if (hidden.includes(i)) {
          retained.set(i, child);
        } else {
          context.destroyOwned(child);
          child.remove();
        }
      }
      for (const i of hidden) {
        const it = c.items[i];
        if (!it) continue;
        const previous = retained.get(i);
        if (previous) {
          bindOption(previous, i);
          menu.append(previous);
          continue;
        }
        const li = document.createElement("li");
        li.dataset.antgoTabsOption = String(i);
        li.id = `${root.id}-more-popup-${it.key}`;
        li.dataset.menuId = li.id;
        li.setAttribute("aria-controls", `${root.id}-panel-${it.key}`);
        li.className = `${prefix}-dropdown-menu-item${it.disabled ? ` ${prefix}-dropdown-menu-item-disabled` : ""}${selected === i ? ` ${prefix}-dropdown-menu-item-selected` : ""}`;
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", String(selected === i));
        if (it.disabled) li.setAttribute("aria-disabled", "true");
        if (!it.disabled) li.tabIndex = -1;
        const span = document.createElement("span");

        const source = root.querySelector<HTMLTemplateElement>(
          `:scope > template[data-antgo-tabs-menu-source="${i}"]`,
        );
        if (!source) throw Error("tabs: missing menu label");
        const clone = source.content.cloneNode(true) as DocumentFragment;
        for (const id of validatePreparedContent(clone).keys())
          if (document.getElementById(id)) throw Error(`tabs: menu ID conflict ${id}`);
        span.append(clone);
        li.append(span);
        if (it.removable) {
          const remove = document.createElement("button");
          remove.type = "button";
          remove.tabIndex = 0;
          remove.className = `${prefix}-dropdown-menu-item-remove ${sem?.classNames.remove ?? ""}`;
          remove.dataset.antgoTabsMenuRemove = root.id;
          remove.setAttribute("aria-label", "remove");
          const original = tabs[i]?.querySelector<HTMLElement>("[data-antgo-tabs-remove]");
          if (original) remove.append(...[...original.childNodes].map((n) => n.cloneNode(true)));
          li.append(remove);
        }
        const ids = validatePreparedContent(li);
        for (const id of ids.keys())
          if (document.getElementById(id)) throw Error(`tabs: menu descendant ID conflict ${id}`);
        bindOption(li, i);
        menu.append(li);
        context.mountOwned(li);
      }
      updateOptions();
    }
    function paintSelected() {
      const menu = moreMenu();
      if (!menu) return;
      for (const li of menu.querySelectorAll<HTMLElement>(":scope > [data-antgo-tabs-option]")) {
        const yes = Number(li.dataset.antgoTabsOption) === selected;
        li.classList.toggle(`${prefix}-dropdown-menu-item-selected`, yes);
        li.setAttribute("aria-selected", String(yes));
        if (yes) li.scrollIntoView(false);
      }
      const item = c.items[selected];
      if (item) menu.setAttribute("aria-activedescendant", `${root.id}-more-popup-${item.key}`);
      else menu.removeAttribute("aria-activedescendant");
    }
    function paintPopup() {
      const visible = actualOpen();
      more.setAttribute("aria-expanded", String(popupState()));
      for (const name of c.more.openClass.split(/\s+/).filter(Boolean))
        more.classList.toggle(name, visible);
      popupMotion.sync(visible);
      if (!visible && !popupMotion.displayed()) {
        if (popup) {
          popupMotion.paint(popup);
          if (c.more.destroy) closePopup();
          else {
            popup.classList.add(`${c.more.prefix}-hidden`);
            popupCSS = `${selector}{display:none;}`;
            write();
          }
        }
        return;
      }
      // Freeze the measured placement during slide motion. The start frame
      // has a zero scale and cannot be used as a floating geometry source.
      if (
        popup &&
        !popup.classList.contains(`${c.more.prefix}-hidden`) &&
        popupMotion.classes().length
      ) {
        popupMotion.paint(popup);
        write();
        paintSelected();
        return;
      }
      if (!popup) {
        const host = c.more.container ? document.querySelector(c.more.container) : document.body;
        if (!(host instanceof HTMLElement)) throw Error("tabs: missing popup container");
        const reused = reusablePortal;
        reusablePortal = undefined;
        popup = reused ?? document.createElement("div");
        if (reused) {
          for (const id of validatePreparedContent(reused).keys())
            if (document.getElementById(id)) throw Error(`tabs: retained popup ID conflict ${id}`);
        }
        popup.className = [
          c.more.prefix,
          `${prefix}-css-var`,
          `${c.more.prefix}-placement-${c.more.placement}`,
          c.more.className,
          c.rtl ? `${prefix}-dropdown-rtl` : "",
          root.dataset.antgoCssVar ?? "",
        ]
          .filter(Boolean)
          .join(" ");
        popup.dataset.antgoTabsPopup = root.id;
        popup.dataset.antgoTheme = root.dataset.antgoTheme ?? "";
        popup.dataset.antgoCssVar = root.dataset.antgoCssVar ?? "";
        popup.dataset.antgoReset = "false";
        const custom = root.querySelector<HTMLTemplateElement>(
          ":scope > template[data-antgo-tabs-overlay]",
        );
        if (!reused && custom) {
          const clone = custom.content.cloneNode(true) as DocumentFragment;
          for (const id of validatePreparedContent(clone).keys())
            if (document.getElementById(id)) throw Error(`tabs: overlay ID conflict ${id}`);
          popup.append(clone);
        } else if (!reused) {
          const menu = document.createElement("ul");
          menu.id = `${root.id}-more-popup`;
          menu.className = `${prefix}-dropdown-menu ${prefix}-dropdown-menu-root ${prefix}-dropdown-menu-vertical`;
          menu.setAttribute("role", "listbox");
          menu.tabIndex = -1;
          menu.dataset.menuList = "true";
          menu.setAttribute("aria-label", "expanded dropdown");
          popup.append(menu);
        }
        if (!reused && c.more.arrow) {
          const arrow = document.createElement("div");
          arrow.dataset.antgoTabsArrow = "";
          arrow.className = `${c.more.prefix}-arrow`;
          popup.prepend(arrow);
        }
        host.append(popup);
        attachPopup(popup);
        drawMenu();
        context.mountOwned(popup);
        if (custom) {
          popup.addEventListener(
            "click",
            (e) => {
              if (e.target instanceof Element && e.target.closest(popupPart("close")))
                requestOpen(false, e);
            },
            { signal: owner.signal },
          );
          popup.addEventListener(
            "input",
            (e) => {
              if (e.target !== searchInput()) return;
              guard(() => {
                updateOptions();
                paintPopup();
              });
            },
            { signal: owner.signal },
          );
          popup.addEventListener(
            "keydown",
            (e) => {
              if (e.isComposing || e.defaultPrevented) return;
              if (e.key === "Escape") {
                e.preventDefault();
                requestOpen(false, e);
                more.focus();
                return;
              }
              const search = searchInput();
              if (
                !search ||
                !(e.target instanceof Element) ||
                (e.target !== search && !e.target.matches("[data-antgo-tabs-option]"))
              )
                return;
              const enabled = enabledOptions();
              if (!enabled.length) return;
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const index = enabled.indexOf(selected);
                const start = index < 0 && e.key === "ArrowUp" ? 0 : index;
                selected =
                  enabled[
                    (start + (e.key === "ArrowDown" ? 1 : -1) + enabled.length) % enabled.length
                  ] ?? -1;
                paintSelected();
                moreMenu()
                  ?.querySelector<HTMLElement>(`[data-antgo-tabs-option="${selected}"]`)
                  ?.focus();
              } else if (e.key === "Enter" || (e.key === " " && e.target !== search)) {
                const item = selected === -1 && enabled.length === 1 ? enabled[0] : selected;
                if (item === undefined || !enabled.includes(item)) return;
                e.preventDefault();
                moreMenu()
                  ?.querySelector<HTMLElement>(`[data-antgo-tabs-option="${item}"]`)
                  ?.click();
              }
            },
            { signal: owner.signal },
          );
        }

        popup.addEventListener(
          "mouseenter",
          (e) => {
            if (has("hover", true) && timer !== undefined) {
              clearTimeout(timer);
              timer = undefined;
            }
            void e;
          },
          { signal: owner.signal },
        );
        popup.addEventListener(
          "mouseleave",
          (e) => {
            if (has("hover", false)) schedule(false, e);
          },
          { signal: owner.signal },
        );
      }
      if (!popup) return;
      popup.classList.remove(`${c.more.prefix}-hidden`);
      if (!popupMotion.classes().length) popupMotion.paint(popup);
      const extra = c.more.stylePresent
        ? declarations(c.more.style)
        : declarations(popupSemanticStyle?.properties ?? {}, popupSemanticStyle?.order);
      popupCSS = `${selector}{position:absolute;left:0;top:0;${c.more.matchWidth ? `min-width:${more.getBoundingClientRect().width}px;` : ""}${extra}}${selector}[data-antgo-floating-measure="start"]{left:0;top:0;}${selector}[data-antgo-floating-measure="mirror"]{left:auto;top:auto;right:0;bottom:0;}`;
      popupCSS += `${selector} [data-antgo-tabs-menu-remove]{${declarations(popupRemoveStyle?.properties ?? {}, popupRemoveStyle?.order)}}`;
      if (searchInput()) popupCSS += `${selector} [data-antgo-tabs-option][hidden]{display:none;}`;
      write();
      const names: Record<string, string[]> = {
        topLeft: ["bl", "tl"],
        top: ["bc", "tc"],
        topRight: ["br", "tr"],
        bottomLeft: ["tl", "bl"],
        bottom: ["tc", "bc"],
        bottomRight: ["tr", "br"],
      };
      const result = measureAlign(
        popup,
        more,
        {
          points: names[c.more.placement] ?? ["tl", "bl"],
          offset: [0, (c.more.arrow ? 8 : 4) * (c.more.placement.startsWith("top") ? -1 : 1)],
          targetOffset: [0, 0],
          adjustX: true,
          adjustY: true,
        },
        {},
        (s) => {
          measureCSS = s;
          write();
        },
      );
      if (result) {
        for (const name of Object.keys(names))
          popup.classList.remove(`${c.more.prefix}-placement-${name}`);
        const matched =
          Object.keys(names).find((name) => String(names[name]) === String(result.align.points)) ??
          c.more.placement;
        popup.classList.add(`${c.more.prefix}-placement-${matched}`);
        popupCSS += `${selector}{left:${result.left}px;top:${result.top}px;}`;
        if (c.more.arrow) {
          const edge = matched.startsWith("top") ? "bottom" : "top";
          popupCSS += `${selector}>[data-antgo-tabs-arrow]{position:absolute;${edge}:-4px;left:${result.arrowX}px;width:8px;height:8px;transform:translateX(-50%) rotate(45deg);background:var(--ant-color-bg-elevated);pointer-events:none;}`;
        }
        write();
      }
      popupMotion.paint(popup);
      paintSelected();
    }
    more.addEventListener(
      "mouseenter",
      (e) => {
        if (has("hover", true)) schedule(true, e);
      },
      { signal: owner.signal },
    );
    more.addEventListener(
      "mouseleave",
      (e) => {
        if (has("hover", false)) schedule(false, e);
      },
      { signal: owner.signal },
    );
    more.addEventListener(
      "click",
      (e) => {
        if (has("click", true)) {
          e.preventDefault();
          requestOpen(!actualOpen(), e);
        }
      },
      { signal: owner.signal },
    );
    more.addEventListener(
      "focus",
      (e) => {
        if (has("focus", true)) requestOpen(true, e);
      },
      { signal: owner.signal },
    );
    more.addEventListener(
      "blur",
      (e) => {
        if (has("focus", false)) requestOpen(false, e);
      },
      { signal: owner.signal },
    );
    more.addEventListener(
      "contextmenu",
      (e) => {
        if (has("contextMenu", true)) {
          e.preventDefault();
          requestOpen(true, e);
        }
      },
      { signal: owner.signal },
    );
    more.addEventListener(
      "keydown",
      (e) =>
        guard(() => {
          if (["Enter", " ", "ArrowDown"].includes(e.key) && !open) {
            e.preventDefault();
            open = true;
            paintPopup();
            return;
          }
          if (!open) return;
          const enabled = enabledOptions();
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const index = enabled.indexOf(selected);
            selected =
              enabled[
                (index + (e.key === "ArrowDown" ? 1 : -1) + enabled.length) % enabled.length
              ] ?? -1;
            paintSelected();
          } else if (e.key === "Escape") {
            e.preventDefault();
            open = false;
            selected = -1;
            paintPopup();
          } else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (selected !== -1) choose(selected, e);
          }
        }),
      { signal: owner.signal },
    );
    document.addEventListener(
      "mousedown",
      (e) => {
        if (
          actualOpen() &&
          e.target instanceof Node &&
          !more.contains(e.target) &&
          !popup?.contains(e.target) &&
          has("click", false)
        )
          requestOpen(false, e);
      },
      { signal: owner.signal },
    );
    bindTabScroll(
      wrap,
      owner.signal,
      (dx, dy) => {
        if (!hidden.length) return false;
        guard(() => {
          moving = true;
          transform += horizontal ? dx : dy;
          measure();
        });
        return true;
      },
      () =>
        guard(() => {
          moving = false;
          measure();
        }),
    );
    const ro = new ResizeObserver(() => {
      if (owner.signal.aborted) return;
      try {
        transact(() => measure(true));
      } catch (e) {
        context.report(e);
      }
    });
    ro.observe(nav);
    ro.observe(list);
    for (const tab of tabs) ro.observe(tab);
    owner.cleanup(() => ro.disconnect());
    const update = () => {
      if (busy) return;
      transact(() => {
        panePaint();
        measure(true);
        paintPopup();
      });
    };
    owner.cleanup(
      context.models.subscribe(
        (changes) => {
          if (
            (c.binding && changes.has(c.binding.model)) ||
            (c.more.binding && changes.has(c.more.binding.model))
          )
            update();
        },
        [c.binding, c.more.binding],
      ),
    );
    effective();
    panePaint();
    raf = requestAnimationFrame(() => {
      try {
        transact(() => {
          if (!c.controlled && !c.items.some((it) => present && it.key === active)) {
            active = innerKey;
            present = innerPresent;
            panePaint();
          }
          measure(true);
          paintPopup();
        });
      } catch (e) {
        context.report(e);
      }
    });
    const snapshot = () => ({
      key: active,
      present,
      controlled: c.controlled,
      innerKey,
      innerPresent,
      itemKeys,
      visited: [...visited],
      index: activeIndex,
      open,
      selectedKey: c.items[selected]?.key ?? null,
      transform,
      motions: paneMotions.map((motion, i) => {
        const item = c.items[i];
        if (!item) throw Error("tabs: missing motion owner");
        return { key: item.key, state: motion.snapshot() };
      }),
      popupMotion: popupMotion.snapshot(),
    });
    const load = (v: JSONValue) => {
      const s = saved(v);
      transact(() => {
        activeIndex = s.index;
        innerKey = s.innerKey;
        innerPresent = s.innerPresent;
        if (!c.controlled) {
          active = innerKey;
          present = innerPresent;
          if (!c.items.some((it) => present && it.key === active)) {
            active = c.items[Math.max(0, Math.min(s.index, c.items.length - 1))]?.key ?? "";
            present = c.items.length > 0;
            innerKey = active;
            innerPresent = present;
          }
        } else if (!s.controlled || s.key !== active || s.present !== present) {
          innerKey = active;
          innerPresent = present;
        }
        reconciled =
          s.key === active && s.present === present && s.itemKeys === itemKeys
            ? JSON.stringify([active, present, itemKeys, activeIndex])
            : undefined;
        visited = new Set(s.visited);
        open = s.open;
        selected = c.items.findIndex((it) => it.key === s.selectedKey);
        transform = s.transform;
        publishedTransform = transform;
        for (const [i, motion] of paneMotions.entries()) {
          const entry = s.motions.find((entry) => entry.key === c.items[i]?.key);
          if (entry) motion.restore(entry.state);
        }
        popupMotion.restore(s.popupMotion, false);
        panePaint();
        measure(false);
        paintPopup();
      });
    };
    let initialized = false;
    owner.cleanup(() => {
      if (!initialized) return;
      const previous = retained.get(root);
      context.events.onRollback(() => {
        if (previous) retained.set(root, previous);
        else retained.delete(root);
      });
      retained.set(root, {
        descriptor: root.dataset.antgoProps ?? "",
        state: snapshot(),
        owned: context.captureTree(root),
        selection: (() => {
          const rootSelection = captureSelections(root),
            popupSelection = popup ? captureSelections(popup) : () => {};
          return () => {
            rootSelection();
            popupSelection();
          };
        })(),
        portal: popup,
      });
    });
    return {
      update,
      snapshot,
      restore: load,
      afterMount: () => {
        if (initialized) return;
        initialized = true;
        const previous = retained.get(root);
        if (previous && previous.descriptor === root.dataset.antgoProps) {
          context.events.onRollback(() => retained.set(root, previous));
          load(previous.state);
          context.restoreTree(root, previous.owned);
          previous.selection();
          retained.delete(root);
        }
      },
    };
  });
