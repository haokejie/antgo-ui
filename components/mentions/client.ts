import { measureAlign } from "../../internal/browser/floating/measure";
import type { Binding, JSONValue, SemanticState } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { computedValue } from "../../internal/browser/shared/computed";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import { domSnapshot, mountElementDOMEvents } from "../../internal/browser/shared/dom-events";
import { fieldChange, fieldValidate, normalize } from "../../internal/browser/shared/fields";
import { captureFocus, isRestoringFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { resolveVariant } from "../../internal/browser/shared/form-variant";
import { registerInputControl } from "../../internal/browser/shared/input-control";
import { countView, exceedCount, renderCount } from "../../internal/browser/shared/input-count";
import {
  mountTextArea,
  projectTextArea,
  type TextAreaSizingConfig,
} from "../../internal/browser/shared/input-textarea";
import { linkPortal } from "../../internal/browser/shared/logical-tree";
import { registerMenuCandidateParent } from "../../internal/browser/shared/menu-candidate-parent";
import { ownNativeInputValue } from "../../internal/browser/shared/native-input-value";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  ownMutableStyle,
  quote,
  type SemanticOverrides,
} from "../../internal/browser/shared/semantic-styles";
import { logicalValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { resolveZIndex } from "../../internal/browser/shared/z-index";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/mentionsstyles/rules.json";
import sharedLinks from "../../internal/schema/sharedlinkstyles/rules.json";
import { read } from "./descriptor";
import {
  filter,
  initial,
  options,
  records,
  rootClasses,
  semantics,
  stylePlan,
  validator,
} from "./logic";
import {
  keydown,
  keyup,
  lastMeasure,
  type MentionOption,
  reconcileActive,
  select,
} from "./native_gen.mjs";
import { appendMenuSource } from "./source";

// Mirrors the existing TextArea/React native value frontier; it owns no model.
function trackTextareaValue(input: HTMLTextAreaElement) {
  let tracked = input.value;
  const dispose = ownNativeInputValue(
    input,
    (next) => {
      tracked = next;
    },
    "mentions",
  );
  return {
    hasChanged: () => tracked !== input.value,
    sync: () => {
      tracked = input.value;
    },
    snapshot: () => tracked,
    restore: (saved: unknown) => {
      if (typeof saved !== "string") throw Error("mentions: invalid native value frontier");
      tracked = saved;
    },
    dispose,
  };
}

const initialGeometryCSS = "/* Mentions popup geometry */";

export const identity = (root: HTMLElement) => read(root).input.id;
export const validate = (root: HTMLElement, _context: ComponentContext): void => {
  read(root);
};
export const project = (
  root: HTMLElement,
  previous: JSONValue | undefined,
  _context: ComponentContext,
  preserve: boolean,
) => projectTextArea(root, previous, preserve);
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { c, prefix, input, source, wrapper, counter } = read(root),
      sheet = stylePlan(root.id, c).own(root),
      geometry = ownMutableStyle(root, "mentions-popup", initialGeometryCSS),
      sizing: TextAreaSizingConfig = {
        textArea: c.textArea,
        textAreaPrefix: "rc-textarea",
        semantics: c.semantics,
        affix: true,
        callerClass: c.callerClass,
        allowClear: false,
        variant: c.variant as TextAreaSizingConfig["variant"],
      };
    owner.cleanup(sheet.dispose);
    owner.cleanup(geometry.dispose);
    owner.cleanup(registerInputControl(root, input));
    const valueTracker = trackTextareaValue(input);
    owner.cleanup(valueTracker.dispose);
    let inner = c.value,
      state = initial(),
      focused = false,
      composing = false,
      busy = false,
      disposed = false,
      ready = false,
      restoring = false,
      disabled = c.disabled,
      variant = c.variant;
    let measure: HTMLDivElement | undefined,
      anchor: HTMLSpanElement | undefined,
      popup: HTMLDivElement | undefined,
      menu: HTMLElement | undefined,
      menuParent: ReturnType<typeof registerMenuCandidateParent> | undefined,
      unlink: (() => void) | undefined,
      releaseVariables: (() => void) | undefined,
      blurTimer: ReturnType<typeof setTimeout> | undefined,
      frame: number | undefined,
      popupEvents: AbortController | undefined,
      selectionTask = 0,
      override: SemanticOverrides = new Map(),
      styleStates: SemanticState[] = c.semantics,
      shownKeys: string[] = [],
      activeKey: string | undefined,
      currentOptions: MentionOption[] = [],
      menuMounted = false,
      scrollFrontier = "";
    const geometrySelector = `[data-antgo-mentions-popup="${quote(root.id)}"]`.repeat(2);
    const measurementCSS = `${geometrySelector}[data-antgo-floating-measure="start"]{left:0!important;top:0!important;right:auto!important;bottom:auto!important;overflow:hidden!important}${geometrySelector}[data-antgo-floating-measure="mirror"]{left:auto!important;top:auto!important;right:0!important;bottom:0!important;overflow:hidden!important}`;
    let geometryCSS = initialGeometryCSS,
      flips: Record<string, boolean> = {};
    function value() {
      if (!c.binding) return c.controlled ? c.value : inner;
      const source = context.models.source(c.binding),
        v = logicalValue(source.codec, source.value);
      if (v === undefined || v === null) return "";
      if (typeof v !== "string") throw Error("mentions: non-string value source");
      return v;
    }
    function emit(name: string, binding: Binding | undefined, payload: JSONValue) {
      if (binding) context.events.emit(root, `mentions.${name}`, binding, payload);
    }
    function native(name: string, binding: Binding | undefined, event: Event) {
      emit(name, binding, domSnapshot(input, event));
    }
    function stop() {
      state = { ...state, measuring: false, measureLocation: 0, measureText: "" };
    }
    function applyStyles() {
      sheet.write(stylePlan(root.id, { ...c, semantics: styleStates }, override));
    }
    const textArea = mountTextArea(
      root,
      input,
      sizing,
      context,
      owner.signal,
      (states, overrides) => {
        styleStates = states;
        override = overrides;
        applyStyles();
      },
    );
    const originalClass = root.className;
    function resize() {
      textArea?.update(value());
    }
    function setValue(next: string) {
      let changed = true;
      if (c.binding) {
        const normalized = normalize(root, context, c.binding, next);
        context.models.write(c.binding, normalized.value);
        changed = normalized.changed;
      } else if (!c.controlled) inner = next;
      fieldChange(root, "change", changed);
      emit("change", c.onChange, { value: next });
      fieldValidate(root);
    }
    function align() {
      if (!popup || !anchor || !state.measuring) return;
      const top = c.placement === "top",
        points = c.rtl ? (top ? ["br", "tl"] : ["tr", "bl"]) : top ? ["bl", "tr"] : ["tl", "br"];
      const aligned = measureAlign(
        popup,
        anchor,
        { points, offset: [0, top ? -4 : 4], adjustX: 1, adjustY: 1 },
        flips,
        (extra) => geometry.write(geometryCSS + measurementCSS + extra),
      );
      if (!aligned) return;
      const px = (n: number | null) => (n === null ? "auto" : `${n}px`);
      geometryCSS = `${geometrySelector}{position:absolute;left:${px(aligned.left)};top:${px(aligned.top)};right:auto;bottom:auto;--arrow-x:${px(aligned.arrowX)};--arrow-y:${px(aligned.arrowY)}}`;
      const theme = context.themes.graph.require(root.dataset.antgoTheme ?? "");
      const base = theme.result.token.zIndexPopupBase;
      if (typeof base !== "number") throw Error("mentions: invalid z-index token");
      const authored = semantics(c, disabled, variant).styles.some(
        (s) => s.part === "popup" && Object.hasOwn(s.properties, "z-index"),
      );
      const layer = resolveZIndex(root, "SelectLike", base);
      if (!authored && layer.zIndex !== undefined)
        geometryCSS += `${geometrySelector}{z-index:${layer.zIndex}}`;
      geometry.write(geometryCSS + measurementCSS);
    }
    function schedule() {
      if (frame !== undefined || owner.signal.aborted) return;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        run(() => align());
      });
    }
    function ensurePopup() {
      if (popup) return;
      popup = document.createElement("div");
      popup.dataset.antgoMentionsPopup = root.id;
      popup.dataset.antgoMentionsStyle = root.id;
      popup.dataset.antgoTheme = root.dataset.antgoTheme ?? "";
      popup.dataset.antgoCssVar = root.dataset.antgoCssVar ?? "";
      popup.dataset.antgoCssVarCaller = c.popupClass;
      popup.dataset.antgoSemanticPart = "popup";
      popup.dataset.antgoSemanticPartOwner = root.id;
      popup.dataset.antgoReset = "false";
      const host = c.popupContainer ? document.getElementById(c.popupContainer) : document.body;
      if (!(host instanceof HTMLElement)) throw Error("mentions: PopupContainer is missing");
      popup.className = [
        `${prefix}-dropdown`,
        c.hashClass,
        root.dataset.antgoCssVar,
        `${prefix}-css-var`,
      ]
        .filter(Boolean)
        .join(" ");
      menu = appendMenuSource(source, root.id, popup);
      attachPopup(popup, menu, host, null);
    }
    function attachPopup(
      next: HTMLDivElement,
      actualMenu: HTMLElement | undefined,
      host: HTMLElement,
      before: Node | null,
    ) {
      popup = next;
      menu = actualMenu;
      popupEvents = new AbortController();
      unlink = linkPortal(popup, root);
      if (menu)
        menuParent = registerMenuCandidateParent(menu, {
          keys: () => shownKeys,
          activeKey: () => activeKey,
          hover: (key: string) =>
            run(() => {
              const i = currentOptions.findIndex((o) => o.key === key);
              if (i >= 0 && !currentOptions[i]?.disabled) state = { ...state, activeIndex: i };
            }),
          select: (key: string, event: Event) =>
            run(() => {
              const item = currentOptions.find((o) => o.key === key);
              performSelect(item, event);
            }),
        });
      host.insertBefore(popup, before);
      context.themes.apply(popup);
      releaseVariables = context.themes.registerComponentVariables(
        popup,
        "Mentions",
        `${prefix}-css-var`,
      );
      popup.addEventListener("focusin", () => onFocus(), { signal: popupEvents.signal });
      popup.addEventListener("focusout", onBlur, { signal: popupEvents.signal });
      menu?.addEventListener("scroll", (event) => native("popup-scroll", c.onPopupScroll, event), {
        signal: popupEvents.signal,
      });
      context.mountOwned(popup);
      menuMounted = true;
    }
    function releasePopup() {
      popupEvents?.abort();
      popupEvents = undefined;
      const old = popup,
        parent = menuParent,
        mounted = menuMounted,
        unlinkOld = unlink,
        variables = releaseVariables;
      popup = undefined;
      menu = undefined;
      menuParent = undefined;
      menuMounted = false;
      unlink = undefined;
      releaseVariables = undefined;
      const errors: unknown[] = [];
      const attempt = (work: () => void) => {
        try {
          work();
        } catch (error) {
          errors.push(error);
        }
      };
      attempt(() => parent?.dispose());
      if (old) {
        old.remove();
        if (mounted) attempt(() => context.destroyOwned(old));
      }
      attempt(() => unlinkOld?.());
      attempt(() => variables?.());
      if (errors.length === 1) throw errors[0];
      if (errors.length > 1) throw new AggregateError(errors, "mentions: popup cleanup failed");
    }
    function mirror() {
      if (!state.measuring) {
        measure?.remove();
        measure = undefined;
        anchor = undefined;
        return;
      }
      const opening = !measure;
      if (!measure) {
        measure = document.createElement("div");
        measure.className = `${prefix}-measure`;
        anchor = document.createElement("span");
        anchor.dataset.antgoMentionsCaret = root.id;
        measure.append(anchor);
        const suffix = root.querySelector('[data-antgo-part="mentions-suffix"]');
        root.insertBefore(measure, suffix);
      }
      if (!anchor || anchor.parentNode !== measure) throw Error("mentions: missing caret mirror");
      const v = value();
      const before = v.slice(0, state.measureLocation);
      const after = v.slice(state.measureLocation + state.measurePrefix.length);
      if (anchor.textContent !== state.measurePrefix) anchor.textContent = state.measurePrefix;
      if (
        anchor.previousSibling?.textContent !== (before || undefined) ||
        anchor.nextSibling?.textContent !== (after || undefined)
      )
        measure.replaceChildren(...(before ? [before] : []), anchor, ...(after ? [after] : []));
      // rc-mentions copies scrollTop after the mirror contains the full draft.
      // An empty element clamps the offset to zero.
      if (opening) measure.scrollTop = input.scrollTop;
    }
    function restoreScroll(top: number, left: number) {
      input.scrollTop = top;
      input.scrollLeft = left;
      if (measure && measure.scrollTop !== input.scrollTop) {
        measure.scrollTop = input.scrollTop;
        align();
      }
    }
    function paint() {
      if (disposed) return;
      const settings = context.themes.graph.require(root.dataset.antgoTheme ?? "").settings;
      disabled = c.disabled || !!(c.disabledWhen && context.models.condition(c.disabledWhen));
      variant = resolveVariant(root, c.variantSource, settings, "mentions", context.parentOf);
      sizing.variant = variant as TextAreaSizingConfig["variant"];
      const semantic = semantics(c, disabled, variant),
        v = value();
      root.dataset.antgoSemanticState = semantic.key;
      const theme = context.themes.graph.require(root.dataset.antgoTheme ?? "");
      const hash = styleHashClass(
        theme.namespace.prefix,
        theme.result.effective.hashed ?? true,
        context.themes.development,
      );
      c.hashClass = hash;
      const status = root.dataset.antgoFieldStatus ?? c.status;
      root.className = rootClasses(
        prefix,
        c,
        semantic,
        disabled,
        focused,
        variant,
        status,
        root instanceof HTMLSpanElement,
        root.dataset.antgoCssVar,
      );
      root.dataset.antgoCssVarCaller = [c.callerClass, c.rootClass, semantic.classNames.root]
        .filter(Boolean)
        .join(" ");
      input.disabled = disabled;
      if (input.value !== v) input.value = v;
      if (input.defaultValue !== v) input.defaultValue = v;
      input.className = ["rc-textarea", semantic.classNames.textarea].filter(Boolean).join(" ");
      if (c.count || input.maxLength >= 0) {
        const display = countView(
          c.count ?? {},
          !!c.showCount,
          v,
          input.maxLength >= 0 ? input.maxLength : undefined,
        );
        (wrapper ?? input).classList.toggle("rc-textarea-out-of-range", display.outOfRange);
        if (wrapper && counter) {
          wrapper.classList.toggle("rc-textarea-disabled", disabled);
          wrapper.classList.toggle("rc-textarea-affix-wrapper-disabled", disabled);
          wrapper.classList.toggle("rc-textarea-affix-wrapper-focused", focused);
          if (display.dataCount === undefined) delete wrapper.dataset.count;
          else wrapper.dataset.count = display.dataCount;
          renderCount(counter, display.content);
        }
      }
      const suffix = root.querySelector<HTMLElement>('[data-antgo-part="mentions-suffix"]');
      if (suffix)
        suffix.className = [`${prefix}-suffix`, semantic.classNames.suffix]
          .filter(Boolean)
          .join(" ");
      const clear = root.querySelector<HTMLElement>('[data-antgo-part="mentions-clear"]');
      clear?.classList.toggle(`${prefix}-clear-icon-hidden`, disabled || !v);
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? "");
      if (!scope.result.effective.zeroRuntime)
        activateStructuralStyle(
          "mentions",
          sharedLinks.component + rules.component,
          prefix,
          hash,
          scope.namespace.prefix,
          context,
          c.rootPrefix,
          c.iconPrefix,
        );
      currentOptions = options(c, state, input.id);
      state = reconcileActive(state, currentOptions);
      shownKeys = currentOptions.length
        ? currentOptions.map((o) => String(o.key))
        : [`${root.id}-empty`];
      activeKey = currentOptions[state.activeIndex]?.key as string | undefined;
      mirror();
      if (state.measuring) ensurePopup();
      else releasePopup();
      if (popup) {
        popup.className = [
          `${prefix}-dropdown`,
          !state.measuring && `${prefix}-dropdown-hidden`,
          semantic.classNames.popup,
          c.popupClass,
          c.rootClass,
          c.hashClass,
          root.dataset.antgoCssVar,
          `${prefix}-css-var`,
          `${prefix}-dropdown-placement-${c.placement}${c.rtl ? "Left" : "Right"}`,
        ]
          .filter(Boolean)
          .join(" ");
        popup.dataset.antgoMentionsPopupState = semantic.key;
        popup.hidden = !state.measuring;
        menuParent?.sync();
        if (state.measuring) {
          align();
          const nextScroll = JSON.stringify([state.activeIndex, activeKey, true]);
          if (ready && !restoring && nextScroll !== scrollFrontier)
            context.events.afterCommit(() => {
              if (!owner.signal.aborted && state.measuring) menuParent?.scrollActive();
            });
          scrollFrontier = nextScroll;
        }
      }
      if (!state.measuring) scrollFrontier = "";
      resize();
    }
    function performSelect(option: MentionOption | undefined, _event?: Event) {
      const result = select(state, value(), input.selectionStart, option, c.split);
      state = result.state;
      for (const event of result.events) {
        if (event.type === "change") setValue(event.value);
        else if (event.type === "select")
          emit("select", c.onSelect, { option: computedValue(event.option), prefix: event.prefix });
        else {
          const task = ++selectionTask,
            location = event.location;
          context.events.afterCommit(() => {
            if (task !== selectionTask || owner.signal.aborted) return;
            run(() => {
              input.setSelectionRange(location, location);
              input.blur();
              input.focus();
            });
          });
        }
      }
    }
    function onFocus(event?: FocusEvent) {
      if (blurTimer !== undefined) {
        clearTimeout(blurTimer);
        blurTimer = undefined;
      }
      if (!focused && event && !isRestoringFocus(input)) native("focus", c.onFocus, event);
      focused = true;
      textArea?.focus(true);
    }
    function onBlur(event?: FocusEvent) {
      if (blurTimer !== undefined) clearTimeout(blurTimer);
      blurTimer = setTimeout(() => {
        blurTimer = undefined;
        run(() => {
          focused = false;
          textArea?.focus(false);
          stop();
          if (event && !isRestoringFocus(input)) {
            fieldChange(root, "blur");
            native("blur", c.onBlur, event);
          }
        });
      }, 0);
    }
    function snapshot(): JSONValue {
      return {
        version: 1,
        inner,
        state: { ...state },
        focused,
        composing,
        textArea: textArea?.snapshot() ?? null,
        popup: !!popup,
        controlled: c.controlled,
        nativeValue: input.value,
        trackedValue: valueTracker.snapshot(),
        range: [
          input.selectionStart,
          input.selectionEnd,
          input.selectionDirection,
          input.scrollTop,
          input.scrollLeft,
        ],
      };
    }
    function restore(saved: JSONValue) {
      if (
        !isRecord(saved) ||
        saved.version !== 1 ||
        typeof saved.inner !== "string" ||
        !isRecord(saved.state) ||
        typeof saved.focused !== "boolean" ||
        typeof saved.composing !== "boolean"
      )
        throw Error("mentions: invalid snapshot");
      const s = saved.state;
      if (
        typeof s.measuring !== "boolean" ||
        typeof s.measureText !== "string" ||
        typeof s.measurePrefix !== "string" ||
        !Number.isSafeInteger(s.measureLocation) ||
        !Number.isSafeInteger(s.activeIndex)
      )
        throw Error("mentions: invalid measure snapshot");
      if (!c.controlled) inner = saved.controlled === true ? "" : saved.inner;
      state = {
        measuring: s.measuring,
        measureText: s.measureText,
        measurePrefix: s.measurePrefix,
        measureLocation: s.measureLocation as number,
        activeIndex: s.activeIndex as number,
      };
      focused = saved.focused;
      composing = saved.composing;
      if (saved.popup === true && !popup) ensurePopup();
      paint();
      if (saved.textArea !== null && saved.textArea !== undefined)
        textArea?.restore(saved.textArea);
      if (saved.nativeValue === input.value) valueTracker.restore(saved.trackedValue);
      if (
        saved.nativeValue === input.value &&
        Array.isArray(saved.range) &&
        saved.range.length === 5
      ) {
        const [start, end, direction, top, left] = saved.range;
        if (
          typeof start !== "number" ||
          typeof end !== "number" ||
          typeof top !== "number" ||
          typeof left !== "number" ||
          (direction !== "none" && direction !== "forward" && direction !== "backward")
        )
          throw Error("mentions: invalid range snapshot");
        input.setSelectionRange(start, end, direction);
        restoreScroll(top, left);
      }
    }
    function checkpoint(withModels: boolean) {
      const saved = snapshot(),
        dom = checkpointDOM(root),
        popupDOM = popup ? checkpointDOM(popup) : undefined,
        previousGeometryCSS = geometryCSS,
        previousGeometryStyle = geometry.read(),
        previousFlips = { ...flips },
        oldPopup = popup,
        oldMenu = menu,
        oldHost = popup?.parentElement,
        oldBefore = popup?.nextSibling ?? null,
        oldMeasure = measure,
        oldAnchor = anchor,
        owned = context.captureTree(root),
        focus = captureFocus(),
        models = withModels ? context.models.snapshot() : undefined;
      return () => {
        restoring = true;
        try {
          if (models) context.models.restore(models);
          releasePopup();
          dom();
          popupDOM?.();
          measure = oldMeasure;
          anchor = oldAnchor;
          if (oldPopup && oldHost)
            attachPopup(
              oldPopup,
              oldMenu,
              oldHost,
              oldBefore?.parentNode === oldHost ? oldBefore : null,
            );
          restore(saved);
          context.mountOwned(root);
          context.restoreTree(root, owned);
          restoreFocus(focus);
          geometryCSS = previousGeometryCSS;
          flips = previousFlips;
          geometry.write(previousGeometryStyle);
        } finally {
          restoring = false;
        }
      };
    }
    function transaction(action: () => void) {
      if (disposed || owner.signal.aborted) return;
      if (busy) {
        action();
        return;
      }
      const undo = checkpoint(true),
        batch = context.models.batch(),
        publication = context.events.publication();
      busy = true;
      try {
        action();
        paint();
        batch.commit();
      } catch (error) {
        const errors = [error];
        for (const roll of [() => batch.rollback(), undo, () => publication.rollback()])
          try {
            roll();
          } catch (e) {
            errors.push(e);
          }
        throw errors.length === 1 ? error : new AggregateError(errors, "mentions: rollback failed");
      } finally {
        busy = false;
      }
      publication.commit();
    }
    function run(action: () => void) {
      try {
        transaction(action);
      } catch (error) {
        context.report(error);
      }
    }
    function changeText(text: string) {
      const next = c.count ? exceedCount(c.count, text, composing) : text;
      const selection =
        next === text ? undefined : ([input.selectionStart, input.selectionEnd] as const);
      setValue(next);
      if (selection)
        context.events.afterCommit(() => {
          if (!disposed && input.value === next) input.setSelectionRange(...selection);
        });
    }
    let compositionInput: { text: string; rendered: string } | undefined;
    input.addEventListener(
      "input",
      () => {
        const batch = compositionInput;
        compositionInput = undefined;
        if (!batch && !valueTracker.hasChanged()) return;
        run(() => {
          // A form may normalize the editor synchronously, while React's final
          // composition input still reads the text from before that commit.
          const text = batch?.rendered === input.value ? batch.text : input.value;
          valueTracker.sync();
          changeText(text);
        });
      },
      { signal: owner.signal },
    );
    input.addEventListener(
      "compositionstart",
      () => {
        compositionInput = undefined;
        composing = true;
      },
      { signal: owner.signal },
    );
    input.addEventListener(
      "compositionend",
      () =>
        run(() => {
          composing = false;
          const text = input.value,
            changed = valueTracker.hasChanged();
          changeText(text);
          if (changed)
            context.events.afterCommit(() => {
              const batch = { text, rendered: input.value };
              compositionInput = batch;
              queueMicrotask(() => {
                if (compositionInput === batch) compositionInput = undefined;
              });
            });
        }),
      { signal: owner.signal },
    );
    input.addEventListener(
      "keydown",
      (event) =>
        run(() => {
          const result = keydown(
            state,
            event.which || event.keyCode,
            currentOptions,
            c.loading,
            event.isComposing,
          );
          if (result.pressEnter) native("press-enter", c.onPressEnter, event);
          native("keydown", c.onKeyDown, event);
          state = result.state;
          if (result.preventDefault) event.preventDefault();
          if (result.selectIndex !== undefined)
            performSelect(currentOptions[result.selectIndex], event);
        }),
      { signal: owner.signal },
    );
    input.addEventListener(
      "keyup",
      (event) => {
        const validate = validator(c),
          measurePrefix = c.filterExpr
            ? lastMeasure(input.value.slice(0, input.selectionStart), c.prefixes).prefix
            : "",
          currentFilter = c.loading ? () => true : filter(c, measurePrefix);
        const proposal = {
          value: input.value,
          selectionStart: input.selectionStart,
          key: event.key,
          which: event.which || event.keyCode,
          prefixes: c.prefixes,
          split: c.split,
          options: c.loading ? [{ value: "ANTD_SEARCHING", disabled: true }] : records(c),
          uniqueKey: input.id,
          ...(validate ? { validate } : {}),
          ...(currentFilter === undefined ? {} : { filter: currentFilter }),
        };
        run(() => {
          native("keyup", c.onKeyUp, event);
          const result = keyup(state, proposal);
          state = result.state;
          for (const e of result.events)
            emit("search", c.onSearch, { text: e.text, prefix: e.prefix });
        });
      },
      { signal: owner.signal },
    );
    input.addEventListener("focus", (event) => run(() => onFocus(event)), { signal: owner.signal });
    input.addEventListener("blur", (event) => onBlur(event), { signal: owner.signal });
    const clear = root.querySelector<HTMLButtonElement>('[data-antgo-part="mentions-clear"]');
    clear?.addEventListener("mousedown", (event) => event.preventDefault(), {
      signal: owner.signal,
    });
    clear?.addEventListener(
      "click",
      (event) =>
        run(() => {
          if (disabled || !value()) return;
          setValue("");
          emit("clear", c.onClear, {});
          event.preventDefault();
        }),
      { signal: owner.signal },
    );
    wrapper?.addEventListener(
      "click",
      () => {
        if (!disabled && input.ownerDocument.activeElement !== input) input.focus();
      },
      { signal: owner.signal },
    );
    mountElementDOMEvents(root, input, c.events, context, owner.signal);
    document.addEventListener("scroll", schedule, { signal: owner.signal, capture: true });
    window.addEventListener("resize", schedule, { signal: owner.signal });
    owner.cleanup(
      context.models.subscribe(() => {
        if (!busy && !restoring) paint();
      }, [c.binding, c.disabledWhen]),
    );
    owner.cleanup(context.themes.registerComponentVariables(root, "Mentions", `${prefix}-css-var`));
    owner.cleanup(() => {
      disposed = true;
      selectionTask++;
      if (frame !== undefined) cancelAnimationFrame(frame);
      if (blurTimer !== undefined) clearTimeout(blurTimer);
      releasePopup();
      measure?.remove();
      root.className = originalClass;
    });
    input.form?.addEventListener(
      "reset",
      () =>
        queueMicrotask(() => {
          if (owner.signal.aborted) return;
          if (!c.controlled) inner = c.value;
          paint();
        }),
      { signal: owner.signal },
    );
    paint();
    ready = true;
    return {
      autoFocus: input.autofocus ? input : undefined,
      update: paint,
      snapshot,
      restore,
      native: {
        snapshot: () => ({
          value: input.value,
          trackedValue: valueTracker.snapshot(),
          start: input.selectionStart,
          end: input.selectionEnd,
          direction: input.selectionDirection,
          top: input.scrollTop,
          left: input.scrollLeft,
        }),
        restore: (saved) => {
          if (
            !isRecord(saved) ||
            typeof saved.value !== "string" ||
            typeof saved.start !== "number" ||
            typeof saved.end !== "number" ||
            typeof saved.top !== "number" ||
            typeof saved.left !== "number"
          )
            throw Error("mentions: invalid native snapshot");
          input.value = saved.value;
          valueTracker.restore(saved.trackedValue);
          input.setSelectionRange(
            saved.start,
            saved.end,
            saved.direction === "forward" ||
              saved.direction === "backward" ||
              saved.direction === "none"
              ? saved.direction
              : undefined,
          );
          restoreScroll(saved.top, saved.left);
        },
      },
      prepareChange: () => {
        let undo: (() => void) | undefined;
        return {
          commit: () => {
            undo = checkpoint(false);
          },
          rollback: () => undo?.(),
        };
      },
    };
  });
