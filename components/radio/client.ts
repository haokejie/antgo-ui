import { type JSONValue, parseRadioConfig } from "../../internal/browser/generated/protocol";
import type { ComponentContext, Mount } from "../../internal/browser/runtime/lifecycle";
import { readComputed } from "../../internal/browser/shared/computed";
import { componentPrefix, configuration } from "../../internal/browser/shared/configuration";
import {
  domSnapshot,
  mountDOMEvents,
  validateDOMEvents,
} from "../../internal/browser/shared/dom-events";
import { fieldChange, fieldValidate, normalize } from "../../internal/browser/shared/fields";
import { projectOwnedStyle, styledLifecycle } from "../../internal/browser/shared/owned-styles";
import { validateRadioScalar as scalar } from "../../internal/browser/shared/radio-context";
import {
  notifyRadioParentChange,
  observeRadioParent,
  readRadioParent,
} from "../../internal/browser/shared/radio-parent";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownSemanticStyle, semanticCSS } from "../../internal/browser/shared/semantic-styles";
import { mountWave } from "../../internal/browser/shared/wave";
import rules from "../../internal/schema/radiostyles/rules.json";
import { type Controller, controller, mountGroup, validateGroup, validateMember } from "./group";
import { changeAfterClick, registerNative } from "./native";

function read(root: HTMLElement, context: ComponentContext) {
  const base = componentPrefix(root),
    config = parseRadioConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    prefix = base + (config.button ? "-button" : "");
  configuration({ prefixCls: config.antPrefix });
  const holder = root.querySelector<HTMLElement>(':scope>[data-antgo-part="radio-holder"]'),
    input = holder?.querySelector(":scope>input");
  if (
    !(root instanceof HTMLLabelElement) ||
    root.dataset.antgoRadioKind !== "item" ||
    root.dataset.antgoReset !== "false" ||
    root.dataset.antgoSemanticOwner !== root.id ||
    !(holder instanceof HTMLSpanElement) ||
    !(input instanceof HTMLInputElement) ||
    input.type !== "radio" ||
    !holder.id ||
    !input.id
  )
    throw Error("radio: invalid native radio structure");
  if (config.binding && typeof context.models.read(config.binding, "boolean") !== "boolean")
    throw Error("radio: checked binding requires boolean");
  if (config.group && config.binding) throw Error("radio: member has two value owners");
  const val = readComputed(config.value);
  scalar(val);
  if (config.disabledWhen) context.models.condition(config.disabledWhen);
  validateDOMEvents(config.events);
  validateMember(root, context);
  const keys = ["false-false", "false-true", "true-false", "true-true"];
  if (config.semantics.length !== 4 || keys.some((key, i) => config.semantics[i]?.key !== key))
    throw Error("radio: invalid semantic states");
  const css = semanticCSS(root.id, config.semantics, ["root", "icon", "label"], {
    ownedParts: true,
    ownerWeight: rules.semanticOwnerWeight,
  });
  return {
    prefix,
    config,
    holder,
    input,
    val,
    css,
  };
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  if (root.dataset.antgoRadioKind === "group") validateGroup(root, context);
  else read(root, context);
};
export const mount: Mount = (root, context) => {
  if (root.dataset.antgoRadioKind === "group") return mountGroup(root, context);
  return styledLifecycle(root, context, (owner, register) => {
    const { prefix, config, holder, input, val, css } = read(root, context);
    register({ component: "radio", rules: rules.component, rootPrefix: config.antPrefix });
    owner.cleanup(ownSemanticStyle(root, css));
    context.events.devWarning(root, config.warnings);
    let value = config.checked,
      group: Controller | undefined,
      groupValue: unknown;
    const baseRoot = (root.dataset.antgoRadioBase ?? "").split(/\s+/).filter(Boolean);
    const update = () => {
      const parent = readRadioParent(root);
      if (parent) {
        if (config.group || config.binding) throw Error("radio: multiple value owners");
        value = parent.checked;
      } else if (config.group) value = val === groupValue;
      else if (config.binding) value = context.models.read(config.binding, "boolean") as boolean;
      input.checked = value;
      input.disabled =
        parent?.disabled ??
        (config.disabled ||
          (config.disabledWhen !== undefined && context.models.condition(config.disabledWhen)));
      const state = config.semantics.find((s) => s.key === `${value}-${input.disabled}`);
      if (!state) throw Error("radio: missing semantic state");
      root.dataset.antgoSemanticState = state.key;
      const wrapper = config.controlled ? value : config.wrapperChecked;
      const classes = [
        ...baseRoot,
        root.dataset.antgoStructuralHash ?? "",
        wrapper ? `${prefix}-wrapper-checked` : "",
        input.disabled ? `${prefix}-wrapper-disabled` : "",
        state.classNames.root ?? "",
      ].filter(Boolean);
      root.dataset.antgoCssVarUser = classes.join(" ");
      root.className = [
        ...classes,
        context.themes.graph.require(root.dataset.antgoTheme ?? "").namespace.key,
        `${componentPrefix(root)}-css-var`,
      ].join(" ");
      holder.className = [
        prefix,
        config.button ? "" : "ant-wave-target",
        value ? `${prefix}-checked` : "",
        input.disabled ? `${prefix}-disabled` : "",
        state.classNames.icon ?? "",
      ]
        .filter(Boolean)
        .join(" ");
      const label = root.querySelector<HTMLElement>(':scope>[data-antgo-part="radio-label"]');
      if (label) label.className = `${prefix}-label ${state.classNames.label ?? ""}`.trim();
    };
    if (config.group) {
      group = controller(root, config.group.owner);
      owner.cleanup(
        group.register(root, (v) => {
          groupValue = v;
          update();
        }),
      );
    } else update();
    if (config.binding || config.disabledWhen)
      owner.cleanup(context.models.subscribe(update, [config.binding, config.disabledWhen]));
    owner.cleanup(observeRadioParent(root, update));
    const native = registerNative(input, () => value);
    owner.cleanup(native.destroy);
    let labelLock = 0;
    const clear = () => {
      if (labelLock) cancelAnimationFrame(labelLock);
      labelLock = 0;
    };
    owner.cleanup(clear);
    root.addEventListener(
      "click",
      () => {
        clear();
        labelLock = requestAnimationFrame(() => {
          labelLock = 0;
        });
      },
      { signal: owner.signal },
    );
    input.addEventListener(
      "click",
      (event) => {
        const forwarded = labelLock !== 0;
        if (labelLock) {
          event.stopPropagation();
          clear();
        }
        const disabled = input.disabled,
          proposed = input.checked,
          previous = group?.current(),
          changed = native.changed();
        if (config.click)
          context.events.emit(root, "radio.click", config.click, domSnapshot(input, event));
        if (disabled || !changed) return;
        changeAfterClick(
          input,
          event,
          forwarded,
          owner.signal,
          () => {
            let changed = false;
            try {
              if (readRadioParent(root)) notifyRadioParentChange(root, proposed, event);
              else if (config.binding) {
                const n = normalize(root, context, config.binding, proposed);
                changed = n.changed;
                context.models.write(config.binding, n.value);
              } else if (!config.controlled) value = proposed;
            } catch (error) {
              update();
              context.report(error);
              return;
            }
            update();
            if (!group) fieldChange(root, "change", changed);
            if (config.onChange)
              context.events.emit(root, "radio.change", config.onChange, {
                checked: proposed,
                value: config.eventValue,
              });
            if (group) group.select(root, previous);
            else fieldValidate(root);
          },
          context.report,
        );
      },
      { signal: owner.signal },
    );
    input.addEventListener(
      "blur",
      () => {
        if (!group) fieldChange(root, "blur");
      },
      { signal: owner.signal },
    );
    mountDOMEvents(root, config.events, context, owner.signal);
    owner.cleanup(mountWave(root, "Radio", context, owner.signal, () => input.disabled));
    return {
      autoFocus: input.autofocus ? input : undefined,
      update,
      native: {
        snapshot: () => native.snapshot(),
        restore: (value: JSONValue) => {
          if (
            !isRecord(value) ||
            typeof value.checked !== "boolean" ||
            typeof value.tracker !== "string" ||
            (value.checkedAttribute !== null && typeof value.checkedAttribute !== "string")
          )
            throw Error("radio: invalid native rollback snapshot");
          native.restore({
            checked: value.checked,
            checkedAttribute: value.checkedAttribute,
            tracker: value.tracker,
          });
        },
      },
      snapshot: () => ({ checked: value }),
      restore: (snapshot: JSONValue) => {
        if (!isRecord(snapshot) || typeof snapshot.checked !== "boolean")
          throw Error("radio: invalid snapshot");
        if (!config.controlled) value = snapshot.checked;
        update();
      },
    };
  });
};

export const project = projectOwnedStyle;
