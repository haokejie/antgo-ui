import type {
  ComponentContext,
  InstanceSnapshot,
  Mount,
} from "../../internal/browser/runtime/lifecycle";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import {
  layoutProducer,
  queryFor,
  readLayoutComponent,
  readSiderState,
  registerSider,
  setClasses,
} from "../../internal/browser/shared/layout";
import { nearestLayout } from "../../internal/browser/shared/layout-frame";
import { projectOwnedStyle, styledLifecycle } from "../../internal/browser/shared/owned-styles";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownSemanticStyle, semanticCSS } from "../../internal/browser/shared/semantic-styles";
import rules from "../../internal/schema/layoutstyles/rules.json";

export const validate = (root: HTMLElement, context: ComponentContext): void => {
  const c = readLayoutComponent(root);
  validateDOMEvents(c.events);
  if (c.kind === "sider") {
    nearestLayout(root, c.layout);
    if (c.options?.binding) context.models.read(c.options.binding, "boolean");
    if (
      c.options?.onBreakpoint?.kind === "validation" ||
      c.options?.onCollapse?.kind === "validation"
    )
      throw Error("layout: lifecycle callback cannot validate");
  }
};
export const mount: Mount = (root, context) =>
  styledLifecycle(root, context, (owner, register) => {
    const c = readLayoutComponent(root),
      prefix = componentPrefix(root);
    if (c.kind === "sider") register({ component: "layout-sider", rules: rules.sider });
    else register({ component: "layout", rules: rules.component });
    owner.cleanup(
      ownSemanticStyle(
        root,
        semanticCSS(root.id, c.states, ["root", "body", "trigger"], { ownedParts: true }),
      ),
    );
    mountDOMEvents(root, c.events, context, owner.signal);
    if (c.kind !== "sider") {
      if (c.kind === "layout")
        owner.cleanup(
          layoutProducer(root, context.themes, (has) =>
            setClasses(
              root,
              `${c.baseClass} ${(c.hasSider ?? has) ? `${prefix}-has-sider` : ""}`.trim(),
            ),
          ),
        );
      return { update: () => {}, snapshot: () => null, restore: () => {} };
    }
    const opts = c.options;
    if (!opts) throw Error("layout: missing Sider options");
    owner.cleanup(registerSider(root, c.layout, context.themes));
    let [collapsed, below] = readSiderState(root);
    if (opts.binding) collapsed = context.models.read(opts.binding, "boolean") as boolean;
    else if (opts.controlled) collapsed = opts.collapsed;
    let ready = false,
      busy = false,
      queued = false,
      published = false;
    let pending: { matches: boolean; initial: boolean } | undefined;
    let snapshots: Map<string, InstanceSnapshot> | undefined;
    let restored: { breakpoint: string; below: boolean; published: boolean } | undefined;
    let trigger =
      root.querySelector<HTMLElement>(
        `:scope > [data-antgo-layout-trigger-owner="${CSS.escape(root.id)}"]`,
      ) ?? undefined;
    const source = root.querySelector<HTMLTemplateElement>(
      `:scope > template[data-antgo-layout-trigger-source="${CSS.escape(root.id)}"]`,
    );
    const hooked = new WeakSet<HTMLElement>();
    const readValue = (): boolean => {
      if (opts.binding) return context.models.read(opts.binding, "boolean") as boolean;
      if (opts.controlled) return opts.collapsed;
      return collapsed;
    };
    const iconName = (value: boolean): "left" | "right" | "bars" => {
      if (opts.zero) return "bars";
      const right = c.rtl !== opts.reverse;
      if (value) return right ? "left" : "right";
      return right ? "right" : "left";
    };
    const paint = () => {
      const key = `${collapsed}-${below}`,
        s = c.states.find((s) => s.key === key);
      if (!s) throw Error("layout: missing selected state");
      const width = s.styles.find((s) => s.part === "root")?.properties.width ?? "";
      const classes = [c.baseClass, s.classNames.root ?? ""];
      if (collapsed) classes.push(`${prefix}-collapsed`);
      if (below) classes.push(`${prefix}-below`);
      if (Number.parseFloat(width) === 0) classes.push(`${prefix}-zero-width`);
      if (opts.collapsible && opts.trigger !== "hidden" && !opts.zero)
        classes.push(`${prefix}-has-trigger`);
      root.dataset.antgoSemanticState = key;
      setClasses(root, classes.join(" ").trim());
      const body = root.querySelector<HTMLElement>(':scope > [data-antgo-semantic-part="body"]');
      if (!body) throw Error("layout: missing body");
      body.className = `${prefix}-children ${s.classNames.body ?? ""}`.trim();
      if (trigger && opts.trigger === "default") {
        const icon = trigger.querySelector<HTMLElement>(
          `[data-antgo-layout-icon-owner="${CSS.escape(root.id)}"]`,
        );
        if (!icon) throw Error("layout: missing icon owner");
        const name = iconName(collapsed),
          svg = icon.querySelector("svg"),
          path = svg?.querySelector("path");
        if (!svg || !path) throw Error("layout: invalid default icon");
        icon.dataset.antgoIcon = name;
        icon.setAttribute("aria-label", name);
        icon.className = `${opts.iconPrefix} ${opts.iconPrefix}-${name}`;
        svg.dataset.icon = name;
        svg.setAttribute("viewBox", rules.viewBoxes[name]);
        path.setAttribute("d", rules.icons[name]);
      }
    };
    const makeTrigger = (): HTMLElement => {
      const node = document.createElement(opts.zero ? "span" : "div");
      node.className = opts.zero
        ? `${prefix}-zero-width-trigger ${prefix}-zero-width-trigger-${opts.reverse ? "right" : "left"}`
        : `${prefix}-trigger`;
      node.dataset.antgoLayoutTriggerOwner = root.id;
      node.dataset.antgoSemanticPart = "trigger";
      node.dataset.antgoSemanticPartOwner = root.id;
      node.dataset.antgoReset = "false";
      node.dataset.antgoPreparedContent = "true";
      if (opts.trigger === "custom") {
        if (!source) throw Error("layout: custom trigger requires its prepared source");
        node.append(source.content.cloneNode(true));
        for (const id of validatePreparedContent(node).keys())
          if (document.getElementById(id))
            throw Error(`antgo: prepared ID conflicts with document: ${id}`);
      } else {
        const icon = document.createElement("span");
        icon.setAttribute("role", "img");
        icon.dataset.antgoLayoutIconOwner = root.id;
        icon.dataset.antgoIcon = iconName(collapsed);
        icon.setAttribute("aria-label", iconName(collapsed));
        icon.className = `${opts.iconPrefix} ${opts.iconPrefix}-${iconName(collapsed)}`;
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.dataset.icon = iconName(collapsed);
        svg.setAttribute("viewBox", rules.viewBoxes[iconName(collapsed)]);
        svg.setAttribute("focusable", "false");
        svg.setAttribute("width", "1em");
        svg.setAttribute("height", "1em");
        svg.setAttribute("fill", "currentColor");
        svg.setAttribute("aria-hidden", "true");
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", rules.icons[iconName(collapsed)]);
        svg.append(path);
        icon.append(svg);
        node.append(icon);
      }
      return node;
    };
    type Effects = {
      breakpoint?: boolean;
      collapse?: boolean;
      type?: "responsive" | "clickTrigger";
    };
    const change = (wanted: boolean, nextBelow: boolean, effects: Effects = {}): void => {
      if (owner.signal.aborted) return;
      if (busy) {
        throw Error("layout: reentrant transition");
      }
      const old = { collapsed, below, trigger, snapshots },
        modelState = context.models.snapshot(),
        focus = captureFocus(),
        order = context.themes.styleOrder();
      const restoreNative = context.checkpointNative();
      const oldTree = trigger ? context.captureTree(trigger) : undefined;
      const undoEpoch = trigger ? context.checkpointRegions(trigger) : undefined;
      const anchor = trigger?.nextSibling;
      let addedMounted = false,
        removedOld = false;
      const batch = context.models.batch(),
        publication = context.events.publication();
      let added: HTMLElement | undefined;
      busy = true;
      try {
        if (opts.binding && effects.collapse !== undefined)
          context.models.write(opts.binding, wanted);
        collapsed = opts.controlled ? readValue() : wanted;
        below = nextBelow;
        if (effects.breakpoint !== undefined && opts.onBreakpoint)
          context.events.emit(root, "layout.breakpoint", opts.onBreakpoint, effects.breakpoint);
        if (effects.collapse !== undefined) {
          const type = effects.type;
          if (!type) throw Error("layout: missing collapse reason");
          if (opts.onCollapse)
            context.events.emit(root, "layout.collapse", opts.onCollapse, {
              collapsed: effects.collapse,
              type,
            });
        }
        const visible = opts.trigger !== "hidden" && (opts.collapsible || (below && opts.zero));
        if (visible && !trigger) {
          added = makeTrigger();
          trigger = added;
          root.append(added);
          hook(added);
          paint();
          context.mountOwned(added);
          addedMounted = true;
          if (snapshots) context.restoreTree(added, snapshots);
          snapshots = undefined;
        } else if (!visible && trigger) {
          removedOld = true;
          context.destroyOwned(trigger);
          trigger.remove();
          trigger = undefined;
          snapshots = undefined;
        }
        paint();
        batch.commit();
      } catch (error) {
        const errors: unknown[] = [error];
        const attempt = (action: () => void) => {
          try {
            action();
          } catch (cause) {
            errors.push(cause);
          }
        };
        if (added) {
          if (addedMounted) attempt(() => context.destroyOwned(added as HTMLElement));
          attempt(() => added?.remove());
        }
        attempt(() => context.models.restore(modelState));
        collapsed = old.collapsed;
        below = old.below;
        trigger = old.trigger;
        snapshots = old.snapshots;
        attempt(() => undoEpoch?.());
        if (old.trigger && removedOld) {
          attempt(() => {
            if (old.trigger?.parentNode !== root)
              root.insertBefore(
                old.trigger as HTMLElement,
                anchor?.parentNode === root ? anchor : null,
              );
          });
          attempt(() => context.mountOwned(old.trigger as HTMLElement));
          if (oldTree) attempt(() => context.restoreTree(old.trigger as HTMLElement, oldTree));
        }
        attempt(paint);
        attempt(() => batch.rollback());
        attempt(() => context.models.refresh());
        attempt(() => restoreFocus(focus));
        attempt(() => publication.rollback());
        attempt(() => context.themes.restoreStyleOrder(order));
        attempt(restoreNative);
        if (errors.length > 1)
          throw new AggregateError(errors, "layout: transition and rollback failed");
        throw error;
      } finally {
        busy = false;
      }
      publication.commit();
    };
    function hook(node: HTMLElement): void {
      if (hooked.has(node)) return;
      hooked.add(node);
      node.addEventListener(
        "click",
        () => {
          try {
            const value = !readValue();
            change(value, below, { collapse: value, type: "clickTrigger" });
          } catch (error) {
            context.report(error);
          }
        },
        { signal: owner.signal },
      );
    }
    if (trigger) hook(trigger);
    const initial = () => {
      if (queued || !ready) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        if (owner.signal.aborted || !root.isConnected) return;
        const next = pending;
        pending = undefined;
        try {
          if (next) {
            const suppress =
              next.initial &&
              restored?.breakpoint === opts.breakpoint &&
              restored.below === next.matches &&
              restored.published;
            if (suppress) {
              change(readValue(), below);
              published = true;
              return;
            }
            const value = readValue(),
              effects: Effects = { breakpoint: next.matches };
            if (value !== next.matches) {
              effects.collapse = next.matches;
              effects.type = "responsive";
            }
            change(value === next.matches ? value : next.matches, next.matches, effects);
            published = true;
          } else change(readValue(), below);
        } catch (error) {
          context.report(error);
        }
      });
    };
    if (opts.breakpoint) {
      const mql = window.matchMedia(queryFor(opts.breakpoint));
      const listener = () => {
        pending = { matches: mql.matches, initial: false };
        initial();
      };
      owner.cleanup(() => {
        if (typeof mql.removeEventListener === "function")
          mql.removeEventListener("change", listener);
      });
      if (typeof mql.addEventListener === "function") mql.addEventListener("change", listener);
      pending = { matches: mql.matches, initial: true };
    }
    const update = () => {
      if (owner.signal.aborted || busy) return;
      const value = readValue();
      if (value !== collapsed) {
        try {
          change(value, below);
        } catch (error) {
          context.report(error);
        }
      }
    };
    owner.cleanup(context.models.subscribe(update, [opts.binding]));
    paint();
    return {
      update,
      afterMount: () => {
        if (!ready) {
          ready = true;
          initial();
        }
      },
      snapshot: () => ({ collapsed, below, breakpoint: opts.breakpoint, published }),
      restore: (saved) => {
        if (
          !isRecord(saved) ||
          typeof saved.collapsed !== "boolean" ||
          typeof saved.below !== "boolean" ||
          typeof saved.breakpoint !== "string" ||
          typeof saved.published !== "boolean"
        )
          throw Error("layout: invalid Sider snapshot");
        if (!opts.controlled) collapsed = saved.collapsed;
        below = saved.below;
        restored = { breakpoint: saved.breakpoint, below: saved.below, published: saved.published };
        paint();
        initial();
      },
      restoreOwned: (tree) => {
        snapshots = trigger ? undefined : tree;
      },
    };
  });

export const project = projectOwnedStyle;
