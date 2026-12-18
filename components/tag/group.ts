import {
  type Codec,
  type JSONValue,
  parseTagGroupConfig,
} from "../../internal/browser/generated/protocol";
import type { ComponentContext, Mount } from "../../internal/browser/runtime/lifecycle";
import { validateValue } from "../../internal/browser/runtime/models";
import { readComputed } from "../../internal/browser/shared/computed";
import { componentPrefix, validPrefix } from "../../internal/browser/shared/configuration";
import { fieldChange, fieldValidate, normalize } from "../../internal/browser/shared/fields";
import { equalJSON } from "../../internal/browser/shared/json";
import { styledLifecycle } from "../../internal/browser/shared/owned-styles";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownSemanticStyle, semanticCSS } from "../../internal/browser/shared/semantic-styles";
import rules from "../../internal/schema/tagstyles/rules.json";

type Controller = { register: (item: HTMLElement) => () => void };
const groups = new WeakMap<HTMLElement, Controller>();
function scalar(item: Codec, value: JSONValue): string | number {
  validateValue(item, value);
  const raw = item.kind === "value" ? readComputed(value) : value;
  if (
    typeof raw !== "string" &&
    (typeof raw !== "number" || !Number.isFinite(raw) || Math.abs(raw) > Number.MAX_SAFE_INTEGER)
  )
    throw Error("tag: selection requires finite string/number values");
  return raw as string | number;
}
function read(root: HTMLElement, context: ComponentContext) {
  const prefix = componentPrefix(root),
    config = parseTagGroupConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (
    !(root instanceof HTMLDivElement) ||
    root.dataset.antgoTagKind !== "group" ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoSemanticState !== "static" ||
    root.dataset.antgoReset !== "false" ||
    config.semantics.length !== 1 ||
    config.semantics[0]?.key !== "static"
  )
    throw Error("tag: invalid Group root");
  if (!["string", "number", "value"].includes(config.item.kind) || config.item.nullable)
    throw Error("tag: invalid Group item codec");
  const selection: Codec = config.multiple
    ? { kind: "array", items: config.item, nullable: true }
    : { ...config.item, nullable: true };
  validateValue(selection, config.value);
  const validateSelection = (value: JSONValue | undefined) => {
    if (value === undefined || value === null) return;
    validateValue(selection, value);
    if (config.multiple) {
      if (!Array.isArray(value)) throw Error("tag: invalid multiple selection");
      for (const entry of value) scalar(config.item, entry);
    } else scalar(config.item, value);
  };
  validateSelection(config.value);
  if (config.binding) {
    const source = context.models.source(config.binding);
    if (!equalJSON(source.codec, selection)) throw Error("tag: Group selection codec mismatch");
    validateSelection(source.value);
  }
  for (const option of config.options) scalar(config.item, option);
  semanticCSS(root.id, config.semantics, ["root", "item"], { ownedParts: true });
  const state = config.semantics[0];
  if (!state) throw Error("tag: missing Group semantics");
  const css = semanticCSS(
    root.id,
    [
      {
        ...state,
        classNames: { root: state.classNames.root ?? "" },
        styles: state.styles.filter((s) => s.part === "root"),
      },
    ],
    ["root"],
    { ownedParts: true },
  );
  const items = [...root.querySelectorAll<HTMLElement>("[data-antgo-tag-item-owner]")].filter(
    (n) => n.dataset.antgoTagItemOwner === root.id,
  );
  if (items.length !== config.options.length) throw Error("tag: Group item count mismatch");
  for (const [index, item] of items.entries())
    if (
      item.dataset.antgoTagItemIndex !== String(index) ||
      item.dataset.antgoTagKind !== "group-item" ||
      item.closest('[data-antgo-tag-kind="group"]') !== root
    )
      throw Error("tag: invalid Group item ownership");
  return { prefix, config, items, css, validateSelection };
}
export function validateItem(item: HTMLElement, id: string | undefined): HTMLElement {
  const root = item.parentElement?.closest<HTMLElement>('[data-antgo-tag-kind="group"]');
  if (!id || !root || root.id !== id || item.dataset.antgoTagItemOwner !== id)
    throw Error("tag: Group item has no matching owner");
  return root;
}
export function registerItem(item: HTMLElement, id: string | undefined): () => void {
  const root = validateItem(item, id),
    controller = groups.get(root);
  if (!controller) throw Error("tag: Group must mount before its items");
  return controller.register(item);
}
export const validateGroup = (root: HTMLElement, context: ComponentContext): void => {
  read(root, context);
};
export const mountGroup: Mount = (root, context) =>
  styledLifecycle(root, context, (owner, register) => {
    const { prefix, config, items, css, validateSelection } = read(root, context);
    const iconPrefix = root.dataset.antgoTagIconPrefix;
    if (!iconPrefix || !validPrefix(iconPrefix)) throw Error("tag: invalid group icon prefix");
    register({ component: "tag", rules: rules.component, iconPrefix });
    owner.cleanup(ownSemanticStyle(root, css));
    const active = new Set<HTMLElement>();
    let value = config.value;
    const current = (): JSONValue =>
      config.binding ? (context.models.source(config.binding).value ?? null) : value;
    const update = () => {
      const actual = current();
      validateSelection(actual);
      const selected = selectionValues(actual, config.multiple).map((v) => scalar(config.item, v));
      for (const item of active) {
        const index = Number(item.dataset.antgoTagItemIndex),
          raw = config.options[index];
        if (raw === undefined) throw Error("tag: missing option");
        const checked = selected.includes(scalar(config.item, raw));
        item.setAttribute("aria-checked", String(checked));
        item.dataset.antgoTagChecked = String(checked);
        context.themes.componentClass(item, `${prefix}-checkable-checked`, checked);
      }
    };
    const controller: Controller = {
      register: (item) => {
        if (!items.includes(item) || active.has(item))
          throw Error("tag: invalid duplicate Group registration");
        active.add(item);
        try {
          update();
        } catch (error) {
          active.delete(item);
          throw error;
        }
        return () => {
          active.delete(item);
        };
      },
    };
    if (groups.has(root)) throw Error("tag: Group already mounted");
    groups.set(root, controller);
    owner.cleanup(() => {
      groups.delete(root);
      active.clear();
    });
    owner.cleanup(context.models.subscribe(update, [config.binding]));
    const choose = (item: HTMLElement) => {
      if (config.disabled || !active.has(item)) return;
      const option = config.options[Number(item.dataset.antgoTagItemIndex)];
      if (option === undefined) throw Error("tag: missing option");
      const actual = current();
      const selected = selectionValues(actual, config.multiple);
      const primitive = scalar(config.item, option),
        checked = selected.some((v) => scalar(config.item, v) === primitive);
      let proposed: JSONValue;
      if (config.multiple) {
        if (checked) proposed = selected.filter((v) => scalar(config.item, v) !== primitive);
        else proposed = [...selected, option];
      } else {
        if (checked) proposed = null;
        else proposed = option;
      }
      let changed = false;
      try {
        if (config.binding) {
          const next = normalize(root, context, config.binding, proposed);
          changed = next.changed;
          context.models.write(config.binding, next.value);
        } else if (!config.controlled) value = proposed;
      } catch (error) {
        update();
        context.report(error);
        return;
      }
      update();
      fieldChange(root, "change", changed);
      if (config.onChange) context.events.emit(root, "tag.group.change", config.onChange, proposed);
      fieldValidate(root);
    };
    const itemFor = (event: Event): HTMLElement | undefined => {
      const item =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>("[data-antgo-tag-item-owner]")
          : null;
      return item?.dataset.antgoTagItemOwner === root.id && active.has(item) ? item : undefined;
    };
    root.addEventListener(
      "click",
      (event) => {
        const item = itemFor(event);
        if (item)
          try {
            choose(item);
          } catch (error) {
            context.report(error);
          }
      },
      { signal: owner.signal },
    );
    root.addEventListener(
      "keydown",
      (event) => {
        const item = itemFor(event);
        if (!item || event.defaultPrevented || config.disabled || event.key !== " ") return;
        event.preventDefault();
        if (!event.repeat)
          try {
            choose(item);
          } catch (error) {
            context.report(error);
          }
      },
      { signal: owner.signal },
    );
    root.addEventListener("focusout", () => fieldChange(root, "blur"), { signal: owner.signal });
    return {
      update,
      snapshot: () => ({ value: structuredClone(value) }),
      restore: (state) => {
        if (!isRecord(state) || !Object.hasOwn(state, "value"))
          throw Error("tag: invalid Group snapshot");
        validateSelection(state.value as JSONValue);
        if (!config.controlled) {
          value = state.value as JSONValue;
          update();
        }
      },
    };
  });

function selectionValues(value: JSONValue, multiple: boolean): JSONValue[] {
  if (value === null) return [];
  if (multiple) {
    if (!Array.isArray(value)) throw Error("tag: expected selection array");
    return value;
  }
  return [value];
}
