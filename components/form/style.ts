import { parseSemanticState } from "../../internal/browser/generated/protocol";
import type { ComponentContext } from "../../internal/browser/runtime/lifecycle";
import { componentPrefix, validPrefix } from "../../internal/browser/shared/configuration";
import { formElements } from "../../internal/browser/shared/form-boundaries";
import { ownSemanticStyle, semanticCSS } from "../../internal/browser/shared/semantic-styles";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/formstyles/rules.json";
import links from "../../internal/schema/sharedlinkstyles/rules.json";

function mountSemantic(node: HTMLElement, isForm: boolean) {
  const raw = node.dataset.antgoFormSemantic;
  if (!raw) return;
  const state = parseSemanticState(JSON.parse(raw));
  if (
    state.key !== "static" ||
    node.id !== node.dataset.antgoSemanticOwner ||
    node.dataset.antgoSemanticState !== state.key
  )
    throw Error("form: invalid semantic owner");
  return ownSemanticStyle(
    node,
    semanticCSS(
      node.id,
      [state],
      isForm ? ["root"] : ["label", "content", "help", "helpItem", "extra"],
      { ownedParts: true, ownerWeight: 5 },
    ),
  );
}

export function formStyleOwners(root: HTMLElement, context: ComponentContext) {
  const owners = new Map<HTMLElement, { hash: string; stop: () => void }>();
  // One observer per theme, even when hundreds of fields share a provider.
  const observers = new Map<string, { node: HTMLElement; stop: () => void }>();
  const update = () => {
    const nodes = formElements(root, '[data-antgo-part="form-item"]');
    if (!(root instanceof HTMLTemplateElement)) nodes.unshift(root);
    const present = new Set(nodes);
    for (const [node, lease] of owners)
      if (!present.has(node)) {
        lease.stop();
        owners.delete(node);
      }
    for (const [id, observer] of observers) {
      if (present.has(observer.node) && observer.node.dataset.antgoTheme === id) continue;
      observer.stop();
      observers.delete(id);
    }
    for (const node of nodes) {
      const prefix = componentPrefix(node),
        scope = context.themes.graph.require(node.dataset.antgoTheme ?? ""),
        rootPrefix = node.dataset.antgoFormRootPrefix,
        iconPrefix = node.dataset.antgoFormIconPrefix,
        previousHash = node.dataset.antgoFormHash;
      if (
        !rootPrefix ||
        !validPrefix(rootPrefix) ||
        !iconPrefix ||
        !validPrefix(iconPrefix) ||
        previousHash === undefined
      )
        throw Error("form: missing structural style owner");
      let lease = owners.get(node);
      if (!lease) {
        const variables = context.themes.registerComponentVariables(
          node,
          "Form",
          `${prefix}-css-var`,
        );
        try {
          const semantic = mountSemantic(node, node === root);
          lease = {
            hash: previousHash,
            stop() {
              semantic?.();
              variables();
            },
          };
        } catch (error) {
          variables();
          throw error;
        }
        owners.set(node, lease);
      }
      if (!observers.has(scope.definition.id)) {
        const stop = context.themes.observe(node, update, { tokens: ["screen*"] });
        observers.set(scope.definition.id, { node, stop });
      }
      const hash = styleHashClass(
        scope.namespace.prefix,
        scope.result.effective.hashed ?? true,
        context.themes.development,
      );
      if (lease.hash !== hash) {
        if (lease.hash) context.themes.componentClass(node, lease.hash, false);
        if (hash) context.themes.componentClass(node, hash, true);
        lease.hash = hash;
        node.dataset.antgoFormHash = hash;
      }
      if (!scope.result.effective.zeroRuntime) {
        activateStructuralStyle(
          "form",
          links.component + rules.component,
          prefix,
          hash,
          scope.namespace.prefix,
          context,
          rootPrefix,
          iconPrefix,
          scope,
        );
      }
    }
  };
  return {
    update,
    destroy() {
      for (const lease of owners.values()) lease.stop();
      owners.clear();
      for (const observer of observers.values()) observer.stop();
      observers.clear();
    },
  };
}
