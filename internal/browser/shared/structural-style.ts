import mediaTokens from "../../schema/screenstyles/rules.json";
import type { ComponentContext } from "../runtime/lifecycle";
import { ownSharedStyle } from "./shared-styles";
import { structuralRules } from "./structural-rules";

type MediaScope = { definition: { id: string }; result: { token: Record<string, unknown> } };
const activated = new Map<string, string>();

// A component's structural rules are shared, but media conditions cannot read
// CSS variables. Resolve them against the owning theme and isolate the selectors.
function splitMedia(component: string, rules: string, scope: MediaScope) {
  const names: Record<string, string> = mediaTokens[component as keyof typeof mediaTokens];
  const blocks: string[] = [];
  const base = rules.replace(
    /@media [^{}]*-width: *([0-9]+)px\)\{(?:[^{}]+\{[^{}]*\})+\}/g,
    (block: string, point: string) => {
      const name = names?.[point];
      const width = name && scope.result.token[name];
      if (typeof width !== "number" || !Number.isFinite(width))
        throw Error(`${component}: invalid breakpoint ${name}`);
      blocks.push(
        block
          .replace(`${point}px)`, `${width}px)`)
          .replaceAll("__HASH__", "__HASH____MEDIA_SCOPE__"),
      );
      return "";
    },
  );
  if (!blocks.length || blocks.length !== Object.keys(names).length)
    throw Error(`${component}: invalid responsive style template`);
  return { base, media: blocks.join("") };
}

function activate(
  component: string,
  { id, css }: { id: string; css: string },
  context: ComponentContext,
  dynamic = false,
) {
  const previous = activated.get(id);
  if (previous !== undefined) {
    const node = document.getElementById(id);
    if (
      !(node instanceof HTMLStyleElement) ||
      node.dataset.antgoSharedStyle !== id ||
      node.textContent !== previous ||
      !node.sheet ||
      (!dynamic && previous !== css)
    )
      throw Error(`${component}: invalid structural style hook`);
    if (previous !== css) {
      context.events.onRollback(() => {
        node.textContent = previous;
        activated.set(id, previous);
      });
      node.textContent = css;
      if (!node.sheet?.cssRules.length) throw Error(`${component}: invalid breakpoint sheet`);
      activated.set(id, css);
    }
    return;
  }
  const dispose = ownSharedStyle(document.documentElement, id, css);
  activated.set(id, css);
  context.events.onRollback(() => {
    if (activated.delete(id)) dispose();
  });
}

export function activateStructuralStyle(
  component: string,
  rules: string,
  prefix: string,
  hash: string,
  variablePrefix: string,
  context: ComponentContext,
  rootPrefix?: string,
  iconPrefix?: string,
  scope?: MediaScope,
): void {
  const split = scope && splitMedia(component, rules, scope);
  activate(
    component,
    structuralRules(
      component,
      split?.base ?? rules,
      prefix,
      hash,
      variablePrefix,
      rootPrefix,
      iconPrefix,
    ),
    context,
  );
  if (scope && split)
    activate(
      component,
      structuralRules(
        `media-${component}`,
        split.media,
        prefix,
        hash,
        variablePrefix,
        rootPrefix,
        iconPrefix,
        scope.definition.id,
      ),
      context,
      true,
    );
}
