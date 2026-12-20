import { parsePopoverPanelConfig } from "../../internal/browser/generated/protocol";
import type { ComponentContext, Mount } from "../../internal/browser/runtime/lifecycle";
import { lifecycle } from "../../internal/browser/runtime/lifecycle";
import { componentPrefix, validPrefix } from "../../internal/browser/shared/configuration";
import { ownSemanticStyle, semanticCSS } from "../../internal/browser/shared/semantic-styles";
import { sha256 } from "../../internal/browser/shared/sha256";
import { ownSharedStyle, prefixCSS } from "../../internal/browser/shared/shared-styles";
import rules from "../../internal/schema/popoverstyles/rules.json";
import popupRules from "../../internal/schema/popupstyles/rules.json";
import {
  mount as popupMount,
  project as popupProject,
  validate as popupValidate,
} from "../tooltip/client";

const panel = (root: HTMLElement) => root.dataset.antgoPopoverPanel === "true";
function readPanel(root: HTMLElement) {
  const c = parsePopoverPanelConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    prefix = componentPrefix(root);
  if (
    !(root instanceof HTMLDivElement) ||
    !validPrefix(c.antPrefix) ||
    c.semantics.length !== 1 ||
    c.semantics[0]?.key !== "static" ||
    root.dataset.antgoSemanticOwner !== root.id
  )
    throw Error("popover: invalid static panel");
  return {
    c,
    prefix,
    css: semanticCSS(root.id, c.semantics, ["root", "container", "title", "content"], {
      ownedParts: true,
    }),
  };
}
export const validate = (root: HTMLElement, context: ComponentContext) => {
  if (panel(root)) readPanel(root);
  else popupValidate(root, context);
};
export const project: typeof popupProject = (root, previous, context, preserve) => {
  if (!panel(root)) popupProject(root, previous, context, preserve);
};
export const mount: Mount = (root, context) => {
  if (!panel(root)) return popupMount(root, context);
  return lifecycle((owner) => {
    const { c, prefix, css } = readPanel(root),
      ant = c.antPrefix.replaceAll(".", "");
    owner.cleanup(context.themes.registerComponentVariables(root, "Popover", prefix));
    owner.cleanup(
      ownSharedStyle(
        root,
        `antgo-popover-style-${sha256(new TextEncoder().encode(`${prefix}\0${ant}`))}`,
        prefixCSS(
          rules.parts + popupRules.parts.replaceAll("__DOMAIN__", "popover"),
          prefix,
          "",
          ant,
        ),
      ),
    );
    owner.cleanup(ownSemanticStyle(root, css));
    return { update: () => {}, snapshot: () => null, restore: () => {} };
  });
};
