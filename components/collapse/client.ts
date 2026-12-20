import {
  type CollapseConfig,
  type JSONValue,
  parseCollapseConfig,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  type InstanceSnapshot,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { createHeightMotion } from "../../internal/browser/shared/height-motion";
import { equalJSON } from "../../internal/browser/shared/json";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  ownMutableStyle,
  prepareSemanticStyle,
  quote,
} from "../../internal/browser/shared/semantic-styles";
import { logicalValue, storedValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/collapsestyles/rules.json";
import { isActive, nextKeys, normalizeKeys } from "./logic";

type PanelSaved = {
  key: string;
  visited: boolean;
  active: boolean;
  present: boolean;
  icon: boolean;
  motion: JSONValue;
};
type Saved = {
  version: 1;
  inner: string[];
  controlled: boolean;
  zeroRuntime: boolean;
  panels: PanelSaved[];
};
function saved(raw: unknown): Saved {
  if (
    !isRecord(raw) ||
    Object.keys(raw).sort().join() !== "controlled,inner,panels,version,zeroRuntime" ||
    raw.version !== 1 ||
    typeof raw.controlled !== "boolean" ||
    typeof raw.zeroRuntime !== "boolean" ||
    !Array.isArray(raw.inner) ||
    raw.inner.some((key) => typeof key !== "string") ||
    !Array.isArray(raw.panels)
  )
    throw Error("collapse: invalid snapshot");
  const keys = new Set<string>();
  const panels = raw.panels.map((value): PanelSaved => {
    if (
      !isRecord(value) ||
      Object.keys(value).sort().join() !== "active,icon,key,motion,present,visited" ||
      typeof value.key !== "string" ||
      keys.has(value.key) ||
      typeof value.visited !== "boolean" ||
      typeof value.active !== "boolean" ||
      typeof value.present !== "boolean" ||
      typeof value.icon !== "boolean" ||
      !isRecord(value.motion)
    )
      throw Error("collapse: invalid panel snapshot");
    keys.add(value.key);
    return value as PanelSaved;
  });
  return {
    version: 1,
    inner: raw.inner as string[],
    controlled: raw.controlled,
    zeroRuntime: raw.zeroRuntime,
    panels,
  };
}
function read(root: HTMLElement) {
  const prefix = componentPrefix(root),
    config = parseCollapseConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (
    !(root instanceof HTMLDivElement) ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoSemanticState !== "static" ||
    root.dataset.antgoReset !== "false" ||
    config.semantics.length !== 1 ||
    config.semantics[0]?.key !== "static"
  )
    throw Error("collapse: invalid root");
  validateDOMEvents(config.events);
  const items = [...root.querySelectorAll<HTMLElement>(":scope > [data-antgo-collapse-item]")];
  if (items.length !== config.items.length) throw Error("collapse: item count mismatch");
  const parts = ["root"];
  const panels = items.map((item, index) => {
    const data = config.items[index];
    if (
      !data ||
      item.dataset.antgoCollapseItem !== String(index) ||
      item.dataset.antgoSemanticPartOwner !== root.id ||
      !["", "header", "icon", "disabled"].includes(data.collapsible)
    )
      throw Error("collapse: invalid item");
    validateDOMEvents(data.events);
    for (const name of ["root", "header", "title", "body", "icon"])
      parts.push(`item-${index}-${name}`);
    const header = item.querySelector<HTMLElement>(":scope > [data-antgo-collapse-header]"),
      source = item.querySelector<HTMLTemplateElement>(
        ":scope > template[data-antgo-collapse-source]",
      );
    if (
      !header ||
      header.dataset.antgoCollapseHeader !== String(index) ||
      !(source instanceof HTMLTemplateElement) ||
      source.dataset.antgoCollapseSource !== String(index)
    )
      throw Error("collapse: missing panel source/header");
    validatePreparedContent(source.content);
    if (
      source.content.children.length !== 1 ||
      source.content.firstElementChild?.getAttribute("data-antgo-collapse-panel") !== String(index)
    )
      throw Error("collapse: invalid panel source");
    const marker = [...header.childNodes].find(
      (node) => node.nodeType === Node.COMMENT_NODE && node.nodeValue === "antgo-collapse-icon",
    );
    if (!marker) throw Error("collapse: missing icon boundary");
    const icons = [
      ...item.querySelectorAll<HTMLTemplateElement>(
        ":scope > template[data-antgo-collapse-icon-source]",
      ),
    ];
    if (
      icons.length !== (data.customIcon && data.showArrow ? 2 : 0) ||
      icons.some((node, phase) => node.dataset.antgoCollapseIconSource !== String(phase))
    )
      throw Error("collapse: invalid icon sources");
    for (const icon of icons) validatePreparedContent(icon.content);
    if (!["true", "false"].includes(item.dataset.antgoCollapseIconState ?? ""))
      throw Error("collapse: missing icon state");
    return {
      item,
      header,
      marker,
      source,
      icons,
      data,
      index,
      initialIcon: item.dataset.antgoCollapseIconState === "true",
    };
  });
  const styles = prepareSemanticStyle(root.id, config.semantics, parts, {
    ownedParts: true,
    ownerWeight: 4,
  });
  return { config, prefix, panels, styles };
}
function prop(config: CollapseConfig, context: ComponentContext): string[] | undefined {
  if (!config.binding) return config.controlled ? config.activeKeys : undefined;
  const source = context.models.source(config.binding);
  if (
    !config.valueCodec ||
    !equalJSON(source.codec, config.valueCodec) ||
    source.codec.kind !== "array" ||
    source.codec.items?.kind !== "string" ||
    source.codec.format !== undefined
  )
    throw Error("collapse: invalid binding codec");
  const value = logicalValue(source.codec, source.value);
  if (value !== null && value !== undefined && !Array.isArray(value))
    throw Error("collapse: binding needs a string array");
  return value === undefined ? undefined : normalizeKeys(value);
}
function panelNode(item: HTMLElement): HTMLElement | undefined {
  return item.querySelector<HTMLElement>(":scope > [data-antgo-collapse-panel]") ?? undefined;
}
function clonePanel(source: HTMLTemplateElement): HTMLElement {
  const fragment = source.content.cloneNode(true) as DocumentFragment;
  validatePreparedContent(fragment);
  const panel = fragment.firstElementChild;
  if (!(panel instanceof HTMLElement)) throw Error("collapse: invalid source root");
  return panel;
}
function replaceIcon(header: HTMLElement, marker: Node, source: HTMLTemplateElement): Node[] {
  for (const node of [...header.childNodes]) {
    if (node === marker) break;
    node.remove();
  }
  const fragment = source.content.cloneNode(true) as DocumentFragment;
  validatePreparedContent(fragment);
  const nodes = [...fragment.childNodes];
  header.insertBefore(fragment, marker);
  return nodes;
}
export const validate = (root: HTMLElement, _context: ComponentContext): void => {
  read(root);
};
export const project = (
  root: HTMLElement,
  raw: JSONValue | undefined,
  context: ComponentContext,
  preserve: boolean,
): void => {
  if (!preserve) return;
  const previous = saved(raw),
    c = read(root),
    source = prop(c.config, context),
    keys = source ?? (previous.controlled ? [] : previous.inner);
  for (const panel of c.panels) {
    const old = previous.panels.find((candidate) => candidate.key === panel.data.key);
    if (!old) continue;
    const active = isActive(keys, panel.data.key, c.config.accordion),
      motion = isRecord(old.motion) ? old.motion : undefined,
      core = motion && isRecord(motion.core) ? motion.core : undefined;
    const moving = core?.phase !== undefined && core.phase !== "none";
    const keep =
      active ||
      panel.data.forceRender ||
      (old.visited && !panel.data.destroy) ||
      (old.present && (old.active || moving));
    const current = panelNode(panel.item);
    if (keep && !current) panel.item.insertBefore(clonePanel(panel.source), panel.source);
    else if (!keep && current) current.remove();
    const initial = isActive(
      c.config.controlled ? c.config.activeKeys : c.config.defaultActiveKeys,
      panel.data.key,
      c.config.accordion,
    );
    if (panel.data.customIcon && panel.data.showArrow && active !== initial)
      replaceIcon(panel.header, panel.marker, panel.icons[active ? 1 : 0] as HTMLTemplateElement);
    panel.item.dataset.antgoCollapseIconState = String(active);
  }
  root.dataset.antgoCollapsePreserved = JSON.stringify(previous);
};
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const c = read(root),
      { config, prefix } = c;
    owner.cleanup(c.styles.mount(root));
    mountDOMEvents(root, config.events, context, owner.signal);
    context.events.devWarning(root, config.warnings);
    for (const panel of c.panels)
      mountDOMEvents(panel.item, panel.data.events, context, owner.signal);
    let inner = [...config.defaultActiveKeys],
      lastControlled = config.controlled,
      zero = config.zeroRuntime,
      hash = config.hashClass,
      busy = false,
      repaint = false;
    const initial = config.controlled ? config.activeKeys : config.defaultActiveKeys;
    const temporary = new Map<number, Record<string, string>>();
    type RecordPanel = (typeof c.panels)[number] & {
      node: HTMLElement | undefined;
      active: boolean;
      visited: boolean;
      icon: boolean;
      motion: ReturnType<typeof createHeightMotion>;
    };
    const records: RecordPanel[] = [];
    let sheet: ReturnType<typeof ownMutableStyle>;
    const css = () => {
      const lines: string[] = [];
      for (const record of records) {
        const selector = `[data-antgo-collapse-panel="${record.index}"][data-antgo-collapse-owner="${quote(root.id)}"]`;
        const geometry = record.motion.style();
        if (
          record.node &&
          !record.active &&
          !record.motion.displayed() &&
          record.data.forceRender &&
          (record.data.destroy || !record.visited)
        )
          lines.push(`${selector}{display:none}`);
        if (!record.data.customIcon && record.active)
          lines.push(
            `[data-antgo-collapse-arrow="${record.index}"][data-antgo-collapse-owner="${quote(root.id)}"]{transform:rotate(${config.rtl ? -90 : 90}deg)}`,
          );
        const declarations = [
          geometry.height === null ? "" : `height:${geometry.height}px;`,
          geometry.opacity === null ? "" : `opacity:${geometry.opacity};`,
        ].join("");
        if (declarations) lines.push(`${selector}${selector}{${declarations}}`);
        const override = temporary.get(record.index);
        if (override)
          lines.push(
            `${selector}${selector}{${Object.entries(override)
              .map(([key, value]) => `${key}:${value}!important;`)
              .join("")}}`,
          );
      }
      return lines.join("") || "/* collapse motion */";
    };
    for (const panel of c.panels) {
      const active = isActive(initial, panel.data.key, config.accordion);
      const record = {
        ...panel,
        node: panelNode(panel.item),
        active,
        visited: active,
        icon: panel.initialIcon,
      } as RecordPanel;
      record.motion = createHeightMotion({
        signal: owner.signal,
        name: () => `${config.rootPrefix}-motion-collapse`,
        enabled: () =>
          context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token.motion !== false,
        commit(action) {
          transaction(action, true);
        },
        write(declarations) {
          if (declarations) temporary.set(panel.index, declarations);
          else temporary.delete(panel.index);
          sheet.write(css());
        },
      });
      if (record.node) record.motion.bind(record.node);
      record.motion.sync(active);
      records.push(record);
    }
    sheet = ownMutableStyle(root, "collapse", css());
    owner.cleanup(sheet.dispose);
    const nodesBeforeIcon = (record: RecordPanel) => {
      const nodes: Node[] = [];
      for (const node of record.header.childNodes) {
        if (node === record.marker) break;
        nodes.push(node);
      }
      return nodes;
    };
    const childState = (nodes: readonly Node[]) => {
      const snapshots = new Map<string, InstanceSnapshot>();
      for (const node of nodes)
        if (node instanceof Element)
          for (const [key, value] of context.captureTree(node)) snapshots.set(key, value);
      return snapshots;
    };
    const appendOwned = (node: HTMLElement) => {
      const ids = validatePreparedContent(node);
      if (node.id) ids.set(node.id, node);
      for (const [id, value] of ids) {
        const existing = document.getElementById(id);
        if (existing && existing !== value && !node.contains(existing))
          throw Error("collapse: duplicate prepared ID");
      }
      context.mountOwned(node);
    };
    const updateIcon = (record: RecordPanel, active: boolean) => {
      if (!record.data.customIcon || !record.data.showArrow || record.icon === active) return;
      const old = nodesBeforeIcon(record),
        snapshots = childState(old);
      for (const node of old) if (node instanceof Element) context.destroyOwned(node);
      const source = record.icons[active ? 1 : 0];
      if (!source) throw Error("collapse: missing reachable icon source");
      const next = replaceIcon(record.header, record.marker, source);
      for (const node of next)
        if (node instanceof HTMLElement) {
          appendOwned(node);
          context.restoreTree(node, snapshots);
        }
      record.icon = active;
      record.item.dataset.antgoCollapseIconState = String(active);
    };
    const triggers = new WeakSet<Element>();
    const bindTriggers = () => {
      for (const trigger of root.querySelectorAll<HTMLElement>("[data-antgo-collapse-trigger]")) {
        if (trigger.dataset.antgoCollapseTriggerOwner !== root.id || triggers.has(trigger))
          continue;
        triggers.add(trigger);
        const run = (event: Event) => {
          if (!trigger.isConnected || !root.contains(trigger) || owner.signal.aborted) return;
          if (event.type === "keydown") {
            const keyboard = event as KeyboardEvent;
            if (event.target !== trigger || trigger.getAttribute("aria-disabled") === "true")
              return;
            if (keyboard.key === " ") keyboard.preventDefault();
            else if (keyboard.key !== "Enter" && keyboard.keyCode !== 13 && keyboard.which !== 13)
              return;
          }
          try {
            choose(Number(trigger.dataset.antgoCollapseTrigger));
          } catch (error) {
            context.report(error);
          }
        };
        trigger.addEventListener("click", run, { signal: owner.signal });
        trigger.addEventListener("keydown", run, { signal: owner.signal });
      }
    };
    const actualKeys = () => {
      const value = prop(config, context);
      const controlled = value !== undefined;
      if (lastControlled && !controlled) inner = [];
      lastControlled = controlled;
      return value ?? inner;
    };
    const paint = () => {
      const keys = actualKeys();
      for (const record of records) {
        const active = isActive(keys, record.data.key, config.accordion);
        record.active = active;
        if (active) record.visited = true;
        record.motion.sync(active);
        const keep =
          active ||
          record.motion.displayed() ||
          record.data.forceRender ||
          (record.visited && !record.data.destroy);
        if (keep && !record.node) {
          record.node = clonePanel(record.source);
          record.item.insertBefore(record.node, record.source);
          record.motion.bind(record.node);
          appendOwned(record.node);
        }
        if (!keep && record.node) {
          context.destroyOwned(record.node);
          record.node.remove();
          record.node = undefined;
        }
        record.item.classList.toggle(`${prefix}-item-active`, active);
        const updateTrigger = (trigger: HTMLElement) => {
          trigger.setAttribute("aria-expanded", String(active));
          if (active && record.node) trigger.setAttribute("aria-controls", record.node.id);
          else trigger.removeAttribute("aria-controls");
        };
        for (const trigger of record.header.querySelectorAll<HTMLElement>(
          `[data-antgo-collapse-trigger-owner="${CSS.escape(root.id)}"]`,
        ))
          updateTrigger(trigger);
        if (record.header.dataset.antgoCollapseTriggerOwner === root.id)
          updateTrigger(record.header);
        if (record.node) {
          record.node.className = [
            `${prefix}-panel`,
            prefix + (active ? "-panel-active" : "-panel-inactive"),
            ...record.motion.classes(),
            ...(!active && !record.motion.displayed() && record.visited && !record.data.destroy
              ? [`${prefix}-panel-hidden`]
              : []),
          ].join(" ");
        }
        updateIcon(record, active);
        if (!record.data.customIcon)
          for (const arrow of record.header.querySelectorAll<HTMLElement>(
            `[data-antgo-icon="right"]`,
          ))
            if (record.data.collapsible === "header" || record.data.collapsible === "icon")
              arrow.setAttribute("aria-label", active ? "expanded" : "collapsed");
      }
      sheet.write(css());
      for (const record of records) record.motion.afterPaint();
      bindTriggers();
    };
    const change = (run: () => void) => {
      let apply = run;
      for (const record of records) {
        const current = apply;
        apply = () => record.motion.change(current);
      }
      apply();
    };
    const snapshot = (): JSONValue => ({
      version: 1,
      inner: [...inner],
      controlled: lastControlled,
      zeroRuntime: zero,
      panels: records.map((record) => ({
        key: record.data.key,
        visited: record.visited,
        active: record.active,
        present: !!record.node,
        icon: record.icon,
        motion: record.motion.snapshot(),
      })),
    });
    function transaction(action: () => void, geometry = false) {
      if (busy) {
        action();
        repaint = true;
        return;
      }
      const dom = checkpointDOM(root),
        previousCSS = sheet.read(),
        focus = captureFocus(),
        previousInner = [...inner],
        previousControl = lastControlled;
      const logical = records.map((record) => ({
        active: record.active,
        visited: record.visited,
        icon: record.icon,
        node: record.node,
        undo: record.motion.checkpoint(),
      }));
      const models = context.models.snapshot(),
        batch = context.models.batch(),
        publication = context.events.publication();
      let snapshots: Map<string, InstanceSnapshot> | undefined,
        regions: (() => void) | undefined,
        native: (() => void) | undefined;
      busy = true;
      try {
        change(() => {
          action();
          const keys = actualKeys();
          const ownership =
            !geometry ||
            records.some((record) => {
              const active = isActive(keys, record.data.key, config.accordion);
              const keep =
                active ||
                record.motion.displayed() ||
                record.data.forceRender ||
                (record.visited && !record.data.destroy);
              return (
                Boolean(record.node) !== keep ||
                (record.data.customIcon && record.data.showArrow && active !== record.icon)
              );
            });
          if (ownership) {
            snapshots = childState([...root.children]);
            regions = context.checkpointRegions(root);
            native = context.checkpointNative();
          }
          paint();
          batch.commit();
        });
      } catch (error) {
        const errors: unknown[] = [error],
          attempt = (run: () => void) => {
            try {
              run();
            } catch (failure) {
              errors.push(failure);
            }
          };
        if (snapshots)
          for (const child of [...root.children]) attempt(() => context.destroyOwned(child));
        attempt(() => context.models.restore(models));
        attempt(() => batch.rollback());
        attempt(dom);
        if (regions) attempt(regions);
        inner = previousInner;
        lastControlled = previousControl;
        for (const [index, record] of records.entries()) {
          const saved = logical[index];
          if (saved) {
            record.active = saved.active;
            record.visited = saved.visited;
            record.icon = saved.icon;
            record.node = saved.node;
          }
        }
        temporary.clear();
        attempt(() => sheet.write(previousCSS));
        if (snapshots) {
          for (const child of [...root.children]) attempt(() => context.mountOwned(child));
          for (const child of [...root.children])
            attempt(() => context.restoreTree(child, snapshots as Map<string, InstanceSnapshot>));
        }
        attempt(() => context.models.refresh());
        attempt(() => publication.rollback());
        attempt(() => restoreFocus(focus));
        for (const saved of logical) attempt(saved.undo);
        if (native) attempt(native);
        if (errors.length > 1) throw new AggregateError(errors, "collapse: update rollback failed");
        throw error;
      } finally {
        busy = false;
      }
      publication.commit();
      if (repaint) {
        repaint = false;
        refresh();
      }
    }
    function choose(index: number) {
      const record = records[index];
      if (!record || record.data.collapsible === "disabled") return;
      transaction(() => {
        const keys = nextKeys(actualKeys(), record.data.key, config.accordion);
        inner = keys;
        if (config.binding) {
          const source = context.models.source(config.binding);
          context.models.write(config.binding, storedValue(source.codec, keys));
        }
        if (config.onChange) context.events.emit(root, "collapse.change", config.onChange, keys);
        if (record.data.onItemClick)
          context.events.emit(
            record.item,
            "collapse.itemClick",
            record.data.onItemClick,
            record.data.key,
          );
      });
    }
    const theme = () => {
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? ""),
        next = styleHashClass(
          scope.namespace.prefix,
          scope.result.effective.hashed ?? true,
          context.themes.development,
        );
      if (hash !== next) {
        if (hash) context.themes.componentClass(root, hash, false);
        if (next) context.themes.componentClass(root, next, true);
        hash = next;
      }
      if (!zero)
        activateStructuralStyle(
          "collapse",
          rules.component,
          prefix,
          hash,
          scope.namespace.prefix,
          context,
          config.rootPrefix,
        );
    };
    function refresh() {
      if (busy) {
        repaint = true;
        return;
      }
      transaction(theme, true);
    }
    const load = (raw: unknown, exact = true) => {
      const value = saved(raw);
      inner = [...value.inner];
      lastControlled = value.controlled;
      zero = value.zeroRuntime;
      for (const record of records) {
        const prior = value.panels.find((panel) => panel.key === record.data.key);
        if (prior) {
          record.visited = prior.visited;
          record.motion.restore(prior.motion, exact);
        }
      }
      refresh();
    };
    const preserved = root.dataset.antgoCollapsePreserved;
    delete root.dataset.antgoCollapsePreserved;
    if (preserved) load(JSON.parse(preserved), false);
    else refresh();
    if (config.binding) owner.cleanup(context.models.subscribe(refresh, [config.binding]));
    context.themes.observe(root, refresh, { signal: owner.signal, tokens: ["motion"] });
    owner.cleanup(() => {
      for (const record of records) record.motion.dispose();
    });
    return {
      update: refresh,
      snapshot,
      restore: (raw) => load(raw),
      native: {
        change,
        snapshot: () =>
          records.map((record) => ({ key: record.data.key, motion: record.motion.snapshot() })),
        restore(raw) {
          if (!Array.isArray(raw)) throw Error("collapse: invalid native snapshot");
          for (const value of raw) {
            if (!isRecord(value) || typeof value.key !== "string" || !isRecord(value.motion))
              throw Error("collapse: invalid native panel snapshot");
            const record = records.find((item) => item.data.key === value.key);
            if (record?.node) record.motion.restore(value.motion);
          }
          sheet.write(css());
          for (const record of records) record.motion.afterPaint();
        },
      },
      afterMount: bindTriggers,
      restoreOwned(snapshots) {
        for (const record of records) {
          if (record.node) context.restoreTree(record.node, snapshots);
          for (const node of nodesBeforeIcon(record))
            if (node instanceof Element) context.restoreTree(node, snapshots);
        }
      },
    };
  });
