import type { JSONValue } from "../generated/protocol";
import { type ComponentContext, lifecycle, type Mounted } from "../runtime/lifecycle";
import { isRecord } from "./schema";
import { ownSharedStyle } from "./shared-styles";
import { structuralRules } from "./structural-rules";
import { mountStructuralStyleMode, projectStructuralStyleMode } from "./structural-style-mode";

type Setup = Parameters<typeof lifecycle>[0];
type Sheet = {
  component: string;
  rules: string;
  prefix?: string;
  rootPrefix?: string;
  iconPrefix?: string;
  target?: HTMLElement;
  extras?: Pick<Sheet, "component" | "rules">[];
};

function saved(value: JSONValue | undefined) {
  if (!isRecord(value) || !("style" in value) || !("state" in value))
    throw Error("invalid structural state");
  return value;
}

// Region projection occurs before child mount. Carry the original style mode
// independently of the component's own state and event snapshots.
export function projectOwnedStyle(
  root: HTMLElement,
  previous: JSONValue | undefined,
  context: ComponentContext,
  preserve: boolean,
): void {
  if (previous === undefined) return;
  const style = saved(previous).style;
  if (style !== null) projectStructuralStyleMode(root, style, context, preserve);
}
export function ownedState(value: JSONValue | undefined): JSONValue | undefined {
  return value === undefined ? undefined : saved(value).state;
}

// Keep each hook alive only while it has owners. The old sheet remains usable
// until a replacement is registered successfully during a theme transition.
export function styledLifecycle(
  root: HTMLElement,
  context: ComponentContext,
  setup: (owner: Parameters<Setup>[0], register: (sheet: Sheet) => void) => ReturnType<Setup>,
): Mounted {
  return lifecycle((owner) => {
    let mode: ReturnType<typeof mountStructuralStyleMode> | undefined;
    const component = setup(owner, (sheet) => {
      if (mode) throw Error("duplicate structural style owner");
      const target = sheet.target ?? root;
      if (target !== root && root.dataset.antgoStructuralZeroPreserved !== undefined) {
        target.dataset.antgoStructuralZeroPreserved = root.dataset.antgoStructuralZeroPreserved;
        delete root.dataset.antgoStructuralZeroPreserved;
      }
      const hooks = [sheet, ...(sheet.extras ?? [])];
      const leases = new Map<string, () => void>();
      const clear = (keep = new Set<string>()) => {
        const errors: unknown[] = [];
        for (const [id, dispose] of leases) {
          if (keep.has(id)) continue;
          leases.delete(id);
          try {
            dispose();
          } catch (error) {
            errors.push(error);
          }
        }
        if (errors.length === 1) throw errors[0];
        if (errors.length > 1) throw new AggregateError(errors, "structural style cleanup failed");
      };
      owner.cleanup(() => clear());
      mode = mountStructuralStyleMode(
        target,
        context,
        sheet.component,
        sheet.rules,
        owner.signal,
        false,
        (prefix, hash, variables, zero) => {
          if (zero) {
            clear();
            return;
          }
          const previous = new Set(leases.keys());
          const next = new Set<string>();
          try {
            for (const hook of hooks) {
              const style = structuralRules(
                hook.component,
                hook.rules,
                sheet.prefix ?? prefix,
                hash,
                variables,
                hook.rules.includes("__ROOT_PREFIX__") ? sheet.rootPrefix : "",
                hook.rules.includes("__ICON_PREFIX__") ? sheet.iconPrefix : "",
              );
              if (!leases.has(style.id))
                leases.set(style.id, ownSharedStyle(root, style.id, style.css));
              next.add(style.id);
            }
          } catch (error) {
            try {
              clear(previous);
            } catch (cleanup) {
              throw new AggregateError(
                [error, cleanup],
                "structural style setup and cleanup failed",
              );
            }
            throw error;
          }
          clear(next);
        },
      );
    });
    return {
      ...component,
      snapshot: (kind) => ({ style: mode?.snapshot() ?? null, state: component.snapshot(kind) }),
      restore: (value, replacedRoot) => {
        const { style, state } = saved(value);
        if (mode && style !== null && style !== undefined) mode.restore(style);
        if (state === undefined) throw Error("missing component state");
        component.restore(state, replacedRoot);
      },
    };
  });
}
