import { type JSONValue, parseDropdownConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import {
  observeDropdownParent,
  readDropdownParent,
} from "../../internal/browser/shared/dropdown-parent";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { registerFocusControl } from "../../internal/browser/shared/focus-control";
import { equalJSON } from "../../internal/browser/shared/json";
import { logicalContains } from "../../internal/browser/shared/logical-tree";
import { registerMenuParent } from "../../internal/browser/shared/menu-parent";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { isRecord } from "../../internal/browser/shared/schema";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import { logicalValue, storedValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { acceptsTriggerClick } from "../../internal/browser/shared/trigger-control";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/dropdownstyles/rules.json";
import { accessibilityKey, dropdownActions } from "./logic";
import { createDropdownPopup } from "./popup";

const projections = new WeakMap<HTMLElement, JSONValue>();
function read(root: HTMLElement, context: ComponentContext) {
  const config = parseDropdownConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    prefix = componentPrefix(root);
  if (
    !(root instanceof HTMLTemplateElement) ||
    root.dataset.antgoDropdownSource !== root.id ||
    config.semantics.length !== 1 ||
    config.semantics[0]?.key !== "static"
  )
    throw Error("dropdown: invalid source");
  const scope = root.getRootNode(),
    matches =
      scope instanceof Document || scope instanceof DocumentFragment || scope instanceof Element
        ? scope.querySelectorAll<HTMLElement>(
            `[data-antgo-dropdown-trigger="${CSS.escape(root.id)}"]`,
          )
        : [];
  const trigger = matches[0];
  if (matches.length !== 1 || !(trigger instanceof HTMLElement) || trigger.id !== config.triggerId)
    throw Error("dropdown: missing forwarded trigger");
  if (
    config.triggers.some((value) => !["hover", "click", "contextMenu"].includes(value)) ||
    ![
      "top",
      "topLeft",
      "topRight",
      "bottom",
      "bottomLeft",
      "bottomRight",
      "left",
      "leftTop",
      "leftBottom",
      "right",
      "rightTop",
      "rightBottom",
    ].includes(config.placement) ||
    ![config.enterDelay, config.leaveDelay].every(Number.isFinite)
  )
    throw Error("dropdown: invalid trigger/placement/delay");
  for (const align of [config.align, config.overflow]) {
    if (!align) continue;
    if (
      align.points &&
      (align.points.length !== 2 || align.points.some((point) => !/^([tbc][lrc])$/.test(point)))
    )
      throw Error("dropdown: invalid align points");
    for (const offsets of [align.offset, align.targetOffset])
      if (
        offsets &&
        (offsets.length !== 2 ||
          offsets.some(
            (value) =>
              !["number", "string"].includes(typeof value) ||
              !Number.isFinite(parseFloat(String(value))),
          ))
      )
        throw Error("dropdown: invalid align offset");
    for (const value of [align.adjustX, align.adjustY, align.shiftX, align.shiftY])
      if (
        value !== undefined &&
        typeof value !== "boolean" &&
        (typeof value !== "number" || !Number.isFinite(value))
      )
        throw Error("dropdown: invalid overflow");
  }
  validateDOMEvents(config.events);
  validatePreparedContent(root.content);
  if (
    config.binding &&
    (!config.openCodec || !equalJSON(config.openCodec, context.models.source(config.binding).codec))
  )
    throw Error("dropdown: binding codec mismatch");
  const styles = prepareSemanticStyle(root.id, config.semantics, ["root"], { ownerWeight: 8 });
  return { root, trigger, config, prefix, styles };
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  read(root, context);
};
export function project(
  root: HTMLElement,
  previous: JSONValue | undefined,
  _context: ComponentContext,
  preserve: boolean,
) {
  if (preserve) {
    if (!isRecord(previous) || previous.version !== 1 || typeof previous.inner !== "boolean")
      throw Error("dropdown: invalid projection");
    projections.set(root, previous);
  }
}
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const c = read(root, context),
      { trigger, config, prefix } = c,
      projected = projections.get(root);
    projections.delete(root);
    owner.cleanup(c.styles.mount(root));
    context.events.devWarning(root, config.warnings);
    let inner = false,
      zero = config.zeroRuntime,
      hash = config.hashClass,
      ready = false,
      working = false,
      repaint = false,
      touched = false,
      focused = false,
      lastOpen = false,
      focusFrame = 0,
      focusFrames = 0,
      timer: ReturnType<typeof setTimeout> | undefined,
      deadline = 0,
      pending: boolean | null = null;
    const actions = dropdownActions(config.triggers, config.disabled),
      authored = new Set(
        (trigger.dataset.antgoDropdownTriggerBaseclass ?? "").split(/\s+/).filter(Boolean),
      );
    function source() {
      const parent = readDropdownParent(root);
      if (parent) {
        if (config.binding || config.controlled)
          throw Error("dropdown: parent and local open sources cannot be combined");
        const value = parent.open();
        if (typeof value !== "boolean") throw Error("dropdown: parent open must be boolean");
        return value;
      }
      if (!config.binding) return config.controlled ? config.open : undefined;
      const entry = context.models.source(config.binding);
      if (!config.openCodec || !equalJSON(config.openCodec, entry.codec))
        throw Error("dropdown: changed binding codec");
      const value = logicalValue(entry.codec, entry.value);
      if (value !== undefined && value !== null && typeof value !== "boolean")
        throw Error("dropdown: non-boolean open source");
      return value === undefined ? undefined : Boolean(value);
    }
    const actual = () => source() ?? inner;
    const popup = createDropdownPopup({
      root: c.root,
      trigger,
      prefix,
      config,
      context,
      signal: owner.signal,
      hash: () => hash,
      ready: () => ready,
      commit: (run) => report(() => transaction(run)),
      enter: () => {
        if (actions.show.has("hover") && (actual() || popup.leaving()))
          request(true, config.enterDelay);
      },
      leave: () => {
        if (actions.hide.has("hover")) request(false, config.leaveDelay);
      },
    });
    owner.cleanup(
      registerMenuParent(root, {
        click: () => {
          if (!config.keepMenuOpen) transaction(() => change(false, "menu"));
        },
      }),
    );
    owner.cleanup(
      registerFocusControl(root, { focus: () => trigger.focus(), blur: () => trigger.blur() }),
    );
    function theme() {
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? "");
      hash = styleHashClass(
        scope.namespace.prefix,
        scope.result.effective.hashed ?? true,
        context.themes.development,
      );
      if (!zero)
        activateStructuralStyle(
          "dropdown",
          rules.component,
          prefix,
          hash,
          scope.namespace.prefix,
          context,
          config.rootPrefix,
          config.iconPrefix,
        );
    }
    function cancelDelay() {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      deadline = 0;
      pending = null;
    }
    function change(next: boolean, source: "trigger" | "menu") {
      cancelDelay();
      if (config.onOpenChange)
        context.events.emit(root, "dropdown.openChange", config.onOpenChange, {
          open: next,
          info: { source },
        });
      const parent = readDropdownParent(root);
      if (parent) {
        parent.change(next, source);
        return;
      }
      if (config.binding) {
        const entry = context.models.source(config.binding);
        context.models.write(config.binding, storedValue(entry.codec, next));
      }
      inner = next;
    }
    function queue(next: boolean, remaining: number) {
      pending = next;
      deadline = Date.now() + Math.max(0, remaining);
      timer = setTimeout(
        () => {
          timer = undefined;
          pending = null;
          deadline = 0;
          report(() =>
            transaction(() => {
              if (next !== actual()) change(next, "trigger");
            }),
          );
        },
        Math.max(0, remaining),
      );
    }
    function request(next: boolean, delay = 0, point?: [number, number]) {
      if (owner.signal.aborted) return;
      if (delay !== 0) {
        cancelDelay();
        if (point) popup.point(point);
        queue(next, delay);
        return;
      }
      report(() =>
        transaction(() => {
          cancelDelay();
          if (point) popup.point(point);
          if (next !== actual()) change(next, "trigger");
        }),
      );
    }
    function cancelFocus() {
      if (focusFrame) cancelAnimationFrame(focusFrame);
      focusFrame = 0;
      focusFrames = 0;
    }
    function scheduleFocus() {
      if (focusFrame || !focusFrames || owner.signal.aborted) return;
      focusFrame = requestAnimationFrame(() => {
        focusFrame = 0;
        if (owner.signal.aborted) return;
        focusFrames--;
        if (focusFrames) scheduleFocus();
        else
          report(() =>
            transaction(() => {
              if (actual() && popup.focus()) focused = true;
            }),
          );
      });
    }
    function paint() {
      const open = actual();
      if (trigger.hasAttribute("aria-expanded"))
        trigger.setAttribute("aria-expanded", String(open));
      for (const name of config.openClass.split(/\s+/).filter(Boolean))
        trigger.classList.toggle(name, open || authored.has(name));
      if (open !== lastOpen) {
        cancelFocus();
        focused = false;
        lastOpen = open;
        if (open && config.autoFocus) {
          focusFrames = 3;
          scheduleFocus();
        }
      }
      popup.sync(open);
    }
    function snapshot(): JSONValue {
      return {
        version: 1,
        inner,
        zero,
        touched,
        focused,
        lastOpen,
        focusFrames,
        pending,
        deadline,
        at: Date.now(),
        popup: popup.snapshot(),
      };
    }
    function restore(raw: JSONValue) {
      if (
        !isRecord(raw) ||
        Object.keys(raw).sort().join() !==
          "at,deadline,focusFrames,focused,inner,lastOpen,pending,popup,touched,version,zero" ||
        raw.version !== 1 ||
        ![raw.inner, raw.zero, raw.touched, raw.focused, raw.lastOpen].every(
          (value) => typeof value === "boolean",
        ) ||
        !Number.isSafeInteger(raw.focusFrames) ||
        typeof raw.focusFrames !== "number" ||
        raw.focusFrames < 0 ||
        raw.focusFrames > 3 ||
        !(raw.pending === null || typeof raw.pending === "boolean") ||
        typeof raw.deadline !== "number" ||
        !Number.isFinite(raw.deadline) ||
        typeof raw.at !== "number" ||
        !Number.isFinite(raw.at)
      )
        throw Error("dropdown: invalid snapshot");
      inner = raw.inner as boolean;
      zero = raw.zero as boolean;
      touched = raw.touched as boolean;
      focused = raw.focused as boolean;
      lastOpen = raw.lastOpen as boolean;
      cancelDelay();
      cancelFocus();
      theme();
      popup.restore(raw.popup);
      paint();
      focusFrames = raw.focusFrames;
      scheduleFocus();
      if (raw.pending !== null) queue(raw.pending, Math.max(0, raw.deadline - Date.now()));
    }
    function transaction(run: () => void) {
      if (working) {
        run();
        repaint = true;
        return;
      }
      const saved = snapshot(),
        state = context.models.snapshot(),
        focus = captureFocus(),
        undoTrigger = checkpointDOM(trigger),
        undoSource = checkpointDOM(root),
        undoPopup = popup.checkpoint(),
        native = context.checkpointNative(),
        order = context.themes.styleOrder(),
        batch = context.models.batch(),
        publication = context.events.publication();
      working = true;
      try {
        run();
        paint();
        batch.commit();
      } catch (error) {
        const errors: unknown[] = [error];
        for (const undo of [
          () => context.models.restore(state),
          () => batch.rollback(),
          undoTrigger,
          undoSource,
          undoPopup,
          () => restore(saved),
          () => context.models.refresh(),
          () => context.themes.restoreStyleOrder(order),
          () => publication.rollback(),
          () => restoreFocus(focus),
          native,
        ])
          try {
            undo();
          } catch (cause) {
            errors.push(cause);
          }
        repaint = false;
        if (errors.length > 1) throw new AggregateError(errors, "dropdown: rollback failed");
        throw error;
      } finally {
        working = false;
      }
      publication.commit();
      if (repaint) {
        repaint = false;
        paint();
      }
    }
    function report(run: () => void) {
      try {
        run();
      } catch (error) {
        context.report(error);
      }
    }
    const onEnter = (event: MouseEvent | PointerEvent) => {
      if (!touched && actions.show.has("hover")) {
        request(
          true,
          config.enterDelay,
          config.triggers.includes("contextMenu") ? [event.clientX, event.clientY] : undefined,
        );
      }
    };
    const onLeave = () => {
      if (!touched && actions.hide.has("hover")) request(false, config.leaveDelay);
    };
    trigger.addEventListener("mouseenter", onEnter, { signal: owner.signal });
    trigger.addEventListener("pointerenter", onEnter, { signal: owner.signal });
    trigger.addEventListener("mouseleave", onLeave, { signal: owner.signal });
    trigger.addEventListener("pointerleave", onLeave, { signal: owner.signal });
    mountDOMEvents(
      trigger,
      config.events.filter((listener) => listener.capture),
      context,
      owner.signal,
    );
    trigger.addEventListener(
      "click",
      (event) => {
        if (event.cancelBubble || !acceptsTriggerClick(trigger, event)) return;
        if (actions.show.has("click") || actions.hide.has("click")) {
          if (actual() && actions.hide.has("click")) request(false);
          else if (!actual() && actions.show.has("click")) {
            request(true, 0, [event.clientX, event.clientY]);
          }
          touched = false;
        }
      },
      { capture: true, signal: owner.signal },
    );
    trigger.addEventListener(
      "contextmenu",
      (event) => {
        if (actions.show.has("contextMenu")) {
          request(true, 0, [event.clientX, event.clientY]);
          event.preventDefault();
        }
      },
      { signal: owner.signal },
    );
    trigger.addEventListener(
      "touchstart",
      () => {
        if (actions.show.has("touch") || actions.hide.has("touch")) {
          touched = true;
          if (actual() && actions.hide.has("touch")) request(false);
          else if (!actual() && actions.show.has("touch")) request(true);
        }
      },
      { signal: owner.signal },
    );
    const outside = (event: Event) => {
      if (!actual() || !(actions.hide.has("click") || actions.hide.has("touch"))) return;
      const target = event.composedPath()[0] ?? event.target;
      if (target instanceof Node && !trigger.contains(target) && !logicalContains(root, target))
        request(false);
    };
    window.addEventListener("mousedown", outside, { capture: true, signal: owner.signal });
    window.addEventListener("contextmenu", outside, { capture: true, signal: owner.signal });
    window.addEventListener(
      "keydown",
      (event) => {
        if (!actual() || (event.keyCode !== 27 && event.keyCode !== 9)) return;
        report(() =>
          transaction(() => {
            const result = accessibilityKey(
              event.keyCode,
              () => popup.focus(),
              () => {
                trigger.focus();
                change(false, "trigger");
              },
              focused,
            );
            focused = result.focused;
            if (result.prevent) event.preventDefault();
          }),
        );
      },
      { signal: owner.signal },
    );
    mountDOMEvents(
      trigger,
      config.events.filter((listener) => !listener.capture),
      context,
      owner.signal,
    );
    const refresh = () =>
      report(() => {
        theme();
        if (working) repaint = true;
        else transaction(() => {});
      });
    const unsubscribe = context.models.subscribe(() => {
      if (actual() !== lastOpen) refresh();
    }, [config.binding]);
    owner.cleanup(unsubscribe);
    owner.cleanup(
      observeDropdownParent(root, () => {
        // Registration immediately publishes an existing parent's value.
        // Initial paint reads it below, before a popup can be mounted.
        if (!ready) return;
        if (working) repaint = true;
        else transaction(() => {});
      }),
    );
    context.themes.observe(root, refresh, {
      signal: owner.signal,
      tokens: ["motion", "sizePopupArrow", "borderRadius", "marginXXS", "zIndexPopupBase"],
    });
    owner.cleanup(() => {
      cancelDelay();
      cancelFocus();
    });
    theme();
    paint();
    return {
      update: refresh,
      snapshot,
      restore,
      restoreOwned(saved) {
        popup.restoreOwned(saved);
      },
      afterMount() {
        if (ready) return;
        ready = true;
        if (projected !== undefined) restore(projected);
        else if (lastOpen || actual() || config.forceRender) report(() => transaction(() => {}));
      },
      native: {
        snapshot: () => popup.nativeSnapshot(),
        restore: (raw) => popup.nativeRestore(raw),
        checkpoint: () => popup.checkpoint(),
      },
    };
  });
