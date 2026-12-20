import type { JSONValue } from "../../internal/browser/generated/protocol";
import type { ComponentContext } from "../../internal/browser/runtime/lifecycle";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { isRecord } from "../../internal/browser/shared/schema";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/floatbuttonstyles/rules.json";

export type StyleConfig = {
  prefix: string;
  rootPrefix: string;
  iconPrefix: string;
  hashClass: string;
  zeroRuntime: boolean;
};
export const tokens = (value: string) => value.split(/\s+/).filter(Boolean);

export function styleOwner(
  root: HTMLElement,
  config: StyleConfig,
  context: ComponentContext,
  signal: AbortSignal,
  caller: string,
) {
  const preserved = root.dataset.antgoFloatZeroPreserved;
  if (preserved !== undefined && preserved !== "true" && preserved !== "false")
    throw Error("floatbutton: invalid style mode");
  let zero =
    preserved === undefined
      ? (context.themes.graph.require(root.dataset.antgoTheme ?? "").result.effective.zeroRuntime ??
        false)
      : preserved === "true";
  delete root.dataset.antgoFloatZeroPreserved;
  let hash = config.hashClass;
  const explicit = new Set(tokens(caller));
  const update = () => {
    const scope = context.themes.graph.require(root.dataset.antgoTheme ?? "");
    const next = styleHashClass(
      scope.namespace.prefix,
      scope.result.effective.hashed ?? true,
      context.themes.development,
    );
    if (next !== hash) {
      if (hash && !explicit.has(hash)) context.themes.componentClass(root, hash, false);
      if (next) context.themes.componentClass(root, next, true);
      const names = tokens(root.dataset.antgoCssVarCaller ?? "");
      root.dataset.antgoCssVarCaller = names
        .filter((name) => name !== hash || explicit.has(name))
        .concat(next ? [next] : [])
        .join(" ");
      hash = next;
    }
    if (!zero) {
      activateStructuralStyle(
        "floatbutton",
        rules.component,
        config.prefix,
        hash,
        scope.namespace.prefix,
        context,
        config.rootPrefix,
        config.iconPrefix,
      );
    }
  };
  update();
  context.themes.observe(root, update, { signal, tokens: ["motion"] });
  return {
    update,
    snapshot: () => zero,
    restore: (value: unknown) => {
      if (typeof value !== "boolean") throw Error("floatbutton: invalid style snapshot");
      zero = value;
      update();
    },
  };
}

export function projectStyle(root: HTMLElement, previous: unknown, preserve: boolean): void {
  if (!preserve) return;
  if (!isRecord(previous) || typeof previous.zeroRuntime !== "boolean")
    throw Error("floatbutton: invalid preserved style mode");
  root.dataset.antgoFloatZeroPreserved = String(previous.zeroRuntime);
}

// Native child mounts can refresh models. The owner serializes its own renders;
// this savepoint keeps failed activation from publishing partial children.
export function visualChange(
  root: HTMLElement,
  children: readonly HTMLElement[],
  context: ComponentContext,
  restoreState: () => void,
  work: () => void,
): void {
  const undo = checkpointDOM(root),
    models = context.models.snapshot(),
    focus = captureFocus(),
    order = context.themes.styleOrder(),
    native = context.checkpointNative();
  const positions = children.map((node) => ({
    node,
    parent: node.parentNode,
    next: node.nextSibling,
    undo: checkpointDOM(node),
  }));
  const old = children
    .filter((node) => node.isConnected)
    .map((node) => ({ node, data: context.captureTree(node) }));
  const batch = context.models.batch(),
    publication = context.events.publication();
  try {
    work();
    batch.commit();
  } catch (error) {
    const errors: unknown[] = [error],
      attempt = (action: () => void) => {
        try {
          action();
        } catch (cause) {
          errors.push(cause);
        }
      };
    for (const node of children) attempt(() => context.destroyOwned(node));
    attempt(() => context.models.restore(models));
    attempt(undo);
    for (const saved of [...positions].reverse())
      attempt(() => {
        saved.undo();
        if (
          saved.parent &&
          (saved.node.parentNode !== saved.parent || saved.node.nextSibling !== saved.next)
        )
          saved.parent.insertBefore(
            saved.node,
            saved.next?.parentNode === saved.parent ? saved.next : null,
          );
      });
    attempt(restoreState);
    for (const saved of old) {
      attempt(() => context.mountOwned(saved.node));
      attempt(() => context.restoreTree(saved.node, saved.data));
    }
    attempt(() => batch.rollback());
    attempt(() => context.models.refresh());
    attempt(() => context.themes.restoreStyleOrder(order));
    attempt(() => restoreFocus(focus));
    attempt(() => publication.rollback());
    attempt(native);
    if (errors.length > 1)
      throw new AggregateError(errors, "floatbutton: activation rollback failed");
    throw error;
  }
  publication.commit();
}

export function clickData(event: MouseEvent): JSONValue {
  return {
    altKey: event.altKey,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey,
    shiftKey: event.shiftKey,
    button: event.button,
  };
}

export function buttonEnabled(root: HTMLElement): boolean {
  return (
    !root.hasAttribute("data-antgo-disabled") &&
    !(root instanceof HTMLButtonElement && root.disabled)
  );
}

const controls = new WeakMap<HTMLElement, (button: HTMLElement, event: MouseEvent) => void>();
export function registerControl(
  root: HTMLElement,
  action: (button: HTMLElement, event: MouseEvent) => void,
): () => void {
  if (controls.has(root)) throw Error("floatbutton: duplicate control owner");
  controls.set(root, action);
  return () => controls.delete(root);
}
export function invokeControl(id: string, button: HTMLElement, event: MouseEvent): void {
  const owner = button.ownerDocument.getElementById(id),
    action = owner ? controls.get(owner) : undefined;
  if (!action) throw Error("floatbutton: missing control owner");
  action(button, event);
}
export function hasControl(root: HTMLElement): boolean {
  return controls.has(root);
}
