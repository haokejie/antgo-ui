import type { InputPassword, JSONValue } from "../generated/protocol";
import type { ComponentContext, InstanceSnapshot } from "../runtime/lifecycle";
import { captureFocus, restoreFocus } from "./focus";
import type { TextControl } from "./input-control";
import { validatePreparedContent } from "./prepared-content";
import { isRecord } from "./schema";

export function readPassword(
  root: HTMLElement,
  input: TextControl,
  config: InputPassword | undefined,
  context: ComponentContext,
) {
  if (!config) return undefined;
  if (!(input instanceof HTMLInputElement)) throw Error("Password: requires input");
  const candidates = [...root.querySelectorAll<HTMLElement>("[data-antgo-password-icon]")].filter(
    (node) => node.closest('[data-antgo-component="input"]') === root,
  );
  if (candidates.length !== Number(config.enabled))
    throw Error("Password: invalid toggle ownership");
  const icon = candidates[0];
  const sources = icon
    ? [...icon.children].filter(
        (node): node is HTMLTemplateElement =>
          node instanceof HTMLTemplateElement && node.hasAttribute("data-antgo-password-content"),
      )
    : [];
  if (
    icon &&
    (icon.localName !== "span" ||
      icon.id !== `${input.id}-password-toggle` ||
      icon.dataset.antgoPasswordStyled !==
        String(config.prefix === `${root.dataset.antgoPrefix}-password`) ||
      icon.getAttribute("role") !== "button" ||
      !icon.classList.contains(`${config.prefix}-icon`) ||
      sources.length !== 2 ||
      sources[0]?.dataset.antgoPasswordContent !== "false" ||
      sources[1]?.dataset.antgoPasswordContent !== "true" ||
      !["true", "false"].includes(icon.getAttribute("aria-pressed") ?? ""))
  )
    throw Error("Password: invalid icon declaration");
  for (const source of sources) validatePreparedContent(source.content);
  if (config.binding) context.models.read(config.binding, "boolean");
  if (config.binding && !config.controlled)
    throw Error("Password: bound visibility must be controlled");
  if (!["password", "text"].includes(input.type)) throw Error("Password: invalid native type");
  return { config, icon, sources };
}
export type PasswordView = ReturnType<typeof readPassword>;

// Prepared icon branches use the normal owned-tree lifecycle. Only the active
// branch exists in the live document; templates do not mount hidden controls.
export function mountPassword(
  root: HTMLElement,
  control: TextControl,
  view: PasswordView,
  context: ComponentContext,
  signal: AbortSignal,
  refresh: () => void,
  removePassword: () => void,
) {
  if (!view) return undefined;
  if (!(control instanceof HTMLInputElement)) throw Error("Password: requires input");
  const input = control;
  const { config, icon, sources } = view;
  let visible = config.binding
    ? (context.models.read(config.binding, "boolean") as boolean)
    : config.visible;
  let effect: ReturnType<typeof setTimeout> | undefined;
  let pending: boolean | undefined;
  signal.addEventListener(
    "abort",
    () => {
      if (effect !== undefined) clearTimeout(effect);
    },
    { once: true },
  );
  let lastBoundValue = config.binding ? context.models.source(config.binding).value : undefined;
  const failedEvents = new WeakSet<Event>();
  let changing = false;
  const live = () =>
    icon
      ? [...icon.childNodes].filter((node) => !sources.includes(node as HTMLTemplateElement))
      : [];
  const elements = (nodes: Node[]) =>
    nodes.filter((node): node is HTMLElement => node instanceof HTMLElement);
  const captureSlot = () => {
    const old = live(),
      wasVisible = icon?.getAttribute("aria-pressed"),
      focus = captureFocus();
    const saved = new Map<string, InstanceSnapshot>(),
      regions: (() => void)[] = [];
    for (const node of elements(old)) {
      for (const [id, snapshot] of context.captureTree(node)) saved.set(id, snapshot);
      regions.push(context.checkpointRegions(node));
    }
    return () => {
      if (!icon) return;
      const current = live();
      if (current.length !== old.length || current.some((node, index) => node !== old[index])) {
        for (const node of elements(current)) context.destroyOwned(node);
        for (const node of current) node.parentNode?.removeChild(node);
        for (const undo of regions) undo();
        for (const node of old) icon.insertBefore(node, sources[0] ?? null);
        for (const node of elements(old)) {
          context.mountOwned(node);
          context.restoreTree(node, saved);
        }
        // The original focused child may have been detached during a failed
        // activation. Restore focus only after its original nodes are live.
        restoreFocus(focus);
      }
      if (wasVisible !== null && wasVisible !== undefined)
        icon.setAttribute("aria-pressed", wasVisible);
    };
  };
  const schedule = (desired: boolean) => {
    if (pending === desired) return;

    if (effect !== undefined) clearTimeout(effect);
    pending = desired;
    // Controlled props mirror in an effect; continuous mouseover updates also
    // commit after the earlier hide timer. Discrete toggles commit immediately.
    effect = setTimeout(() => {
      effect = undefined;
      pending = undefined;
      const previous = visible,
        previousBound = lastBoundValue,
        native = context.checkpointNative();
      const batch = context.models.batch(),
        publication = context.events.publication();
      try {
        visible = desired;
        refresh();
        batch.commit();
        if (config.binding) lastBoundValue = context.models.source(config.binding).value;
      } catch (error) {
        const errors: unknown[] = [error],
          attempt = (work: () => void) => {
            try {
              work();
            } catch (failure) {
              errors.push(failure);
            }
          };
        visible = previous;
        attempt(() => batch.rollback());
        const binding = config.binding;
        if (binding) attempt(() => context.models.write(binding, previousBound));
        attempt(() => context.models.refresh());
        attempt(refresh);
        attempt(() => publication.rollback());
        attempt(native);
        context.report(
          errors.length === 1
            ? error
            : new AggregateError(errors, "Password: deferred visibility rollback failed"),
        );
        return;
      }
      publication.commit();
    }, 0);
  };
  const render = () => {
    if (config.binding) {
      const desired = context.models.read(config.binding, "boolean") as boolean;
      if (desired === visible) {
        if (effect !== undefined) clearTimeout(effect);
        effect = undefined;
        pending = undefined;
        lastBoundValue = context.models.source(config.binding).value;
      } else schedule(desired);
    }
    if (icon && icon.getAttribute("aria-pressed") !== String(visible)) {
      if (changing) throw Error("Password: reentrant icon transition");
      const source = sources[Number(visible)];
      if (!source) throw Error("Password: missing icon source");
      const fragment = source.content.cloneNode(true) as DocumentFragment;
      const old = live();
      for (const id of validatePreparedContent(fragment).keys()) {
        const existing = document.getElementById(id);
        if (existing && !elements(old).some((node) => node === existing || node.contains(existing)))
          throw Error(`Password: prepared ID conflicts with document: ${id}`);
      }
      const restore = captureSlot(),
        models = context.models.snapshot(),
        focus = captureFocus(),
        order = context.themes.styleOrder();
      const batch = context.models.batch(),
        publication = context.events.publication();
      const added = [...fragment.childNodes];
      changing = true;
      try {
        for (const node of elements(old)) context.destroyOwned(node);
        for (const node of old) node.parentNode?.removeChild(node);
        icon.insertBefore(fragment, sources[0] ?? null);
        for (const node of elements(added)) context.mountOwned(node);
        icon.setAttribute("aria-pressed", String(visible));
        batch.commit();
      } catch (error) {
        const errors: unknown[] = [error],
          attempt = (work: () => void) => {
            try {
              work();
            } catch (failure) {
              errors.push(failure);
            }
          };
        attempt(() => context.models.restore(models));
        attempt(restore);
        attempt(() => batch.rollback());
        attempt(() => context.themes.restoreStyleOrder(order));
        attempt(() => restoreFocus(focus));
        attempt(() => publication.rollback());
        throw errors.length === 1
          ? error
          : new AggregateError(errors, "Password: icon transition rollback failed");
      } finally {
        changing = false;
      }
      publication.commit();
    }
    input.type = visible ? "text" : "password";
    if (icon) {
      icon.setAttribute("aria-pressed", String(visible));
      icon.setAttribute("aria-disabled", String(input.disabled));
      icon.tabIndex = input.disabled ? -1 : config.tabIndex;
      icon.setAttribute("aria-label", visible ? config.hideLabel : config.showLabel);
    }
  };
  const toggle = (event?: Event) => {
    if (event) failedEvents.delete(event);
    if (input.disabled) return;
    const previous = visible,
      next = !visible,
      models = context.models.snapshot(),
      focus = captureFocus(),
      native = context.checkpointNative();
    if (previous) removePassword();
    const batch = context.models.batch(),
      publication = context.events.publication();
    try {
      if (config.binding) context.models.write(config.binding, next);
      else if (!config.controlled) {
        if (event?.type === "mouseover") schedule(next);
        else {
          if (effect !== undefined) clearTimeout(effect);
          effect = undefined;
          pending = undefined;
          visible = next;
        }
      }
      batch.commit();
      if (!config.controlled || config.binding) refresh();
      if (config.onVisibleChange)
        context.events.emit(root, "input.password-visible", config.onVisibleChange, {
          visible: next,
        });
    } catch (error) {
      const errors: unknown[] = [error],
        attempt = (work: () => void) => {
          try {
            work();
          } catch (failure) {
            errors.push(failure);
          }
        };
      attempt(() => batch.rollback());
      attempt(() => context.models.restore(models));
      visible = previous;
      attempt(() => context.models.refresh());
      attempt(refresh);
      attempt(() => restoreFocus(focus));
      attempt(() => publication.rollback());
      attempt(native);
      if (event) failedEvents.add(event);
      context.report(
        errors.length === 1
          ? error
          : new AggregateError(errors, "Password: visibility rollback failed"),
      );
      return;
    }
    publication.commit();
  };
  icon?.addEventListener("mousedown", (event) => event.preventDefault(), { signal });
  icon?.addEventListener("mouseup", (event) => event.preventDefault(), { signal });
  icon?.addEventListener(config.action === "click" ? "click" : "mouseover", toggle, { signal });
  icon?.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        if (!event.repeat) toggle(event);
      }
    },
    { signal },
  );
  return {
    update: render,
    visible: () => visible,
    allowsFocus: (event: Event) => !failedEvents.has(event),
    deferring: () =>
      config.binding !== undefined && context.models.read(config.binding, "boolean") !== visible,
    snapshot: () => ({ visible }),
    restore: (state: JSONValue) => {
      if (!isRecord(state) || typeof state.visible !== "boolean")
        throw Error("Password: invalid visibility snapshot");
      if (effect !== undefined) clearTimeout(effect);
      effect = undefined;
      pending = undefined;
      if (!config.controlled || config.binding) visible = state.visible;
    },
    checkpoint: captureSlot,
  };
}
