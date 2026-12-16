import { type JSONValue, parseDividerConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { activateDividerStyle } from "../../internal/browser/shared/divider-style";
import { isRecord } from "../../internal/browser/shared/schema";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import { styleHashClass } from "../../internal/browser/theme/style-mode";

function read(root: HTMLElement) {
  componentPrefix(root);
  if (!(root instanceof HTMLDivElement) || root.getAttribute("role") !== "separator")
    throw Error("divider: invalid separator DOM");
  if (root.dataset.antgoSemanticOwner !== root.id || root.dataset.antgoSemanticState !== "static")
    throw Error("divider: invalid semantic ownership");
  if (!["horizontal", "vertical"].includes(root.dataset.antgoDividerOrientation ?? ""))
    throw Error("divider: invalid orientation");
  const config = parseDividerConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (config.semantics.length !== 1 || config.semantics[0]?.key !== "static")
    throw Error("divider: invalid semantic state");
  const styles = prepareSemanticStyle(root.id, config.semantics, ["root", "rail", "content"], {
    directParts: true,
    ownerWeight: 4,
  });
  return { config, styles };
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
  if (!isRecord(previous) || typeof previous.zeroRuntime !== "boolean")
    throw Error("Divider: invalid preserved style mode");
  root.dataset.antgoDividerZeroPreserved = String(previous.zeroRuntime);
};
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { config, styles } = read(root);
    owner.cleanup(styles.mount(root));
    context.events.devWarning(root, config.warnings);
    const prefix = componentPrefix(root);
    const preservedZero = root.dataset.antgoDividerZeroPreserved;
    if (preservedZero !== undefined && preservedZero !== "true" && preservedZero !== "false")
      throw Error("Divider: invalid projected style mode");
    let zero =
      preservedZero === undefined
        ? (context.themes.graph.require(root.dataset.antgoTheme ?? "").result.effective
            .zeroRuntime ?? false)
        : preservedZero === "true";
    delete root.dataset.antgoDividerZeroPreserved;
    let hash = config.hashClass;
    const update = () => {
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? "");
      const next = styleHashClass(
        scope.namespace.prefix,
        scope.result.effective.hashed ?? true,
        context.themes.development,
      );
      if (next !== hash) {
        if (hash) context.themes.componentClass(root, hash, false);
        if (next) context.themes.componentClass(root, next, true);
        hash = next;
      }
      if (!zero) activateDividerStyle(prefix, hash, scope.namespace.prefix, context);
    };
    update();
    document.addEventListener("antgo:theme-change", update, { signal: owner.signal });
    return {
      update,
      snapshot: () => ({ zeroRuntime: zero }),
      restore: (snapshot) => {
        if (!isRecord(snapshot) || typeof snapshot.zeroRuntime !== "boolean")
          throw Error("Divider: invalid style-mode snapshot");
        zero = snapshot.zeroRuntime;
        update();
      },
    };
  });
