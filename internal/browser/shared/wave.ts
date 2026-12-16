import type { Expression, WaveConfig, WaveLayer } from "../generated/protocol";
import type { ComponentContext } from "../runtime/lifecycle";
import { cssValue } from "../theme/css";
import { readComputed } from "./computed";
import { domSnapshot } from "./dom-events";
import { evaluateExpression } from "./expression";
import { ownSemanticStyle } from "./semantic-styles";

const defaults: WaveConfig = { disabled: false, triggerType: "click" };
let serial = 0;
type Info = {
  className: string;
  component: string;
  themeScope: string;
  token: Record<string, unknown>;
  node: Record<string, unknown>;
  event: Record<string, unknown>;
  colorSource: keyof CSSStyleDeclaration | null | undefined;
};
// Default waves need no mouse properties. Read native getters only if an
// effect uses the event or a listener actually requests the notification.
function waveEvent(root: HTMLElement, event: Event): Info["event"] {
  const snapshot = domSnapshot(root, event) as {
    properties: Record<string, unknown>;
    targetID: string;
    type: string;
  };
  const eventValues: Record<string, unknown> = {
    type: snapshot.type,
    targetID: snapshot.targetID,
    currentTargetID: null,
  };
  for (const [name, value] of Object.entries(snapshot.properties))
    eventValues[name] = readComputed(value);
  return eventValues;
}

class WaveNotification extends CustomEvent<Info> {
  readonly #source: Info;
  #snapshot?: Info;
  constructor(source: Info) {
    super("antgo:wave");
    this.#source = source;
  }

  override get detail(): Info {
    this.#snapshot ??= structuredClone(this.#source);
    return this.#snapshot;
  }
}

function declarations(style: Record<string, string>): string {
  return Object.keys(style)
    .sort()
    .filter((name) => style[name] !== "")
    .map((name) => `${name}:${cssValue(style[name] as string)};`)
    .join("");
}
// Pinned Wave/util getTargetWaveColor order, including its transparent/white guard.
function validColor(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value !== "" &&
    ![
      "#fff",
      "#ffffff",
      "rgb(255, 255, 255)",
      "rgba(255, 255, 255, 1)",
      "transparent",
      "canvastext",
    ].includes(value) &&
    !/rgba\((?:\d*, ){3}0\)/i.test(value) &&
    !/^#(?:[0-9a-f]{3}0|[0-9a-f]{6}00)$/i.test(value)
  );
}
function color(style: CSSStyleDeclaration, source: Info["colorSource"]): string | undefined {
  if (source && validColor(style[source])) return style[source] as string;
  return [style.borderTopColor, style.borderColor, style.backgroundColor].find(validColor);
}
function geometry(target: HTMLElement): Record<string, string> {
  const style = getComputedStyle(target);
  const border = [style.borderLeftWidth, style.borderTopWidth].map(Number.parseFloat);
  const radii = [
    style.borderTopLeftRadius,
    style.borderTopRightRadius,
    style.borderBottomRightRadius,
    style.borderBottomLeftRadius,
  ].map(Number.parseFloat);
  if ([...border, ...radii].some((value) => !Number.isFinite(value)))
    throw Error("wave: invalid computed geometry");
  return {
    inset: "auto",
    left: `${style.position === "static" ? target.offsetLeft : -(border[0] as number)}px`,
    top: `${style.position === "static" ? target.offsetTop : -(border[1] as number)}px`,
    width: `${target.offsetWidth}px`,
    height: `${target.offsetHeight}px`,
    "border-radius": radii.map((value) => `${value}px`).join(" "),
  };
}
function milliseconds(value: unknown): number {
  let result: number;
  if (typeof value === "number") result = value;
  else if (typeof value === "string" && /^(?:\d+(?:\.\d+)?|\.\d+)(?:ms|s)$/.test(value))
    result = Number.parseFloat(value) * (value.endsWith("ms") ? 1 : 1000);
  else throw Error("wave: timing requires milliseconds or CSS time");
  if (!Number.isFinite(result) || result < 0) throw Error("wave: invalid timing");
  return result;
}
function evaluate(node: Expression, info: Info): unknown {
  return evaluateExpression(node, { value: info });
}
function styles(
  literal: Record<string, string>,
  dynamic: Record<string, Expression>,
  info: Info,
): Record<string, string> {
  const result = { ...literal };
  for (const [name, node] of Object.entries(dynamic)) {
    const value = evaluate(node, info);
    if (typeof value !== "string") throw Error(`wave: CSS expression ${name} must return a string`);
    result[name] = value;
  }
  for (const value of Object.values(result)) cssValue(value);
  return result;
}
function plan(layer: WaveLayer, info: Info) {
  if (layer.when) {
    const value = evaluate(layer.when, info);
    if (typeof value !== "boolean") throw Error("wave: condition must be boolean");
    if (!value) return undefined;
  }
  const duration = milliseconds(evaluate(layer.duration, info)),
    delay = milliseconds(evaluate(layer.delay, info));
  const easing = evaluate(layer.easing, info);
  if (typeof easing !== "string" || !CSS.supports("animation-timing-function", easing))
    throw Error("wave: invalid easing");
  const frame = (value: Record<string, string>): Keyframe =>
    Object.fromEntries(
      Object.entries(value).map(([name, value]) => {
        let property = name;
        if (name === "offset") property = "cssOffset";
        else if (!name.startsWith("--"))
          property = name.replace(/-([a-z])/g, (_all, letter: string) => letter.toUpperCase());
        return [property, value];
      }),
    );
  const frames = layer.keyframes.map((item) => ({
    ...frame(styles(item.style, item.styles, info)),
    offset: item.offset,
  }));
  return {
    layer,
    style: styles(layer.style, layer.styles, info),
    frames: frames.length ? frames : [{}, {}],
    timing: {
      duration,
      delay,
      easing,
      iterations: layer.loop ? Infinity : layer.iterations,
      fill: "forwards" as const,
    },
  };
}
// Capturing eligibility and frame-time configuration intentionally have different
// guards. A newly disabled control does not cancel an already captured event.
export function mountWave(
  root: HTMLElement,
  component: string,
  context: ComponentContext,
  signal: AbortSignal,
  disabled: () => boolean,
  scopeRoot = root,
  colorSource: () => Info["colorSource"] = () => undefined,
): () => void {
  let pending = 0,
    trigger = "",
    disposed = false;
  const active = new Set<() => void>();
  const record = () => context.themes.graph.require(scopeRoot.dataset.antgoTheme ?? "");
  const configured = () => record().settings.wave ?? defaults;
  const draw = (target: HTMLElement, info: Info, custom: WaveLayer[] | undefined) => {
    if (
      custom === undefined &&
      component === "Checkbox" &&
      !target.querySelector<HTMLInputElement>("input")?.checked
    )
      return;
    // Resolve every expression before adding any node. A bad plan never falls back.
    const layers = custom?.map((layer) => plan(layer, info)).filter((value) => value !== undefined);
    const created: (() => void)[] = [];
    try {
      for (const item of layers ?? [undefined]) {
        const key = String(++serial),
          node = document.createElement("span");
        node.dataset.antgoWave = key;
        node.dataset.antgoPart = "wave-pending";
        node.setAttribute("aria-hidden", "true");
        node.className = info.className + (item?.layer.class ? ` ${item.layer.class}` : "");
        // Inherit the target's theme variables without adding a new theme owner.
        let release: (() => void) | undefined,
          observer: ResizeObserver | undefined,
          timer: ReturnType<typeof setTimeout> | undefined;
        let measurement = 0,
          animation: Animation | undefined,
          closed = false;
        const ended = (event: AnimationEvent) => {
          if (event.target === node && event.animationName === "antgo-wave-opacity") clear();
        };
        const clear = () => {
          if (closed) return;
          closed = true;
          cancelAnimationFrame(measurement);
          node.removeEventListener("animationend", ended);
          node.removeEventListener("animationcancel", ended);
          observer?.disconnect();
          clearTimeout(timer);
          animation?.cancel();
          node.remove();
          release?.();
          active.delete(clear);
        };
        active.add(clear);
        created.push(clear);
        const sync = () => {
          const computed = geometry(target),
            waveColor = color(getComputedStyle(target), info.colorSource);
          if (waveColor) computed.color = waveColor;
          if (item) Object.assign(computed, item.style);
          release?.();
          release = ownSemanticStyle(
            scopeRoot,
            `[data-antgo-wave="${key}"]{${declarations(computed)}}`,
            "wave",
            key,
          );
        };
        const measured = () => {
          try {
            sync();
          } catch (error) {
            clear();
            context.report(error);
          }
        };
        sync();
        target.append(node);
        observer = new ResizeObserver(measured);
        observer.observe(target);
        if (item) {
          node.dataset.antgoPart = component === "Switch" ? "switch-wave" : "wave";
          node.dataset.antgoWaveCustom = "true";
          node.textContent = item.layer.text;
          animation = node.animate(item.frames, item.timing);
          animation.finished.then(clear, (error) => {
            if (!(error instanceof DOMException && error.name === "AbortError")) {
              clear();
              context.report(error);
            }
          });
        } else {
          measurement = requestAnimationFrame(() => {
            measurement = 0;
            measured();
            if (closed) return;
            node.dataset.antgoPart = component === "Switch" ? "switch-wave" : "wave";
            node.dataset.antgoWaveDefault = "true";
            if (
              (component === "Checkbox" || component === "Radio") &&
              target.matches(".ant-wave-target")
            )
              node.dataset.antgoWaveQuick = "true";
          });
          node.addEventListener("animationend", ended);
          node.addEventListener("animationcancel", ended);
          timer = setTimeout(clear, 5000);
        }
      }
    } catch (error) {
      for (const clear of created) clear();
      throw error;
    }
  };
  const captured = (event: Event) => {
    const source = event.target;
    if (
      disposed ||
      disabled() ||
      root.getAttribute("disabled") ||
      ("disabled" in root && root.disabled === true) ||
      !(source instanceof Element) ||
      source.getClientRects().length === 0 ||
      getComputedStyle(source).visibility === "hidden" ||
      root.getAttribute("aria-disabled") === "true" ||
      (root.className.includes("disabled") && !root.className.includes("disabled:")) ||
      root.className.includes("-leave")
    )
      return;
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => {
      pending = 0;
      if (disposed || signal.aborted || !root.isConnected) return;
      try {
        const current = record(),
          config = current.settings.wave ?? defaults;
        if (config.disabled) return;
        const target = root.querySelector<HTMLElement>(".ant-wave-target") ?? root;
        let eventValues: Info["event"] | undefined;
        const token: Record<string, unknown> = { ...current.result.token };
        for (const [name, override] of Object.entries(current.result.effective.components ?? {}))
          token[name] = { ...override.token };
        const rect = target.getBoundingClientRect();
        const info: Info = {
          className: `${current.settings.prefixCls}-wave`,
          component,
          themeScope: current.definition.id,
          token,
          node: {
            id: target.id,
            tagName: target.tagName,
            width: target.offsetWidth,
            height: target.offsetHeight,
            left: target.offsetLeft,
            top: target.offsetTop,
            rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
            checked:
              target.querySelector<HTMLInputElement>("input")?.checked ??
              root.getAttribute("aria-checked") === "true",
          },
          get event() {
            eventValues ??= waveEvent(root, event);
            return eventValues;
          },
          colorSource: colorSource(),
        };
        // Notification snapshots cannot mutate the authoritative plan input.
        root.dispatchEvent(new WaveNotification(info));
        draw(target, info, config.showEffect?.layers);
      } catch (error) {
        context.report(error);
      }
    });
  };
  const bind = () => {
    const next = configured().triggerType;
    if (next === trigger) return;
    if (trigger) root.removeEventListener(trigger, captured, true);
    trigger = next;
    root.addEventListener(trigger, captured, true);
  };
  bind();
  document.addEventListener("antgo:theme-change", bind);
  return () => {
    if (disposed) return;
    disposed = true;
    root.removeEventListener(trigger, captured, true);
    document.removeEventListener("antgo:theme-change", bind);
    cancelAnimationFrame(pending);
    for (const clear of [...active]) clear();
  };
}
