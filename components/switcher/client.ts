import { parseSwitchConfig } from "../../internal/browser/generated/protocol";
import type { ComponentContext, Mount } from "../../internal/browser/runtime/lifecycle";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { fieldChange, fieldValidate, normalize } from "../../internal/browser/shared/fields";
import { projectOwnedStyle, styledLifecycle } from "../../internal/browser/shared/owned-styles";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownSemanticStyle, semanticCSS } from "../../internal/browser/shared/semantic-styles";
import { mountWave } from "../../internal/browser/shared/wave";
import rules from "../../internal/schema/switcherstyles/rules.json";

function read(root: HTMLElement, context: ComponentContext) {
  const prefix = componentPrefix(root);
  const config = parseSwitchConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (config.loading && !config.disabled) throw Error("switcher: loading must disable the control");
  if (
    !(root instanceof HTMLButtonElement) ||
    root.type !== "button" ||
    root.getAttribute("role") !== "switch" ||
    root.dataset.antgoSemanticOwner !== root.id
  )
    throw Error("switcher: invalid root");
  const indicator = root.querySelector<HTMLElement>(
    ':scope > [data-antgo-semantic-part="indicator"]',
  );
  const labels = root.querySelectorAll<HTMLElement>(
    ':scope > [data-antgo-part="switch-inner"] > [data-antgo-semantic-part="content"]',
  );
  if (!indicator || labels.length !== 2) throw Error("switcher: invalid semantic parts");
  if (config.binding && typeof context.models.read(config.binding, "boolean") !== "boolean")
    throw Error("switcher: boolean model required");
  if (config.disabledWhen) context.models.condition(config.disabledWhen);
  validateDOMEvents(config.events);
  const css = semanticCSS(root.id, config.semantics, ["root", "content", "indicator"]);
  const expected = ["false-false", "false-true", "true-false", "true-true"];
  if (config.semantics.length !== 4 || expected.some((key, i) => config.semantics[i]?.key !== key))
    throw Error("switcher: invalid semantic states");
  return { root, prefix, config, indicator, labels, css };
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  read(root, context);
};
export const mount: Mount = (element, context) =>
  styledLifecycle(element, context, (owner, register) => {
    const { root, prefix, config, indicator, labels, css } = read(element, context);
    register({ component: "switcher", rules: rules.component });
    owner.cleanup(ownSemanticStyle(root, css));
    context.events.devWarning(root, config.warnings);
    const staticClasses = [prefix, root.dataset.antgoBaseClass ?? ""];
    if (root.classList.contains(`${prefix}-small`)) staticClasses.push(`${prefix}-small`);
    if (root.dir === "rtl") staticClasses.push(`${prefix}-rtl`);
    if (config.loading) staticClasses.push(`${prefix}-loading`);
    let value = config.checked;
    const update = () => {
      if (config.binding) value = context.models.read(config.binding, "boolean") as boolean;
      const disabled =
        config.disabled ||
        (config.disabledWhen !== undefined && context.models.condition(config.disabledWhen));
      root.disabled = disabled;
      root.setAttribute("aria-checked", String(value));
      const key = `${value}-${disabled}`;
      const semantic = config.semantics.find((state) => state.key === key);
      if (!semantic) throw Error("switcher: missing semantic state");
      root.dataset.antgoSemanticState = key;
      root.dataset.antgoCssVarUser = [
        ...staticClasses,
        root.dataset.antgoStructuralHash ?? "",
        value ? `${prefix}-checked` : "",
        disabled ? `${prefix}-disabled` : "",
        semantic.classNames.root ?? "",
      ].join(" ");
      root.className = [
        ...staticClasses,
        root.dataset.antgoStructuralHash ?? "",
        context.themes.graph.require(root.dataset.antgoTheme ?? "").namespace.key,
        value ? `${prefix}-checked` : "",
        disabled ? `${prefix}-disabled` : "",
        semantic.classNames.root ?? "",
      ]
        .filter(Boolean)
        .join(" ");
      indicator.className = `${prefix}-handle ${semantic.classNames.indicator ?? ""}`.trim();
      labels.forEach((label, index) => {
        label.className =
          `${prefix}-inner-${index === 0 ? "checked" : "unchecked"} ${semantic.classNames.content ?? ""}`.trim();
      });
    };
    update();
    owner.cleanup(context.models.subscribe(update, [config.binding, config.disabledWhen]));
    const trigger = (proposed: boolean, nativeEvent: MouseEvent | KeyboardEvent): boolean => {
      if (root.disabled || proposed === value) return false;
      let changed = false;
      try {
        if (config.binding) {
          const normalized = normalize(root, context, config.binding, proposed);
          changed = normalized.changed;
          context.models.write(config.binding, normalized.value);
        } else if (!config.controlled) value = proposed;
      } catch (error) {
        update();
        context.report(error);
        return false;
      }
      update();
      fieldChange(root, "change", changed);
      if (config.onChange)
        context.events.emit(root, "switch.change", config.onChange, payload(proposed, nativeEvent));
      fieldValidate(root);
      return true;
    };
    const payload = (checked: boolean, nativeEvent: MouseEvent | KeyboardEvent) => ({
      checked,
      event: {
        type: nativeEvent.type,
        key: nativeEvent instanceof KeyboardEvent ? nativeEvent.key : "",
        button: nativeEvent instanceof MouseEvent ? nativeEvent.button : 0,
        altKey: nativeEvent.altKey,
        ctrlKey: nativeEvent.ctrlKey,
        metaKey: nativeEvent.metaKey,
        shiftKey: nativeEvent.shiftKey,
        targetID:
          nativeEvent.target instanceof Element
            ? (nativeEvent.target.closest("[id]")?.id ?? "")
            : "",
      },
    });
    root.addEventListener(
      "click",
      (nativeEvent) => {
        const proposed = !value;
        if (!trigger(proposed, nativeEvent)) return;
        if (config.onClick)
          context.events.emit(root, "switch.click", config.onClick, payload(proposed, nativeEvent));
      },
      { signal: owner.signal },
    );
    root.addEventListener(
      "keydown",
      (nativeEvent) => {
        if (nativeEvent.keyCode === 37) trigger(false, nativeEvent);
        else if (nativeEvent.keyCode === 39) trigger(true, nativeEvent);
      },
      { signal: owner.signal },
    );
    root.addEventListener("blur", () => fieldChange(root, "blur"), { signal: owner.signal });
    owner.cleanup(mountWave(root, "Switch", context, owner.signal, () => root.disabled));
    mountDOMEvents(root, config.events, context, owner.signal);
    return {
      autoFocus: config.autoFocus ? root : undefined,
      update,
      snapshot: () => ({ checked: value }),
      restore: (snapshot) => {
        if (!isRecord(snapshot) || typeof snapshot.checked !== "boolean")
          throw Error("switcher: invalid snapshot");
        if (!config.controlled) {
          value = snapshot.checked;
          update();
        }
      },
    };
  });

export const project = projectOwnedStyle;
