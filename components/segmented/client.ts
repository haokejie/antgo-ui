import { type JSONValue, parseSegmentedConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { validateValue } from "../../internal/browser/runtime/models";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { fieldChange, fieldValidate, normalize } from "../../internal/browser/shared/fields";
import { equalJSON } from "../../internal/browser/shared/json";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  notifySegmentedParentChange,
  observeSegmentedParent,
  readSegmentedParentValue,
} from "../../internal/browser/shared/segmented-parent";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import { logicalValue, storedValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/segmentedstyles/rules.json";
import { changeAfterClick, registerNative } from "../radio/native";
import { nextOption } from "./logic";
import { mountThumb } from "./motion";

function scalar(value: unknown, option = false): void {
  if (typeof value === "string" || typeof value === "number") return;
  if (!option && (value === undefined || value === null)) return;
  throw Error("segmented: value must be a string or number");
}
function read(root: HTMLElement, context: ComponentContext) {
  const prefix = componentPrefix(root);
  const config = parseSegmentedConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  const group = [...root.children].find((node) => node.classList.contains(`${prefix}-group`));
  if (
    !(root instanceof HTMLDivElement) ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoReset !== "false" ||
    !(group instanceof HTMLDivElement) ||
    root.dataset.antgoSegmentedBaseclass === undefined ||
    !["true", "false"].includes(root.dataset.antgoSegmentedDefaultTabindex ?? "")
  )
    throw Error("segmented: invalid root structure");
  const options = config.options.map((option) => ({
    ...option,
    value: readComputed(option.value),
  }));
  for (const option of options) scalar(option.value, true);
  scalar(readComputed(config.value));
  scalar(readComputed(config.defaultValue));
  if (config.binding) {
    if (!config.controlled) throw Error("segmented: binding has no value owner");
    const source = context.models.source(config.binding);
    if (!equalJSON(source.codec, config.valueCodec))
      throw Error("segmented: inconsistent binding codec");
    scalar(logicalValue(config.valueCodec, source.value));
  }
  if (config.disabledWhen) context.models.condition(config.disabledWhen);
  validateDOMEvents(config.events);
  if (config.semantics.length !== 1 || config.semantics[0]?.key !== "static")
    throw Error("segmented: invalid semantic state");
  const labels = [
    ...group.querySelectorAll<HTMLElement>(":scope > label[data-antgo-segmented-index]"),
  ];
  if (labels.length !== options.length) throw Error("segmented: invalid option count");
  const inputs = labels.map((label, index) => {
    const input = label.querySelector(":scope > input");
    if (
      !(input instanceof HTMLInputElement) ||
      input.type !== "radio" ||
      label.dataset.antgoSegmentedIndex !== String(index) ||
      !input.id ||
      input.hasAttribute("value") ||
      input.getAttribute("name") !== (config.name ?? null)
    )
      throw Error("segmented: invalid option structure");
    return input;
  });
  const styles = prepareSemanticStyle(
    root.id,
    config.semantics,
    ["root", "icon", "label", "item"],
    {
      ownedParts: true,
      ownerWeight: 4,
    },
  );
  return { config, prefix, group, options, labels, inputs, styles };
}

export const validate = (root: HTMLElement, context: ComponentContext): void => {
  read(root, context);
};
export const project = (
  root: HTMLElement,
  previous: unknown,
  _context: ComponentContext,
  preserve: boolean,
): void => {
  if (!preserve) return;
  if (!isRecord(previous) || typeof previous.zeroRuntime !== "boolean")
    throw Error("segmented: invalid preserved style mode");
  root.dataset.antgoSegmentedZeroPreserved = String(previous.zeroRuntime);
};

export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const c = read(root, context),
      { config, prefix, options, labels, inputs } = c;
    owner.cleanup(c.styles.mount(root));
    mountDOMEvents(root, config.events, context, owner.signal);
    const scope = () => context.themes.graph.require(root.dataset.antgoTheme ?? "");
    const declared = readComputed(config.value);
    const prop = () => {
      const parent = readSegmentedParentValue(root);
      if (parent) return parent.value;
      if (!config.binding) return declared;
      const source = context.models.source(config.binding);
      return logicalValue(config.valueCodec, source.value);
    };
    let inner = readComputed(config.defaultValue),
      lastProp = prop();
    let selected = lastProp === undefined ? inner : lastProp;
    let keyboard = false,
      focused = false;
    let keyboardBatch = false,
      keyboardFrame = 0;
    const preserved = root.dataset.antgoSegmentedZeroPreserved;
    if (preserved !== undefined && preserved !== "true" && preserved !== "false")
      throw Error("segmented: invalid projected style mode");
    let zero =
      preserved === undefined
        ? (scope().result.effective.zeroRuntime ?? false)
        : preserved === "true";
    delete root.dataset.antgoSegmentedZeroPreserved;
    const disabled = () =>
      config.disabled ||
      (config.disabledWhen !== undefined && context.models.condition(config.disabledWhen));
    const thumb = mountThumb(
      root,
      c.group,
      prefix,
      config.motionName,
      config.vertical,
      root.classList.contains(`${prefix}-rtl`),
      () => paint(),
    );
    owner.cleanup(thumb.destroy);
    const paint = () => {
      if (keyboardBatch) return;
      const off = disabled();
      root.classList.toggle(`${prefix}-disabled`, off);
      if (root.dataset.antgoSegmentedDefaultTabindex === "true") {
        if (off) root.removeAttribute("tabindex");
        else root.tabIndex = 0;
      }
      for (const [index, input] of inputs.entries()) {
        const option = options[index],
          label = labels[index];
        if (!option || !label) throw Error("segmented: missing option");
        const checked = option.value === selected;
        input.checked = checked;
        input.disabled = off || option.disabled;
        label.classList.toggle(`${prefix}-item-disabled`, input.disabled);
        const selectedClass = `${prefix}-item-selected`;
        const showSelection = checked && !thumb.active();
        if (showSelection && !label.classList.contains(selectedClass))
          label.classList.remove(`${prefix}-item-selected-text`);
        label.classList.toggle(selectedClass, showSelection);
        label.classList.toggle(`${prefix}-item-selected-text`, checked);
        label.classList.toggle(`${prefix}-item-focused`, checked && focused && keyboard);
      }
    };
    const refresh = () => {
      if (keyboardBatch) return;
      const current = prop();
      scalar(current);
      // useControlledState synchronizes its inner state only after a prop change.
      if (!Object.is(lastProp, current)) {
        inner = current;
        lastProp = current;
      }
      const value = current === undefined ? inner : current;
      if (value !== selected) {
        const previousIndex = options.findIndex((option) => option.value === selected);
        const nextIndex = options.findIndex((option) => option.value === value);
        selected = value;
        thumb.select(labels[previousIndex], labels[nextIndex]);
      }
      paint();
    };
    const theme = () => {
      const s = scope();
      const hash = styleHashClass(
        s.namespace.prefix,
        s.result.effective.hashed ?? true,
        context.themes.development,
      );
      const base = root.dataset.antgoSegmentedBaseclass;
      if (base === undefined) throw Error("segmented: missing declared classes");
      const semantic = config.semantics[0]?.classNames.root ?? "";
      root.className = [base, semantic, hash, s.namespace.key].filter(Boolean).join(" ");
      root.dataset.antgoCssVarUser = [base, semantic, hash].filter(Boolean).join(" ");
      if (!zero)
        activateStructuralStyle(
          "segmented",
          rules.component,
          prefix,
          hash,
          s.namespace.prefix,
          context,
        );
      paint();
    };
    const snapshot = (): JSONValue => ({
      inner: computedValue(inner),
      prop: computedValue(lastProp),
      selected: computedValue(selected),
      keyboard,
      focused,
      zeroRuntime: zero,
      motion: thumb.snapshot(),
    });
    const load = (raw: JSONValue) => {
      if (
        !isRecord(raw) ||
        typeof raw.keyboard !== "boolean" ||
        typeof raw.focused !== "boolean" ||
        typeof raw.zeroRuntime !== "boolean" ||
        raw.motion === undefined
      )
        throw Error("segmented: invalid snapshot");
      inner = readComputed(raw.inner);
      lastProp = readComputed(raw.prop);
      selected = readComputed(raw.selected);
      scalar(inner);
      scalar(lastProp);
      scalar(selected);
      keyboard = raw.keyboard;
      focused = raw.focused;
      zero = raw.zeroRuntime;
      thumb.restore(raw.motion as JSONValue);
      theme();
      refresh();
    };
    const change = (next: unknown) => {
      scalar(next);
      const saved = snapshot(),
        models = context.models.snapshot();
      const batch = context.models.batch(),
        publication = context.events.publication();
      try {
        inner = next;
        let changed = false;
        if (config.binding && !readSegmentedParentValue(root)) {
          const normalized = normalize(root, context, config.binding, next);
          changed = normalized.changed;
          context.models.write(config.binding, normalized.value);
        }
        refresh();
        fieldChange(root, "change", changed);
        if (config.onChange) {
          const data = storedValue(config.changeCodec, next);
          validateValue(config.changeCodec, data);
          context.events.emit(root, "segmented.change", config.onChange, data);
        }
        if (readSegmentedParentValue(root)) {
          scalar(next, true);
          notifySegmentedParentChange(root, next as string | number);
        }
        fieldValidate(root);
        batch.commit();
      } catch (error) {
        const errors: unknown[] = [error];
        for (const undo of [
          () => context.models.restore(models),
          () => batch.rollback(),
          () => load(saved),
          () => context.models.refresh(),
          () => publication.rollback(),
        ]) {
          try {
            undo();
          } catch (rollback) {
            errors.push(rollback);
          }
        }
        if (errors.length > 1)
          throw new AggregateError(errors, "segmented: change rollback failed");
        throw error;
      }
      publication.commit();
    };
    const trackers = inputs.map((input, index) =>
      registerNative(input, () => options[index]?.value === selected),
    );
    for (const tracker of trackers) owner.cleanup(tracker.destroy);
    // React's key handler queues its render. The browser decides whether the
    // microtask checkpoint is before or after its default radio click. Keeping
    // checked and its tracker untouched until that checkpoint preserves both
    // engines' actual onChange sequence without manufacturing callbacks.
    const flushKeyboard = () => {
      if (keyboardFrame) cancelAnimationFrame(keyboardFrame);
      keyboardFrame = 0;
      if (!keyboardBatch || owner.signal.aborted) return;
      keyboardBatch = false;
      refresh();
    };
    root.addEventListener(
      "keydown",
      () => {
        if (keyboardBatch) queueMicrotask(flushKeyboard);
      },
      { signal: owner.signal },
    );
    owner.cleanup(() => {
      if (keyboardFrame) cancelAnimationFrame(keyboardFrame);
      keyboardFrame = 0;
      keyboardBatch = false;
    });
    const locks = new Map<HTMLInputElement, number>();
    owner.cleanup(() => {
      for (const frame of locks.values()) cancelAnimationFrame(frame);
      locks.clear();
    });
    for (const [index, input] of inputs.entries()) {
      const label = labels[index],
        option = options[index],
        tracker = trackers[index];
      if (!label || !option || !tracker) throw Error("segmented: missing native option");
      label.addEventListener(
        "mousedown",
        () => {
          keyboard = false;
          paint();
        },
        { signal: owner.signal },
      );
      label.addEventListener(
        "click",
        () => {
          const previous = locks.get(input);
          if (previous) cancelAnimationFrame(previous);
          locks.set(
            input,
            requestAnimationFrame(() => locks.delete(input)),
          );
        },
        { signal: owner.signal },
      );
      input.addEventListener(
        "click",
        (event) => {
          const lock = locks.get(input),
            forwarded = lock !== undefined;
          if (lock !== undefined) {
            event.stopPropagation();
            cancelAnimationFrame(lock);
            locks.delete(input);
          }
          const changed = tracker.changed();
          if (input.disabled || !changed) return;
          changeAfterClick(
            input,
            event,
            forwarded,
            owner.signal,
            () => {
              keyboardBatch = false;
              if (keyboardFrame) cancelAnimationFrame(keyboardFrame);
              keyboardFrame = 0;
              change(option.value);
            },
            context.report,
          );
        },
        { signal: owner.signal },
      );
      input.addEventListener(
        "focus",
        () => {
          focused = true;
          paint();
        },
        { signal: owner.signal },
      );
      input.addEventListener(
        "blur",
        () => {
          focused = false;
          paint();
          fieldChange(root, "blur");
        },
        { signal: owner.signal },
      );
      input.addEventListener(
        "keyup",
        (event) => {
          if (event.key === "Tab") {
            keyboard = true;
            paint();
          }
        },
        { signal: owner.signal },
      );
      input.addEventListener(
        "keydown",
        (event) => {
          let offset = 0;
          if (event.key === "ArrowLeft" || event.key === "ArrowUp") offset = -1;
          if (event.key === "ArrowRight" || event.key === "ArrowDown") offset = 1;
          if (!offset) return;
          const next = nextOption(options, selected, offset);
          if (next !== selected) {
            keyboardBatch = true;
            if (!keyboardFrame) keyboardFrame = requestAnimationFrame(flushKeyboard);
            try {
              change(next);
            } catch (error) {
              context.report(error);
            }
          }
        },
        { signal: owner.signal },
      );
    }
    if (config.binding || config.disabledWhen)
      owner.cleanup(context.models.subscribe(refresh, [config.binding, config.disabledWhen]));
    owner.cleanup(observeSegmentedParent(root, refresh));
    context.themes.observe(root, theme, { signal: owner.signal, tokens: [] });
    theme();
    refresh();
    return {
      update: refresh,
      snapshot,
      restore: load,
      native: {
        snapshot: () => ({
          state: snapshot(),
          inputs: trackers.map((tracker) => tracker.snapshot()),
        }),
        restore(raw) {
          if (
            !isRecord(raw) ||
            !Array.isArray(raw.inputs) ||
            raw.inputs.length !== trackers.length ||
            raw.state === undefined
          )
            throw Error("segmented: invalid native snapshot");
          load(raw.state as JSONValue);
          for (const [index, value] of raw.inputs.entries()) {
            if (
              !isRecord(value) ||
              typeof value.checked !== "boolean" ||
              typeof value.tracker !== "string" ||
              (value.checkedAttribute !== null && typeof value.checkedAttribute !== "string")
            )
              throw Error("segmented: invalid native input snapshot");
            trackers[index]?.restore({
              checked: value.checked,
              tracker: value.tracker,
              checkedAttribute: value.checkedAttribute,
            });
          }
        },
      },
    };
  });
