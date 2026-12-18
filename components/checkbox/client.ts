import { parseCheckboxConfig } from "../../internal/browser/generated/protocol";
import type { ComponentContext, Mount } from "../../internal/browser/runtime/lifecycle";
import {
  notifyCheckboxParentChange,
  observeCheckboxParent,
  readCheckboxParent,
} from "../../internal/browser/shared/checkbox-parent";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { fieldChange, fieldValidate, normalize } from "../../internal/browser/shared/fields";
import { projectOwnedStyle, styledLifecycle } from "../../internal/browser/shared/owned-styles";
import { isRecord } from "../../internal/browser/shared/schema";
import { mountWave } from "../../internal/browser/shared/wave";
import rules from "../../internal/schema/checkboxstyles/rules.json";
import { bindBubbleLock } from "./bubble-lock";
import { mountGroup, validateGroup } from "./group";
import { mountAppearance, readAppearance } from "./presentation";

function read(root: HTMLElement, context: ComponentContext) {
  const prefix = componentPrefix(root);
  const config = parseCheckboxConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  const input = root.querySelector(':scope > [data-antgo-part="checkbox-box"] > input');
  const box = root.querySelector<HTMLElement>(':scope > [data-antgo-part="checkbox-box"]');
  if (!(input instanceof HTMLInputElement) || input.type !== "checkbox" || !box)
    throw new Error("antgo: invalid checkbox DOM");
  if (config.binding && typeof context.models.read(config.binding, "boolean") !== "boolean")
    throw new Error("antgo: checkbox requires boolean model");
  if (config.disabledWhen) context.models.condition(config.disabledWhen);
  if (config.indeterminateWhen) context.models.condition(config.indeterminateWhen);
  return { config, prefix, input, box, css: readAppearance(root, config) };
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  if (root.hasAttribute("data-antgo-checkbox-group")) {
    validateGroup(root, context);
    return;
  }
  read(root, context);
};
export const mount: Mount = (root, context) => {
  if (root.hasAttribute("data-antgo-checkbox-group")) return mountGroup(root, context);
  return styledLifecycle(root, context, (owner, register) => {
    const { config, prefix, input, box, css } = read(root, context);
    register({ component: "checkbox", rules: rules.component });
    const appearance = mountAppearance(root, root, input, box, config, css, context);
    owner.cleanup(appearance.dispose);
    owner.cleanup(bindBubbleLock(root, input));
    let value = config.checked;
    const update = () => {
      const parent = readCheckboxParent(root);
      if (parent) value = parent.checked;
      else if (config.binding) value = context.models.read(config.binding, "boolean") as boolean;
      input.checked = value;
      input.indeterminate =
        parent?.indeterminate ??
        (config.indeterminateWhen
          ? context.models.condition(config.indeterminateWhen)
          : config.indeterminate);
      input.disabled =
        parent?.disabled ??
        (config.disabled ||
          (config.disabledWhen !== undefined && context.models.condition(config.disabledWhen)));
      box.classList.toggle(`${prefix}-indeterminate`, input.indeterminate);
      box.dataset.antgoCheckboxIndeterminate = String(input.indeterminate);
      box.classList.toggle(`${prefix}-checked`, value);
      root.dataset.antgoCheckboxWrapperChecked = String(value);
      root.dataset.antgoCheckboxWrapperDisabled = String(input.disabled);
      box.dataset.antgoCheckboxChecked = String(value);
      box.dataset.antgoCheckboxDisabled = String(input.disabled);
      box.classList.toggle(`${prefix}-disabled`, input.disabled);
      appearance.update();
    };
    update();
    owner.cleanup(observeCheckboxParent(root, update));
    owner.cleanup(
      context.models.subscribe(update, [
        config.binding,
        config.disabledWhen,
        config.indeterminateWhen,
      ]),
    );
    input.addEventListener(
      "change",
      () => {
        const proposed = input.checked;
        if (input.disabled) {
          update();
          return;
        }
        let changed = false;
        try {
          if (readCheckboxParent(root)) notifyCheckboxParentChange(root, proposed);
          else if (config.binding) {
            const normalized = normalize(root, context, config.binding, proposed);
            changed = normalized.changed;
            context.models.write(config.binding, normalized.value);
          } else if (!config.controlled) value = proposed;
        } catch (error) {
          update();
          context.report(error);
          return;
        }
        update();
        fieldChange(root, "change", changed);
        if (config.onChange)
          context.events.emit(root, "checkbox.change", config.onChange, {
            checked: proposed,
            value: input.value,
          });
        fieldValidate(root);
      },
      { signal: owner.signal },
    );
    input.addEventListener("blur", () => fieldChange(root, "blur"), { signal: owner.signal });
    input.form?.addEventListener(
      "reset",
      () =>
        queueMicrotask(() => {
          if (!config.controlled) value = config.checked;
          update();
        }),
      { signal: owner.signal },
    );
    owner.cleanup(mountWave(root, "Checkbox", context, owner.signal, () => input.disabled));
    return {
      update,
      snapshot: () => ({ checked: value }),
      restore: (state) => {
        if (!isRecord(state) || typeof state.checked !== "boolean")
          throw new Error("antgo: invalid checkbox snapshot");
        if (!config.controlled) {
          value = state.checked;
          update();
        }
      },
    };
  });
};

export const project = projectOwnedStyle;
