import { type JSONValue, parseStepsConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
  type Mounted,
} from "../../internal/browser/runtime/lifecycle";
import { readNumberBinding } from "../../internal/browser/shared/binding";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import {
  domSnapshot,
  mountDOMEvents,
  mountElementDOMEvents,
  validateDOMEvents,
} from "../../internal/browser/shared/dom-events";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { equalJSON } from "../../internal/browser/shared/json";
import { mountedScreens } from "../../internal/browser/shared/mounted-screens";
import { validateBreakpoints, validateQueries } from "../../internal/browser/shared/responsive";
import { isRecord } from "../../internal/browser/shared/schema";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import { logicalValue, storedValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { mountWave } from "../../internal/browser/shared/wave";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/stepsstyles/rules.json";
import { plan } from "./logic";

const itemParts = [
  "root",
  "wrapper",
  "icon",
  "section",
  "header",
  "title",
  "subtitle",
  "content",
  "rail",
];
const statuses = ["wait", "process", "finish", "error"];
const tokens = (value: string) => value.split(/\s+/).filter(Boolean);

function read(root: HTMLElement, context: ComponentContext) {
  const config = parseStepsConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  const prefix = componentPrefix(root);
  if (
    root.localName !== config.rootTag ||
    root.dataset.antgoComponent !== config.component ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoReset !== "false" ||
    root.dataset.antgoStepsBaseclass === undefined
  )
    throw Error("steps: invalid root");
  validateQueries(config.queries);
  validateDOMEvents(config.events);
  if (config.items.length !== config.input.items.length)
    throw Error("steps: inconsistent source count");
  if (config.binding && !equalJSON(config.valueCodec, context.models.source(config.binding).codec))
    throw Error("steps: inconsistent binding codec");
  const current = () => {
    if (!config.binding) return config.input.current;
    const value = logicalValue(config.valueCodec, context.models.source(config.binding).value);
    if (value === undefined) return 0;
    if (typeof value !== "number" || !Number.isFinite(value))
      throw Error("steps: Current binding requires a finite number");
    return value;
  };
  const items = () => {
    if (!config.itemCountBinding) return config.input.items;
    const count = readNumberBinding(context.models, config.itemCountBinding);
    if (!Number.isInteger(count) || count < 0 || count > config.input.items.length)
      throw Error("steps: invalid item count");
    return config.input.items.slice(0, count);
  };
  items();
  current();
  const hidden = [...root.children].find(
    (node) => node instanceof HTMLTemplateElement && node.dataset.antgoStepsHidden === "true",
  );
  const defaults = [...root.children].find(
    (node) =>
      node instanceof HTMLTemplateElement && node.hasAttribute("data-antgo-steps-default-icons"),
  );
  if (!(hidden instanceof HTMLTemplateElement) || !(defaults instanceof HTMLTemplateElement))
    throw Error("steps: missing finite sources");
  const parts = ["root"];
  const names = Array.from({ length: config.items.length }, (_, i) => `item-${i}`).concat([
    "item-ellipsis-0",
    "item-ellipsis-1",
  ]);
  for (const name of names) for (const part of itemParts) parts.push(`${name}-${part}`);
  const states = new Map(config.semantics.map((state) => [state.key, state]));
  if (
    states.size !== config.semantics.length ||
    !states.size ||
    [...states.keys()].some((name) => name !== "horizontal" && name !== "vertical")
  )
    throw Error("steps: invalid semantic states");
  const sources = new Map<
    string,
    {
      root: HTMLElement;
      nodes: Node[];
      index: number;
      slot: number;
      base: Set<string>;
      emptyHeader: boolean;
      custom: boolean;
    }
  >();
  for (const node of [...root.children, ...hidden.content.children]) {
    if (!(node instanceof HTMLElement) || !node.hasAttribute("data-antgo-steps-source-index"))
      continue;
    if (node.localName !== config.itemTag) throw Error("steps: invalid item tag");
    const index = Number(node.dataset.antgoStepsSourceIndex);
    let slot = -1,
      key = String(index);
    if (index === -1) {
      slot = Number(node.dataset.antgoStepsEllipsisSlot);
      if (slot !== 0 && slot !== 1) throw Error("steps: invalid ellipsis source");
      key = `ellipsis-${slot}`;
    } else if (!Number.isInteger(index) || index < 0 || index >= config.items.length)
      throw Error("steps: invalid source index");
    if (sources.has(key) || node.dataset.antgoStepsBaseclass === undefined)
      throw Error("steps: duplicate or incomplete source");
    const nodes: Node[] = [node],
      tooltip = node.dataset.antgoTooltipTrigger;
    if (tooltip) {
      const next = node.nextElementSibling;
      if (!(next instanceof HTMLTemplateElement) || next.id !== tooltip)
        throw Error("steps: missing inline Tooltip source");
      nodes.push(next);
    }
    sources.set(key, {
      root: node,
      nodes,
      index,
      slot,
      base: new Set(tokens(node.dataset.antgoStepsBaseclass)),
      emptyHeader: node.classList.contains(`${prefix}-item-empty-header`),
      custom: node.dataset.antgoStepsCustomIcon === "true",
    });
  }
  if (sources.size !== config.items.length + 2) throw Error("steps: incomplete source set");
  const semanticNodes: { node: HTMLElement; part: string; base: Set<string> }[] = [];
  for (const source of sources.values()) {
    for (const node of [
      source.root,
      ...source.root.querySelectorAll<HTMLElement>("[data-antgo-semantic-part-owner]"),
    ]) {
      if (node.dataset.antgoSemanticPartOwner !== root.id) continue;
      const actual = node.dataset.antgoSemanticPart ?? "";
      const part = node.dataset.antgoStepsSemanticSource ?? actual;
      if (
        !parts.includes(part) ||
        node.dataset.antgoStepsBaseclass === undefined ||
        (actual !== part && (!part.endsWith("-icon") || !actual.startsWith(`${part}-`)))
      )
        throw Error("steps: invalid semantic target");
      semanticNodes.push({ node, part, base: new Set(tokens(node.dataset.antgoStepsBaseclass)) });
    }
  }
  const icons = new Map<string, HTMLTemplateElement>();
  for (const node of defaults.content.children) {
    if (
      !(node instanceof HTMLTemplateElement) ||
      !node.dataset.antgoStepsIconKind ||
      icons.has(node.dataset.antgoStepsIconKind)
    )
      throw Error("steps: invalid default icon cache");
    icons.set(node.dataset.antgoStepsIconKind, node);
  }
  for (const name of ["number", "finish", "error"])
    if (!icons.has(name)) throw Error("steps: missing default icon");
  for (const item of config.items) validateDOMEvents(item.events);
  const styles = prepareSemanticStyle(root.id, config.semantics, parts, {
    ownedParts: true,
    ownerWeight: 8,
  });
  return { config, prefix, current, items, hidden, sources, semanticNodes, states, styles, icons };
}
type Read = ReturnType<typeof read>;
type Source = Read["sources"] extends Map<string, infer S> ? S : never;

function desired(c: Read, xs: boolean) {
  const scene = plan({ ...c.config.input, items: c.items(), current: c.current(), xs });
  let gap = 0;
  const entries = scene.display.map((item) => {
    const key = item.sourceIndex < 0 ? `ellipsis-${gap++}` : String(item.sourceIndex);
    const source = c.sources.get(key);
    if (!source) throw Error("steps: planned source is missing");
    return { source, item };
  });
  return { scene, entries };
}
function place(root: HTMLElement, c: Read, entries: ReturnType<typeof desired>["entries"]) {
  const visible = new Set(entries.map(({ source }) => source));
  for (const source of c.sources.values()) {
    source.root.dataset.antgoStepsLast = String(source === entries.at(-1)?.source);
    if (visible.has(source)) continue;
    for (const node of source.nodes)
      if (node.parentNode !== c.hidden.content) c.hidden.content.append(node);
  }
  let anchor: ChildNode = c.hidden;
  for (const node of entries.flatMap(({ source }) => source.nodes).reverse()) {
    if (node.parentNode !== root || node.nextSibling !== anchor) root.insertBefore(node, anchor);
    anchor = node as ChildNode;
  }
}

export const validate = (root: HTMLElement, context: ComponentContext): void => {
  read(root, context);
};
export const project = (
  root: HTMLElement,
  previous: unknown,
  context: ComponentContext,
  preserve: boolean,
): void => {
  const c = read(root, context);
  place(root, c, desired(c, false).entries);
  if (!preserve) return;
  if (!isRecord(previous) || typeof previous.zeroRuntime !== "boolean")
    throw Error("steps: invalid preserved style mode");
  root.dataset.antgoStepsZeroPreserved = String(previous.zeroRuntime);
};

export const mount: Mount = (root, context) => mountWithStyle(root, context);

// Component-family adapters share this lifecycle and add their structural CSS.
export const mountWithStyle = (
  root: HTMLElement,
  context: ComponentContext,
  additionalStyle?: (hash: string, variablePrefix: string, rootPrefix: string) => void,
): Mounted =>
  lifecycle((owner) => {
    const c = read(root, context),
      { config, prefix } = c;
    owner.cleanup(c.styles.mount(root));
    const scope = () => context.themes.graph.require(root.dataset.antgoTheme ?? "");
    const preserved = root.dataset.antgoStepsZeroPreserved;
    if (preserved !== undefined && preserved !== "true" && preserved !== "false")
      throw Error("steps: invalid style mode");
    let zero =
      preserved === undefined
        ? (scope().result.effective.zeroRuntime ?? false)
        : preserved === "true";
    delete root.dataset.antgoStepsZeroPreserved;
    let xs = false,
      currentState = root.dataset.antgoSemanticState ?? "";
    let mounted = false;
    const knownParts = new Map<HTMLElement, Set<string>>();
    const initialState = c.states.get(currentState);
    if (!initialState) throw Error("steps: missing initial semantic state");
    for (const { node, part } of c.semanticNodes)
      knownParts.set(node, new Set(tokens(initialState.classNames[part] ?? "")));
    const rootCaller = new Set(tokens(root.dataset.antgoCssVarCaller ?? ""));
    const rootBase = tokens(root.dataset.antgoStepsBaseclass ?? "").filter(
      (name) =>
        ![
          `${prefix}-horizontal`,
          `${prefix}-vertical`,
          `${prefix}-title-horizontal`,
          `${prefix}-title-vertical`,
          `${prefix}-max-count`,
        ].includes(name) || rootCaller.has(name),
    );
    const iconKinds = new Map<HTMLElement, string>();
    const activeSources = () =>
      new Set([...c.sources.values()].filter((source) => source.root.parentNode === root));
    let visible = activeSources();
    const toggle = (source: Source, name: string, enabled: boolean, semantic: Set<string>) => {
      source.root.classList.toggle(name, enabled || source.base.has(name) || semantic.has(name));
    };
    const apply = () => {
      const { scene, entries } = desired(c, xs),
        next = new Set(entries.map(({ source }) => source));
      const leaving = [...visible].filter((source) => !next.has(source));
      const entering = [...next].filter((source) => !visible.has(source));
      const focus = captureFocus();
      const undoRoot = checkpointDOM(root),
        undoHidden = checkpointDOM(c.hidden.content);
      const oldStates = new Map(knownParts),
        oldIcons = new Map(iconKinds),
        oldVisible = visible;
      const savedChildren = leaving.map((source) => ({
        source,
        data: context.captureTree(source.root),
        tooltip: source.nodes
          .slice(1)
          .map((node) => ({ node, data: context.captureTree(node as ParentNode) })),
      }));
      const order = context.themes.styleOrder(),
        publication = context.events.publication();
      try {
        if (mounted)
          for (const source of leaving)
            for (const node of source.nodes) context.destroyOwned(node as ParentNode);
        place(root, c, entries);
        const state = c.states.get(scene.orientation);
        if (!state) throw Error("steps: missing layout semantic state");
        root.dataset.antgoSemanticState = scene.orientation;
        currentState = scene.orientation;
        const s = scope(),
          hash = styleHashClass(
            s.namespace.prefix,
            s.result.effective.hashed ?? true,
            context.themes.development,
          );
        const classes = [
          ...rootBase,
          ...(scene.canApplyMaxCount ? [`${prefix}-max-count`] : []),
          `${prefix}-${scene.orientation}`,
          `${prefix}-title-${scene.titlePlacement}`,
          state.classNames.root ?? "",
          hash,
        ];
        root.className = [...classes, s.namespace.key].filter(Boolean).join(" ");
        root.dataset.antgoCssVarUser = classes.filter(Boolean).join(" ");
        for (const { node, part, base } of c.semanticNodes) {
          const before = knownParts.get(node) ?? new Set<string>(),
            after = new Set(tokens(state.classNames[part] ?? ""));
          for (const name of before)
            if (!after.has(name) && !base.has(name)) node.classList.remove(name);
          for (const name of base) node.classList.add(name);
          for (const name of after) node.classList.add(name);
          knownParts.set(node, after);
        }
        for (const { source, item } of entries) {
          const part =
            source.index >= 0 ? `item-${source.index}-root` : `item-ellipsis-${source.slot}-root`;
          const sem = new Set(tokens(state.classNames[part] ?? ""));
          for (const status of statuses)
            toggle(source, `${prefix}-item-${status}`, status === item.status, sem);
          toggle(source, `${prefix}-item-active`, item.active, sem);
          if (source.index < 0) {
            source.root.dataset.antgoStepsPreviousIndex = String(item.previousIndex);
            source.root.dataset.antgoStepsNextIndex = String(item.nextIndex);
          }
          const rail = source.root.querySelector<HTMLElement>(
            `[data-antgo-semantic-part="${part.replace(/-root$/, "-rail")}"]`,
          );
          if (rail) {
            if (config.itemCountBinding) rail.hidden = source === entries.at(-1)?.source;
            for (const status of statuses) rail.classList.remove(`${prefix}-item-rail-${status}`);
            rail.classList.add(
              `${prefix}-item-rail-${config.railFollowPrevStatus ? item.status : item.nextStatus}`,
            );
          }
          const meta = config.items[source.index];
          if (
            source.index < 0 ||
            !meta ||
            source.custom ||
            meta.iconRenderable ||
            scene.type === "dot" ||
            scene.type === "inline"
          )
            continue;
          const icon = source.root.querySelector<HTMLElement>(
            `[data-antgo-semantic-part="item-${source.index}-icon"]`,
          );
          if (!icon) throw Error("steps: missing default icon wrapper");
          let kind = "number";
          if (item.status === "finish" || item.status === "error") kind = item.status;
          else if (item.status === "process" && scene.percent !== undefined) kind = "progress";
          if (iconKinds.get(icon) !== kind) {
            const template = c.icons.get(kind);
            if (!template) throw Error("steps: missing planned icon");
            icon.replaceChildren(template.content.cloneNode(true));
            iconKinds.set(icon, kind);
          }
          for (const number of icon.querySelectorAll<HTMLElement>("[data-antgo-steps-number]")) {
            const text = String(item.index + 1);
            if (number.textContent !== text) number.textContent = text;
          }
        }
        if (mounted)
          for (const source of entering)
            for (const node of source.nodes) context.mountOwned(node as ParentNode);
        visible = next;
        if (focus?.element.isConnected && document.activeElement !== focus.element)
          restoreFocus(focus);
      } catch (error) {
        const errors: unknown[] = [error];
        const attempt = (run: () => void) => {
          try {
            run();
          } catch (rollback) {
            errors.push(rollback);
          }
        };
        if (mounted)
          for (const source of entering)
            for (const node of source.nodes)
              attempt(() => context.destroyOwned(node as ParentNode));
        attempt(undoRoot);
        attempt(undoHidden);
        visible = oldVisible;
        knownParts.clear();
        iconKinds.clear();
        for (const [node, value] of oldStates) knownParts.set(node, value);
        for (const [node, value] of oldIcons) iconKinds.set(node, value);
        if (mounted)
          for (const saved of savedChildren) {
            attempt(() => context.mountOwned(saved.source.root));
            attempt(() => context.restoreTree(saved.source.root, saved.data));
            for (const tooltip of saved.tooltip) {
              attempt(() => context.mountOwned(tooltip.node as ParentNode));
              attempt(() => context.restoreTree(tooltip.node as ParentNode, tooltip.data));
            }
          }
        attempt(() => context.themes.restoreStyleOrder(order));
        attempt(() => restoreFocus(focus));
        attempt(() => publication.rollback());
        if (errors.length > 1) throw new AggregateError(errors, "steps: layout rollback failed");
        throw error;
      }
      publication.commit();
    };
    // Mounting newly visible children refreshes the shared models synchronously.
    // Finish this projection before consuming notifications from those mounts.
    let rendering = false,
      pending = false;
    const render = () => {
      pending = true;
      if (rendering) return;
      rendering = true;
      try {
        while (pending) {
          pending = false;
          apply();
        }
      } finally {
        rendering = false;
      }
    };
    mountDOMEvents(root, config.events, context, owner.signal);
    for (const source of c.sources.values()) {
      const meta = config.items[source.index];
      if (!meta) continue;
      mountElementDOMEvents(source.root, root, meta.events, context, owner.signal);
      const hasChange = config.binding !== undefined || config.onChange !== undefined;
      const clickable = !meta.disabled && (hasChange || meta.onClick !== undefined);
      if (clickable) {
        source.root.addEventListener(
          "click",
          (event) => {
            const previous = c.current(),
              next = config.input.initial + source.index;
            if (meta.onClick)
              context.events.emit(
                root,
                `steps.item.${source.index}.click`,
                meta.onClick,
                domSnapshot(source.root, event),
              );
            if (!hasChange || next === previous) return;
            try {
              if (config.binding)
                context.models.write(config.binding, storedValue(config.valueCodec, next));
              if (config.onChange) context.events.emit(root, "steps.change", config.onChange, next);
            } catch (error) {
              context.report(error);
            }
          },
          { signal: owner.signal },
        );
        source.root.addEventListener(
          "keydown",
          (event) => {
            if (event.target !== source.root || (event.key !== "Enter" && event.key !== " "))
              return;
            event.preventDefault();
            source.root.click();
          },
          { signal: owner.signal },
        );
      }
      owner.cleanup(
        mountWave(
          source.root,
          "Steps",
          context,
          owner.signal,
          () => meta.disabled || !hasChange,
          root,
          () => (config.variant === "filled" ? "color" : null),
        ),
      );
    }
    const media = mountedScreens(
      context.themes,
      () => scope().result.token,
      config.input.responsive,
      (screens) => {
        xs = screens.xs === true;
        render();
      },
    );
    owner.cleanup(media.dispose);
    const theme = () => {
      const s = scope();
      const hash = styleHashClass(
        s.namespace.prefix,
        s.result.effective.hashed ?? true,
        context.themes.development,
      );
      if (!zero)
        activateStructuralStyle(
          "steps",
          rules.component,
          prefix,
          hash,
          s.namespace.prefix,
          context,
          config.rootPrefix,
        );
      if (!zero) additionalStyle?.(hash, s.namespace.prefix, config.rootPrefix);
      if (config.input.responsive) validateBreakpoints(s.result.token);
      media.start();
      render();
    };
    theme();
    mounted = true;
    if (config.binding || config.itemCountBinding)
      owner.cleanup(context.models.subscribe(render, [config.binding, config.itemCountBinding]));
    context.themes.observe(root, theme, { signal: owner.signal, tokens: ["screen*"] });
    context.events.devWarning(root, config.warnings);
    return {
      update: render,
      snapshot: () => ({ zeroRuntime: zero, queries: media.snapshot() }),
      restore: (raw: JSONValue) => {
        if (!isRecord(raw) || typeof raw.zeroRuntime !== "boolean")
          throw Error("steps: invalid snapshot");
        zero = raw.zeroRuntime;
        media.restore(raw.queries);
        theme();
      },
    };
  });
