import type { ComponentContext } from "../../internal/browser/runtime/lifecycle";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { findDOMID } from "../../internal/browser/shared/roots";
import { contentID } from "./metadata";

type Role = "option" | "selection";
type Active = { source: HTMLTemplateElement; mounted: boolean };

// Prepared content is an explicit finite, non-virtual strategy. Each role has
// independent SSR component identities; the live subtree is retained while its
// target survives. No DOM clone ever acts as a second owner of live controls.
function readSources(
  root: HTMLElement,
  includeSlots = true,
): Map<string, Map<Role, HTMLTemplateElement>> {
  const sources = new Map<string, Map<Role, HTMLTemplateElement>>();
  for (const source of root.querySelectorAll<HTMLTemplateElement>(
    ":scope > template[data-antgo-select-source]",
  )) {
    const id = source.dataset.antgoSelectSource;
    const role = source.dataset.antgoSelectSourceRole;
    if (!id || (role !== "option" && role !== "selection"))
      throw Error("selectbox: invalid prepared label metadata");
    const roles = sources.get(id) ?? new Map<Role, HTMLTemplateElement>();
    if (roles.has(role)) throw Error("selectbox: duplicate prepared label source");
    validatePreparedContent(source.content);
    roles.set(role, source);
    sources.set(id, roles);
  }
  if (includeSlots) {
    for (const source of root.querySelectorAll<HTMLTemplateElement>(
      ":scope > template[data-antgo-select-slot-source]",
    )) {
      const id = source.dataset.antgoSelectSlotId;
      const key = source.dataset.antgoSelectSlotSource;
      if (!id || !key || sources.has(id)) throw Error("selectbox: invalid presentation source");
      validatePreparedContent(source.content);
      sources.set(id, new Map<Role, HTMLTemplateElement>([["selection", source]]));
    }
  }
  return sources;
}
export function readPopupTemplate(root: HTMLElement, kind: "wrap" | "replace" | undefined) {
  if (!kind) return;
  const source = root.querySelector(':scope > template[data-antgo-part="select-base-popup"]');
  if (!(source instanceof HTMLTemplateElement)) throw Error("selectbox: missing popup template");
  validatePreparedContent(source.content);
  const markers = source.content.querySelectorAll<HTMLElement>("[data-antgo-select-render-origin]");
  if (
    markers.length !== (kind === "wrap" ? 1 : 0) ||
    (markers[0] && markers[0].dataset.antgoSelectRenderOrigin !== root.id)
  )
    throw Error("selectbox: invalid popup template origin");
  return source;
}

export function validatePreparedLabels(
  root: HTMLElement,
  enabled: boolean,
  virtual: boolean,
): void {
  if (readSources(root, false).size && (!enabled || virtual))
    throw Error("selectbox: prepared labels require an explicit non-virtual strategy");
}
export function preparedLabels(
  root: HTMLElement,
  context: ComponentContext,
  protectedChild?: (target: HTMLElement) => Node | undefined,
  externalSources?: () => ReadonlyMap<string, HTMLTemplateElement>,
) {
  const sources = readSources(root);
  const active = new Map<HTMLElement, Active>();
  const protectedNode = (target: HTMLElement) => {
    const keep = protectedChild?.(target);
    if (keep && keep.parentNode !== target)
      throw Error("selectbox: protected content must be a direct child");
    return keep;
  };
  const destroyContent = (target: HTMLElement, keep = protectedNode(target)) => {
    // A new empty outlet owns no previous tree. Active sources still need
    // disposal when their physical children have moved to a portal.
    if (!active.has(target) && !target.hasChildNodes()) return;
    if (!keep) context.destroyOwned(target);
    else {
      for (const child of [...target.children]) {
        if (child !== keep) context.destroyOwned(child);
      }
    }
  };
  const release = (target: HTMLElement, previous: Active) => {
    if (previous.mounted) destroyContent(target);
    active.delete(target);
  };
  const replace = (target: HTMLElement, ...nodes: Node[]) => {
    const keep = protectedNode(target);
    const previous = active.get(target);
    if (previous) release(target, previous);
    else destroyContent(target, keep);
    if (!keep) target.replaceChildren(...nodes);
    else {
      for (const child of [...target.childNodes]) {
        if (child !== keep) child.remove();
      }
      for (const node of nodes) {
        if (node !== keep) target.insertBefore(node, keep);
      }
    }
  };
  const clear = (target: HTMLElement) => replace(target);
  return {
    replace,
    text(target: HTMLElement, value: string): void {
      const keep = protectedNode(target);
      const children = [...target.childNodes].filter((child) => child !== keep);
      if (
        !active.has(target) &&
        (!keep || target.lastChild === keep) &&
        ((!value && children.length === 0) ||
          (children.length === 1 &&
            children[0]?.nodeType === Node.TEXT_NODE &&
            children[0].nodeValue === value))
      )
        return;
      replace(target, ...(value ? [document.createTextNode(value)] : []));
    },
    clear,
    checkpoint() {
      const saved = [...active].map(([target, entry]) => ({
        target,
        entry: { ...entry },
        dom: checkpointDOM(target),
        state: context.captureTree(target),
        regions: context.checkpointRegions(target),
      }));
      const attemptAll = (tasks: (() => void)[]) => {
        const errors: unknown[] = [];
        for (const task of tasks) {
          try {
            task();
          } catch (error) {
            errors.push(error);
          }
        }
        if (errors.length === 1) throw errors[0];
        if (errors.length > 1)
          throw new AggregateError(errors, "selectbox: prepared rollback failed");
      };
      return {
        // Called before the caller restores its original root/popup DOM.
        discard(): void {
          attemptAll(
            [...active.keys()].map((target) => () => {
              destroyContent(target);
              active.delete(target);
            }),
          );
        },
        // Called after the original nodes are connected again. The regular
        // runtime restores child identities, models and native snapshots.
        restore(): void {
          attemptAll([
            ...saved.map(({ target, entry, dom, state, regions }) => () => {
              dom();
              regions();
              active.set(target, { ...entry, mounted: false });
              if (entry.mounted && target.isConnected) {
                context.mountOwned(target);
                context.restoreTree(target, state);
                const restored = active.get(target);
                if (restored) restored.mounted = true;
              }
            }),
            // Child mounts refresh other live controls. Replay the original
            // DOM only after every private instance has been restored, so raw
            // caller attributes survive those refreshes without normalization.
            ...saved.map(({ dom }) => dom),
          ]);
        },
      };
    },
    fill(target: HTMLElement, label: unknown, role: Role): boolean {
      const id = contentID(label);
      const previous = active.get(target);
      if (!id) {
        if (previous) {
          clear(target);
        }
        return false;
      }
      const declared = role === "selection" ? externalSources?.().get(id) : undefined;
      if (declared) validatePreparedContent(declared.content);
      const source = sources.get(id)?.get(role) ?? declared;
      if (!source) throw Error("selectbox: undeclared prepared label source");
      if (previous?.source === source) return true;
      const fragment = source.content.cloneNode(true) as DocumentFragment;
      const ids = validatePreparedContent(fragment);
      const keep = protectedNode(target);
      for (const key of ids.keys()) {
        const existing = findDOMID(key);
        if (existing && (!target.contains(existing) || keep?.contains(existing)))
          throw Error("selectbox: duplicate prepared label ID");
      }
      // Reuse an already-rendered SSR selection rather than execute or clone it
      // again. It is admitted with the source and mounted by the shared runtime.
      const ssr = role === "selection" && target.dataset.antgoSelectCustomSelection === id;
      if (!ssr) replace(target, fragment);
      else if (previous) release(target, previous);
      active.set(target, { source, mounted: false });
      return true;
    },
    flush(): void {
      for (const [target, entry] of active) {
        if (!target.isConnected) release(target, entry);
      }
      for (const [target, entry] of active) {
        if (target.isConnected && !entry.mounted) {
          context.mountOwned(target);
          entry.mounted = true;
        }
      }
    },
    dispose(): void {
      const errors: unknown[] = [];
      for (const [target, entry] of active) {
        try {
          release(target, entry);
        } catch (error) {
          errors.push(error);
        }
      }
      if (errors.length === 1) throw errors[0];
      if (errors.length > 1)
        throw new AggregateError(errors, "selectbox: prepared label cleanup failed");
    },
  };
}
