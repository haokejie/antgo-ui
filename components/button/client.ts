import { type JSONValue, parseButtonConfig } from "../../internal/browser/generated/protocol";
import type { ComponentContext, Mount } from "../../internal/browser/runtime/lifecycle";
import { registerButtonLoading } from "../../internal/browser/shared/button-loading";
import {
  notifyButtonParent,
  observeButtonParent,
  readButtonParent,
  readButtonParentDisabled,
} from "../../internal/browser/shared/button-parent";
import { validateCompactAttributes } from "../../internal/browser/shared/compact";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import {
  ownedState,
  projectOwnedStyle,
  styledLifecycle,
} from "../../internal/browser/shared/owned-styles";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  prepareSearchControl,
  validateSearchControl,
} from "../../internal/browser/shared/search-control";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import { registerTriggerControl } from "../../internal/browser/shared/trigger-control";
import { mountWave } from "../../internal/browser/shared/wave";
import loadingRules from "../../internal/schema/buttonstyles/rules.json";
import compactRules from "../../internal/schema/compactstyles/rules.json";
import { mountLoading, projectLoading, validateLoading } from "./loading";
import { mountRootTransition, projectRootTransition } from "./root-transition";
import { applyButtonParentSlot, mountButtonParentSlots } from "./slots";

function read(root: HTMLElement, context: ComponentContext) {
  const prefix = componentPrefix(root);
  const config = parseButtonConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (!(root instanceof HTMLButtonElement) && !(root instanceof HTMLAnchorElement))
    throw new Error("antgo: invalid button DOM");
  if (root instanceof HTMLAnchorElement !== (config.href !== undefined))
    throw Error("button: invalid link declaration");
  if (
    config.href !== undefined &&
    (Array.from(config.href).some((char) => [0, 9, 10, 13].includes(char.charCodeAt(0))) ||
      !["http:", "https:", "mailto:", "tel:"].includes(
        new URL(config.href, location.href).protocol,
      ))
  )
    throw Error("button: unsafe link target");
  validateCompactAttributes(root);
  validateDOMEvents(config.events);
  validateSearchControl(root);
  validateLoading(root);
  if (
    !!config.compactStyle !==
    (root instanceof HTMLButtonElement && root.hasAttribute("data-antgo-compact"))
  )
    throw Error("compact: inconsistent Button hook");
  if (config.delay < 0) throw new Error("antgo: invalid loading delay");
  for (const value of [root.dataset.antgoBtnHasContent, root.dataset.antgoBtnHasIcon]) {
    if (value !== "true" && value !== "false") throw Error("button: invalid content presence");
  }
  if (config.disabledWhen) context.models.condition(config.disabledWhen);
  if (config.loadingWhen) context.models.condition(config.loadingWhen);
  let styles: ReturnType<typeof prepareSemanticStyle> | undefined;
  if (config.semantics) {
    const staticState = config.semantics[0]?.key === "static";
    const disabledStates = config.disabled && !config.transientDisabled ? [true] : [false, true];
    let loadingStates = [config.loading && config.delay === 0];
    if (config.loading && config.delay > 0) loadingStates = [false, true];
    if (config.transientLoading) loadingStates = [false, true];
    const searchVariants = config.searchVariants ?? [""];
    const keys = disabledStates.flatMap((disabled) =>
      loadingStates.flatMap((loading) =>
        searchVariants.map((variant) => `${disabled}:${loading}:${variant}`),
      ),
    );
    if (
      (staticState && config.semantics.length !== 1) ||
      (!staticState &&
        (config.semantics.length !== keys.length ||
          config.semantics.some((state, index) => state.key !== keys[index]))) ||
      !config.semantics.some((state) => state.key === root.dataset.antgoButtonState) ||
      root.dataset.antgoSemanticOwner !== root.id ||
      root.dataset.antgoSemanticState !== root.dataset.antgoButtonState ||
      root.dataset.antgoButtonOwner !== root.id ||
      (config.searchVariants !== undefined &&
        !["antd", "standard"].includes(root.dataset.antgoSearchControl ?? "")) ||
      searchVariants.length === 0 ||
      new Set(searchVariants).size !== searchVariants.length ||
      searchVariants.some(
        (variant) => !["", "outlined", "borderless", "filled", "underlined"].includes(variant),
      )
    )
      throw Error("button: invalid root style ownership");
    const options = { ownedParts: true, ownerWeight: 6, namespace: "button" as const };
    styles = prepareSemanticStyle(root.id, config.semantics, ["root", "icon", "content"], options);
  }
  if (root.dataset.antgoSearchControl === "standard") {
    if (
      !config.searchAppearances ||
      config.searchAppearances.length !== config.searchVariants?.length ||
      config.searchAppearances.some(
        (entry, index) =>
          entry.searchVariant !== config.searchVariants?.[index] ||
          ![
            "default",
            "primary",
            "danger",
            "blue",
            "purple",
            "cyan",
            "green",
            "magenta",
            "pink",
            "red",
            "orange",
            "yellow",
            "volcano",
            "geekblue",
            "gold",
            "lime",
          ].includes(entry.color),
      )
    )
      throw Error("button: invalid Search appearance declarations");
  } else if (config.searchAppearances)
    throw Error("button: unexpected Search appearance declarations");
  return { config, prefix, styles };
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  read(root, context);
};
export function project(
  root: HTMLElement,
  snapshot: JSONValue | undefined,
  _context: ComponentContext,
  preserve: boolean,
): void {
  projectOwnedStyle(root, snapshot, _context, preserve);
  const previous = ownedState(snapshot);
  if (
    previous !== undefined &&
    (!isRecord(previous) || !("loadingState" in previous) || !("rootTransition" in previous))
  )
    throw Error("button: invalid snapshot");
  projectRootTransition(
    root,
    previous === undefined ? undefined : previous.rootTransition,
    preserve,
  );
  projectLoading(root, previous === undefined ? undefined : previous.loadingState, preserve);
}
export const mount: Mount = (root, context) =>
  styledLifecycle(root, context, (owner, register) => {
    const { config, prefix, styles } = read(root, context);
    register({
      component: "button",
      rules: loadingRules.component,
      extras: config.compactStyle ? [{ component: "compact", rules: compactRules.button }] : [],
    });
    if (styles) owner.cleanup(styles.mount(root));
    let disabled = config.disabled;
    let visibleLoading = root.dataset.antgoBtnLoadingVisible === "true";
    const updateIconOnly = () => {
      const active =
        root.dataset.antgoButtonFamily !== "floatbutton" &&
        root.dataset.antgoBtnHasContent === "false" &&
        (root.dataset.antgoBtnHasIcon === "true" || visibleLoading);
      root.dataset.antgoBtnIconOnly = String(active);
      context.themes.componentClass(root, `${prefix}-icon-only`, active);
    };
    const searchControl = prepareSearchControl(
      root,
      owner.signal,
      () => disabled || visibleLoading,
    );
    let wave: (() => void) | undefined;
    owner.cleanup(() => wave?.());
    const words = (value: string | undefined) => (value ?? "").split(/\s+/).filter(Boolean);
    const semanticUpdate = () => {
      const states = config.semantics;
      if (!states || states[0]?.key === "static") return;
      let variant = "";
      let searchClass = "";
      if (config.searchVariants) {
        const parent = root.parentElement;
        if (!parent?.dataset.antgoSearchState || !parent.dataset.antgoSearchPrefix)
          throw Error("button: missing cloned Search state");
        variant = parent.dataset.antgoSearchState.split(":").slice(1).join(":");
        searchClass = `${parent.dataset.antgoSearchPrefix}-btn`;
        if (variant) searchClass += `-${variant}`;
      }
      const appearance = config.searchAppearances?.find((entry) => entry.searchVariant === variant);
      if (config.searchAppearances && !appearance) throw Error("button: missing Search appearance");
      if (appearance) {
        root.dataset.antgoBtnColor = appearance.color;
        root.dataset.antgoBtnVariant = appearance.variant;
      }
      const key = `${disabled}:${visibleLoading}:${variant}`;
      const selected = states.find((state) => state.key === key);
      if (!selected) throw Error("button: missing finite semantic selection");
      root.dataset.antgoButtonState = key;
      root.dataset.antgoSemanticState = key;
      for (const part of ["root", "icon", "content"]) {
        const nodes =
          part === "root"
            ? [root]
            : Array.from(
                root.querySelectorAll<HTMLElement>(`[data-antgo-button-part="${part}"]`),
              ).filter((node) => node.dataset.antgoButtonPartOwner === root.id);
        const all = new Set(states.flatMap((state) => words(state.classNames[part])));
        for (const node of nodes) {
          const fixed = words(node.dataset.antgoButtonFixedClass);
          const selectedClasses = words(selected.classNames[part]);
          if (part === "root") {
            root.dataset.antgoCssVarCaller = [
              ...words(root.dataset.antgoButtonCallerClass),
              ...selectedClasses,
              searchClass,
            ].join(" ");
            if (root.dataset.antgoSearchControl === "antd")
              root.dataset.antgoSearchFixedClass = [...fixed, ...selectedClasses].join(" ");
            if (config.searchVariants) {
              const prefix = root.parentElement?.dataset.antgoSearchPrefix;
              if (!prefix) throw Error("button: missing Search prefix");
              for (const value of config.searchVariants) {
                if (!value) continue;
                const name = `${prefix}-btn-${value}`;
                context.themes.componentClass(
                  root,
                  name,
                  fixed.includes(name) || selectedClasses.includes(name) || value === variant,
                );
              }
            }
          }
          if (part === "root" && appearance) {
            for (const entry of config.searchAppearances ?? []) {
              const color = entry.color === "danger" ? "dangerous" : entry.color;
              for (const [name, active] of [
                [`${prefix}-color-${color}`, entry.color === appearance.color],
                [`${prefix}-variant-${entry.variant}`, entry.variant === appearance.variant],
              ] as const)
                context.themes.componentClass(
                  root,
                  name,
                  active || fixed.includes(name) || selectedClasses.includes(name),
                );
            }
          }
          for (const name of all) {
            const active =
              fixed.includes(name) ||
              selectedClasses.includes(name) ||
              words(node.dataset.antgoButtonMotionClasses).includes(name) ||
              searchClass === name ||
              (part === "root" && name === `${prefix}-loading` && visibleLoading);
            if (part === "root") context.themes.componentClass(node, name, active);
            else node.classList.toggle(name, active);
          }
        }
      }
    };
    const rootTransition = mountRootTransition(root);
    owner.cleanup(rootTransition.dispose);
    const loading = mountLoading(root, context, (visible) =>
      rootTransition.change(() => {
        visibleLoading = visible;
        context.themes.componentClass(root, `${prefix}-loading`, visible);
        root.dataset.antgoBtnLoadingVisible = String(visible);
        if (visible) root.setAttribute("aria-busy", "true");
        else root.removeAttribute("aria-busy");
        semanticUpdate();
        updateIconOnly();
      }),
    );
    owner.cleanup(loading.dispose);
    const applyLoading = (value: boolean) => {
      if (!config.transientLoading) throw Error("button: transient loading was not prepared");
      if (loading.transient() === value) return;
      const transition = rootTransition.snapshot();
      const restore = loading.setTransient(value);
      if (!restore) return;
      context.events.onRollback(() => {
        // A destroyed controller cannot restore a replacement with the same ID.
        if (!owner.signal.aborted) rootTransition.restore(transition, restore);
      });
    };
    visibleLoading = loading.visible();
    context.themes.componentClass(root, `${prefix}-loading`, visibleLoading);
    root.dataset.antgoBtnLoadingVisible = String(visibleLoading);
    if (visibleLoading) root.setAttribute("aria-busy", "true");
    else root.removeAttribute("aria-busy");
    const update = () =>
      rootTransition.change(() => {
        applyButtonParentSlot(root, config);
        disabled =
          (readButtonParentDisabled(root) ?? config.disabled) ||
          root.hasAttribute("data-antgo-form-pending") ||
          (config.disabledWhen !== undefined && context.models.condition(config.disabledWhen));
        root.toggleAttribute("data-antgo-disabled", disabled);
        if (root instanceof HTMLButtonElement) root.disabled = disabled;
        else if (root instanceof HTMLAnchorElement) {
          root.setAttribute("aria-disabled", String(disabled));
          context.themes.componentClass(
            root,
            `${prefix}-disabled`,
            disabled || words(root.dataset.antgoCssVarCaller).includes(`${prefix}-disabled`),
          );
          if (disabled) {
            root.removeAttribute("href");
            root.tabIndex = -1;
          } else {
            if (config.href === undefined) throw Error("button: missing link target");
            root.setAttribute("href", config.href);
            const tabIndex = root.dataset.antgoLinkTabindex;
            if (tabIndex === undefined) throw Error("button: missing link tab index");
            root.setAttribute("tabindex", tabIndex);
          }
        }
        semanticUpdate();
        updateIconOnly();
        if (config.loadingWhen) applyLoading(context.models.condition(config.loadingWhen));
        loading.update();
        mountButtonParentSlots(root, context);
        const variant = root.dataset.antgoBtnVariant || root.dataset.antgoBtnType;
        if (variant === "text" || variant === "link") {
          wave?.();
          wave = undefined;
        } else if (!wave) {
          wave = mountWave(root, "Button", context, owner.signal, () => disabled || visibleLoading);
        }
      });
    update();
    rootTransition.finish();
    owner.cleanup(observeButtonParent(root, update));
    root.addEventListener("antgo:button-refresh", update, { signal: owner.signal });
    owner.cleanup(context.models.subscribe(update, [config.disabledWhen, config.loadingWhen]));
    const acceptsClick = (event: Event) => {
      if (root.dataset.antgoSearchControl !== undefined) return searchControl.accepts(event);
      return !disabled && !visibleLoading;
    };
    owner.cleanup(registerTriggerControl(root, { click: acceptsClick }));
    root.addEventListener(
      "click",
      (event) => {
        if (!acceptsClick(event)) {
          event.preventDefault();
          return;
        }
        const parent = readButtonParent(root),
          binding = config.onClick,
          source =
            parent && binding
              ? context.events.captureSource(parent.owner, root, binding.targets)
              : undefined;
        if (!parent?.afterClick) notifyButtonParent(root, event);
        if (binding) {
          if (!(event instanceof MouseEvent)) throw new Error("antgo: click must be a MouseEvent");
          const data = {
            altKey: event.altKey,
            ctrlKey: event.ctrlKey,
            metaKey: event.metaKey,
            shiftKey: event.shiftKey,
            button: event.button,
          };
          if (parent && source)
            context.events.emitOwned(parent.owner, source, "button.click", binding, data);
          else context.events.emit(root, "button.click", binding, data);
        }
        if (parent?.afterClick) notifyButtonParent(root, event);
      },
      { signal: owner.signal },
    );
    mountDOMEvents(
      root,
      config.events,
      context,
      owner.signal,
      (listener, event) => listener.type !== "click" || listener.capture || acceptsClick(event),
    );
    searchControl.attach();
    owner.cleanup(registerButtonLoading(root, applyLoading));
    return {
      update,
      // Local loading tasks and model actions share the native transaction
      // checkpoint. Restore only presentation here, without reentering loading.
      native: {
        snapshot: rootTransition.nativeSnapshot,
        restore: rootTransition.nativeRestore,
      },
      // An overlay's native rollback already restores the original button and
      // its active curves. Only a portable snapshot needs exact static opacity.
      snapshot: (mode): JSONValue => {
        const loadingState = loading.snapshot();
        if (mode === "native") return { loadingState, nativeRoot: true };
        return { loadingState, rootTransition: rootTransition.snapshot() };
      },
      restore: (state) => {
        if (!isRecord(state) || !("loadingState" in state))
          throw new Error("antgo: invalid button snapshot");
        const loadingState = state.loadingState;
        if (state.nativeRoot === true) loading.restore(loadingState);
        else if ("rootTransition" in state)
          rootTransition.restore(state.rootTransition, () => loading.restore(loadingState));
        else throw new Error("antgo: missing button transition snapshot");
        mountButtonParentSlots(root, context);
      },
    };
  });
