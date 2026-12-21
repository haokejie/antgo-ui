import { type JSONValue, parseInputNumberConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import {
  domSnapshot,
  mountElementDOMEvents,
  validateDOMEvents,
} from "../../internal/browser/shared/dom-events";
import { fieldChange, fieldValidate, normalize } from "../../internal/browser/shared/fields";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { resolveVariant, validateVariantSource } from "../../internal/browser/shared/form-variant";
import { registerInputControl } from "../../internal/browser/shared/input-control";
import {
  formatInputNumberParent,
  hasInputNumberParentFormatter,
  notifyInputNumberParentChange,
  observeInputNumberParent,
  readInputNumberParentValue,
} from "../../internal/browser/shared/inputnumber-parent";
import { equalJSON } from "../../internal/browser/shared/json";
import { isRecord } from "../../internal/browser/shared/schema";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import { storedValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/inputnumberstyles/rules.json";
import links from "../../internal/schema/sharedlinkstyles/rules.json";
import {
  changeValue,
  createNumberState,
  type Emitter,
  type NumberEvent,
  numberValue,
  readNumber,
} from "./logic";

const parts = ["root", "prefix", "suffix", "input", "actions", "clear"];
function reflectInputValue(input: HTMLInputElement, text: string): void {
  if (input.value !== text) input.value = text;
  if (
    (input.type !== "number" || input.ownerDocument.activeElement !== input) &&
    input.defaultValue !== text
  )
    input.defaultValue = text;
}
function nativeInput(root: HTMLElement): HTMLInputElement {
  const input = root.querySelector(":scope>input");
  if (
    !(root instanceof HTMLDivElement) ||
    !(input instanceof HTMLInputElement) ||
    !input.id ||
    root.id !== `${input.id}-root` ||
    root.dataset.antgoInputnumberInput !== input.id
  )
    throw Error("inputnumber: invalid native input identity");
  return input;
}
export const identity = (root: HTMLElement): string => nativeInput(root).id;
function read(root: HTMLElement, context: ComponentContext) {
  const c = parseInputNumberConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    input = nativeInput(root),
    prefix = componentPrefix(root),
    source = root.nextElementSibling;
  if (
    !(source instanceof HTMLTemplateElement) ||
    source.dataset.antgoInputnumberActions !== root.id ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoInputnumberBaseclass === undefined ||
    !["true", "false"].includes(root.dataset.antgoInputnumberAriaNowOverride ?? "")
  )
    throw Error("inputnumber: invalid prepared structure");
  if (c.binding && !equalJSON(c.valueCodec, context.models.source(c.binding).codec))
    throw Error("inputnumber: binding codec mismatch");
  validateDOMEvents(c.events);
  validateDOMEvents(c.rootEvents);
  validateVariantSource(root, c.variantSource, context.parentOf);
  const actions = [
    ...root.querySelectorAll<HTMLElement>("[data-antgo-inputnumber-action]"),
    ...source.content.querySelectorAll<HTMLElement>("[data-antgo-inputnumber-action]"),
  ].filter((node) => node.dataset.antgoInputnumberOwner === root.id);
  if (
    actions.length !== (c.controls ? 2 : 0) ||
    new Set(actions.map((node) => node.dataset.antgoInputnumberAction)).size !== actions.length
  )
    throw Error("inputnumber: invalid action ownership");
  const clear = root.querySelector<HTMLButtonElement>(
    `:scope > [data-antgo-semantic-part="suffix"] > button[data-antgo-inputnumber-clear="${CSS.escape(root.id)}"]`,
  );
  if (Boolean(clear) !== Boolean(c.allowClear)) throw Error("inputnumber: invalid clear control");
  const styles = prepareSemanticStyle(root.id, c.semantics, parts, {
    ownedParts: true,
    ownerWeight: 8,
  });
  return { c, input, prefix, source, actions, styles, clear };
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  read(root, context);
};

export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { c, input, prefix, source, actions, styles, clear } = read(root, context);
    owner.cleanup(styles.mount(root));
    owner.cleanup(registerInputControl(root, input));
    const prop = () => {
      const parent = readInputNumberParentValue(root);
      if (parent) return parent.value;
      return readNumber(c.valueCodec, c.binding ? context.models.source(c.binding).value : c.value);
    };
    const state = createNumberState({
      value: prop(),
      valueCodec: c.valueCodec,
      parentFormatter: (value, info) => formatInputNumberParent(root, value, info),
      hasParentFormatter: () => hasInputNumberParentFormatter(root),
      defaultValue: readNumber(c.changeCodec, c.defaultValue),
      min: numberValue(readComputed(c.min)),
      max: numberValue(readComputed(c.max)),
      step: numberValue(readComputed(c.step)) ?? 1,
      stringMode: c.stringMode,
      disabled: c.disabled,
      readOnly: c.readOnly,
      ...(c.precision === undefined ? {} : { precision: c.precision }),
      ...(c.decimalSeparator === undefined ? {} : { decimalSeparator: c.decimalSeparator }),
      ...(c.formatter ? { formatter: c.formatter } : {}),
      ...(c.parser ? { parser: c.parser } : {}),
    });
    let focused = false,
      shift = false,
      busy = false,
      painting = false,
      repaint = false,
      hash = c.hashClass;
    let repeating: ReturnType<typeof setTimeout> | undefined;
    let held: { up: boolean; due: number } | undefined;
    let correctionFrame = 0;
    let stopFrame = 0;
    let cursor: { start: number; before: string; after: string } | null = null;
    let actionsHolder = root.querySelector<HTMLDivElement>(`:scope>.${CSS.escape(prefix)}-actions`);
    const off = () =>
      c.disabled ||
      root.hasAttribute("data-antgo-form-pending") ||
      !!(c.disabledWhen && context.models.condition(c.disabledWhen));
    const words = (text: string) => text.split(/[\t\n\f\r ]+/).filter(Boolean);
    const baseline = new Map<HTMLElement, string>();
    for (const node of [
      root,
      ...root.querySelectorAll<HTMLElement>("[data-antgo-semantic-part]"),
    ]) {
      if (node.dataset.antgoSemanticPartOwner !== root.id) continue;
      const part = node.dataset.antgoSemanticPart ?? "root";
      const semanticClasses = new Set(
        c.semantics.flatMap((item) => words(item.classNames[part] ?? "")),
      );
      baseline.set(
        node,
        words(node.className)
          .filter((name) => !semanticClasses.has(name))
          .join(" "),
      );
    }
    const theme = () => {
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? ""),
        next = styleHashClass(
          scope.namespace.prefix,
          scope.result.effective.hashed ?? true,
          context.themes.development,
        );
      if (hash !== next) {
        if (hash) context.themes.componentClass(root, hash, false);
        if (next) context.themes.componentClass(root, next, true);
        hash = next;
      }
      if (!scope.result.effective.zeroRuntime)
        activateStructuralStyle(
          "inputnumber",
          links.component + rules.component,
          prefix,
          hash,
          scope.namespace.prefix,
          context,
          c.rootPrefix,
          c.iconPrefix,
        );
    };
    const controls = () => {
      const visible = c.controls && !off() && !c.readOnly;
      if (!visible) stop();
      for (const action of actions) {
        if (!visible && action.parentNode !== source.content) {
          context.destroyOwned(action);
          source.content.append(action);
        } else if (visible && action.parentNode === source.content) {
          if (c.mode === "spinner") {
            if (action.dataset.antgoInputnumberAction === "down")
              root.insertBefore(action, root.firstChild);
            else root.append(action);
          } else {
            if (!actionsHolder) {
              actionsHolder = document.createElement("div");
              actionsHolder.dataset.antgoSemanticPart = "actions";
              actionsHolder.dataset.antgoSemanticPartOwner = root.id;
              actionsHolder.className = `${prefix}-actions`;
              baseline.set(actionsHolder, actionsHolder.className);
            }
            if (actionsHolder.parentNode !== root) root.append(actionsHolder);
            if (action.dataset.antgoInputnumberAction === "up") actionsHolder.prepend(action);
            else actionsHolder.append(action);
          }
          context.mountOwned(action);
        }
      }
      if (!visible) actionsHolder?.remove();
      root.classList.toggle(`${prefix}-without-controls`, !visible);
    };
    const paint = () => {
      if (painting) {
        repaint = true;
        return;
      }
      painting = true;
      try {
        const disabled = off();
        state.disabled(disabled);
        const settings = context.themes.graph.require(root.dataset.antgoTheme ?? "").settings,
          variant = resolveVariant(
            root,
            c.variantSource,
            settings,
            "inputNumber",
            context.parentOf,
          ),
          status = c.status || root.dataset.antgoFieldStatus || "";
        const semantic = c.semantics.find(
          (item) => item.key === `${disabled}:${variant}:${status}`,
        );
        if (!semantic) throw Error("inputnumber: missing semantic state");
        controls();
        const view = state.view();
        reflectInputValue(input, view.input);
        input.disabled = disabled;
        if (clear) {
          const hidden = disabled || c.readOnly || !view.input;
          clear.classList.toggle(`${prefix}-clear-icon-hidden`, hidden);
          clear.disabled = hidden;
        }
        if (root.dataset.antgoInputnumberAriaNowOverride !== "true") {
          if (view.value === null) input.removeAttribute("aria-valuenow");
          else input.setAttribute("aria-valuenow", view.value);
        }
        root.dataset.antgoSemanticState = semantic.key;
        for (const part of parts) {
          const nodes =
            part === "root"
              ? [root]
              : [...root.querySelectorAll<HTMLElement>("[data-antgo-semantic-part]")].filter(
                  (node) =>
                    node.dataset.antgoSemanticPart === part &&
                    node.dataset.antgoSemanticPartOwner === root.id,
                );
          const all = new Set(c.semantics.flatMap((item) => words(item.classNames[part] ?? "")));
          for (const node of nodes) {
            const fixed = words(baseline.get(node) ?? "");
            const selected = words(semantic.classNames[part] ?? "");
            for (const name of all)
              node.classList.toggle(name, fixed.includes(name) || selected.includes(name));
          }
        }
        for (const name of ["outlined", "borderless", "filled", "underlined"])
          root.classList.toggle(`${prefix}-${name}`, name === variant);
        for (const name of ["success", "warning", "error", "validating"])
          root.classList.toggle(`${prefix}-status-${name}`, name === status);
        for (const [name, value] of [
          ["disabled", disabled],
          ["readonly", c.readOnly],
          ["focused", focused],
          ["not-a-number", view.nan],
          ["out-of-range", view.outOfRange],
        ] as const)
          root.classList.toggle(`${prefix}-${name}`, value);
        for (const action of actions) {
          const up = action.dataset.antgoInputnumberAction === "up",
            locked = up ? view.upDisabled : view.downDisabled;
          action.setAttribute("aria-disabled", String(locked));
          action.classList.toggle(`${prefix}-action-${up ? "up" : "down"}-disabled`, locked);
        }
      } finally {
        painting = false;
      }
    };
    const snapshot = () => ({
      number: state.snapshot(),
      focused,
      shift,
      // A released action must not resume when the Region unmounts before
      // StepHandler's deferred mouseup frame.
      held: held && !stopFrame ? { ...held } : null,
    });
    const load = (raw: unknown, sync = true) => {
      if (
        !isRecord(raw) ||
        Reflect.ownKeys(raw).length !== 4 ||
        typeof raw.focused !== "boolean" ||
        typeof raw.shift !== "boolean" ||
        !Object.hasOwn(raw, "number")
      )
        throw Error("inputnumber: invalid snapshot");
      let saved: typeof held;
      if (raw.held !== null) {
        const value = raw.held;
        if (
          !isRecord(value) ||
          typeof value.up !== "boolean" ||
          typeof value.due !== "number" ||
          !Number.isFinite(value.due)
        )
          throw Error("inputnumber: invalid step deadline");
        saved = { up: value.up, due: value.due };
      }
      state.restore(raw.number);
      stop();
      focused = raw.focused;
      shift = raw.shift;
      if (sync) state.external(prop());
      paint();
      if (saved) scheduleStep(saved.up, saved.due);
    };
    const recordCursor = () => {
      if (input.selectionStart === null || input.selectionEnd === null) {
        cursor = null;
        return;
      }
      cursor = {
        start: input.selectionStart,
        before: input.value.substring(0, input.selectionStart),
        after: input.value.substring(input.selectionEnd),
      };
    };
    const restoreCursor = () => {
      if (
        (!c.formatter && !hasInputNumberParentFormatter(root)) ||
        !focused ||
        !cursor ||
        input.selectionStart === null
      )
        return;
      const text = input.value;
      let start = text.length;
      if (text.startsWith(cursor.before)) start = cursor.before.length;
      else if (text.endsWith(cursor.after)) start = text.length - cursor.after.length;
      else {
        const character = cursor.before[cursor.start - 1];
        if (character !== undefined) {
          const index = text.indexOf(character, cursor.start - 1);
          if (index !== -1) start = index + 1;
        }
      }
      input.setSelectionRange(start, start);
    };
    const refresh = () => {
      if (busy || painting) {
        repaint = true;
        return;
      }
      theme();
      state.external(prop());
      paint();
      if (repaint) {
        repaint = false;
        refresh();
      }
    };
    function transact(action: () => void): boolean {
      if (owner.signal.aborted) return false;
      if (busy || painting) {
        action();
        repaint = true;
        return true;
      }
      const saved = snapshot(),
        models = context.models.snapshot(),
        batch = context.models.batch(),
        publication = context.events.publication(),
        dom = checkpointDOM(root),
        inactive = checkpointDOM(source.content),
        owned = actions.map((node) => ({
          node,
          snapshots: context.captureTree(node),
          restoreRegions: context.checkpointRegions(node),
        })),
        focus = captureFocus();
      let native: (() => void) | undefined;
      if (c.binding) {
        const standalone = !root.dataset.antgoForm && !readInputNumberParentValue(root);
        native = context.checkpointNative(standalone ? [c.binding.model] : undefined);
      }
      busy = true;
      try {
        action();
        paint();
        restoreCursor();
        batch.commit();
      } catch (error) {
        const errors: unknown[] = [error],
          attempt = (undo: () => void) => {
            try {
              undo();
            } catch (failure) {
              errors.push(failure);
            }
          };
        attempt(() => batch.rollback());
        attempt(() => context.models.restore(models));
        for (const child of owned) attempt(() => context.destroyOwned(child.node));
        attempt(dom);
        attempt(inactive);
        for (const child of owned) {
          attempt(child.restoreRegions);
          if (child.node.isConnected) {
            attempt(() => context.mountOwned(child.node));
            attempt(() => context.restoreTree(child.node, child.snapshots));
          }
        }
        attempt(() => load(saved, false));
        attempt(() => context.models.refresh());
        attempt(() => publication.rollback());
        attempt(() => restoreFocus(focus));
        if (native) attempt(native);
        repaint = false;
        context.report(
          errors.length === 1 ? error : new AggregateError(errors, "inputnumber: rollback failed"),
        );
        return false;
      } finally {
        busy = false;
      }
      publication.commit();
      if (repaint) {
        repaint = false;
        refresh();
      }
      return true;
    }
    const emit = (events: NumberEvent[]) => {
      for (const event of events) {
        if (event.kind === "change") {
          const next = changeValue(c.changeCodec, event.value);
          let changed = true;
          if (c.binding && !readInputNumberParentValue(root)) {
            const normalized = normalize(root, context, c.binding, next);
            changed = normalized.changed;
            context.models.write(c.binding, normalized.value);
          }
          fieldChange(root, "change", changed);
          if (c.onChange)
            context.events.emit(root, "inputnumber.change", c.onChange, {
              value: storedValue(c.changeCodec, next) ?? null,
            });
          if (readInputNumberParentValue(root)) {
            if (event.value !== null && typeof event.value !== "number")
              throw Error("inputnumber: parent change requires a number or null");
            notifyInputNumberParentChange(root, event.value);
          }
          fieldValidate(root);
        } else if (event.kind === "input") {
          if (c.onInput) context.events.emit(root, "inputnumber.input", c.onInput, event.value);
        } else if (c.onStep)
          context.events.emit(root, "inputnumber.step", c.onStep, {
            value: computedValue(event.value) as JSONValue,
            offset: computedValue(event.offset) as JSONValue,
            type: event.type,
            emitter: event.emitter,
          });
      }
    };
    const collect = (text: string, read = state.collect) => {
      recordCursor();
      emit(read(text));
      if (correctionFrame) cancelAnimationFrame(correctionFrame);
      correctionFrame = requestAnimationFrame(() => {
        correctionFrame = 0;
        if (!c.parser) {
          const next = text.replace(/。/g, ".");
          if (next !== text) transact(() => collect(next));
        }
      });
    };
    const step = (up: boolean, emitter: Emitter) => {
      if (off() || c.readOnly) return;
      emit(state.step(up, emitter, shift));
      input.focus();
    };
    function stop() {
      if (repeating !== undefined) clearTimeout(repeating);
      if (stopFrame) cancelAnimationFrame(stopFrame);
      repeating = undefined;
      stopFrame = 0;
      held = undefined;
      root.ownerDocument.removeEventListener("mouseup", safeStop, true);
      window.removeEventListener("blur", stop);
    }
    function safeStop() {
      if (held && !stopFrame) stopFrame = requestAnimationFrame(stop);
    }
    function scheduleStep(up: boolean, due: number) {
      if (owner.signal.aborted || off() || c.readOnly || !c.controls) return;
      const action = actions.find(
        (node) => node.dataset.antgoInputnumberAction === (up ? "up" : "down"),
      );
      if (!action || !root.contains(action)) return;
      // Keep rc-input-number's 600 ms first delay and 200 ms cadence.
      // After a keyed remount the release may land on a different DOM node.
      held = { up, due };
      root.ownerDocument.addEventListener("mouseup", safeStop, true);
      window.addEventListener("blur", stop);
      repeating = setTimeout(
        () => {
          repeating = undefined;
          if (!root.contains(action) || !transact(() => step(up, "handler"))) {
            stop();
            return;
          }
          if (held && root.contains(action)) scheduleStep(up, Date.now() + 200);
        },
        Math.max(0, due - Date.now()),
      );
    }
    if (clear) {
      clear.addEventListener("mousedown", (e) => e.preventDefault(), { signal: owner.signal });
      clear.addEventListener(
        "keydown",
        (e) => {
          if (
            e.key === "Enter" ||
            (c.keyboard && ["Up", "Down", "ArrowUp", "ArrowDown"].includes(e.key))
          )
            e.stopPropagation();
        },
        { signal: owner.signal },
      );
      clear.addEventListener(
        "click",
        () => {
          if (clear.disabled || off() || c.readOnly) return;
          transact(() => {
            const changes = state.clear();
            input.focus();
            emit(changes);
            if (c.onClear) context.events.emit(root, "inputnumber.clear", c.onClear, {});
          });
        },
        { signal: owner.signal },
      );
    }
    for (const action of actions) {
      action.addEventListener(
        "mousedown",
        (event) => {
          event.preventDefault();
          stop();
          const up = action.dataset.antgoInputnumberAction === "up";
          if (transact(() => step(up, "handler"))) scheduleStep(up, Date.now() + 600);
        },
        { signal: owner.signal },
      );
      action.addEventListener("mouseleave", safeStop, { signal: owner.signal });
    }
    root.addEventListener(
      "mousedown",
      (event) => {
        if (event.target !== input) {
          input.focus();
          event.preventDefault();
        }
      },
      { signal: owner.signal },
    );
    root.addEventListener(
      "focusin",
      () =>
        transact(() => {
          focused = true;
        }),
      { signal: owner.signal },
    );
    root.addEventListener(
      "focusout",
      (event) => {
        if (event.relatedTarget instanceof Node && root.contains(event.relatedTarget)) return;
        transact(() => {
          if (c.changeOnBlur) emit(state.flush());
          focused = false;
          state.typing(false);
          state.resetWheel();
          fieldChange(root, "blur");
        });
      },
      { signal: owner.signal },
    );
    // rc-input-number observes composition on the whole control. A nested
    // prefix editor can end a composition while the numeric value is unchanged.
    let compositionInput: ReturnType<typeof state.collectInBatch> | undefined;
    root.addEventListener("beforeinput", () => state.typing(true), { signal: owner.signal });
    input.addEventListener(
      "input",
      () => {
        const read = compositionInput;
        compositionInput = undefined;
        transact(() => collect(input.value, read));
      },
      {
        signal: owner.signal,
      },
    );
    root.addEventListener(
      "compositionstart",
      () => {
        compositionInput = undefined;
        state.composition(true);
      },
      {
        signal: owner.signal,
      },
    );
    root.addEventListener(
      "compositionend",
      (event) => {
        const read = state.collectInBatch();
        if (
          transact(() => {
            state.composition(false);
            collect(input.value, read);
          }) &&
          event.target === input
        ) {
          compositionInput = read;
          queueMicrotask(() => {
            if (compositionInput === read) compositionInput = undefined;
          });
        }
      },
      { signal: owner.signal },
    );
    root.addEventListener(
      "keydown",
      (event) =>
        transact(() => {
          state.typing(true);
          shift = event.shiftKey;
          if (event.key === "Enter") {
            if (!state.composing()) state.typing(false);
            emit(state.flush());
            if (c.onPressEnter)
              context.events.emit(
                root,
                "inputnumber.enter",
                c.onPressEnter,
                domSnapshot(root, event),
              );
          }
          if (
            c.keyboard &&
            !state.composing() &&
            ["Up", "ArrowUp", "Down", "ArrowDown"].includes(event.key)
          ) {
            step(event.key === "Up" || event.key === "ArrowUp", "keyboard");
            event.preventDefault();
          }
        }),
      { signal: owner.signal },
    );
    root.addEventListener(
      "keyup",
      () => {
        state.typing(false);
        shift = false;
      },
      { signal: owner.signal },
    );
    input.addEventListener(
      "wheel",
      (event) => {
        if (c.changeOnWheel && focused) {
          transact(() => {
            const up = state.wheel(event);
            if (up !== undefined) step(up, "wheel");
          });
          event.preventDefault();
        }
      },
      { signal: owner.signal, passive: false },
    );
    mountElementDOMEvents(input, root, c.events, context, owner.signal);
    mountElementDOMEvents(root, root, c.rootEvents, context, owner.signal);
    owner.cleanup(() => {
      stop();
      if (correctionFrame) cancelAnimationFrame(correctionFrame);
    });
    owner.cleanup(context.models.subscribe(refresh, [c.binding, c.disabledWhen]));
    owner.cleanup(observeInputNumberParent(root, refresh));
    context.themes.observe(root, refresh, { signal: owner.signal, tokens: [] });
    refresh();
    context.events.devWarning(root, c.warnings);
    return {
      update: refresh,
      snapshot: () => snapshot() as JSONValue,
      restore: (raw) => {
        load(raw);
        restoreCursor();
      },
      native: { snapshot: () => snapshot() as JSONValue, restore: (raw) => load(raw) },
      autoFocus: c.autoFocus ? input : undefined,
    };
  });
