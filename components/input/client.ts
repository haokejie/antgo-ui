import { type JSONValue, parseInputConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { validateCompactAttributes } from "../../internal/browser/shared/compact";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import {
  domSnapshot,
  mountElementDOMEvents,
  validateDOMEvents,
} from "../../internal/browser/shared/dom-events";
import { fieldChange, fieldValidate, normalize } from "../../internal/browser/shared/fields";
import { captureFocus, isRestoringFocus, restoreFocus } from "../../internal/browser/shared/focus";
import {
  resolveVariant,
  validateVariantSource,
  variants,
} from "../../internal/browser/shared/form-variant";
import { activateInputComponentStyle } from "../../internal/browser/shared/input-component-style";
import { inputElement } from "../../internal/browser/shared/input-control";
import {
  countView,
  exceedCount,
  renderCount,
  validateCount,
} from "../../internal/browser/shared/input-count";
import {
  type OTPRange,
  otpCell,
  otpDeclaration,
  ownOTPRepaint,
} from "../../internal/browser/shared/input-otp-cell";
import {
  notifyInputParentChange,
  observeInputParent,
  readInputParentDisabled,
  readInputParentValue,
} from "../../internal/browser/shared/input-parent";
import { mountPassword, readPassword } from "../../internal/browser/shared/input-password";
import { readSearch, updateSearch } from "../../internal/browser/shared/input-search";
import { mountTextArea, projectTextArea } from "../../internal/browser/shared/input-textarea";
import { ownNativeInputValue } from "../../internal/browser/shared/native-input-value";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  ownSemanticStyle,
  prepareSemanticStyle,
  semanticCSS,
} from "../../internal/browser/shared/semantic-styles";
import { mountOTP, projectOTP, validateOTP } from "./otp-client";

// Only live timer ownership is retained across a rollback remount of the same
// DOM root. The WeakMap holds neither detached content nor business values.
const inputTimers = new WeakMap<
  HTMLElement,
  { pending: Set<ReturnType<typeof setTimeout>>; remove: () => () => void }
>();
const inputParts = ["root", "input", "prefix", "suffix", "clear", "count"];
const textareaParts = ["root", "textarea", "clear", "count"];
const words = (value: string | undefined) => (value ?? "").split(/[\t\n\f\r ]+/).filter(Boolean);

// Root topology is presentation. Runtime snapshots retain the actual control ID.
export const identity = (root: HTMLElement): string =>
  root.dataset.antgoInputOtp === "true" ? root.id : inputElement(root).id;

function read(root: HTMLElement, context: ComponentContext) {
  const prefix = componentPrefix(root);
  validateCompactAttributes(root);
  const config = parseInputConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  const input = inputElement(root);
  const parts = config.textArea ? textareaParts : inputParts;
  const nativePart = config.textArea ? "textarea" : "input";
  if (
    input instanceof HTMLTextAreaElement !== !!config.textArea ||
    (root.dataset.antgoInputTextarea === "true") !== !!config.textArea
  )
    throw Error("input: inconsistent TextArea declaration");
  if (config.textArea && !["true", "false"].includes(root.dataset.antgoTextareaAutoFocus ?? ""))
    throw Error("TextArea: invalid autoFocus declaration");
  const searchView = readSearch(root, input, config);
  if ((root.dataset.antgoInputPassword === "true") !== (config.password !== undefined))
    throw Error("input: inconsistent Password marker");
  const passwordView = readPassword(root, input, config.password, context);
  if (Number(!!config.search) + Number(!!config.password) + Number(!!config.textArea) > 1)
    throw Error("input: conflicting subtypes");
  validateCount(config.count);
  validateDOMEvents(config.events);
  if (!config.onPressEnter && (config.pressEnterPreventDefault || config.pressEnterStopPropagation))
    throw Error("input: press Enter options require a handler");
  let states = [String(config.disabled)];
  if ((config.disabledWhen && !config.disabled) || config.transientDisabled)
    states = ["false", "true"];
  if (config.search)
    states = config.search.semantics.flatMap((state) =>
      variants.map((variant) => `${state.key}:${variant}`),
    );
  if (config.password) {
    let variants = ["outlined", "borderless", "filled", "underlined"];
    if (config.variantSource.explicit) variants = [config.variantSource.explicit];
    else if (config.variantSource.borderless) variants = ["borderless"];
    states = states.flatMap((disabled) =>
      variants.flatMap((variant) =>
        [false, true].map((visible) => `${disabled}:${variant}:${visible}`),
      ),
    );
  }
  if (config.otpCell) {
    if (
      !["true", "false"].includes(root.dataset.antgoOtpAutoFocus ?? "") ||
      input.hasAttribute("autofocus")
    )
      throw Error("OTP: invalid autoFocus declaration");
    const parent = root.closest<HTMLElement>('[data-antgo-input-otp="true"]');
    if (!parent || parent.id !== config.otpCell.owner) throw Error("OTP: invalid child source");
    const group = otpDeclaration(parent).config;
    if (group.cellIDs[config.otpCell.index] !== input.id) throw Error("OTP: mismatched cell index");
    const statuses =
      root.dataset.antgoStatusOwner && !config.status
        ? ["", "success", "warning", "error", "validating"]
        : [root.dataset.antgoFieldStatus ?? config.status];
    states = states.flatMap((off) =>
      group.semantics.flatMap((state) => statuses.map((status) => `${off}:${state.key}:${status}`)),
    );
  }
  const selected = config.semantics.find((state) => state.key === root.dataset.antgoSemanticState);
  if (
    config.affix !== (root !== input) ||
    config.affix !==
      (config.hasPrefix || config.hasSuffix || config.allowClear || config.showCount) ||
    root.dataset.antgoSemanticOwner !== root.id ||
    !selected ||
    config.semantics.length !== states.length ||
    !states.every((key, index) => config.semantics[index]?.key === key)
  )
    throw Error("input: invalid structure or finite semantics");
  if (
    input.readOnly !== config.readOnly ||
    config.semantics.some(
      (state) =>
        state.styles.length !== parts.length ||
        state.styles.some((style, index) => style.part !== parts[index]) ||
        (!config.affix && Object.keys(state.styles[1]?.properties ?? {}).length !== 0),
    )
  )
    throw Error("input: invalid normalized semantics or readOnly state");
  if (
    root.dataset.antgoInputVariant !== config.variant ||
    root.dataset.antgoInputStatus !== config.status ||
    !root.classList.contains(`${prefix}-${config.variant}`)
  )
    throw Error("input: variant DOM does not match configuration");
  validateVariantSource(root, config.variantSource, context.parentOf);
  if (
    (config.variantSource.explicit || config.variantSource.borderless) &&
    config.variant !== (config.variantSource.explicit || "borderless")
  )
    throw Error("input: inconsistent explicit variant");
  const owned = [
    root,
    ...root.querySelectorAll<HTMLElement>("[data-antgo-semantic-part-owner]"),
  ].filter((node) => node.dataset.antgoSemanticPartOwner === root.id);
  if (owned.some((node) => !parts.includes(node.dataset.antgoSemanticPart ?? "")))
    throw Error("input: unknown owned semantic part");
  const nodes = new Map<string, HTMLElement>([["root", root]]);
  const expected: Record<string, boolean> = config.textArea
    ? { textarea: true, clear: config.allowClear, count: config.showCount }
    : {
        input: true,
        prefix: config.hasPrefix,
        suffix: config.allowClear || config.hasSuffix || config.showCount,
        clear: config.allowClear,
        count: config.showCount,
      };
  for (const [part, present] of Object.entries(expected)) {
    const values = owned.filter((node) => node.dataset.antgoSemanticPart === part);
    if (values.length !== Number(present)) throw Error("input: invalid semantic part ownership");
    const node = values[0];
    if (!node) continue;
    if (
      (part === nativePart && node !== input) ||
      (part === "clear" && !(node instanceof HTMLButtonElement)) ||
      (![nativePart, "clear"].includes(part) && !(node instanceof HTMLSpanElement)) ||
      ((part === "prefix" || part === "suffix") && node.parentElement !== root)
    )
      throw Error("input: invalid native semantic part");
    nodes.set(part, node);
  }
  if (config.textArea) {
    const suffix = [...root.children].filter(
      (node): node is HTMLElement =>
        node instanceof HTMLElement && node.dataset.antgoPart === "input-suffix",
    );
    if (suffix.length !== Number(config.allowClear || config.hasSuffix || config.showCount))
      throw Error("TextArea: invalid suffix ownership");
    if (suffix[0]) nodes.set("suffix", suffix[0]);
  }
  for (const part of ["clear", "count"]) {
    const node = nodes.get(part);
    if (node && node.parentElement !== nodes.get("suffix"))
      throw Error("input: invalid suffix ownership");
  }
  if (
    input.getAttribute("maxlength") !==
    (config.maxLength === undefined ? null : String(config.maxLength))
  )
    throw Error("input: maxLength DOM does not match configuration");
  if (config.binding && typeof context.models.read(config.binding, "string") !== "string")
    throw new Error("antgo: input requires string model");
  if (config.disabledWhen) context.models.condition(config.disabledWhen);
  return {
    config,
    prefix,
    parts,
    nativePart,
    input,
    nodes,
    clear: nodes.get("clear") as HTMLButtonElement | undefined,
    searchView,
    passwordView,
    searchButton: searchView?.button,
    css: semanticCSS(root.id, config.semantics, parts, { ownedParts: true, ownerWeight: 3 }),
  };
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  if (root.dataset.antgoInputOtp === "true") validateOTP(root, context);
  else read(root, context);
};
// A stable Region update corresponds to a prop update, not another cold mount
// of React's remove-password effect. Value reflection then follows the new SSR
// declaration and restored native control, without scheduling a mount timer.
export const project = (
  root: HTMLElement,
  previous: JSONValue | undefined,
  _context: ComponentContext,
  preserve: boolean,
): void => {
  if (root.dataset.antgoInputOtp === "true") {
    projectOTP(root, previous, preserve);
    return;
  }
  const current = parseInputConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (current.textArea) projectTextArea(root, previous, preserve);
  if (current.otpCell && preserve && isRecord(previous))
    root.dataset.antgoPasswordPreserved = "true";
  if (
    current.password &&
    preserve &&
    isRecord(previous) &&
    isRecord(previous.password) &&
    typeof previous.password.visible === "boolean"
  )
    root.dataset.antgoPasswordPreserved = "true";
};
export const mount: Mount = (root, context) => {
  if (root.dataset.antgoInputOtp === "true") return mountOTP(root, context);
  return lifecycle((owner) => {
    const {
      config,
      prefix,
      parts,
      nativePart,
      input,
      clear,
      nodes,
      css,
      searchView,
      searchButton,
      passwordView,
    } = read(root, context);
    const textAreaSemantic = config.textArea
      ? prepareSemanticStyle(root.id, config.semantics, parts, {
          ownedParts: true,
          ownerWeight: 3,
        }).own(root)
      : undefined;
    owner.cleanup(textAreaSemantic ? textAreaSemantic.dispose : ownSemanticStyle(root, css));
    if (input instanceof HTMLTextAreaElement) {
      const initial = input.value;
      input.value = initial;
    }
    if (searchView) owner.cleanup(ownSemanticStyle(searchView.container, searchView.css));
    context.events.devWarning(root, config.warnings);
    let autoFocus = input.autofocus;
    if (config.textArea) autoFocus = root.dataset.antgoTextareaAutoFocus === "true";
    else if (config.otpCell) autoFocus = root.dataset.antgoOtpAutoFocus === "true";
    if (config.textArea) input.removeAttribute("autofocus");
    // Match React's native value tracker. Browser events still publish onInput;
    // only a value change derives onChange. This metadata owns no model value.
    let trackedValue = input.value;
    if (input instanceof HTMLTextAreaElement || config.otpCell) {
      owner.cleanup(
        ownNativeInputValue(
          input,
          (next) => {
            trackedValue = next;
          },
          "TextArea",
        ),
      );
    }
    const otpInputChanges = new WeakMap<Event, boolean>();
    let activeOTPInput: Event | undefined;
    owner.cleanup(() => {
      activeOTPInput = undefined;
    });
    if (config.otpCell)
      input.addEventListener(
        "input",
        (event) => {
          activeOTPInput = event;
          otpInputChanges.set(event, trackedValue !== input.value);
          trackedValue = input.value;
        },
        { capture: true, signal: owner.signal },
      );
    if (config.otpCell) {
      input.value = "";
      input.value = otpCell(input).value();
    }
    const readOTPRange = (): OTPRange => [
      input.selectionStart,
      input.selectionEnd,
      input.selectionDirection,
      input.scrollTop,
      input.scrollLeft,
    ];
    // Only OTP cells need to read scroll geometry during mount. On Firefox,
    // this read can force layout for the whole form after each previous input.
    const otpSelection = config.otpCell ? { range: readOTPRange() } : undefined;
    const rememberOTPRange = () => {
      if (otpSelection) otpSelection.range = readOTPRange();
    };
    if (otpSelection) {
      input.addEventListener("beforeinput", rememberOTPRange, { signal: owner.signal });
      input.addEventListener("select", rememberOTPRange, { signal: owner.signal });
    }
    let forceOTPReflection = false;
    let value = config.value;
    let parentProposal = false;
    let composing = false;
    let keyLock = false;
    let previousDisabled = input.disabled;
    const passwordTimers = new Set<ReturnType<typeof setTimeout>>();
    const removePassword = () => {
      if (config.textArea) return () => {};
      const timer = setTimeout(() => {
        passwordTimers.delete(timer);
        if (
          input instanceof HTMLInputElement &&
          input.type === "password" &&
          input.hasAttribute("value")
        ) {
          // Parsed SSR inputs may have a clean value flag. React's initial IDL
          // write marks it dirty; retain the same live value before removing
          // its reflected attribute so a cold SSR password is not cleared.
          const currentValue = input.value;
          input.value = currentValue;
          input.removeAttribute("value");
        }
      }, 0);
      passwordTimers.add(timer);
      return () => {
        clearTimeout(timer);
        passwordTimers.delete(timer);
      };
    };
    const timerOwner = { pending: passwordTimers, remove: removePassword };
    inputTimers.set(root, timerOwner);
    owner.cleanup(() => {
      if (inputTimers.get(root) === timerOwner) inputTimers.delete(root);
      for (const timer of passwordTimers) clearTimeout(timer);
      passwordTimers.clear();
    });
    const password = mountPassword(
      root,
      input,
      passwordView,
      context,
      owner.signal,
      () => update(),
      removePassword,
    );
    const textarea = mountTextArea(
      root,
      input,
      config,
      context,
      owner.signal,
      (states, overrides) =>
        textAreaSemantic?.write(
          prepareSemanticStyle(
            root.id,
            states,
            parts,
            { ownedParts: true, ownerWeight: 3 },
            overrides,
          ),
        ),
    );
    let otpFocused = false;
    const focused = () => {
      if (config.otpCell) return otpFocused;
      return document.activeElement === input;
    };
    let passwordRender:
      | { value: string; type: string; variant: string; disabled: boolean; focused: boolean }
      | undefined;
    const rememberPasswordRender = () => {
      passwordRender = {
        value,
        type: input.type,
        variant: config.variant,
        disabled: input.disabled,
        focused: focused(),
      };
    };
    const checkpointPassword = () => {
      const timers = new Set(passwordTimers),
        restoreContent = password?.checkpoint();
      return () => {
        restoreContent?.();
        const active = inputTimers.get(root);
        if (active) {
          for (const timer of active.pending)
            if (active !== timerOwner || !timers.has(timer)) {
              clearTimeout(timer);
              active.pending.delete(timer);
            }
          if (active !== timerOwner && timers.size > 0) active.remove();
        }
      };
    };
    const snapshotLock = () => ({
      keyLock,
      composing,
      disabled: input.disabled,
      focused: focused(),
      password: password?.snapshot() ?? null,
      textArea: textarea?.snapshot() ?? null,
      valueAttribute: input.getAttribute("value"),
      defaultValue: input.defaultValue,
      controlled: config.controlled,
      trackedValue,
      nativeValue: input.value,
      affix: config.affix,
      checked: input instanceof HTMLInputElement ? input.checked : null,
      range:
        config.textArea || config.otpCell || input.selectionStart !== null
          ? [
              input.selectionStart,
              input.selectionEnd,
              input.selectionDirection,
              input.scrollTop,
              input.scrollLeft,
            ]
          : null,
    });
    const restoreLock = (state: JSONValue, restoreAttribute = true) => {
      if (
        !isRecord(state) ||
        typeof state.keyLock !== "boolean" ||
        typeof state.composing !== "boolean" ||
        typeof state.disabled !== "boolean"
      )
        throw Error("input: invalid lock snapshot");
      keyLock = state.disabled === input.disabled && state.keyLock;
      // An IME session belongs to the physical editor. A Region can retain
      // its draft on another input that will never receive the old end event.
      composing = state.composing && (restoreAttribute || composing);
      if (config.otpCell) {
        if (typeof state.focused !== "boolean") throw Error("OTP: invalid focus presentation");
        otpFocused = state.focused && !input.disabled;
      }
      if (password) password.restore(state.password ?? null);
      if (textarea) textarea.restore(state.textArea ?? null, restoreAttribute);
      if (!restoreAttribute && config.otpCell && state.defaultValue === value) {
        if (state.valueAttribute === null) input.removeAttribute("value");
        else if (typeof state.valueAttribute === "string")
          input.setAttribute("value", state.valueAttribute);
      }
      if (restoreAttribute) {
        if (config.textArea && typeof state.defaultValue === "string")
          input.defaultValue = state.defaultValue;
        if (state.valueAttribute === null) input.removeAttribute("value");
        else if (typeof state.valueAttribute === "string")
          input.setAttribute("value", state.valueAttribute);
      }
      // A Region may replace an unfocused input. The document focus snapshot
      // cannot restore that selection, and a new controlled value owns its caret.
      const compatibleRange = config.textArea
        ? isRecord(state.textArea) && state.textArea.affix === config.affix
        : !config.otpCell || state.affix === config.affix;
      if (
        state.range !== null &&
        (restoreAttribute || (compatibleRange && state.nativeValue === input.value))
      ) {
        if (
          typeof state.trackedValue !== "string" ||
          !Array.isArray(state.range) ||
          state.range.length !== 5
        )
          throw Error("input: invalid native value snapshot");
        if (restoreAttribute) trackedValue = state.trackedValue;
        const [start, end, direction, top, left] = state.range;
        if (
          (start !== null && typeof start !== "number") ||
          (end !== null && typeof end !== "number") ||
          (direction !== null && !["none", "forward", "backward"].includes(String(direction))) ||
          typeof top !== "number" ||
          typeof left !== "number"
        )
          throw Error("input: invalid selection snapshot");
        if (input.selectionStart !== null) {
          if (start !== null && end !== null) {
            if (
              input.selectionStart !== start ||
              input.selectionEnd !== end ||
              input.selectionDirection !== direction
            )
              input.setSelectionRange(start, end, direction as "none" | "forward" | "backward");
          } else if (config.otpCell) input.setSelectionRange(0, 0, "none");
        }
        input.scrollTop = top;
        input.scrollLeft = left;
      }
      if (config.otpCell && input instanceof HTMLInputElement && typeof state.checked === "boolean")
        input.checked = state.checked;
      password?.update();
      rememberPasswordRender();
      if (config.otpCell) {
        rememberOTPRange();
        focusState();
      }
    };
    const focusState = () => {
      const currentFocused = textarea?.focused() ?? focused();
      root.dataset.antgoInputFocused = String(currentFocused);
      if (config.affix)
        context.themes.componentClass(root, `${prefix}-affix-wrapper-focused`, currentFocused);
    };
    const update = () => {
      let component: "input" | "inputSearch" | "inputPassword" | "textArea" = "input";
      if (config.textArea) component = "textArea";
      if (config.password) component = "inputPassword";
      else if (config.search) component = "inputSearch";
      let variant = resolveVariant(
        root,
        config.variantSource,
        context.themes.graph.require(root.dataset.antgoTheme ?? "").settings,
        component,
        context.parentOf,
        config.search || config.password ? "input" : undefined,
      );
      if (config.otpCell) {
        variant = otpCell(input).variant() as typeof variant;
        config.variantSource.explicit = variant;
      }
      root.dataset.antgoInputVariant = variant;
      config.variant = variant;
      root.dataset.antgoProps = JSON.stringify(config);
      const parent = readInputParentValue(root);
      if (config.otpCell) value = otpCell(input).value();
      else if (parent && !parent.childValue && !parentProposal) {
        if (parent.value !== undefined) value = parent.value;
      } else if (config.binding) value = context.models.read(config.binding, "string") as string;
      const display = countView(config.count, config.showCount, value, config.maxLength);
      const nativeValue = config.textArea ? value.replace(/\r\n?/g, "\n") : value;
      const nativeValueChanged = input.value !== nativeValue;
      if (!composing && nativeValueChanged) input.value = value;
      input.disabled =
        (readInputParentDisabled(root) ?? config.disabled) ||
        (config.disabledWhen !== undefined && context.models.condition(config.disabledWhen));
      if (input.disabled !== previousDisabled) keyLock = false;
      previousDisabled = input.disabled;
      if (input.disabled) {
        textarea?.focus(false);
        if (config.otpCell) otpFocused = false;
      }
      password?.update();
      const passwordControl = !!config.password || !!config.textArea || input.type === "password";
      const renderChanged =
        !passwordRender ||
        passwordRender.value !== value ||
        passwordRender.type !== input.type ||
        passwordRender.variant !== variant ||
        passwordRender.disabled !== input.disabled ||
        passwordRender.focused !== focused();
      // Ordinary model notifications are not another React render of this
      // Password/TextArea. Only a changed render dependency reflects defaultValue.
      if (
        (!passwordControl || renderChanged || forceOTPReflection) &&
        !(password?.deferring() && !nativeValueChanged) &&
        input.defaultValue !== value
      )
        input.defaultValue = value;
      root.dataset.antgoInputDisabled = String(input.disabled);
      let semanticKey = String(input.disabled);
      if (config.otpCell)
        semanticKey = `${input.disabled}:${variant}:${root.dataset.antgoFieldStatus ?? ""}`;
      if (config.password) semanticKey = `${input.disabled}:${variant}:${password?.visible()}`;
      if (config.search)
        semanticKey = `${updateSearch(root, config, context, searchView, input.disabled)}:${variant}`;
      const state = config.semantics.find((state) => state.key === semanticKey);
      if (!state) throw Error("input: missing finite disabled semantics");
      root.dataset.antgoSemanticState = state.key;
      const rootSemantic = [
        ...words(state.classNames.root),
        ...(!config.affix ? words(state.classNames[nativePart]) : []),
      ];
      root.dataset.antgoCssVarCaller = [config.callerClass, ...rootSemantic].join(" ");
      const base = config.affix ? `${prefix}-affix-wrapper` : prefix;
      const nativeRoot = new Set([
        base,
        ...(root.dataset.antgoInputSize === "small" ? [`${base}-sm`] : []),
        ...(root.dataset.antgoInputSize === "large" ? [`${base}-lg`] : []),
        ...(root.dataset.antgoInputDirection === "rtl" ? [`${base}-rtl`] : []),
        ...(config.affix && config.readOnly ? [`${base}-readonly`] : []),
        ...(config.affix && (textarea?.focused() ?? focused()) ? [`${base}-focused`] : []),
        ...(root.dataset.antgoFieldStatus
          ? [`${prefix}-status-${root.dataset.antgoFieldStatus}`]
          : []),
        `${prefix}-${variant}`,
        ...(input.disabled
          ? [`${prefix}-disabled`, ...(config.affix ? [`${prefix}-affix-wrapper-disabled`] : [])]
          : []),
        ...(config.affix && config.hasSuffix && config.allowClear && value
          ? [`${prefix}-affix-wrapper-input-with-clear-btn`]
          : []),
        ...(config.affix && config.showCount && config.allowClear && value
          ? [`${prefix}-affix-wrapper-input-with-clear-btn`]
          : []),
      ]);
      const outOfRange = display.outOfRange;
      root.dataset.antgoInputOutOfRange = String(outOfRange);
      if (outOfRange) nativeRoot.add(`${prefix}-out-of-range`);
      if (root.dataset.antgoCompact) {
        const compact = `${prefix}-compact-${root.dataset.antgoCompact === "vertical" ? "vertical-" : ""}`;
        nativeRoot.add(`${compact}item`);
        if (root.dataset.antgoCompactFirst === "true") nativeRoot.add(`${compact}first-item`);
        if (root.dataset.antgoCompactLast === "true") nativeRoot.add(`${compact}last-item`);
        if (root.dataset.antgoInputDirection === "rtl") nativeRoot.add(`${compact}item-rtl`);
      }
      const managedRoot = new Set([
        ...variants.map((variant) => `${prefix}-${variant}`),
        `${prefix}-disabled`,
        `${prefix}-affix-wrapper-disabled`,
        `${prefix}-affix-wrapper-input-with-clear-btn`,
        `${prefix}-out-of-range`,
        ...config.semantics.flatMap((state) => [
          ...words(state.classNames.root),
          ...(!config.affix ? words(state.classNames[nativePart]) : []),
        ]),
      ]);
      for (const name of managedRoot)
        context.themes.componentClass(
          root,
          name,
          nativeRoot.has(name) || rootSemantic.includes(name),
        );
      for (const part of parts.filter(
        (part) => part !== "root" && (config.affix || part !== nativePart),
      )) {
        const node = nodes.get(part);
        if (!node) continue;
        let structuralName = `${prefix}-${part}`;
        if (part === nativePart) structuralName = prefix;
        else if (part === "clear") structuralName = `${prefix}-clear-icon`;
        else if (part === "count")
          structuralName = `${prefix}-${config.textArea ? "data-count" : "show-count-suffix"}`;
        const structural = new Set([structuralName]);
        if (part === nativePart) {
          if (input.disabled) structural.add(`${prefix}-disabled`);
          if (root.dataset.antgoInputSize === "small") structural.add(`${prefix}-sm`);
          if (root.dataset.antgoInputSize === "large") structural.add(`${prefix}-lg`);
          if (root.dataset.antgoInputDirection === "rtl") structural.add(`${prefix}-rtl`);
        }
        if (part === "clear" && (config.hasSuffix || config.showCount))
          structural.add(`${prefix}-clear-icon-has-suffix`);
        if (part === "count" && config.hasSuffix && !config.textArea)
          structural.add(`${prefix}-show-count-has-suffix`);
        const classes = new Set([...structural, ...words(state.classNames[part])]);
        for (const name of new Set([
          ...config.semantics.flatMap((state) => words(state.classNames[part])),
          ...(part === nativePart ? [`${prefix}-disabled`] : []),
        ]))
          node.classList.toggle(name, classes.has(name));
      }
      if (clear) {
        const hidden =
          !value ||
          input.disabled ||
          config.readOnly ||
          words(state.classNames.clear).includes(`${prefix}-clear-icon-hidden`);
        clear.dataset.antgoClearHasSuffix = String(
          config.hasSuffix ||
            config.showCount ||
            words(state.classNames.clear).includes(`${prefix}-clear-icon-has-suffix`),
        );
        clear.dataset.antgoClearHidden = String(hidden);
        clear.classList.toggle(`${prefix}-clear-icon-hidden`, hidden);
      }
      const count = nodes.get("count");
      if (count) {
        count.dataset.antgoCountHasSuffix = String(
          (config.hasSuffix && !config.textArea) ||
            words(state.classNames.count).includes(`${prefix}-show-count-has-suffix`),
        );
        renderCount(count, display.content);
        if (config.textArea) {
          if (display.dataCount !== undefined) root.dataset.count = display.dataCount;
          else delete root.dataset.count;
        }
      }
      focusState();
      textarea?.update(value);
      rememberPasswordRender();
      if (config.otpCell && nativeValueChanged) rememberOTPRange();
    };
    update();
    if (config.textArea) input.setSelectionRange(0, 0, "none");
    owner.cleanup(observeInputParent(root, update));
    owner.cleanup(
      context.models.subscribe(update, [
        config.binding,
        config.password?.binding,
        config.disabledWhen,
      ]),
    );
    if (otpSelection)
      owner.cleanup(
        ownOTPRepaint(
          input,
          (render) => {
            forceOTPReflection = render;
            try {
              update();
            } finally {
              forceOTPReflection = false;
            }
          },
          {
            snapshot: () => [...otpSelection.range],
            restore: (range) => {
              const [start, end, direction, top, left] = range;
              if (input.selectionStart !== null && start !== null && end !== null)
                input.setSelectionRange(start, end, direction ?? "none");
              input.scrollTop = top;
              input.scrollLeft = left;
              rememberOTPRange();
              trackedValue = input.value;
              if (activeOTPInput) otpInputChanges.set(activeOTPInput, false);
            },
          },
        ),
      );
    let selectionGeneration = 0;
    const search = (current: string, source: "input" | "clear", event: Event) => {
      if (config.search?.onSearch) {
        let target: Element = input;
        if (source !== "clear" && event.currentTarget instanceof Element)
          target = event.currentTarget;
        const snapshot = domSnapshot(target, event);
        if (source === "clear" && isRecord(snapshot)) snapshot.targetID = input.id;
        context.events.emit(root, "input.search", config.search.onSearch, {
          value: current,
          source,
          event: snapshot,
        });
      }
    };
    const change = (
      current: string,
      compositionEnd = false,
      clip = true,
      clearEvent?: Event,
    ): boolean => {
      if ((input.disabled || config.readOnly) && !(config.textArea && clearEvent)) {
        update();
        return false;
      }
      const cancelRemoval = removePassword();
      let proposed: string;
      let selection: [number, number] | undefined;
      try {
        proposed = clip ? exceedCount(config.count, current, composing) : current;
        if (!config.textArea && compositionEnd && proposed === current) {
          // rc-input waits for the following input event when no clipping is
          // needed. Preserve the native edit until that event commits it.
          return true;
        }
        if (proposed !== current) selection = [input.selectionStart ?? 0, input.selectionEnd ?? 0];
      } catch (error) {
        cancelRemoval();
        input.value = value;
        update();
        context.report(error);
        return false;
      }
      const previousValue = value;
      const previousModels = config.binding ? context.models.snapshot() : undefined;
      let restoreNative: (() => void) | undefined;
      const focus = captureFocus();
      const publication = context.events.publication();
      const batch = config.binding ? context.models.batch() : undefined;
      try {
        const parent = readInputParentValue(root);
        // A standalone edit updates this input only. Actions delivered after
        // commit own their rollback, so they don't need a page-wide snapshot here.
        if (parent || root.dataset.antgoForm) restoreNative = context.checkpointNative();
        else if (config.binding) restoreNative = context.checkpointNative([config.binding.model]);
        // Search observes the original clear proposal before Form normalizes it.
        // The existing publication savepoint still discards it on rollback.
        if (clearEvent) search(proposed, "clear", clearEvent);
        if (parent?.childValue && !parent.afterChange)
          notifyInputParentChange(root, proposed, compositionEnd);
        let changed = false;
        if (parent && !parent.childValue) {
          countView(config.count, config.showCount, proposed, config.maxLength);
          if (parent.afterChange) {
            value = proposed;
            parentProposal = true;
          } else {
            if (parent.value === undefined) value = proposed;
            notifyInputParentChange(root, proposed, compositionEnd);
          }
        } else if (config.binding) {
          const normalized = normalize(root, context, config.binding, proposed);
          // Nullable/optional string fields display empty, exactly as Models.read
          // does after commit. Validate the display value without treating a
          // legitimate undefined normalization result as a Count error.
          const normalizedText = normalized.value ?? "";
          if (typeof normalizedText !== "string")
            throw Error("input: normalized value must be string");
          countView(config.count, config.showCount, normalizedText, config.maxLength);
          changed = normalized.changed;
          context.models.write(config.binding, normalized.value);
        } else if (!config.controlled) {
          countView(config.count, config.showCount, proposed, config.maxLength);
          value = proposed;
        }
        batch?.commit();
        update();
        fieldChange(root, "change", changed);
        if (config.onChange)
          context.events.emit(root, "input.change", config.onChange, { value: proposed });
        if (parent?.afterChange) {
          parentProposal = false;
          notifyInputParentChange(root, proposed, compositionEnd);
          update();
        }
        fieldValidate(root);
      } catch (error) {
        parentProposal = false;
        cancelRemoval();
        const errors: unknown[] = [error];
        const attempt = (work: () => void) => {
          try {
            work();
          } catch (failure) {
            errors.push(failure);
          }
        };
        attempt(() => batch?.rollback());
        attempt(() => {
          if (previousModels) {
            context.models.restore(previousModels);
            context.models.refresh();
          }
        });
        value = previousValue;
        attempt(() => {
          input.value = value;
          update();
        });
        attempt(() => restoreFocus(focus));
        attempt(() => publication.rollback());
        if (restoreNative) attempt(restoreNative);
        // The checkpoint was taken after the tentative browser edit. Do not
        // let that edit become the next change event's comparison value.
        if (config.textArea) trackedValue = input.value;
        context.report(
          errors.length === 1
            ? error
            : new AggregateError(errors, "input: native change rollback failed"),
        );
        return false;
      }
      publication.commit();
      if (selection) {
        const generation = ++selectionGeneration;
        const range = selection;
        queueMicrotask(() => {
          if (owner.signal.aborted || !input.isConnected || generation !== selectionGeneration)
            return;
          try {
            input.setSelectionRange(...range);
          } catch (error) {
            context.report(error);
          }
        });
      }
      return true;
    };
    // React publishes onInput before its derived onChange callback.
    mountElementDOMEvents(
      input,
      root,
      config.events.filter((listener) => listener.type === "input"),
      context,
      owner.signal,
    );
    input.addEventListener(
      "input",
      (event) => {
        if (config.otpCell) {
          const changed = otpInputChanges.get(event);
          otpInputChanges.delete(event);
          activeOTPInput = undefined;
          if (changed === undefined) throw Error("OTP: missing native input change frontier");
          if (!changed) return;
        }
        if (config.textArea) {
          if (trackedValue === input.value) return;
          trackedValue = input.value;
        }
        change(input.value);
      },
      { signal: owner.signal },
    );
    input.addEventListener(
      "compositionstart",
      () => {
        composing = true;
      },
      { signal: owner.signal },
    );
    input.addEventListener(
      "compositionend",
      () => {
        composing = false;
        change(input.value, true);
      },
      { signal: owner.signal },
    );
    clear?.addEventListener("mousedown", (event) => event.preventDefault(), {
      signal: owner.signal,
    });
    clear?.addEventListener(
      "click",
      (event) => {
        input.focus();
        const cleared = change("", false, false, event);
        if (cleared && config.onClear) context.events.emit(root, "input.clear", config.onClear, {});
      },
      { signal: owner.signal },
    );
    searchButton?.addEventListener(
      "antgo:search-mousedown",
      (event) => {
        if (!(event instanceof CustomEvent) || !(event.detail instanceof MouseEvent))
          throw Error("Search: invalid composed mousedown");
        if (document.activeElement === input) event.detail.preventDefault();
      },
      { signal: owner.signal },
    );
    searchButton?.addEventListener(
      "antgo:search-click",
      (event) => {
        if (!(event instanceof CustomEvent) || !(event.detail instanceof MouseEvent))
          throw Error("Search: invalid composed click");
        search(input.value, "input", event.detail);
      },
      { signal: owner.signal },
    );
    if (config.affix && !config.textArea)
      root.addEventListener(
        "click",
        (event) => {
          if (
            event.target instanceof Element &&
            event.target.closest('[data-antgo-component="input"]') === root &&
            (password?.allowsFocus(event) ?? true)
          )
            input.focus();
        },
        { signal: owner.signal },
      );
    const keyboardTarget: HTMLElement = input;
    keyboardTarget.addEventListener(
      "keydown",
      (event) => {
        if (
          (config.onPressEnter || config.search) &&
          event.key === "Enter" &&
          (!keyLock || config.textArea) &&
          !event.isComposing
        ) {
          keyLock = !config.textArea;
          if (config.search && (composing || config.search.loading)) return;
          if (config.pressEnterPreventDefault) event.preventDefault();
          if (config.pressEnterStopPropagation) event.stopPropagation();
          if (config.onPressEnter)
            context.events.emit(
              root,
              "input.press-enter",
              config.onPressEnter,
              domSnapshot(input, event),
            );
          if (config.search) search(input.value, "input", event);
        }
      },
      { signal: owner.signal },
    );
    keyboardTarget.addEventListener(
      "keyup",
      (event) => {
        if (event.key === "Enter") keyLock = false;
      },
      { signal: owner.signal },
    );
    input.addEventListener(
      "focus",
      () => {
        textarea?.focus(true);
        if (config.otpCell) otpFocused = true;
        update();
        if (!isRestoringFocus(input)) removePassword();
      },
      { signal: owner.signal },
    );
    input.addEventListener(
      "blur",
      () => {
        textarea?.focus(false);
        if (config.otpCell) otpFocused = false;
        keyLock = false;
        if (!isRestoringFocus(input)) removePassword();
        update();
        fieldChange(root, "blur");
      },
      { signal: owner.signal },
    );
    mountElementDOMEvents(
      input,
      root,
      config.events.filter((listener) => listener.type !== "input"),
      context,
      owner.signal,
    );
    input.form?.addEventListener(
      "reset",
      () =>
        queueMicrotask(() => {
          if (!config.controlled) value = config.value;
          update();
        }),
      { signal: owner.signal },
    );
    if (root.dataset.antgoPasswordPreserved !== "true") removePassword();
    delete root.dataset.antgoPasswordPreserved;
    activateInputComponentStyle(prefix, context, config.textArea ? "textarea" : "component");
    return {
      autoFocus: autoFocus ? input : undefined,
      update,
      snapshot: () => ({ value, ...snapshotLock() }),
      native: { snapshot: snapshotLock, restore: restoreLock, checkpoint: checkpointPassword },
      restore: (state) => {
        if (!isRecord(state) || typeof state.value !== "string")
          throw new Error("antgo: invalid input snapshot");
        if (!config.controlled)
          value = config.textArea && state.controlled === true ? "" : state.value;
        if (password) password.restore(state.password ?? null);
        update();
        restoreLock(state, false);
        if (config.textArea && isRecord(state.textArea) && state.textArea.affix !== config.affix) {
          input.setSelectionRange(0, 0, "none");
          input.scrollTop = 0;
          input.scrollLeft = 0;
        }
        if ((config.password || config.otpCell) && state.focused === true && input.disabled)
          removePassword();
      },
    };
  });
};
