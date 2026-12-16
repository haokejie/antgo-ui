import { type JSONValue, parseQRCodeConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { imageURL } from "../../internal/browser/shared/image-url";
import { isRecord } from "../../internal/browser/shared/schema";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/qrcodestyles/rules.json";
import { draw } from "./canvas";
import { plan } from "./logic";

function read(root: HTMLElement) {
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
  validateDOMEvents(config.events);
  if (config.icon) imageURL(config.icon, true);
  const data = plan(config.input);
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
  return {
    config,
    prefix,
    data,
    code,
    image,
    styles: prepareSemanticStyle(root.id, config.semantics, ["root", "cover", "code", "image"], {
      ownedParts: true,
      ownerWeight: 4,
    }),
  };
}
export const validate = (root: HTMLElement, _context: ComponentContext): void => {
  read(root);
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
    const { config, prefix, data, code, image, styles } = read(root);
    owner.cleanup(styles.mount(root));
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
      if (code instanceof HTMLCanvasElement)
        draw(code, config.input, data, config.bgColor, color, image);
      else {
        const paths = code.querySelectorAll(":scope > path");
        if (paths.length !== 2) throw Error("qrcode: invalid SVG paths");
        paths[0]?.setAttribute("fill", config.bgColor);
        paths[1]?.setAttribute("fill", color);
      }
    };
    if (image) image.addEventListener("load", paint, { signal: owner.signal });
    document.addEventListener("antgo:theme-change", paint, { signal: owner.signal });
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
    paint();
    return {
      update: paint,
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
        paint();
      },
    };
  });
