import {
  type JSONValue,
  parseRateConfig,
  parseValueBinding,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import {
  domSnapshot,
  mountDOMEvents,
  validateDOMEvents,
} from "../../internal/browser/shared/dom-events";
import {
  fieldChange,
  fieldValidate,
  normalize,
  projectFieldAssociations,
} from "../../internal/browser/shared/fields";
import { registerFocusControl } from "../../internal/browser/shared/focus-control";
import { latestFrame } from "../../internal/browser/shared/frame";
import { equalJSON } from "../../internal/browser/shared/json";
import { isRecord } from "../../internal/browser/shared/schema";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import { logicalValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/ratestyles/rules.json";
import { keyValue, starClasses, starValue } from "./logic";

type Scalar = number | null | undefined;
const preservedMounts = new WeakSet<HTMLElement>();
function scalar(value: unknown): asserts value is Scalar {
  if (
    value !== null &&
    value !== undefined &&
    (typeof value !== "number" ||
      !Number.isFinite(value) ||
      Math.abs(value) > Number.MAX_SAFE_INTEGER)
  )
    throw Error("rate: value must be a finite safe number");
}
function readScalar(raw: unknown): Scalar {
  const value = readComputed(raw);
  scalar(value);
  return value;
}
function read(root: HTMLElement, context: ComponentContext) {
  const prefix = componentPrefix(root),
    config = parseRateConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (
    !(root instanceof HTMLUListElement) ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoSemanticState !== "static" ||
    root.dataset.antgoReset !== "false" ||
    root.dataset.antgoRateDefaultStars !== String(!config.customRender) ||
    !["true", "false"].includes(root.dataset.antgoRateDisabled ?? "") ||
    !Number.isInteger(config.count) ||
    config.count < 0 ||
    config.count > 0xffff_ffff ||
    !Number.isSafeInteger(config.tabIndex) ||
    config.valueCodec.kind !== "number" ||
    config.semantics.length !== 1 ||
    config.semantics[0]?.key !== "static" ||
    Object.keys(config.semantics[0].classNames).length
  )
    throw Error("rate: invalid root");
  readScalar(config.value);
  readScalar(config.defaultValue);
  validateDOMEvents(config.events);
  if (config.binding && !equalJSON(context.models.source(config.binding).codec, config.valueCodec))
    throw Error("rate: inconsistent binding codec");
  if (config.disabledWhen) context.models.condition(config.disabledWhen);
  const renderer = config.renderer;
  if (renderer) {
    const { binding, bank, version } = renderer;
    if (
      bank !== `${root.id}-render` ||
      !version ||
      binding.kind !== "query" ||
      binding.targets?.length !== 1 ||
      binding.targets[0] !== bank
    )
      throw Error("rate: invalid renderer source");
    readScalar(renderer.display);
  }
  if (
    config.customRender &&
    !renderer &&
    (!config.disabled || config.binding || config.disabledWhen)
  )
    throw Error("rate: interactive Go content requires a renderer");
  const stars = new Map<number, HTMLLIElement>();
  const radios = new Map<number, HTMLDivElement>();
  for (const star of root.querySelectorAll<HTMLLIElement>("li[data-antgo-rate-star]")) {
    if (config.customRender && (!renderer || star.dataset.antgoRateOwner !== root.id)) continue;
    if (!config.customRender && star.parentElement !== root) continue;
    const index = Number(star.dataset.antgoRateStar);
    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= config.count ||
      stars.has(index) ||
      star.dataset.antgoRateStar !== String(index) ||
      star.dataset.antgoRateOwner !== root.id ||
      (!config.customRender &&
        (index !== stars.size ||
          star.hasAttribute("data-antgo-rate-last") !== (index === config.count - 1)))
    )
      throw Error("rate: invalid star owners");
    const radio = star.querySelector<HTMLDivElement>(":scope > div[data-antgo-rate-radio]");
    if (
      !(radio instanceof HTMLDivElement) ||
      radio.dataset.antgoRateRadio !== String(index) ||
      radio.getAttribute("role") !== "radio"
    )
      throw Error("rate: missing radio");
    stars.set(index, star);
    radios.set(index, radio);
  }
  if (!config.customRender && stars.size !== config.count) throw Error("rate: invalid star owners");
  return {
    prefix,
    config,
    stars,
    radios,
    styles: prepareSemanticStyle(root.id, config.semantics, ["root"], { ownerWeight: 4 }),
  };
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  read(root, context);
};
export const project = (
  root: HTMLElement,
  previous: JSONValue | undefined,
  _context: ComponentContext,
  preserve: boolean,
  previousRoot?: HTMLElement,
): void => {
  preservedMounts.delete(root);
  if (!preserve) return;
  if (!isRecord(previous) || typeof previous.zeroRuntime !== "boolean")
    throw Error("rate: invalid preserved style mode");
  root.dataset.antgoRateZeroPreserved = String(previous.zeroRuntime);
  preservedMounts.add(root);
  // A character query returns only the Rate branch. Its Form.Item remains
  // mounted and owns the binding until a parent replaces the whole field.
  if (root.dataset.antgoRateRendered !== "true" || !isRecord(previous.field)) return;
  const field = previous.field,
    config = parseRateConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (config.binding || root.dataset.antgoFieldControl) return;
  if (
    !config.renderer ||
    field.bank !== config.renderer.bank ||
    field.version !== config.renderer.version
  )
    return;
  if (
    !previousRoot ||
    typeof field.form !== "string" ||
    !field.form ||
    typeof field.item !== "string" ||
    !field.item ||
    previousRoot.dataset.antgoForm !== field.form ||
    previousRoot.dataset.antgoFieldItem !== field.item ||
    previousRoot.dataset.antgoFieldControl !== root.id ||
    field.control !== root.id
  )
    throw Error("rate: invalid Form.Item owner");
  projectFieldAssociations(root, previousRoot);
  config.binding = parseValueBinding(field.binding);
  config.controlled = true;
  root.dataset.antgoForm = field.form;
  root.dataset.antgoFieldItem = field.item;
  root.dataset.antgoFieldControl = root.id;
  root.dataset.antgoProps = JSON.stringify(config);
};
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const preservedMount = preservedMounts.delete(root);
    const c = read(root, context),
      { config, prefix, stars, radios } = c;
    owner.cleanup(c.styles.mount(root));
    const declared = readScalar(config.value);
    const prop = (): Scalar => {
      if (!config.binding) return declared;
      const source = context.models.source(config.binding);
      if (!equalJSON(source.codec, config.valueCodec)) throw Error("rate: changed binding codec");
      const value = logicalValue(source.codec, source.value);
      scalar(value);
      return value;
    };
    let inner = readScalar(config.defaultValue);
    let lastProp = prop(),
      hover: number | null = null,
      cleaned: number | null = null,
      focused = false,
      busy = false,
      repaint = false;
    const preserved = root.dataset.antgoRateZeroPreserved;
    if (preserved !== undefined && preserved !== "true" && preserved !== "false")
      throw Error("rate: invalid style mode");
    let zero = preserved === undefined ? config.zeroRuntime : preserved === "true",
      hash = config.hashClass;
    delete root.dataset.antgoRateZeroPreserved;
    const disabled = () =>
      config.disabled ||
      (config.disabledWhen !== undefined && context.models.condition(config.disabledWhen));
    const value = () => {
      const current = prop();
      return current === undefined ? inner : current;
    };
    const renderer = config.renderer;
    const signature = () => JSON.stringify([hover ?? value(), focused, disabled()]);
    const rendered =
      renderer &&
      JSON.stringify([readScalar(renderer.display), renderer.focused, renderer.disabled]);
    let requested: string | undefined;
    let press: AbortController | undefined;
    let ticket = 0;
    const refreshCharacters = () => {
      if (!renderer || owner.signal.aborted) return;
      const key = signature();
      if (press || key === rendered) {
        if (requested === undefined) return;
        ++ticket;
        context.events.cancel(root, "rate.render");
        requested = undefined;
        root.removeAttribute("aria-busy");
        return;
      }
      if (key === requested) return;
      const sequence = ++ticket;
      requested = key;
      root.setAttribute("aria-busy", "true");
      const current = () => !owner.signal.aborted && sequence === ticket && signature() === key;
      void context.events
        .request(
          root,
          "rate.render",
          renderer.binding,
          {
            version: renderer.version,
            value: hover ?? value() ?? null,
            focused,
            disabled: disabled(),
          },
          current,
        )
        .catch((error) => {
          if (current() && !(error instanceof DOMException && error.name === "AbortError"))
            context.report(error);
        })
        .finally(() => {
          if (owner.signal.aborted || sequence !== ticket) return;
          requested = undefined;
          root.removeAttribute("aria-busy");
        });
    };
    const paint = () => {
      const off = disabled(),
        display = hover === null ? value() : hover;
      root.classList.toggle(`${prefix}-disabled`, off);
      root.dataset.antgoRateDisabled = String(off);
      root.setAttribute("tabindex", String(off ? -1 : config.tabIndex));
      for (const [index, star] of stars.entries()) {
        for (const suffix of ["half", "active", "full", "zero", "focused"])
          star.classList.toggle(
            `${prefix}-star-${suffix}`,
            starClasses(`${prefix}-star`, index, display, config.allowHalf, focused).includes(
              `${prefix}-star-${suffix}`,
            ),
          );
        const radio = radios.get(index);
        if (!radio) throw Error("rate: missing radio");
        radio.setAttribute("aria-checked", String((display as number) > index));
        radio.tabIndex = off ? -1 : 0;
      }
      // Publish only after binding and hover changes have committed together.
      if (renderer) context.events.afterCommit(refreshCharacters);
    };
    const readCurrent = () => {
      const current = prop();
      if (!Object.is(current, lastProp)) {
        inner = current;
        lastProp = current;
      }
    };
    const refresh = () => {
      if (busy) {
        repaint = true;
        return;
      }
      readCurrent();
      paint();
    };
    const field =
      renderer && config.binding && root.dataset.antgoForm
        ? {
            bank: renderer.bank,
            version: renderer.version,
            binding: config.binding,
            form: root.dataset.antgoForm,
            item: root.dataset.antgoFieldItem,
            control: root.dataset.antgoFieldControl,
          }
        : undefined;
    if (field && (!field.item || field.control !== root.id))
      throw Error("rate: invalid field declaration");
    const snapshot = (): JSONValue => ({
      ...(field ? { field: field as JSONValue } : {}),
      inner: computedValue(inner),
      lastProp: computedValue(lastProp),
      hover,
      cleaned,
      focused,
      zeroRuntime: zero,
    });
    const load = (raw: JSONValue) => {
      if (
        !isRecord(raw) ||
        Object.keys(raw)
          .filter((name) => name !== "field")
          .sort()
          .join() !== "cleaned,focused,hover,inner,lastProp,zeroRuntime" ||
        (raw.field !== undefined && !isRecord(raw.field)) ||
        typeof raw.focused !== "boolean" ||
        typeof raw.zeroRuntime !== "boolean" ||
        !(raw.hover === null || (typeof raw.hover === "number" && Number.isFinite(raw.hover))) ||
        !(raw.cleaned === null || (typeof raw.cleaned === "number" && Number.isFinite(raw.cleaned)))
      )
        throw Error("rate: invalid snapshot");
      const nextInner = readScalar(raw.inner),
        nextProp = readScalar(raw.lastProp);
      inner = nextInner;
      lastProp = nextProp;
      hover = raw.hover;
      cleaned = raw.cleaned;
      focused = raw.focused;
      zero = raw.zeroRuntime;
      theme();
      readCurrent();
      paint();
    };
    function transaction(run: () => void, writeModel = false) {
      if (busy) {
        run();
        repaint = true;
        return;
      }
      const saved = snapshot(),
        models = context.models.snapshot(),
        batch = context.models.batch(),
        publication = context.events.publication(),
        native =
          writeModel && config.binding
            ? context.checkpointNative([config.binding.model])
            : undefined;
      busy = true;
      try {
        run();
        paint();
        batch.commit();
      } catch (error) {
        const errors: unknown[] = [error],
          attempt = (undo: () => void) => {
            try {
              undo();
            } catch (rollback) {
              errors.push(rollback);
            }
          };
        attempt(() => context.models.restore(models));
        attempt(() => batch.rollback());
        attempt(() => load(saved));
        attempt(() => context.models.refresh());
        attempt(() => publication.rollback());
        if (native) attempt(native);
        repaint = false;
        if (errors.length > 1) throw new AggregateError(errors, "rate: change rollback failed");
        throw error;
      } finally {
        busy = false;
      }
      publication.commit();
      if (repaint) {
        repaint = false;
        refresh();
      }
    }
    const emitHover = (next: number | undefined) => {
      if (config.onHoverChange)
        context.events.emit(root, "rate.hoverChange", config.onHoverChange, computedValue(next));
    };
    const leave = (event?: Event) => {
      if (!disabled()) {
        hover = null;
        cleaned = null;
        emitHover(undefined);
      }
      if (event && config.onMouseLeave)
        context.events.emit(root, "rate.mouseLeave", config.onMouseLeave, domSnapshot(root, event));
    };
    const select = (next: number) => {
      scalar(next);
      inner = next;
      let changed = false;
      if (config.binding) {
        const normalized = normalize(root, context, config.binding, next);
        changed = normalized.changed;
        context.models.write(config.binding, normalized.value);
      }
      fieldChange(root, "change", changed);
      if (config.onChange) context.events.emit(root, "rate.change", config.onChange, next);
      fieldValidate(root);
    };
    const hit = (index: number, event: Event) => {
      const star = stars.get(index);
      if (!star) throw Error("rate: missing star reference");
      const doc = star.ownerDocument,
        body = doc.body,
        docRoot = doc.documentElement,
        view = doc.defaultView;
      if (!view) throw Error("rate: star document has no window");
      const left =
        star.getBoundingClientRect().left -
        (docRoot.clientLeft || body.clientLeft || 0) +
        view.pageXOffset;
      return starValue(
        index,
        (event as MouseEvent).pageX,
        left,
        star.clientWidth,
        config.allowHalf,
        config.rtl,
      );
    };
    const click = (index: number, event: Event) => {
      if (disabled()) return;
      transaction(() => {
        const next = hit(index, event),
          reset = config.allowClear && next === value();
        leave();
        select(reset ? 0 : next);
        cleaned = reset ? next : null;
      }, true);
    };
    const report = (run: () => void) => {
      try {
        run();
      } catch (error) {
        context.report(error);
      }
    };
    const motion = latestFrame(
      ({ index, event }: { index: number; event: MouseEvent }) =>
        report(() => {
          if (disabled()) return;
          const next = hit(index, event);
          if (next === hover && cleaned === null && !config.onHoverChange) return;
          transaction(() => {
            if (next !== cleaned) {
              hover = next;
              cleaned = null;
            }
            emitHover(next);
          });
        }),
      owner.signal,
    );
    if (renderer) {
      // A character response replaces the whole rating. Keep the pressed node
      // connected through click, including when pointerdown also moves focus.
      const resume = latestFrame(refreshCharacters, owner.signal, "effect");
      root.addEventListener(
        "pointerdown",
        (event) => {
          if (!event.isPrimary || event.button !== 0 || disabled()) return;
          press?.abort();
          press = new AbortController();
          const { signal } = press;
          const release = (end: PointerEvent | FocusEvent) => {
            if ("pointerId" in end && end.pointerId !== event.pointerId) return;
            press?.abort();
            press = undefined;
            resume.schedule(undefined);
          };
          const doc = root.ownerDocument;
          doc.addEventListener("pointerup", release, { signal, capture: true });
          doc.addEventListener("pointercancel", release, { signal, capture: true });
          doc.defaultView?.addEventListener("blur", release, { signal });
          refreshCharacters();
        },
        { signal: owner.signal, capture: true },
      );
      owner.cleanup(() => press?.abort());
    }
    root.addEventListener("mousedown", motion.flush, { capture: true, signal: owner.signal });
    for (const [index, radio] of radios.entries()) {
      radio.addEventListener("mousemove", (event) => motion.schedule({ index, event }), {
        signal: owner.signal,
      });
      radio.addEventListener(
        "click",
        (event) => {
          motion.flush();
          report(() => click(index, event));
        },
        { signal: owner.signal },
      );
      radio.addEventListener(
        "keydown",
        (event) =>
          report(() => {
            if (event.keyCode === 13) click(index, event);
          }),
        { signal: owner.signal },
      );
    }
    root.addEventListener(
      "focusin",
      () =>
        report(() => {
          if (disabled()) return;
          transaction(() => {
            focused = true;
            if (config.onFocus) context.events.emit(root, "rate.focus", config.onFocus, {});
          });
        }),
      { signal: owner.signal },
    );
    root.addEventListener(
      "focusout",
      () =>
        report(() => {
          if (disabled()) return;
          transaction(() => {
            focused = false;
            if (config.onBlur) context.events.emit(root, "rate.blur", config.onBlur, {});
            fieldChange(root, "blur");
          });
        }),
      { signal: owner.signal },
    );
    root.addEventListener(
      "keydown",
      (event) =>
        report(() => {
          if (disabled()) return;
          transaction(() => {
            const next = config.keyboard
              ? keyValue(value(), event.keyCode, config.count, config.allowHalf, config.rtl)
              : undefined;
            if (next !== undefined) {
              select(next);
              event.preventDefault();
            }
            if (config.onKeyDown)
              context.events.emit(root, "rate.keyDown", config.onKeyDown, domSnapshot(root, event));
          }, true);
        }),
      { signal: owner.signal },
    );
    root.addEventListener(
      "mouseleave",
      (event) => {
        motion.flush();
        report(() => transaction(() => leave(event)));
      },
      {
        signal: owner.signal,
      },
    );
    root.addEventListener(
      "mouseenter",
      (event) =>
        report(() => {
          if (config.onMouseEnter)
            context.events.emit(
              root,
              "rate.mouseEnter",
              config.onMouseEnter,
              domSnapshot(root, event),
            );
        }),
      { signal: owner.signal },
    );
    mountDOMEvents(root, config.events, context, owner.signal);
    owner.cleanup(
      registerFocusControl(root, {
        focus() {
          if (!disabled()) root.focus();
        },
        blur() {
          if (!disabled()) root.blur();
        },
      }),
    );
    function theme() {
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
      if (!zero)
        activateStructuralStyle(
          "rate",
          rules.component,
          prefix,
          hash,
          scope.namespace.prefix,
          context,
        );
    }
    const update = () => {
      theme();
      refresh();
    };
    const unsubscribe = context.models.subscribe(update, [config.binding, config.disabledWhen]);
    owner.cleanup(unsubscribe);
    context.themes.observe(root, update, { signal: owner.signal, tokens: [] });
    update();
    return {
      update,
      snapshot,
      restore: load,
      native: { snapshot, restore: load },
      autoFocus: !preservedMount && config.autoFocus && !disabled() ? root : undefined,
    };
  });
