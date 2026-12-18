import {
  type CheckboxGroupOption,
  type Codec,
  type JSONValue,
  parseCheckboxGroupConfig,
  parseCheckboxGroupOption,
} from "../../internal/browser/generated/protocol";
import type { ComponentContext, Mount } from "../../internal/browser/runtime/lifecycle";
import { validateValue } from "../../internal/browser/runtime/models";
import { readComputed } from "../../internal/browser/shared/computed";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { fieldChange, fieldValidate, normalize } from "../../internal/browser/shared/fields";
import { equalJSON } from "../../internal/browser/shared/json";
import { styledLifecycle } from "../../internal/browser/shared/owned-styles";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownSemanticStyle, semanticCSS } from "../../internal/browser/shared/semantic-styles";
import { mountWave } from "../../internal/browser/shared/wave";
import rules from "../../internal/schema/checkboxstyles/rules.json";
import { bindBubbleLock } from "./bubble-lock";
import { mountAppearance, readAppearance } from "./presentation";

function choiceKey(item: Codec, value: JSONValue) {
  const native = item.kind === "value" ? readComputed(value) : value;
  if (typeof native === "boolean" || typeof native === "string") return native;
  if (
    typeof native === "number" &&
    Number.isFinite(native) &&
    Math.abs(native) <= Number.MAX_SAFE_INTEGER
  )
    return native;
  throw Error("checkbox: invalid scalar value");
}
type Choice = {
  key: ReturnType<typeof choiceKey>;
  node: HTMLElement;
  input: HTMLInputElement;
  box: HTMLElement;
  config: CheckboxGroupOption;
  css: string;
};
function read(root: HTMLElement, context: ComponentContext, inactive = new Set<HTMLElement>()) {
  const prefix = componentPrefix(root);
  const config = parseCheckboxGroupConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (
    !root.hasAttribute("data-antgo-checkbox-group") ||
    !["string", "boolean", "number", "value"].includes(config.item.kind) ||
    config.item.nullable
  )
    throw new Error("checkbox: invalid Group item codec");
  validateValue({ kind: "array", items: config.item }, config.value);
  for (const value of config.value) choiceKey(config.item, value);
  if (config.binding) {
    const source = context.models.source(config.binding);
    if (
      source.codec.kind !== "array" ||
      source.codec.format ||
      !equalJSON(source.codec.items, config.item)
    )
      throw new Error("checkbox: Group binding codec mismatch");
  }
  const seen = new Set<JSONValue>();
  const choices: Choice[] = [];
  for (const node of root.querySelectorAll<HTMLElement>("[data-antgo-group-option]")) {
    if (node.closest("[data-antgo-checkbox-group]") !== root || inactive.has(node)) continue;
    const option = parseCheckboxGroupOption(JSON.parse(node.dataset.antgoGroupOption ?? ""));
    validateValue(config.item, option.value);
    const key = choiceKey(config.item, option.value);
    if (seen.has(key)) throw new Error("checkbox: duplicate Group value");
    seen.add(key);
    const input = node.querySelector(':scope > [data-antgo-part="checkbox-box"] > input');
    const box = node.querySelector<HTMLElement>(':scope > [data-antgo-part="checkbox-box"]');
    if (!(input instanceof HTMLInputElement) || input.type !== "checkbox" || !box)
      throw new Error("checkbox: invalid Group option DOM");
    choices.push({ key, node, input, box, config: option, css: readAppearance(node, option) });
  }
  if (
    config.semantics &&
    (config.semantics.length !== 1 ||
      config.semantics[0]?.key !== "static" ||
      root.dataset.antgoSemanticOwner !== root.id ||
      root.dataset.antgoSemanticState !== "static")
  )
    throw Error("checkbox: invalid Group style state");
  const css = semanticCSS(root.id, config.semantics ?? [], ["root"], {
    ownedParts: true,
    ownerWeight: 6,
  });
  return { prefix, config, choices, css };
}
export function validateGroup(root: HTMLElement, context: ComponentContext): void {
  read(root, context);
}
export const mountGroup: Mount = (root, context) =>
  styledLifecycle(root, context, (owner, register) => {
    const inactive = new Set<HTMLElement>();
    const initial = read(root, context);
    let { prefix, config, choices } = initial;
    owner.cleanup(ownSemanticStyle(root, initial.css));
    register({ component: "checkbox", rules: rules.component });
    let value = config.value;
    const members = new Map<HTMLElement, { update: () => void; dispose: () => void }>();
    const release = (node: HTMLElement) => {
      members.get(node)?.dispose();
      members.delete(node);
    };
    owner.cleanup(() => {
      for (const node of members.keys()) release(node);
    });
    const update = () => {
      ({ prefix, config, choices } = read(root, context, inactive));
      if (config.binding) {
        const current = context.models.source(config.binding).value;
        if (current === undefined || current === null) value = [];
        else {
          validateValue({ kind: "array", items: config.item }, current);
          value = current as JSONValue[];
        }
      }
      const selectedKeys = new Set(value.map((v) => choiceKey(config.item, v)));
      const live = new Set(choices.map((choice) => choice.node));
      for (const node of members.keys()) if (!live.has(node)) release(node);
      for (const choice of choices) {
        if (!members.has(choice.node)) {
          const appearance = mountAppearance(
            root,
            choice.node,
            choice.input,
            choice.box,
            choice.config,
            choice.css,
            context,
          );
          const unlock = bindBubbleLock(choice.node, choice.input);
          const stop = mountWave(
            choice.node,
            "Checkbox",
            context,
            owner.signal,
            () => choice.input.disabled,
            root,
          );
          members.set(choice.node, {
            update: appearance.update,
            dispose() {
              appearance.dispose();
              unlock();
              stop();
            },
          });
        }
        const checked = selectedKeys.has(choice.key);
        const disabled = choice.config.disabled;
        choice.input.checked = checked;
        choice.input.indeterminate = choice.config.indeterminate;
        choice.box.dataset.antgoCheckboxIndeterminate = String(choice.config.indeterminate);
        choice.input.disabled = disabled;
        choice.node.dataset.antgoCheckboxWrapperChecked = String(checked);
        choice.node.dataset.antgoCheckboxWrapperDisabled = String(disabled);
        choice.box.dataset.antgoCheckboxChecked = String(checked);
        choice.box.dataset.antgoCheckboxDisabled = String(disabled);
        choice.node.classList.toggle(`${prefix}-wrapper-checked`, checked);
        choice.node.classList.toggle(`${prefix}-wrapper-disabled`, disabled);
        choice.box.classList.toggle(`${prefix}-checked`, checked);
        choice.box.classList.toggle(`${prefix}-disabled`, disabled);
        choice.box.classList.toggle(`${prefix}-indeterminate`, choice.input.indeterminate);
        members.get(choice.node)?.update();
      }
    };
    root.addEventListener(
      "change",
      (event) => {
        const choice = choices.find((choice) => choice.input === event.target);
        if (!choice) return;
        const checked = choice.input.checked;
        if (choice.config.disabled) {
          update();
          return;
        }
        const proposed = [...value];
        const index = proposed.findIndex((v) => choiceKey(config.item, v) === choice.key);
        if (index < 0) proposed.push(choice.config.value);
        else proposed.splice(index, 1);
        const registered = choices.map((choice) => choice.key);
        const selected = proposed
          .filter((value) => registered.includes(choiceKey(config.item, value)))
          .sort(
            (a, b) =>
              registered.indexOf(choiceKey(config.item, a)) -
              registered.indexOf(choiceKey(config.item, b)),
          );
        let changed = false;
        try {
          if (config.binding) {
            const normalized = normalize(root, context, config.binding, selected);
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
        if (choice.config.onChange)
          context.events.emit(
            root,
            `checkbox.option:${JSON.stringify(choice.config.value)}`,
            choice.config.onChange,
            { checked, value: choice.config.value },
          );
        if (config.onChange)
          context.events.emit(root, "checkbox.group.change", config.onChange, { values: selected });
        fieldValidate(root);
      },
      { signal: owner.signal },
    );
    root.addEventListener("focusout", () => fieldChange(root, "blur"), { signal: owner.signal });
    root.closest("form")?.addEventListener(
      "reset",
      () =>
        queueMicrotask(() => {
          if (owner.signal.aborted) return;
          if (!config.controlled) value = config.value;
          update();
        }),
      { signal: owner.signal },
    );
    update();
    owner.cleanup(context.models.subscribe(update, [config.binding]));
    return {
      update,
      afterMount: (tree) => {
        if (!tree.contains(root) && !root.contains(tree)) return;
        for (const node of inactive)
          if (!root.contains(node) || node === tree || tree.contains(node)) inactive.delete(node);
        update();
      },
      prepareChange: (change) => {
        const removed = choices.filter((choice) =>
          change.removed.some(
            (tree) =>
              tree === choice.node ||
              tree.contains(choice.node) ||
              tree === choice.input ||
              tree.contains(choice.input),
          ),
        );
        const before = new Set(inactive);
        return {
          commit: () => {
            for (const choice of removed) {
              inactive.add(choice.node);
              release(choice.node);
            }
          },
          rollback: () => {
            inactive.clear();
            for (const node of before) inactive.add(node);
            update();
          },
        };
      },
      snapshot: () => ({ value }),
      restore: (snapshot) => {
        if (!isRecord(snapshot)) throw new Error("checkbox: invalid Group snapshot");
        validateValue({ kind: "array", items: config.item }, snapshot.value);
        if (!config.controlled) value = snapshot.value as JSONValue[];
        update();
      },
    };
  });
