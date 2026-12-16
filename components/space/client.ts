import { parseSpaceConfig } from "../../internal/browser/generated/protocol";
import type { ComponentContext, Mount } from "../../internal/browser/runtime/lifecycle";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { projectOwnedStyle, styledLifecycle } from "../../internal/browser/shared/owned-styles";
import { ownSemanticStyle, semanticCSS } from "../../internal/browser/shared/semantic-styles";
import rules from "../../internal/schema/spacestyles/rules.json";

function read(root: HTMLElement) {
  componentPrefix(root);
  const config = parseSpaceConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (
    !(root instanceof HTMLDivElement) ||
    root.dataset.antgoSpaceKind !== config.kind ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoSemanticState !== "static"
  )
    throw Error("space: invalid root ownership");
  if ((config.kind !== "addon") !== (root.dataset.antgoReset === "false"))
    throw Error("space: invalid reset contract");
  if (config.semantics.length !== 1 || config.semantics[0]?.key !== "static")
    throw Error("space: invalid semantic state");
  validateDOMEvents(config.events);
  return {
    config,
    css: semanticCSS(root.id, config.semantics, ["root", "item", "separator"], {
      directParts: true,
    }),
  };
}
export const validate = (root: HTMLElement, _context: ComponentContext): void => {
  read(root);
};
export const mount: Mount = (root, context) =>
  styledLifecycle(root, context, (owner, register) => {
    const { config, css } = read(root);
    register({ component: "space", rules: rules.component });
    owner.cleanup(ownSemanticStyle(root, css));
    context.events.devWarning(root, config.warnings);
    mountDOMEvents(root, config.events, context, owner.signal);
    return { update: () => {}, snapshot: () => null, restore: () => {} };
  });

export const project = projectOwnedStyle;
