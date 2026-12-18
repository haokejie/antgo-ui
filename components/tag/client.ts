import { parseTagConfig } from "../../internal/browser/generated/protocol";
import type { ComponentContext, Mount } from "../../internal/browser/runtime/lifecycle";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import {
  domSnapshot,
  mountDOMEvents,
  mountElementDOMEvents,
  validateDOMEvents,
} from "../../internal/browser/shared/dom-events";
import { fieldChange, fieldValidate, normalize } from "../../internal/browser/shared/fields";
import { projectOwnedStyle, styledLifecycle } from "../../internal/browser/shared/owned-styles";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownSemanticStyle, semanticCSS } from "../../internal/browser/shared/semantic-styles";
import { mountWave } from "../../internal/browser/shared/wave";
import rules from "../../internal/schema/tagstyles/rules.json";
import { mountGroup, registerItem, validateGroup, validateItem } from "./group";

function read(root: HTMLElement, context: ComponentContext) {
  const prefix = componentPrefix(root),
    config = parseTagConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (
    !["tag", "checkable", "group-item"].includes(config.kind) ||
    root.dataset.antgoTagKind !== config.kind ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoSemanticState !== "static" ||
    root.dataset.antgoReset !== "false" ||
    config.semantics.length !== 1 ||
    config.semantics[0]?.key !== "static"
  )
    throw Error("tag: invalid native root");
  if (
    config.kind !== "tag" &&
    (!(root instanceof HTMLSpanElement) || !config.controlled || config.wave || config.href)
  )
    throw Error("tag: invalid checkable state");
  if (config.kind === "tag" && config.href !== root instanceof HTMLAnchorElement)
    throw Error("tag: invalid link root");
  if (root.dataset.antgoTagDisabled !== String(config.disabled))
    throw Error("tag: disabled metadata mismatch");
  if (config.kind === "tag") {
    if (!(root instanceof HTMLSpanElement) && !(root instanceof HTMLAnchorElement))
      throw Error("tag: invalid Tag element");
    if (config.binding || config.group || config.onChange || config.controlled || config.checked)
      throw Error("tag: invalid Tag control contract");
  } else if (config.kind === "checkable") {
    if (
      config.group ||
      config.onClose ||
      config.cancelClose ||
      config.cancelCloseWhen ||
      config.closeEvents.length
    )
      throw Error("tag: invalid Checkable contract");
  } else if (
    !config.group ||
    config.binding ||
    config.onChange ||
    config.onClick ||
    config.onClose ||
    config.events.length ||
    config.closeEvents.length ||
    config.cancelClose ||
    config.cancelCloseWhen
  )
    throw Error("tag: invalid Group member contract");
  if (config.binding) context.models.read(config.binding, "boolean");
  if (config.cancelCloseWhen) context.models.condition(config.cancelCloseWhen);
  validateDOMEvents(config.events);
  validateDOMEvents(config.closeEvents);
  const close = [...root.querySelectorAll<Element>('[data-antgo-semantic-part="close"]')].filter(
    (n) => n.getAttribute("data-antgo-semantic-part-owner") === root.id,
  );
  if (close.length > 1) throw Error("tag: duplicate close root");
  const parts = config.kind === "tag" ? ["root", "icon", "content", "close"] : ["root"];
  return {
    prefix,
    config,
    close: close[0],
    css: semanticCSS(root.id, config.semantics, parts, { ownedParts: true }),
  };
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  if (root.dataset.antgoTagKind === "group") {
    validateGroup(root, context);
    return;
  }
  const { config } = read(root, context);
  if (config.kind === "group-item") validateItem(root, config.group);
};
export const mount: Mount = (root, context) => {
  if (root.dataset.antgoTagKind === "group") return mountGroup(root, context);
  return styledLifecycle(root, context, (owner, register) => {
    const { prefix, config, close, css } = read(root, context);
    register({ component: "tag", rules: rules.component, iconPrefix: config.iconPrefix });
    owner.cleanup(ownSemanticStyle(root, css));

    context.events.devWarning(root, config.warnings);
    if (config.kind === "group-item") {
      owner.cleanup(registerItem(root, config.group));
      return { update: () => {}, snapshot: () => null, restore: () => {} };
    }
    let hidden = false;
    const update = () => {
      if (config.kind === "checkable") {
        const checked = config.binding
          ? (context.models.read(config.binding, "boolean") as boolean)
          : config.checked;
        root.setAttribute("aria-checked", String(checked));
        root.dataset.antgoTagChecked = String(checked);
        context.themes.componentClass(root, `${prefix}-checkable-checked`, checked);
      } else {
        root.dataset.antgoTagHidden = String(hidden);
        context.themes.componentClass(root, `${prefix}-hidden`, hidden);
      }
    };
    update();
    owner.cleanup(context.models.subscribe(update, [config.binding, config.cancelCloseWhen]));
    mountDOMEvents(
      root,
      config.events.filter((e) => !config.disabled || e.type !== "click" || e.capture),
      context,
      owner.signal,
    );
    const change = () => {
      const checked = config.binding
        ? (context.models.read(config.binding, "boolean") as boolean)
        : config.checked;
      const proposed = !checked;
      let changed = false;
      try {
        if (config.binding) {
          const next = normalize(root, context, config.binding, proposed);
          changed = next.changed;
          context.models.write(config.binding, next.value);
        }
      } catch (error) {
        update();
        context.report(error);
        return;
      }
      update();
      fieldChange(root, "change", changed);
      if (config.onChange) context.events.emit(root, "tag.change", config.onChange, proposed);
      fieldValidate(root);
    };
    root.addEventListener(
      "click",
      (event) => {
        if (config.disabled) return;
        if (config.kind === "checkable") change();
        if (config.onClick)
          context.events.emit(root, "tag.click", config.onClick, domSnapshot(root, event));
      },
      { signal: owner.signal },
    );
    if (config.kind === "checkable") {
      root.addEventListener(
        "keydown",
        (event) => {
          if (event.defaultPrevented || config.disabled || event.key !== " ") return;
          event.preventDefault();
          if (!event.repeat) change();
        },
        { signal: owner.signal },
      );
      root.addEventListener("blur", () => fieldChange(root, "blur"), { signal: owner.signal });
    }
    if (close) {
      mountElementDOMEvents(close, root, config.closeEvents, context, owner.signal);
      close.addEventListener(
        "click",
        (event) => {
          if (config.disabled) return;
          event.stopPropagation();
          if (
            config.cancelClose ||
            (config.cancelCloseWhen && context.models.condition(config.cancelCloseWhen))
          )
            event.preventDefault();
          if (config.onClose)
            context.events.emit(root, "tag.close", config.onClose, domSnapshot(close, event));
          if (event.defaultPrevented) return;
          if (config.href) event.preventDefault();
          hidden = true;
          update();
        },
        { signal: owner.signal },
      );
      close.addEventListener(
        "keydown",
        (event) => {
          if (
            !(event instanceof KeyboardEvent) ||
            event.defaultPrevented ||
            (event.key !== " " && event.key !== "Enter")
          )
            return;
          event.preventDefault();
          if (!event.repeat)
            close.dispatchEvent(
              new MouseEvent("click", { bubbles: true, cancelable: true, view: window }),
            );
        },
        { signal: owner.signal },
      );
    }
    if (config.wave)
      owner.cleanup(mountWave(root, "Tag", context, owner.signal, () => config.disabled));
    return {
      update,
      snapshot: () => (config.kind === "tag" ? { hidden } : null),
      restore: (state) => {
        if (config.kind !== "tag") {
          if (state !== null) throw Error("tag: invalid controlled snapshot");
          return;
        }
        if (!isRecord(state) || typeof state.hidden !== "boolean")
          throw Error("tag: invalid visibility snapshot");
        hidden = state.hidden;
        update();
      },
    };
  });
};

export const project = projectOwnedStyle;
