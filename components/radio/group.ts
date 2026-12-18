import {
  type Codec,
  type JSONValue,
  parseRadioConfig,
  parseRadioGroupConfig,
} from "../../internal/browser/generated/protocol";
import type { ComponentContext, Mount, TreeChange } from "../../internal/browser/runtime/lifecycle";
import type { Models } from "../../internal/browser/runtime/models";
import { validateValue } from "../../internal/browser/runtime/models";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { componentPrefix, configuration } from "../../internal/browser/shared/configuration";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { fieldChange, fieldValidate, normalize } from "../../internal/browser/shared/fields";
import { equalJSON } from "../../internal/browser/shared/json";
import { styledLifecycle } from "../../internal/browser/shared/owned-styles";
import {
  nearestRadioGroup,
  ownRadioContext,
  validateRadioScalar as scalar,
  validateRadioContext,
} from "../../internal/browser/shared/radio-context";
import {
  notifyRadioGroupParentChange,
  observeRadioGroupParent,
  readRadioGroupParentValue,
} from "../../internal/browser/shared/radio-group-parent";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownSemanticStyle, semanticCSS } from "../../internal/browser/shared/semantic-styles";
import rules from "../../internal/schema/radiostyles/rules.json";
import { checkpointRadioDOM } from "./native";
export type Controller = {
  current: () => unknown;
  register: (item: HTMLElement, update: (value: unknown) => void) => () => void;
  select: (item: HTMLElement, previous: unknown) => void;
};
const controllers = new WeakMap<HTMLElement, Controller>();
export function logical(item: Codec, value: JSONValue | undefined): unknown {
  if (value === undefined || value === null) return value;
  validateValue(item, value);
  const result = item.kind === "value" ? readComputed(value) : value;
  scalar(result);
  return result;
}
function validateSelection(item: Codec, selected: unknown): void {
  scalar(selected);
  if (selected !== undefined && selected !== null)
    validateValue(item, (item.kind === "value" ? computedValue(selected) : selected) as JSONValue);
}
function read(root: HTMLElement, context: ComponentContext) {
  const prefix = componentPrefix(root),
    config = parseRadioGroupConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  configuration({ prefixCls: config.antPrefix });
  if (
    !(root instanceof HTMLDivElement) ||
    root.dataset.antgoRadioKind !== "group" ||
    root.dataset.antgoReset !== "false" ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoSemanticState !== "static"
  )
    throw Error("radio: invalid Group root");
  validateRadioContext(config.context);
  if (config.context.owner !== root.id || config.context.prefix !== prefix)
    throw Error("radio: Group context identity mismatch");
  const formDefault = root.dataset.antgoRadioFormDefault;
  if (
    formDefault !== undefined &&
    (formDefault !== "true" || !config.context.inForm || !config.binding || !config.controlled)
  )
    throw Error("radio: invalid Form default");
  const initial = readComputed(config.context.value);
  validateSelection(config.context.item, initial);
  const selection = { ...config.context.item, nullable: true };
  if (config.binding) {
    const source = context.models.source(config.binding);
    if (!equalJSON(source.codec, selection)) throw Error("radio: Group binding codec mismatch");
    logical(config.context.item, source.value);
  }
  validateDOMEvents(config.events);
  if (config.semantics.length !== 1 || config.semantics[0]?.key !== "static")
    throw Error("radio: invalid Group style state");
  const css = semanticCSS(root.id, config.semantics, ["root"], {
    ownedParts: true,
    ownerWeight: rules.semanticOwnerWeight,
  });
  return {
    prefix,
    config,
    initial,
    css,
  };
}
export function groupOwner(root: HTMLElement, id: string, context?: ComponentContext): HTMLElement {
  const group = nearestRadioGroup(root, context?.parentOf);
  if (!group || group.id !== id) throw Error("radio: member Group ownership mismatch");
  return group;
}
export function controller(root: HTMLElement, id: string): Controller {
  const group = groupOwner(root, id),
    c = controllers.get(group);
  if (!c) throw Error("radio: Group must mount before its members");
  return c;
}
export function validateMember(root: HTMLElement, context: ComponentContext): void {
  const member = parseRadioConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (!member.group) {
    if (nearestRadioGroup(root, context.parentOf))
      throw Error("radio: missing member Group context");
    return;
  }
  const group = groupOwner(root, member.group.owner, context),
    { config } = read(group, context);
  validateRadioContext(member.group);
  if (!equalJSON({ ...member.group, value: null }, { ...config.context, value: null }))
    throw Error("radio: member inherited Group context mismatch");
  if (member.stored === undefined) throw Error("radio: missing Group item value");
  if (logical(config.context.item, member.stored) !== readComputed(member.value))
    throw Error("radio: inconsistent member value");
}
export const validateGroup = (root: HTMLElement, context: ComponentContext): void => {
  read(root, context);
};
export const mountGroup: Mount = (root, context) =>
  styledLifecycle(root, context, (owner, register) => {
    const { config, initial, css } = read(root, context);
    register({ component: "radio", rules: rules.component, rootPrefix: config.antPrefix });
    owner.cleanup(ownSemanticStyle(root, css));
    mountDOMEvents(root, config.events, context, owner.signal);
    let value = initial;
    let displayingDefault = root.dataset.antgoRadioFormDefault === "true";
    const members = new Map<HTMLElement, (value: unknown) => void>();
    const current = (models = context.models) => {
      const parent = readRadioGroupParentValue(root);
      if (parent) {
        validateSelection(config.context.item, parent.value);
        return parent.value;
      }
      if (!config.binding) return value;
      const bound = logical(config.context.item, models.source(config.binding).value);
      return bound === undefined && displayingDefault ? value : bound;
    };
    const update = () => {
      // A controlled value, including null, retires the initial default.
      // Later release to undefined must not revive it.
      if (
        displayingDefault &&
        config.binding &&
        logical(config.context.item, context.models.source(config.binding).value) !== undefined
      )
        displayingDefault = false;
      const selected = current();
      scalar(selected);
      for (const paint of members.values()) paint(selected);
    };
    const c: Controller = {
      current,
      register: (item, paint) => {
        if (groupOwner(item, root.id) !== root || members.has(item))
          throw Error("radio: duplicate Group member registration");
        members.set(item, paint);
        try {
          paint(current());
        } catch (error) {
          members.delete(item);
          throw error;
        }
        return () => {
          members.delete(item);
        };
      },
      select: (item, previous) => {
        if (!members.has(item)) throw Error("radio: unregistered Group change");
        const member = parseRadioConfig(JSON.parse(item.dataset.antgoProps ?? ""));
        if (member.stored === undefined) throw Error("radio: missing selected value");
        const proposed = logical(config.context.item, member.stored);
        let changed = false;
        try {
          if (readRadioGroupParentValue(root)) notifyRadioGroupParentChange(root, proposed);
          else if (config.binding) {
            const n = normalize(root, context, config.binding, member.stored);
            changed = n.changed;
            context.models.write(config.binding, n.value);
            if (displayingDefault) value = proposed;
          } else if (!config.controlled) value = proposed;
        } catch (error) {
          update();
          context.report(error);
          return;
        }
        update();
        fieldChange(root, "change", changed);
        if (proposed !== previous && config.onChange)
          context.events.emit(root, "radio.group.change", config.onChange, {
            checked: true,
            value: member.stored,
          });
        fieldValidate(root);
      },
    };
    owner.cleanup(
      ownRadioContext(root, () => ({ ...config.context, value: computedValue(current()) })),
    );
    controllers.set(root, c);
    owner.cleanup(() => {
      controllers.delete(root);
      members.clear();
    });
    owner.cleanup(observeRadioGroupParent(root, update));
    if (config.binding) owner.cleanup(context.models.subscribe(update, [config.binding]));
    root.addEventListener("focusout", () => fieldChange(root, "blur"), { signal: owner.signal });
    return {
      update,
      prepareChange: (change: TreeChange, models: Models) => {
        const added = change.added.flatMap((tree) => {
          const nodes = [...tree.querySelectorAll<HTMLElement>('[data-antgo-radio-kind="item"]')];
          if (tree instanceof HTMLElement && tree.matches('[data-antgo-radio-kind="item"]'))
            nodes.unshift(tree);
          return nodes.filter(
            (node) =>
              parseRadioConfig(JSON.parse(node.dataset.antgoProps ?? "")).group?.owner ===
                root.id && !members.has(node),
          );
        });
        if (!added.length) return { commit: () => {}, rollback: () => {} };
        let undo: (() => void) | undefined;
        return {
          commit: () => {
            const original = added.map(checkpointRadioDOM);
            undo = () => {
              const errors: unknown[] = [];
              for (const restore of [...original].reverse()) {
                try {
                  restore();
                } catch (error) {
                  errors.push(error);
                }
              }
              if (errors.length)
                throw new AggregateError(errors, "radio: member projection rollback failed");
            };
            // HTML insertion itself changes same-name live radios. Normalize the
            // detached inputs before that browser side effect, using the final
            // transaction preview rather than the old Go response selection.
            const selected = current(models);
            for (const node of added) {
              const member = parseRadioConfig(JSON.parse(node.dataset.antgoProps ?? ""));
              const input = node.querySelector<HTMLInputElement>(
                ':scope>[data-antgo-part="radio-holder"]>input',
              );
              if (!input) throw Error("radio: planned member input missing");
              const next = readComputed(member.value) === selected;
              input.defaultChecked = next;
              input.checked = next;
            }
          },
          // Restore caller-owned added DOM. The outer Runtime transaction restores
          // native peers after all logical and model rollback notifications.
          rollback: () => undo?.(),
        };
      },
      snapshot: () =>
        ({
          value: computedValue(value),
          controlled: config.controlled,
          displayingDefault,
        }) as unknown as JSONValue,
      restore: (snapshot) => {
        if (
          !isRecord(snapshot) ||
          !("value" in snapshot) ||
          typeof snapshot.controlled !== "boolean" ||
          typeof snapshot.displayingDefault !== "boolean"
        )
          throw Error("radio: invalid Group snapshot");
        const restored = readComputed(snapshot.value);
        validateSelection(config.context.item, restored);
        if (displayingDefault) {
          displayingDefault = snapshot.displayingDefault;
          if (displayingDefault) value = restored;
        }
        if (!config.controlled) {
          // The pinned native hook syncs a released controlled prop to undefined;
          // it does not reapply defaultValue or retain the last controlled value.
          value = snapshot.controlled ? undefined : restored;
        }
        update();
      },
    };
  });
