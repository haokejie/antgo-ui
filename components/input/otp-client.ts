import {
  type JSONValue,
  parseInputConfig,
  type parseInputOTP,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
  type TreeChange,
} from "../../internal/browser/runtime/lifecycle";
import type { Models } from "../../internal/browser/runtime/models";
import { bindingPath } from "../../internal/browser/shared/binding";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import {
  domSnapshot,
  mountElementDOMEvents,
  validateDOMEvents,
} from "../../internal/browser/shared/dom-events";
import { validateExpression } from "../../internal/browser/shared/expression";
import { fieldChange, fieldValidate, normalize } from "../../internal/browser/shared/fields";
import { captureFocus, isRestoringFocus, restoreFocus } from "../../internal/browser/shared/focus";
import {
  resolveVariant,
  validateVariantSource,
  variants,
} from "../../internal/browser/shared/form-variant";
import { activateInputComponentStyle } from "../../internal/browser/shared/input-component-style";
import { otpCell, otpDeclaration, ownOTPCell } from "../../internal/browser/shared/input-otp-cell";
import { type OTPCells, otpInitial, otpPatch } from "../../internal/browser/shared/input-otp-value";
import { logicalContains } from "../../internal/browser/shared/logical-tree";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownSemanticStyle, semanticCSS } from "../../internal/browser/shared/semantic-styles";
import { logicalValue } from "../../internal/browser/shared/sparse";

const parts = ["root", "input", "separator"];
const words = (value: string | undefined) => (value ?? "").split(/[\t\n\f\r ]+/).filter(Boolean);
const rootStates = (states: ReturnType<typeof parseInputOTP>["semantics"]) =>
  states.map((state) => ({
    ...state,
    styles: state.styles.map((style) =>
      style.part === "input" ? { part: "input", properties: {} } : style,
    ),
  }));
export function validateOTP(root: HTMLElement, context: ComponentContext): void {
  const { config, inputs } = otpDeclaration(root);
  validateDOMEvents(config.events);
  if (config.formatter) validateExpression(config.formatter, false);
  if (config.events.some((listener) => listener.type === "input" || listener.type === "change"))
    throw Error("OTP: conflicting value event");
  if (config.binding) context.models.read(config.binding, "string");
  if (config.disabledWhen) context.models.condition(config.disabledWhen);
  validateVariantSource(root, config.variantSource, context.parentOf);
  const expected = config.variantSource.explicit ? [config.variantSource.explicit] : variants;
  if (
    config.semantics.length !== expected.length ||
    config.semantics.some(
      (state, index) =>
        state.key !== expected[index] ||
        state.styles.length !== 3 ||
        state.styles.some((style, i) => style.part !== parts[i]),
    )
  )
    throw Error("OTP: invalid finite semantics");
  if (
    !config.semantics.some((state) => state.key === root.dataset.antgoSemanticState) ||
    root.dataset.antgoSemanticOwner !== root.id
  )
    throw Error("OTP: invalid semantic owner");
  for (const input of inputs) {
    const owner = input.closest<HTMLElement>('[data-antgo-component="input"]');
    if (!owner || owner === root) throw Error("OTP: missing child Input");
  }
}
export function projectOTP(
  root: HTMLElement,
  previous: JSONValue | undefined,
  preserve: boolean,
): void {
  if (preserve && isRecord(previous)) root.dataset.antgoOtpPreserved = JSON.stringify(previous);
}
export const mountOTP: Mount = (root, context) =>
  lifecycle((owner) => {
    validateOTP(root, context);
    const { config, inputs } = otpDeclaration(root),
      prefix = componentPrefix(root);
    owner.cleanup(
      ownSemanticStyle(
        root,
        semanticCSS(root.id, rootStates(config.semantics), parts, {
          ownedParts: true,
          ownerWeight: 3,
        }),
      ),
    );
    let notificationOrigin = root;
    let cells: OTPCells = otpInitial(config.defaultValue, config.formatter);
    let variant = config.variant;
    let sourceSeen = false,
      lastSource: string | null | undefined;
    let generation = 0,
      pending: { value: string | null } | undefined;
    const selection = new Map<number, number>();
    const bridges = inputs.map((input, index) =>
      ownOTPCell(
        input,
        () => cells[index] || "",
        () => variant,
      ),
    );
    owner.cleanup(() => {
      generation++;
      for (const frame of selection.keys()) cancelAnimationFrame(frame);
      selection.clear();
      for (const bridge of bridges) bridge.dispose();
    });
    const select = (index: number) => {
      const input = inputs[index];
      if (!input) return;
      const frame = requestAnimationFrame(() => {
        selection.delete(frame);
        if (owner.signal.aborted || !input.isConnected || document.activeElement !== input) return;
        // select(), unlike setSelectionRange(), is also the native OTP operation on number inputs.
        try {
          input.select();
        } catch (error) {
          context.report(error);
        }
      });
      selection.set(frame, index);
    };
    const paint = (render = false) => {
      const state = config.semantics.find((item) => item.key === variant);
      if (!state) throw Error("OTP: missing variant semantics");
      root.dataset.antgoSemanticState = variant;
      const base = [
        prefix,
        ...(root.dataset.antgoOtpSize === "small" ? [`${prefix}-sm`] : []),
        ...(root.dataset.antgoOtpSize === "large" ? [`${prefix}-lg`] : []),
        ...(root.dataset.antgoOtpDirection === "rtl" ? [`${prefix}-rtl`] : []),
      ];
      const caller = [...words(config.callerClass), ...words(state.classNames.root)];
      root.dataset.antgoCssVarCaller = caller.join(" ");
      root.className = [root.dataset.antgoCssVar ?? "", ...base, ...caller]
        .filter(Boolean)
        .join(" ");
      root.dataset.antgoCssVarUser = [...base, ...caller].join(" ");
      for (const separator of root.querySelectorAll<HTMLElement>(
        '[data-antgo-semantic-part="separator"]',
      ))
        if (separator.dataset.antgoSemanticPartOwner === root.id)
          separator.className = [`${prefix}-separator`, ...words(state.classNames.separator)].join(
            " ",
          );
      for (const [index, input] of inputs.entries()) {
        const wrapper = input.closest<HTMLElement>(
          `[data-antgo-otp-wrapper="${CSS.escape(root.id)}"]`,
        );
        if (!wrapper) throw Error("OTP: cell wrapper missing");
        let mask = [...wrapper.children].find(
          (node): node is HTMLElement =>
            node instanceof HTMLElement && node.dataset.antgoOtpMask === root.id,
        );
        if (config.mask && cells[index] !== "" && cells[index] !== undefined) {
          if (!mask) {
            mask = document.createElement("span");
            mask.dataset.antgoOtpMask = root.id;
            mask.dataset.antgoReset = "false";
            mask.setAttribute("aria-hidden", "true");
            wrapper.prepend(mask);
          }
          mask.className = `${config.innerPrefix}-mask-icon`;
          mask.textContent = config.maskText;
        } else mask?.remove();
        bridges[index]?.notify(render);
      }
    };
    const readSource = (): string | null | undefined => {
      if (!config.controlled) return undefined;
      if (!config.binding) return config.valueNull ? null : config.value;
      const model = context.models.source({ model: config.binding.model, path: [] });
      let result = logicalValue(model.codec, model.value);
      for (const part of bindingPath(config.binding)) {
        if (result === null || typeof result !== "object" || !Object.hasOwn(result, part))
          return undefined;
        result = (result as Record<string | number, unknown>)[part];
      }
      if (result !== undefined && result !== null && typeof result !== "string")
        throw Error("OTP: source requires string");
      return result;
    };
    const mirror = (value: string | null) => {
      pending = { value };
      const token = ++generation;
      queueMicrotask(() => {
        if (owner.signal.aborted || token !== generation || !root.isConnected) return;
        pending = undefined;
        try {
          cells = (value || "").split("");
          paint(true);
        } catch (error) {
          context.report(error);
        }
      });
    };
    const update = () => {
      variant = resolveVariant(
        root,
        config.variantSource,
        context.themes.graph.require(root.dataset.antgoTheme ?? "").settings,
        "otp",
        context.parentOf,
        "input",
      );
      config.variant = variant;
      root.dataset.antgoProps = JSON.stringify(config);
      const current = readSource();
      if (!sourceSeen || !Object.is(lastSource, current)) {
        sourceSeen = true;
        lastSource = current;
        if (current !== undefined) mirror(current);
      }
      paint();
    };
    const snapshot = () => ({
      cells: computedValue(cells),
      sourceSeen,
      source: computedValue(lastSource),
      pending: pending ? computedValue(pending.value) : null,
      selections: [...selection.values()],
    });
    const restore = (raw: JSONValue) => {
      if (
        !isRecord(raw) ||
        typeof raw.sourceSeen !== "boolean" ||
        !Array.isArray(raw.selections) ||
        raw.selections.some(
          (index) => typeof index !== "number" || !Number.isSafeInteger(index) || index < 0,
        )
      )
        throw Error("OTP: invalid snapshot");
      const saved = readComputed(raw.cells),
        source = readComputed(raw.source);
      if (
        !Array.isArray(saved) ||
        saved.some((cell) => cell !== undefined && typeof cell !== "string") ||
        (source !== undefined && source !== null && typeof source !== "string")
      )
        throw Error("OTP: invalid cell snapshot");
      generation++;
      pending = undefined;
      for (const frame of selection.keys()) cancelAnimationFrame(frame);
      selection.clear();
      cells = saved;
      sourceSeen = raw.sourceSeen;
      lastSource = source;
      if (raw.pending !== null) {
        const value = readComputed(raw.pending);
        if (value !== null && typeof value !== "string") throw Error("OTP: invalid pending effect");
        mirror(value);
      }
      paint();
      for (const index of raw.selections) select(index as number);
    };
    const preserved = root.dataset.antgoOtpPreserved;
    if (preserved !== undefined) {
      restore(JSON.parse(preserved) as JSONValue);
      delete root.dataset.antgoOtpPreserved;
    }
    const change = (index: number, text: string) => {
      const input = inputs[index];
      if (!input) throw Error("OTP: change target missing");
      const rangeOwner = otpCell(input).range;
      if (!rangeOwner) throw Error("OTP: child selection owner missing");
      const previousRange = rangeOwner.snapshot();
      const publication = context.events.publication();
      const before = snapshot(),
        focus = captureFocus(),
        restoreNative = context.checkpointNative();
      const previousModels = config.binding ? context.models.snapshot() : undefined;
      const batch = config.binding ? context.models.batch() : undefined;
      try {
        const next = otpPatch(cells, index, text, config.length, config.formatter),
          previous = cells;
        const complete =
          next.length === config.length &&
          next.every((cell) => cell) &&
          next.some((cell, i) => previous[i] !== cell);
        cells = next;
        paint(true);
        if (config.onInput)
          context.events.emit(root, "input.otp-input", config.onInput, {
            values: next.map((cell) => computedValue(cell)),
          });
        const joined = next.join("");
        let changed = false;
        if (complete && config.binding) {
          const normalized = normalize(root, context, config.binding, joined);
          changed = normalized.changed;
          context.models.write(config.binding, normalized.value);
        }
        batch?.commit();
        if (complete) {
          // The field store observes its complete value before the caller's
          // Change notification, just as the shared Input transaction does.
          fieldChange(root, "change", changed);
          if (config.onChange)
            context.events.emit(root, "input.otp-change", config.onChange, {
              value: computedValue(joined),
            });
          fieldValidate(root);
        }
        const nextIndex = Math.min(index + text.length, config.length - 1);
        if (nextIndex !== index && next[index] !== undefined) inputs[nextIndex]?.focus();
      } catch (error) {
        const errors: unknown[] = [error];
        const attempt = (work: () => void) => {
          try {
            work();
          } catch (failure) {
            errors.push(failure);
          }
        };
        attempt(() => batch?.rollback());
        if (previousModels) attempt(() => context.models.restore(previousModels));
        attempt(() => restore(before));
        attempt(() => context.models.refresh());
        attempt(() => restoreFocus(focus));
        attempt(() => publication.rollback());
        attempt(restoreNative);
        // The native checkpoint observes the browser's tentative edit. Restore
        // the pre-edit selection after all cells have restored their DOM state.
        attempt(() => rangeOwner.restore(previousRange));
        context.report(
          errors.length === 1
            ? error
            : new AggregateError(errors, "OTP: native patch rollback failed"),
        );
        return;
      }
      publication.commit();
    };
    for (const [index, input] of inputs.entries()) {
      let composing = false;
      let committed: string | undefined;
      let frame = 0;
      const signal = owner.signal;
      owner.cleanup(() => cancelAnimationFrame(frame));
      input.addEventListener(
        "compositionstart",
        () => {
          composing = true;
          committed = undefined;
          cancelAnimationFrame(frame);
        },
        { signal },
      );
      input.addEventListener(
        "compositionend",
        () => {
          composing = false;
          committed = input.value;
          if (committed !== (cells[index] ?? "")) change(index, committed);
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(() => {
            committed = undefined;
          });
        },
        { signal },
      );
      input.addEventListener(
        "input",
        (event) => {
          if (composing || (event instanceof InputEvent && event.isComposing)) {
            // Match the controlled cell after React processes a composing input.
            input.value = cells[index] ?? "";
            return;
          }
          const previous = committed;
          committed = undefined;
          if (previous === input.value) input.value = cells[index] ?? "";
          else change(index, input.value);
        },
        { signal },
      );
      input.addEventListener(
        "focus",
        () => {
          if (isRestoringFocus(input)) return;
          for (let i = 0; i < index; i++)
            if (!cells[i]) {
              inputs[i]?.focus();
              break;
            }
        },
        { signal: owner.signal },
      );
      mountElementDOMEvents(
        input,
        () => notificationOrigin,
        config.events.filter((listener) => listener.type === "focus" && !listener.capture),
        context,
        owner.signal,
        () => !isRestoringFocus(input),
      );
      input.addEventListener(
        "focus",
        () => {
          if (!isRestoringFocus(input)) select(index);
        },
        { signal: owner.signal },
      );
      input.addEventListener(
        "keydown",
        (event) => {
          if (event.key === "ArrowLeft") inputs[index - 1]?.focus();
          else if (event.key === "ArrowRight") inputs[index + 1]?.focus();
          else if (event.key === "z" && (event.ctrlKey || event.metaKey)) event.preventDefault();
          else if (event.key === "Backspace" && !cells[index]) inputs[index - 1]?.focus();
          select(index);
        },
        { signal: owner.signal },
      );
      input.addEventListener("mousedown", () => select(index), { signal: owner.signal });
      input.addEventListener("mouseup", () => select(index), { signal: owner.signal });
    }
    mountElementDOMEvents(
      root,
      () => notificationOrigin,
      config.events.filter(
        (listener) =>
          !(listener.type === "focus" && !listener.capture) &&
          !(listener.type === "blur" && !listener.capture),
      ),
      context,
      owner.signal,
    );
    root.addEventListener(
      "focusout",
      (event) => {
        fieldChange(root, "blur");
        for (const listener of config.events.filter(
          (listener) => listener.type === "blur" && !listener.capture,
        )) {
          if (listener.preventDefault) event.preventDefault();
          if (listener.stopPropagation) event.stopPropagation();
          const payload = domSnapshot(root, event);
          if (!isRecord(payload)) throw Error("OTP: invalid blur snapshot");
          payload.type = "blur";
          context.events.emit(notificationOrigin, "dom.blur.bubble", listener.binding, payload);
        }
      },
      { signal: owner.signal },
    );
    update();
    owner.cleanup(context.models.subscribe(update, [config.binding, config.disabledWhen]));
    context.events.devWarning(root, config.warnings);
    activateInputComponentStyle(prefix, context, "otp");
    return {
      update,
      prepareRemoval: (change: TreeChange, models: Models) => {
        if (change.reset?.some((tree) => logicalContains(tree, root)))
          return { commit: () => {}, rollback: () => {} };
        const added = change.added.flatMap((tree) => {
          const nodes = [...tree.querySelectorAll<HTMLElement>('[data-antgo-input-otp="true"]')];
          if (tree instanceof HTMLElement && tree.dataset.antgoInputOtp === "true")
            nodes.unshift(tree);
          return nodes;
        });
        const next = added.find(
          (node) =>
            node.id === root.id &&
            !!root.dataset.antgoStateKey &&
            node.dataset.antgoStateKey === root.dataset.antgoStateKey,
        );
        if (!next) return { commit: () => {}, rollback: () => {} };
        const nextInputs = otpDeclaration(next).inputs;
        const disabled = inputs.filter((_, index) => {
          const nextInput = nextInputs[index];
          if (!nextInput) return false;
          const nextRoot = nextInput.closest<HTMLElement>('[data-antgo-component="input"]');
          if (!nextRoot || nextRoot === next) throw Error("OTP: replacement Input missing");
          const declaration = parseInputConfig(JSON.parse(nextRoot.dataset.antgoProps ?? ""));
          return (
            declaration.disabled ||
            (declaration.disabledWhen !== undefined && models.condition(declaration.disabledWhen))
          );
        });
        let focus: ReturnType<typeof captureFocus> = null;
        return {
          commit: () => {
            const active = disabled.find((input) => document.activeElement === input);
            if (!active) return;
            focus = captureFocus();
            // A real disabling prop update blurs the still-live native control.
            // Keep its owner/listeners until that event has entered publication.
            notificationOrigin = next;
            try {
              active.blur();
            } finally {
              notificationOrigin = root;
            }
          },
          rollback: () => {
            if (focus) restoreFocus(focus);
          },
        };
      },
      snapshot,
      native: { snapshot, restore },
      restore: (raw) => {
        restore(raw);
        update();
      },
    };
  });
