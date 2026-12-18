import { type JSONValue, parseFloatGroupConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { createPopupMotion } from "../../internal/browser/shared/css-motion";
import { isRecord } from "../../internal/browser/shared/schema";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import {
  clickData,
  hasControl,
  projectStyle,
  registerControl,
  styleOwner,
  tokens,
  visualChange,
} from "./common";
import { forgetTriggerIcons, setTriggerIcon } from "./trigger-icons";

const parts = [
  "root",
  "list",
  "item",
  "itemIcon",
  "itemContent",
  "trigger",
  "triggerIcon",
  "triggerContent",
];
function motionNames(prefix: string): string[] {
  const name = `${prefix}-group-list-motion`;
  return [
    name,
    ...["appear", "enter", "leave"].flatMap((phase) => [
      `${name}-${phase}`,
      ...["prepare", "start", "active", "activated"].map((step) => `${name}-${phase}-${step}`),
    ]),
  ];
}
function read(root: HTMLElement, context: ComponentContext) {
  const config = parseFloatGroupConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (
    !(root instanceof HTMLDivElement) ||
    root.dataset.antgoFloatKind !== "group" ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoSemanticState !== "static" ||
    config.semantics.length !== 1 ||
    config.semantics[0]?.key !== "static"
  )
    throw Error("floatbutton: invalid Group root");
  const cache = [...root.children].find(
    (node) => node instanceof HTMLTemplateElement && node.dataset.antgoFloatListSource === "true",
  );
  if (!(cache instanceof HTMLTemplateElement))
    throw Error("floatbutton: missing Group list source");
  const list = [...root.children, ...cache.content.children].find(
    (node) => node.id === `${root.id}-list`,
  );
  if (!(list instanceof HTMLElement) && config.shape !== "square")
    throw Error("floatbutton: missing Group list");
  const state = config.semantics[0];
  prepareSemanticStyle(root.id, config.semantics, parts, { ownedParts: true, ownerWeight: 4 });
  const rootState = {
    key: "static",
    classNames: { root: state.classNames.root ?? "" },
    styles: state.styles.filter((style) => style.part === "root"),
  };
  const styles = prepareSemanticStyle(root.id, [rootState], ["root"], {
    ownedParts: true,
    ownerWeight: 4,
  });
  if (config.openWhen && (config.binding || !config.controlled))
    throw Error("floatbutton: invalid Group OpenWhen owner");
  const currentProp = (): boolean | undefined => {
    if (config.openWhen) return context.models.condition(config.openWhen);
    if (!config.binding) return config.controlled ? config.open : undefined;
    const source = context.models.source(config.binding);
    if (
      source.codec.kind !== "boolean" ||
      source.codec.nullable ||
      typeof source.value !== "boolean"
    )
      throw Error("floatbutton: Group Bind requires a present boolean");
    return source.value;
  };
  currentProp();
  const trigger = config.triggerID
    ? root.querySelector<HTMLElement>(`#${CSS.escape(config.triggerID)}`)
    : null;
  if (config.trigger !== "" && (!(trigger instanceof HTMLElement) || !root.contains(trigger)))
    throw Error("floatbutton: missing Group trigger");
  return {
    config,
    cache,
    list: list instanceof HTMLElement ? list : null,
    styles,
    currentProp,
    trigger: trigger as HTMLElement | null,
  };
}

export function validate(root: HTMLElement, context: ComponentContext): void {
  read(root, context);
}
function booleanValue(raw: unknown): boolean | undefined {
  const value = readComputed(raw);
  if (value !== undefined && typeof value !== "boolean")
    throw Error("floatbutton: invalid Group state");
  return value;
}

export function project(
  root: HTMLElement,
  previous: unknown,
  context: ComponentContext,
  preserve: boolean,
): void {
  const c = read(root, context);
  projectStyle(root, previous, preserve);
  if (root.isConnected && hasControl(root)) return;
  let inner: boolean | undefined = false;
  const prop = c.currentProp();
  const signal = new AbortController();
  const motion = createPopupMotion({
    signal: signal.signal,
    name: () => `${c.config.prefix}-group-list-motion`,
    enabled: () => true,
    appear: () => true,
    commit: (action) => action(),
  });
  if (preserve) {
    if (!isRecord(previous) || previous.kind !== "group")
      throw Error("floatbutton: invalid Group snapshot");
    inner = booleanValue(previous.inner);
    if (!Object.is(booleanValue(previous.prop), prop)) inner = prop;
    motion.restore(previous.motion);
  }
  const open = Boolean(prop === undefined ? inner : prop);
  motion.sync(open);
  const shown = c.config.trigger === "" || motion.displayed();
  if (c.list) {
    if (shown) {
      if (c.list.parentNode !== root) root.insertBefore(c.list, c.cache);
    } else if (c.list.parentNode !== c.cache.content) c.cache.content.append(c.list);
  }
  if (c.trigger) setTriggerIcon(root, c.trigger, open);
  if (c.list) {
    const base = new Set(tokens(c.list.dataset.antgoFloatListBase ?? ""));
    for (const name of motionNames(c.config.prefix))
      if (!base.has(name)) c.list.classList.remove(name);
    for (const name of motion.classes()) c.list.classList.add(name);
  }
  motion.dispose();
  signal.abort();
}

export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const c = read(root, context),
      { config, list, cache, trigger } = c;
    owner.cleanup(c.styles.mount(root));
    const style = styleOwner(
      root,
      config,
      context,
      owner.signal,
      root.dataset.antgoFloatCallerClass ?? "",
    );
    context.events.devWarning(root, config.warnings);
    let inner: boolean | undefined = false,
      lastProp = c.currentProp(),
      ready = false,
      first = true,
      applying = false,
      pending = false;
    const base = new Set(tokens(list?.dataset.antgoFloatListBase ?? ""));
    let motionClasses = new Set(
      list
        ? [...list.classList].filter(
            (name) => motionNames(config.prefix).includes(name) && !base.has(name),
          )
        : [],
    );
    const rawOpen = () => {
      const prop = c.currentProp();
      return prop === undefined ? inner : prop;
    };
    const motion = createPopupMotion({
      signal: owner.signal,
      name: () => `${config.prefix}-group-list-motion`,
      enabled: () =>
        context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token.motion !== false,
      appear: () => first,
      commit: (action) => mutate(action),
    });
    owner.cleanup(() => motion.dispose());
    owner.cleanup(() => forgetTriggerIcons(root));
    const save = () => ({
      kind: "group",
      inner: computedValue(inner),
      prop: computedValue(lastProp),
      motion: motion.snapshot(),
      zeroRuntime: style.snapshot(),
    });
    const exact = (raw: unknown) => {
      if (!isRecord(raw) || raw.kind !== "group")
        throw Error("floatbutton: invalid Group snapshot");
      inner = booleanValue(raw.inner);
      lastProp = booleanValue(raw.prop);
      motion.restore(raw.motion);
      style.restore(raw.zeroRuntime);
    };
    const paint = () => {
      const prop = c.currentProp();
      if (!Object.is(prop, lastProp)) {
        inner = prop;
        lastProp = prop;
      }
      const open = Boolean(rawOpen());
      motion.sync(open);
      const shown = config.trigger === "" || motion.displayed(),
        was = list?.parentNode === root;
      if (list && shown && !was) {
        root.insertBefore(list, cache);
        if (ready) context.mountOwned(list);
      }
      if (list && !shown && was) {
        if (ready) context.destroyOwned(list);
        cache.content.append(list);
      }
      if (trigger) setTriggerIcon(root, trigger, open);
      const names = new Set(motion.classes());
      if (list) {
        for (const name of motionClasses)
          if (!names.has(name) && !base.has(name)) context.themes.componentClass(list, name, false);
        for (const name of names) context.themes.componentClass(list, name, true);
      }
      motionClasses = names;
      if (shown && list) {
        motion.bind(list);
        motion.afterPaint();
      }
      root.dataset.antgoFloatOpen = String(open);
    };
    function mutate(work?: () => void) {
      if (applying) {
        if (work) throw Error("floatbutton: reentrant Group event");
        pending = true;
        return;
      }
      let action = work;
      do {
        pending = false;
        const prior = save();
        applying = true;
        try {
          visualChange(
            root,
            list ? [list] : [],
            context,
            () => exact(prior),
            () => {
              action?.();
              paint();
            },
          );
        } finally {
          applying = false;
        }
        action = undefined;
      } while (pending);
    }
    const request = (next: boolean) => {
      if (config.disabled || (config.openWhen && !config.onOpenChange) || rawOpen() === next)
        return;
      mutate(() => {
        if (!config.openWhen) inner = next;
        if (config.binding) context.models.write(config.binding, next);
        if (config.onOpenChange)
          context.events.emit(root, "floatbutton.openChange", config.onOpenChange, next);
      });
    };
    const safely = (action: () => void) => {
      try {
        action();
      } catch (error) {
        context.report(error);
      }
    };
    owner.cleanup(
      registerControl(root, (button, event) => {
        if (!trigger || button !== trigger) throw Error("floatbutton: trigger owner mismatch");
        if (config.trigger === "click") request(!rawOpen());
        if (config.onClick)
          context.events.emit(root, "floatbutton.group.click", config.onClick, clickData(event));
      }),
    );
    if (config.trigger === "hover") {
      root.addEventListener("mouseenter", () => safely(() => request(true)), {
        signal: owner.signal,
      });
      root.addEventListener("mouseleave", () => safely(() => request(false)), {
        signal: owner.signal,
      });
    }
    if (config.trigger === "click")
      document.addEventListener(
        "click",
        (event) => {
          if (event.target instanceof Node && !root.contains(event.target))
            safely(() => request(false));
        },
        { capture: true, signal: owner.signal },
      );
    paint();
    first = false;
    if (config.binding || config.openWhen)
      owner.cleanup(context.models.subscribe(() => mutate(), [config.binding, config.openWhen]));
    const restore = (raw: JSONValue) => {
      exact(raw);
      const prop = c.currentProp();
      if (!Object.is(prop, lastProp)) {
        inner = prop;
        lastProp = prop;
      }
      mutate();
    };
    return {
      update: () => {
        style.update();
        mutate();
      },
      afterMount: () => {
        ready = true;
      },
      snapshot: save,
      restore,
      native: {
        snapshot: save,
        restore: (raw) => {
          exact(raw);
          paint();
        },
      },
    };
  });
