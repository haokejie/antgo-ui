import { parseSkeletonConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { ownSemanticStyle, semanticCSS } from "../../internal/browser/shared/semantic-styles";
import {
  mountStructuralStyleMode,
  projectStructuralStyleMode,
} from "../../internal/browser/shared/structural-style-mode";
import rules from "../../internal/schema/basiccomponentstyles/skeleton.json";

function read(root: HTMLElement) {
  componentPrefix(root);
  const config = parseSkeletonConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (
    !(root instanceof HTMLDivElement) ||
    root.dataset.antgoSkeletonKind !== config.kind ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoSemanticState !== "static" ||
    root.dataset.antgoReset !== "false" ||
    root.dataset.antgoSkeletonActive !== String(config.active) ||
    config.rows < 0 ||
    (config.kind !== "main" && config.rows !== 0) ||
    config.semantics.length !== 1 ||
    config.semantics[0]?.key !== "static"
  )
    throw Error("skeleton: invalid root or semantic ownership");
  const owned = [...root.querySelectorAll<HTMLElement>("[data-antgo-semantic-part-owner]")].filter(
    (part) => part.dataset.antgoSemanticPartOwner === root.id,
  );
  const rowParts = owned.filter((part) => part.dataset.antgoSemanticPart?.startsWith("row-"));
  if (rowParts.length !== config.rows) throw Error("skeleton: paragraph row count mismatch");
  for (const [index, row] of rowParts.entries()) {
    if (
      config.kind !== "main" ||
      row.tagName !== "LI" ||
      row.dataset.antgoSemanticPart !== `row-${index}` ||
      row.parentElement?.dataset.antgoSemanticPart !== "paragraph" ||
      row.parentElement?.dataset.antgoSemanticPartOwner !== root.id
    )
      throw Error("skeleton: invalid paragraph row ownership or order");
  }
  const parts =
    config.kind === "main"
      ? [
          "root",
          "header",
          "section",
          "avatar",
          "title",
          "paragraph",
          ...rowParts.map((_, index) => `row-${index}`),
        ]
      : ["root", "content"];
  for (const part of owned) {
    if (!parts.includes(part.dataset.antgoSemanticPart ?? ""))
      throw Error("skeleton: invalid owned part");
  }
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
    owner.cleanup(ownSemanticStyle(root, css));
    context.events.devWarning(root, config.warnings);
    return mountStructuralStyleMode(root, context, "skeleton", rules.component, owner.signal, true);
  });
