import type { JSONValue } from "../../internal/browser/generated/protocol";
import { parseAlertConfig } from "../../internal/browser/generated/protocol";
import type { ComponentContext, Mount } from "../../internal/browser/runtime/lifecycle";
import { componentPrefix, configuration } from "../../internal/browser/shared/configuration";
import {
  domSnapshot,
  mountElementDOMEvents,
  validateDOMEvents,
} from "../../internal/browser/shared/dom-events";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import {
  ownedState,
  projectOwnedStyle,
  styledLifecycle,
} from "../../internal/browser/shared/owned-styles";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  ownSemanticStyle,
  quote,
  semanticCSS,
} from "../../internal/browser/shared/semantic-styles";
import alertRules from "../../internal/schema/alertstyles/rules.json";

// Temporary original DOM for an uncommitted response projection; the prior
// runtime snapshot remains the only source of closed state. Released at mount.
const projectedContents = new WeakMap<HTMLElement, Node[]>();
const parts = ["root", "icon", "section", "title", "description", "actions", "close"];
function read(root: HTMLElement) {
  const prefix = componentPrefix(root);
  const config = parseAlertConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  configuration({ iconPrefixCls: config.iconPrefix });
  const native = root.firstElementChild;
  const id = root.dataset.antgoAlertRoot;
  const closed = root.dataset.antgoAlertClosed === "true";
  if (
    !(root instanceof HTMLDivElement) ||
    !id ||
    root.id !== `${id}-controller` ||
    !["true", "false"].includes(root.dataset.antgoAlertClosed ?? "") ||
    root.dataset.antgoReset !== "false" ||
    config.semantics.length !== 1 ||
    config.semantics[0]?.key !== "static"
  )
    throw Error("alert: invalid controller");
  if (closed && native) throw Error("alert: closed controller has a native root");
  if (
    !closed &&
    (!(native instanceof HTMLDivElement) ||
      root.children.length !== 1 ||
      native.id !== id ||
      native.dataset.antgoAlertNative !== root.id ||
      native.dataset.antgoSemanticOwner !== id ||
      native.dataset.antgoSemanticState !== "static" ||
      native.dataset.antgoTheme !== root.dataset.antgoTheme ||
      !["true", "false"].includes(native.dataset.show ?? ""))
  )
    throw Error("alert: invalid native structure");
  const node = native instanceof HTMLDivElement ? native : undefined;
  const close = [
    ...(node?.querySelectorAll<HTMLButtonElement>("[data-antgo-semantic-part=close]") ?? []),
  ].filter((n) => n.dataset.antgoSemanticPartOwner === id);
  if (
    !closed &&
    (close.length !== Number(config.closable) ||
      (close[0] &&
        (!(close[0] instanceof HTMLButtonElement) || close[0].disabled !== config.closeDisabled)))
  )
    throw Error("alert: invalid close button");
  validateDOMEvents(config.events);
  validateDOMEvents(config.closeEvents);
  return {
    prefix,
    config,
    native: node,
    closed,
    id,
    close: close[0],
    css: semanticCSS(id, config.semantics, parts, { ownedParts: true }),
  };
}
export const validate = (root: HTMLElement, _context: ComponentContext): void => {
  read(root);
};
export const mount: Mount = (root, context) =>
  styledLifecycle(root, context, (owner, register) => {
    const { prefix, config, native, closed: initialClosed, id, close, css } = read(root);
    projectedContents.delete(root);
    if (native)
      register({
        component: "alert",
        rules: alertRules.component,
        iconPrefix: config.iconPrefix,
        target: native,
      });
    const styleOwner = native ?? document.createElement("div");
    styleOwner.id = id;
    owner.cleanup(ownSemanticStyle(styleOwner, css));
    context.events.devWarning(root, config.warnings);
    let closed = initialClosed,
      removed = initialClosed,
      disposed = false;
    let motionStyle: (() => void) | undefined;
    let frame = 0;
    const motionClasses = ["motion", "motion-leave", "motion-leave-start", "motion-leave-active"];
    const paintMotion = (step: "start" | "active" | "none") => {
      if (!native) return;
      for (const suffix of motionClasses) {
        const enabled =
          step !== "none" &&
          (suffix === "motion" || suffix === "motion-leave" || suffix === `motion-leave-${step}`);
        context.themes.componentClass(native, `${prefix}-${suffix}`, enabled);
      }
    };
    const clearMotion = () => {
      cancelAnimationFrame(frame);
      motionStyle?.();
      motionStyle = undefined;
    };
    let run = 0;
    const remove = (notify = false) => {
      if (removed || !native) return;
      const modelState = context.models.snapshot(),
        focus = captureFocus(),
        order = context.themes.styleOrder();
      const restoreNative = context.checkpointNative();
      const tree = context.captureTree(native),
        undoEpoch = context.checkpointRegions(native),
        anchor = native.nextSibling;
      const batch = context.models.batch(),
        publication = context.events.publication();
      try {
        context.destroyOwned(native);
        native.remove();
        clearMotion();
        removed = true;
        root.dataset.antgoAlertClosed = "true";
        if (notify && config.afterClose)
          context.events.emit(root, "alert.afterClose", config.afterClose, {});
        batch.commit();
      } catch (error) {
        const errors: unknown[] = [error];
        const attempt = (fn: () => void) => {
          try {
            fn();
          } catch (cause) {
            errors.push(cause);
          }
        };
        attempt(() => context.models.restore(modelState));
        attempt(undoEpoch);
        attempt(() => {
          if (native.parentNode !== root)
            root.insertBefore(native, anchor?.parentNode === root ? anchor : null);
        });
        removed = false;
        closed = false;
        attempt(() => {
          root.dataset.antgoAlertClosed = "false";
          native.dataset.show = "true";
          paintMotion("none");
        });
        attempt(clearMotion);
        attempt(() => context.mountOwned(native));
        attempt(() => context.restoreTree(native, tree));
        attempt(() => batch.rollback());
        attempt(() => context.models.refresh());
        attempt(() => restoreFocus(focus));
        attempt(() => publication.rollback());
        attempt(() => context.themes.restoreStyleOrder(order));
        attempt(restoreNative);
        if (errors.length > 1) throw new AggregateError(errors, "alert: close and rollback failed");
        throw error;
      }
      publication.commit();
    };
    const finish = (generation: number, notify = true) => {
      if (disposed || generation !== run || removed) return;
      try {
        remove(notify);
      } catch (error) {
        context.report(error);
      }
    };
    const leave = () => {
      if (closed || !native) return;
      const oldShow = native.dataset.show;
      const generation = ++run;
      const rollbackStart = (error: unknown): unknown => {
        const errors: unknown[] = [error];
        const attempt = (fn: () => void) => {
          try {
            fn();
          } catch (cause) {
            errors.push(cause);
          }
        };
        run++;
        closed = false;
        attempt(clearMotion);
        attempt(() => {
          paintMotion("none");
          if (oldShow === undefined) delete native.dataset.show;
          else native.dataset.show = oldShow;
        });
        if (errors.length > 1)
          return new AggregateError(errors, "alert: animation and rollback failed");
        return error;
      };
      const step = (fn: () => void) => () => {
        if (disposed || generation !== run) return;
        try {
          fn();
        } catch (error) {
          context.report(rollbackStart(error));
        }
      };
      try {
        const motion =
          context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token.motion !== false;
        if (motion) {
          const selector = `[id="${quote(native.id)}"][data-antgo-alert-native]:where(:not([class~="${quote(prefix)}-motion-leave-active"]))`;
          motionStyle = ownSemanticStyle(
            native,
            `${selector}{max-height:${native.offsetHeight}px}`,
            "motion",
          );
        }
        closed = true;
        native.dataset.show = "false";
        paintMotion("start");
        if (!motion) {
          queueMicrotask(() => finish(generation, false));
          return;
        }
        // CSSMotion's start/active steps span animation frames. Keep the measured
        // start height in a nonce stylesheet, never an inline style attribute.
        void native.offsetHeight;
        frame = requestAnimationFrame(
          step(() => {
            frame = requestAnimationFrame(step(() => paintMotion("active")));
          }),
        );
      } catch (error) {
        throw rollbackStart(error);
      }
    };

    if (native)
      for (const type of ["transitionend", "animationend"]) {
        native.addEventListener(
          type,
          (event) => {
            if (
              event.target === native &&
              closed &&
              native.classList.contains(`${prefix}-motion-leave-active`)
            )
              finish(run);
          },
          { signal: owner.signal },
        );
      }
    if (native) mountElementDOMEvents(native, root, config.events, context, owner.signal);
    if (close) {
      mountElementDOMEvents(close, root, config.closeEvents, context, owner.signal);
      close.addEventListener(
        "click",
        (event) => {
          if (close.disabled) return;
          try {
            leave();
          } catch (error) {
            context.report(error);
            return;
          }
          if (config.onClose)
            context.events.emit(root, "alert.close", config.onClose, domSnapshot(close, event));
        },
        { signal: owner.signal },
      );
    }
    owner.cleanup(() => {
      disposed = true;
      run++;
      clearMotion();
      if (native && !removed) {
        native.dataset.show = "true";
        paintMotion("none");
      }
    });
    return {
      update: () => {},
      snapshot: () => ({ closed }),
      restore: (state) => {
        if (!isRecord(state) || typeof state.closed !== "boolean")
          throw Error("alert: invalid close snapshot");
        run++;
        clearMotion();

        closed = state.closed;
        if (closed) remove();
        else if (removed) throw Error("alert: cannot reopen a removed native root");
        else if (native) {
          native.dataset.show = "true";
          paintMotion("none");
        }
      },
    };
  });

// Matching Region identities are known before descendant mount. Suppress closed
// content before its controls can register or publish AutoFocus/callbacks.
export function project(
  root: HTMLElement,
  snapshot: JSONValue | undefined,
  _context: ComponentContext,
  preserve: boolean,
): void {
  if (root.isConnected) return;
  projectOwnedStyle(root, snapshot, _context, preserve);
  const previous = ownedState(snapshot);
  if (previous !== undefined && (!isRecord(previous) || typeof previous.closed !== "boolean"))
    throw Error("alert: invalid preserved snapshot");
  const original = projectedContents.get(root);
  if (original) {
    root.replaceChildren(...original);
    root.dataset.antgoAlertClosed = "false";
  }
  if (!preserve || !isRecord(previous) || !previous.closed) return;
  const { native } = read(root);
  if (!native) return;
  if (!original) projectedContents.set(root, [...root.childNodes]);
  root.replaceChildren();
  root.dataset.antgoAlertClosed = "true";
}
