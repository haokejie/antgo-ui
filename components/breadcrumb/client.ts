import { type JSONValue, parseBreadcrumbConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
  readDeclaration,
} from "../../internal/browser/runtime/lifecycle";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import {
  mountDOMEvents,
  mountElementDOMEvents,
  validateDOMEvents,
} from "../../internal/browser/shared/dom-events";
import { isRecord } from "../../internal/browser/shared/schema";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/breadcrumbstyles/rules.json";
import sharedLinks from "../../internal/schema/sharedlinkstyles/rules.json";

function read(root: HTMLElement) {
  const prefix = componentPrefix(root),
    config = parseBreadcrumbConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (
    !(root instanceof HTMLElement) ||
    root.tagName !== "NAV" ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoSemanticState !== "static"
  )
    throw Error("breadcrumb: invalid native root");
  if (config.semantics.length !== 1 || config.semantics[0]?.key !== "static")
    throw Error("breadcrumb: invalid semantic state");
  validateDOMEvents(config.events);
  const targets = new Map<string, HTMLElement>();
  for (const target of config.targets) {
    validateDOMEvents(target.events);
    const matches = root.querySelectorAll<HTMLElement>(`[id="${CSS.escape(target.id)}"]`);
    const node = matches[0];
    if (
      targets.has(target.id) ||
      matches.length !== 1 ||
      !(node instanceof HTMLElement) ||
      !["A", "SPAN"].includes(node.tagName)
    )
      throw Error("breadcrumb: invalid link target");
    targets.set(target.id, node);
  }
  const styles = prepareSemanticStyle(root.id, config.semantics, ["root", "item", "separator"], {
    ownedParts: true,
    ownerWeight: 8,
  });
  return { config, prefix, targets, styles };
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  readDeclaration(root, context, read);
};
export function project(
  root: HTMLElement,
  previous: JSONValue | undefined,
  _context: ComponentContext,
  preserve: boolean,
): void {
  if (!preserve) return;
  if (!isRecord(previous) || typeof previous.zeroRuntime !== "boolean")
    throw Error("breadcrumb: invalid projection");
  root.dataset.antgoBreadcrumbZeroPreserved = String(previous.zeroRuntime);
}
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { config, prefix, targets, styles } = readDeclaration(root, context, read);
    owner.cleanup(styles.mount(root));
    context.events.devWarning(root, config.warnings);
    mountDOMEvents(root, config.events, context, owner.signal);
    for (const target of config.targets) {
      const node = targets.get(target.id);
      if (!node) throw Error("breadcrumb: missing admitted link");
      mountElementDOMEvents(node, root, target.events, context, owner.signal);
    }
    const preserved = root.dataset.antgoBreadcrumbZeroPreserved;
    if (preserved !== undefined && preserved !== "true" && preserved !== "false")
      throw Error("breadcrumb: invalid projected style mode");
    let zero = preserved === undefined ? config.zeroRuntime : preserved === "true",
      hash = config.hashClass;
    delete root.dataset.antgoBreadcrumbZeroPreserved;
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
      if (!zero)
        activateStructuralStyle(
          "breadcrumb",
          sharedLinks.component + rules.component,
          prefix,
          hash,
          scope.namespace.prefix,
          context,
          config.rootPrefix,
          config.iconPrefix,
        );
    };
    update();
    context.themes.observe(root, update, { signal: owner.signal, tokens: [] });
    return {
      update,
      snapshot: () => ({ zeroRuntime: zero }),
      restore: (value) => {
        if (!isRecord(value) || typeof value.zeroRuntime !== "boolean")
          throw Error("breadcrumb: invalid snapshot");
        zero = value.zeroRuntime;
        update();
      },
    };
  });
