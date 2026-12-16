import { parseResultConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { componentPrefix, configuration } from "../../internal/browser/shared/configuration";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { ownSemanticStyle, semanticCSS } from "../../internal/browser/shared/semantic-styles";
import { ownSharedStyle } from "../../internal/browser/shared/shared-styles";
import { structuralRules } from "../../internal/browser/shared/structural-rules";
import {
  mountStructuralStyleMode,
  projectStructuralStyleMode,
} from "../../internal/browser/shared/structural-style-mode";
import rules from "../../internal/schema/resultstyles/rules.json";

const parts = ["root", "icon", "title", "subTitle", "extra", "body"];
function read(root: HTMLElement) {
  componentPrefix(root);
  const config = parseResultConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  configuration({ iconPrefixCls: config.iconPrefix });
  if (
    !(root instanceof HTMLDivElement) ||
    root.dataset.antgoReset !== "false" ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoSemanticState !== "static" ||
    config.semantics.length !== 1 ||
    config.semantics[0]?.key !== "static"
  )
    throw Error("result: invalid native root");
  validateDOMEvents(config.events);
  return {
    config,
    css: semanticCSS(root.id, config.semantics, parts, { ownedParts: true }),
  };
}
export const validate = (root: HTMLElement, _context: ComponentContext): void => {
  read(root);
};
export const project = projectStructuralStyleMode;
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { config, css } = read(root);
    let lease: { id: string; dispose(): void } | undefined;
    owner.cleanup(() => lease?.dispose());
    const mode = mountStructuralStyleMode(
      root,
      context,
      "result",
      rules.component,
      owner.signal,
      false,
      (prefix, hash, variables, zero) => {
        if (zero) {
          lease?.dispose();
          lease = undefined;
          return;
        }
        const style = structuralRules(
          "result",
          rules.component,
          prefix,
          hash,
          variables,
          "",
          config.iconPrefix,
        );
        if (lease?.id === style.id) return;
        const previous = lease;
        lease = { id: style.id, dispose: ownSharedStyle(root, style.id, style.css) };
        previous?.dispose();
      },
    );
    owner.cleanup(ownSemanticStyle(root, css));
    context.events.devWarning(root, config.warnings);
    mountDOMEvents(root, config.events, context, owner.signal);
    return mode;
  });
