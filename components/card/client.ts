import { parseCardConfig } from "../../internal/browser/generated/protocol";
import type { ComponentContext, Mount } from "../../internal/browser/runtime/lifecycle";
import { componentPrefix, configuration } from "../../internal/browser/shared/configuration";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import {
  resolveVariant,
  validateVariantSource,
  variants,
} from "../../internal/browser/shared/form-variant";
import { projectOwnedStyle, styledLifecycle } from "../../internal/browser/shared/owned-styles";
import { ownSemanticStyle, semanticCSS } from "../../internal/browser/shared/semantic-styles";
import rules from "../../internal/schema/cardstyles/rules.json";

function read(root: HTMLElement, context: ComponentContext) {
  componentPrefix(root);
  const c = parseCardConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  configuration({ prefixCls: c.rootPrefix, iconPrefixCls: c.iconPrefix });
  if (
    !(root instanceof HTMLDivElement) ||
    root.dataset.antgoCardKind !== c.kind ||
    root.dataset.antgoReset !== "false" ||
    root.dataset.antgoSemanticOwner !== root.id ||
    !c.semantics.some((state) => state.key === root.dataset.antgoSemanticState) ||
    !(
      (c.semantics.length === 1 && c.semantics[0]?.key === "static") ||
      (c.kind === "card" &&
        c.semantics.length === 4 &&
        variants.every((key, index) => c.semantics[index]?.key === key))
    ) ||
    (c.kind === "card") !== (c.variantSource !== undefined && c.variant !== undefined) ||
    (c.kind !== "card" && (c.variantSource !== undefined || c.variant !== undefined)) ||
    c.actionCount < 0 ||
    (c.kind !== "card" && c.actionCount !== 0)
  )
    throw Error("card: invalid native root");
  if (c.variantSource && !["", "outlined", "borderless"].includes(c.variantSource.explicit))
    throw Error("card: invalid explicit variant");
  if (c.semantics.length === 4 && root.dataset.antgoSemanticState !== c.variant)
    throw Error("card: inconsistent semantic variant");
  if (c.variantSource) {
    validateVariantSource(root, c.variantSource, context.parentOf);
    if (
      (c.variantSource.explicit || c.variantSource.borderless) &&
      c.variant !== (c.variantSource.explicit || "borderless")
    )
      throw Error("card: inconsistent explicit variant");
  }
  let parts = ["root"];
  if (c.kind === "card") parts = ["root", "header", "body", "extra", "title", "actions", "cover"];
  if (c.kind === "meta") parts = ["root", "section", "avatar", "title", "description"];
  const lists = [...root.children].filter(
    (node) =>
      node.getAttribute("data-antgo-semantic-part") === "actions" &&
      node.getAttribute("data-antgo-semantic-part-owner") === root.id,
  );
  if (
    lists.length > 1 ||
    lists.some((node) => node.tagName !== "UL") ||
    (c.kind !== "card" && lists.length)
  )
    throw Error("card: invalid actions ownership");
  const actions = [...(lists[0]?.children ?? [])];
  if (c.actionCount !== actions.length || (lists.length && !actions.length))
    throw Error("card: action count does not match owned items");
  // Iterate actual owned nodes only; a descriptor count cannot drive allocation.
  for (const [index, node] of actions.entries()) {
    const part = `action-${index}`;
    if (
      node.tagName !== "LI" ||
      node.getAttribute("data-antgo-semantic-part") !== part ||
      node.getAttribute("data-antgo-semantic-part-owner") !== root.id
    )
      throw Error("card: invalid action item ownership");
    parts.push(part);
  }
  validateDOMEvents(c.events);
  return {
    c,
    css: semanticCSS(root.id, c.semantics, parts, { ownedParts: true }),
  };
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  read(root, context);
};
export const mount: Mount = (root, context) =>
  styledLifecycle(root, context, (owner, register) => {
    const { c, css } = read(root, context);
    if (c.kind === "card")
      register({
        component: "card",
        rules: rules.component,
        rootPrefix: c.rootPrefix,
        iconPrefix: c.iconPrefix,
      });
    owner.cleanup(ownSemanticStyle(root, css));
    context.events.devWarning(root, c.warnings);
    mountDOMEvents(root, c.events, context, owner.signal);
    const parts = [...root.querySelectorAll<HTMLElement>("[data-antgo-semantic-part]")].filter(
      (node) => node.dataset.antgoSemanticPartOwner === root.id,
    );
    const update = () => {
      if (!c.variantSource) return;
      const variant = resolveVariant(
        root,
        c.variantSource,
        context.themes.graph.require(root.dataset.antgoTheme ?? "").settings,
        "card",
      );
      const state = c.semantics.find(
        (state) => state.key === (c.semantics.length === 1 ? "static" : variant),
      );
      if (!state) throw Error("card: missing variant semantics");
      const words = (value: string | undefined) =>
        (value ?? "").split(/[\t\n\f\r ]+/).filter(Boolean);
      for (const candidate of c.semantics)
        for (const name of words(candidate.classNames.root))
          context.themes.componentClass(root, name, false);
      for (const name of words(state.classNames.root))
        context.themes.componentClass(root, name, true);
      for (const node of parts) {
        const part = node.dataset.antgoSemanticPart ?? "";
        const suffix: Record<string, string> = {
          header: "head",
          title: "head-title",
          body: "body",
          extra: "extra",
          cover: "cover",
          actions: "actions",
        };
        const structural = suffix[part] ? `${componentPrefix(root)}-${suffix[part]}` : "";
        for (const candidate of c.semantics)
          for (const name of words(candidate.classNames[part]))
            if (name !== structural) node.classList.remove(name);
        for (const name of words(state.classNames[part])) node.classList.add(name);
      }
      context.themes.componentClass(
        root,
        `${componentPrefix(root)}-bordered`,
        variant !== "borderless",
      );
      root.dataset.antgoSemanticState = state.key;
      c.variant = variant;
      root.dataset.antgoProps = JSON.stringify(c);
    };
    update();
    owner.cleanup(context.models.subscribe(update, []));
    return {
      update,
      snapshot: () => null,
      restore: (v) => {
        if (v !== null) throw Error("card: invalid static snapshot");
      },
    };
  });

export const project = projectOwnedStyle;
