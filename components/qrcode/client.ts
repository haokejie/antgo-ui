import {
  type JSONValue,
  parseQRCodeConfig,
  type QRCodeConfig,
  type QRCodePlan,
  type QRCodePlanInput,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { readNumberBinding } from "../../internal/browser/shared/binding";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { imageURL } from "../../internal/browser/shared/image-url";
import { isRecord } from "../../internal/browser/shared/schema";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/qrcodestyles/rules.json";
import { draw } from "./canvas";
import { plan, segments } from "./logic";

function inputFor(config: QRCodeConfig, context: ComponentContext): QRCodePlanInput {
  const input = { ...config.input };
  if (config.binding) input.value = context.models.read(config.binding, "string") as string;
  if (config.levelBinding) {
    const level = context.models.read(config.levelBinding, "string");
    if (level !== "L" && level !== "M" && level !== "Q" && level !== "H")
      throw Error("qrcode: invalid bound error level");
    input.level = level;
  }
  if (config.sizeBinding) {
    input.size = readNumberBinding(context.models, config.sizeBinding);
    if (input.size <= 0) throw Error("qrcode: bound size must be positive");
    if (config.iconRatio !== undefined) {
      if (!(config.iconRatio > 0 && config.iconRatio <= 1))
        throw Error("qrcode: invalid icon ratio");
      input.iconWidth = input.iconHeight = input.size * config.iconRatio;
    }
  }
  return input;
}

function styleFor(root: HTMLElement, config: QRCodeConfig, size: number) {
  const states = config.semantics;
  let current = states;
  if (config.sizeBinding && size !== config.input.size) {
    current = structuredClone(states);
    const parts = current[0]?.styles;
    const rootStyle = parts?.find((style) => style.part === "root")?.properties;
    const codeStyle = parts?.find((style) => style.part === "code")?.properties;
    if (!rootStyle || !codeStyle) throw Error("qrcode: missing size styles");
    // An explicit width or height in Style also applies to the code element.
    for (const name of ["width", "height"])
      if (!Object.hasOwn(codeStyle, name)) rootStyle[name] = `${size}px`;
  }
  return prepareSemanticStyle(root.id, current, ["root", "cover", "code", "image"], {
    ownedParts: true,
    ownerWeight: 4,
  });
}

function svgGeometry(svg: SVGSVGElement, input: QRCodePlanInput, data: QRCodePlan) {
  const n = data.numCells;
  svg.setAttribute("width", String(input.size));
  svg.setAttribute("height", String(input.size));
  svg.setAttribute("viewBox", `0 0 ${n} ${n}`);
  const paths = svg.querySelectorAll(":scope > path");
  paths[0]?.setAttribute("d", `M0,0 h${n}v${n}H0z`);
  paths[1]?.setAttribute("d", data.svgPath);
  if (data.image) {
    const image = svg.querySelector(":scope > image");
    if (!image) throw Error("qrcode: missing SVG icon");
    const { x, y, w, h } = data.image;
    image.setAttribute("x", String(x + data.margin));
    image.setAttribute("y", String(y + data.margin));
    image.setAttribute("width", String(w));
    image.setAttribute("height", String(h));
  }
}

function sameValue(a: QRCodePlanInput, b: QRCodePlanInput) {
  return a.value === b.value && a.size === b.size && a.level === b.level;
}

// Validation and mount can see different model snapshots during a Region update.
// Keep a plan only for the matching element and input, until its mount consumes it.
const prepared = new WeakMap<HTMLElement, { key: string; data: QRCodePlan }>();

function read(root: HTMLElement, context: ComponentContext) {
  const prefix = componentPrefix(root),
    config = parseQRCodeConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (
    !(root instanceof HTMLDivElement) ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoSemanticState !== "static" ||
    root.dataset.antgoReset !== "false" ||
    !["canvas", "svg"].includes(config.type) ||
    !["active", "loading", "expired", "scanned"].includes(config.status) ||
    config.semantics.length !== 1 ||
    config.semantics[0]?.key !== "static" ||
    Object.keys(config.semantics[0].classNames).some((name) => name !== "root" && name !== "cover")
  )
    throw Error("qrcode: invalid root");
  if (config.input.icon !== Boolean(config.icon)) throw Error("qrcode: inconsistent icon geometry");
  if (config.renderMode === "server" && config.type !== "svg")
    throw Error("qrcode: server rendering requires SVG");
  validateDOMEvents(config.events);
  if (config.icon) imageURL(config.icon, true);
  const input = inputFor(config, context);
  const code = root.querySelector<SVGSVGElement | HTMLCanvasElement>(
    ":scope > [data-antgo-qrcode-code]",
  );
  if (
    !code ||
    code.dataset.antgoSemanticPartOwner !== root.id ||
    code.dataset.antgoQrcodeCode !== config.type ||
    (config.type === "canvas"
      ? !(code instanceof HTMLCanvasElement)
      : !(code instanceof SVGSVGElement))
  )
    throw Error("qrcode: missing native code element");
  const image = root.querySelector<HTMLImageElement>(":scope > img[data-antgo-qrcode-image]");
  if (config.type === "canvas" && Boolean(image) !== Boolean(config.icon))
    throw Error("qrcode: invalid icon element");
  if (
    image &&
    (image.dataset.antgoQrcodeImage !== root.id ||
      image.getAttribute("src") !== config.icon ||
      image.crossOrigin !== "anonymous")
  )
    throw Error("qrcode: invalid image source");
  // Pages predating renderMode always included a complete SVG.
  const serverSVG = code instanceof SVGSVGElement && config.renderMode !== "browser";
  if (serverSVG) {
    segments(config.input);
    if (!code.hasAttribute("viewBox") || code.querySelectorAll(":scope > path[d]").length !== 2)
      throw Error("qrcode: missing server SVG geometry");
  }
  return {
    config,
    prefix,
    code,
    image,
    input,
    needsPlan: !serverSVG || !sameValue(input, config.input),
    styles: styleFor(root, config, input.size),
  };
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  const { input, needsPlan } = read(root, context);
  if (!needsPlan) return;
  prepared.set(root, { key: JSON.stringify(input), data: plan(input) });
};
export const project = (
  root: HTMLElement,
  previous: JSONValue | undefined,
  _context: ComponentContext,
  preserve: boolean,
): void => {
  if (!preserve) return;
  if (
    !isRecord(previous) ||
    Object.keys(previous).join() !== "zeroRuntime" ||
    typeof previous.zeroRuntime !== "boolean"
  )
    throw Error("qrcode: invalid preserved style mode");
  root.dataset.antgoQrcodeZeroPreserved = String(previous.zeroRuntime);
};
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const current = read(root, context);
    const { config, prefix, code, image } = current;
    const cached = prepared.get(root);
    prepared.delete(root);
    let data: QRCodePlan | undefined;
    if (current.needsPlan) {
      data = cached?.key === JSON.stringify(current.input) ? cached.data : plan(current.input);
    }
    const styles = current.styles.own(root);
    owner.cleanup(styles.dispose);
    mountDOMEvents(root, config.events, context, owner.signal);
    context.events.devWarning(root, config.warnings);
    const preserved = root.dataset.antgoQrcodeZeroPreserved;
    if (preserved !== undefined && preserved !== "true" && preserved !== "false")
      throw Error("qrcode: invalid style mode");
    let zero =
        preserved === undefined
          ? (context.themes.graph.require(root.dataset.antgoTheme ?? "").result.effective
              .zeroRuntime ?? false)
          : preserved === "true",
      hash = config.hashClass;
    delete root.dataset.antgoQrcodeZeroPreserved;
    const paint = () => {
      if (owner.signal.aborted) return;
      const { input } = current;
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? "");
      const next = styleHashClass(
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
          "qrcode",
          rules.component,
          prefix,
          hash,
          scope.namespace.prefix,
          context,
        );
      const color = config.color ?? scope.result.token.colorText;
      if (typeof color !== "string") throw Error("qrcode: missing theme foreground");
      if (code instanceof HTMLCanvasElement) {
        if (!data) throw Error("qrcode: missing canvas plan");
        draw(code, input, data, config.bgColor, color, image);
      } else {
        const paths = code.querySelectorAll(":scope > path");
        if (paths.length !== 2) throw Error("qrcode: invalid SVG paths");
        paths[0]?.setAttribute("fill", config.bgColor);
        paths[1]?.setAttribute("fill", color);
      }
    };
    const sources = [config.binding, config.sizeBinding, config.levelBinding];
    const live = sources.some(Boolean);
    const update = (force: boolean) => {
      if (live) {
        const next = inputFor(config, context);
        const prior = current.input;
        if (!sameValue(next, prior)) {
          const nextPlan = plan(next);
          if (next.size !== prior.size) styles.write(styleFor(root, config, next.size));
          current.input = next;
          data = nextPlan;
        } else if (!force) return;
        if (config.binding) root.hidden = current.input.value === "";
      }
      if (code instanceof SVGSVGElement && data) svgGeometry(code, current.input, data);
      paint();
    };
    if (live) owner.cleanup(context.models.subscribe(() => update(false), sources));
    if (image) image.addEventListener("load", paint, { signal: owner.signal });
    context.themes.observe(root, paint, {
      signal: owner.signal,
      tokens: config.color === undefined ? ["colorText"] : [],
    });
    const bound = new WeakSet<Element>();
    const bind = () => {
      for (const target of root.querySelectorAll<HTMLElement>("[data-antgo-qrcode-refresh]")) {
        if (target.dataset.antgoQrcodeRefresh !== root.id || bound.has(target)) continue;
        bound.add(target);
        target.addEventListener(
          "click",
          (event) => {
            if (
              !config.onRefresh ||
              owner.signal.aborted ||
              event.defaultPrevented ||
              (target instanceof HTMLButtonElement && target.disabled)
            )
              return;
            context.events.emit(root, "qrcode.refresh", config.onRefresh, {});
          },
          { signal: owner.signal },
        );
      }
    };
    update(true);
    return {
      update: () => update(true),
      afterMount: bind,
      snapshot: () => ({ zeroRuntime: zero }),
      restore(raw: JSONValue) {
        if (
          !isRecord(raw) ||
          Object.keys(raw).join() !== "zeroRuntime" ||
          typeof raw.zeroRuntime !== "boolean"
        )
          throw Error("qrcode: invalid snapshot");
        zero = raw.zeroRuntime;
        update(true);
      },
    };
  });
