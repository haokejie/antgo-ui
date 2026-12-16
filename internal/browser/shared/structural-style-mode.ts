import type { JSONValue } from "../generated/protocol";
import type { ComponentContext } from "../runtime/lifecycle";
import { styleHashClass } from "../theme/style-mode";
import { componentPrefix } from "./configuration";
import { isRecord } from "./schema";
import { activateStructuralStyle } from "./structural-style";

function readMode(value: JSONValue | undefined): boolean {
  if (!isRecord(value) || typeof value.zeroRuntime !== "boolean")
    throw Error("invalid preserved structural style mode");
  return value.zeroRuntime;
}

export function projectStructuralStyleMode(
  root: HTMLElement,
  previous: JSONValue | undefined,
  _context: ComponentContext,
  preserve: boolean,
) {
  if (preserve) root.dataset.antgoStructuralZeroPreserved = String(readMode(previous));
}

export function mountStructuralStyleMode(
  root: HTMLElement,
  context: ComponentContext,
  component: string,
  rules: string,
  signal: AbortSignal,
  afterChildren = false,
  // Components with per-instance stylesheet lifetimes own their registration.
  syncStyle?: (prefix: string, hash: string, variables: string, zeroRuntime: boolean) => void,
) {
  const prefix = componentPrefix(root);
  const scope = () => context.themes.graph.require(root.dataset.antgoTheme ?? "");
  const preserved = root.dataset.antgoStructuralZeroPreserved;
  let zero =
    preserved === undefined
      ? (scope().result.effective.zeroRuntime ?? false)
      : preserved === "true";
  delete root.dataset.antgoStructuralZeroPreserved;
  let hash = root.dataset.antgoStructuralHash ?? "";
  const update = () => {
    const theme = scope();
    const next = styleHashClass(
      theme.namespace.prefix,
      theme.result.effective.hashed ?? true,
      context.themes.development,
    );
    if (hash !== next) {
      if (hash) context.themes.componentClass(root, hash, false);
      if (next) context.themes.componentClass(root, next, true);
      hash = next;
      root.dataset.antgoStructuralHash = next;
    }
    if (syncStyle) syncStyle(prefix, hash, theme.namespace.prefix, zero);
    else if (!zero)
      activateStructuralStyle(component, rules, prefix, hash, theme.namespace.prefix, context);
  };
  const start = () => {
    update();
    document.addEventListener("antgo:theme-change", update, { signal });
  };
  if (!afterChildren) start();
  return {
    update,
    afterChildren: afterChildren ? start : undefined,
    snapshot: () => ({ zeroRuntime: zero }),
    restore: (snapshot: JSONValue) => {
      zero = readMode(snapshot);
      update();
    },
  };
}
