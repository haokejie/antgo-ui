import { parseAppConfig } from "../../internal/browser/generated/protocol";
import { lifecycle, type Mount } from "../../internal/browser/runtime/lifecycle";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/appstyles/rules.json";

function read(root: HTMLElement) {
  const prefix = componentPrefix(root);
  if (!root.hasAttribute("data-antgo-app-style")) throw Error("app: missing style owner");
  const config = parseAppConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  return { prefix, config };
}
export const validate = (root: HTMLElement): void => {
  read(root);
};
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { prefix, config } = read(root);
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
      if (!scope.result.effective.zeroRuntime)
        activateStructuralStyle(
          "app",
          rules.component,
          prefix,
          hash,
          scope.namespace.prefix,
          context,
          config.rootPrefix,
        );
    };
    update();
    document.addEventListener("antgo:theme-change", update, { signal: owner.signal });
    return {
      update,
      snapshot: () => null,
      restore: (value) => {
        if (value !== null) throw Error("app: invalid stateless snapshot");
        update();
      },
    };
  });
