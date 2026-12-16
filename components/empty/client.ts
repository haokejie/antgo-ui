import { parseEmptyConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { ownSemanticStyle, semanticCSS } from "../../internal/browser/shared/semantic-styles";
import {
  mountStructuralStyleMode,
  projectStructuralStyleMode,
} from "../../internal/browser/shared/structural-style-mode";
import rules from "../../internal/schema/basiccomponentstyles/empty.json";

function read(root: HTMLElement) {
  componentPrefix(root);
  if (
    !(root instanceof HTMLDivElement) ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoSemanticState !== "static"
  )
    throw Error("empty: invalid native root ownership");
  const config = parseEmptyConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (config.semantics.length !== 1 || config.semantics[0]?.key !== "static")
    throw Error("empty: invalid semantic state");
  validateDOMEvents(config.events);
  return {
    config,
    css: semanticCSS(root.id, config.semantics, ["root", "image", "description", "footer"], {
      directParts: true,
    }),
  };
}
export const validate = (root: HTMLElement, _context: ComponentContext): void => {
  read(root);
};
export const project = projectStructuralStyleMode;
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { config, css } = read(root);
    owner.cleanup(ownSemanticStyle(root, css));
    context.events.devWarning(root, config.warnings);
    mountDOMEvents(root, config.events, context, owner.signal);
    return {
      ...mountStructuralStyleMode(root, context, "empty", rules.component, owner.signal),
    };
  });
