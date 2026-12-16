import {
  type ComputedValue,
  type JSONValue,
  parseComputedValue,
  type SelectRendererConfig,
} from "../../internal/browser/generated/protocol";
import type {
  ComponentContext,
  InstanceSnapshot,
  TreeChange,
} from "../../internal/browser/runtime/lifecycle";
import { readLayout } from "../../internal/browser/shared/compact";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import {
  captureFocus,
  captureFocusBookmark,
  type FocusBookmark,
  parseFocusBookmark,
  restoreFocusBookmark,
} from "../../internal/browser/shared/focus";
import { equalJSON } from "../../internal/browser/shared/json";
import { linkPortal, logicalContains } from "../../internal/browser/shared/logical-tree";
import { findDOMID } from "../../internal/browser/shared/roots";
import { isRecord } from "../../internal/browser/shared/schema";

export type RenderRole = "window" | "selection" | "popup";
export type RenderSlot = {
  key: string;
  kind: "option" | "label" | "tag" | "rest" | "popup";
  index?: number;
  path?: number[];
  value: ComputedValue;
  label: ComputedValue;
  disabled: boolean;
  closable: boolean;
  isMaxTag: boolean;
  omitted: RenderSlot[];
};
export type RenderTarget = {
  target: HTMLElement;
  slot: RenderSlot;
  keep?: Node;
  origin?: Node[];
};
type Source = { node: HTMLElement; slot: RenderSlot; display: unknown };
type Projection = { target: RenderTarget; release: () => void };
type RenderFocus = { role: RenderRole; focus: FocusBookmark };
type RoleState = {
  role: RenderRole;
  bank: HTMLElement;
  frame: HTMLElement;
  sources: Map<string, Source>;
  desired: Map<string, RenderTarget>;
  active: Map<string, Projection>;
  search: string;
  theme: Map<string, number>;
  task?: object | undefined;
  requested?: { query: string; theme: Map<string, number>; targets: RenderTarget[] } | undefined;
  pending?: { frame: HTMLElement; sources: Map<string, Source> } | undefined;
};
const roles: RenderRole[] = ["window", "selection", "popup"];
const kinds = ["option", "label", "tag", "rest", "popup"];

type RenderContext = { theme: string; layout: string };
function regionContext(node: HTMLElement): RenderContext {
  const theme = node.dataset.antgoTheme;
  const layout = node.dataset.antgoLayout;
  if (!theme || layout === undefined) throw Error("selectbox: renderer outlet context missing");
  readLayout(node);
  return { theme, layout };
}
function setRegionContext(node: HTMLElement, value: RenderContext): void {
  node.dataset.antgoTheme = value.theme;
  node.dataset.antgoLayout = value.layout;
}

// HTML is UTF-8. Restore the Go renderer's exact JS string at its real text
// position before mounting children; no carrier wrapper survives projection.
function restoreText(tree: ParentNode, root: HTMLElement): void {
  for (const marker of tree.querySelectorAll<HTMLElement>(
    "[data-antgo-select-render-text],[data-antgo-select-render-text-value]",
  )) {
    const owner = marker.dataset.antgoSelectRenderText;
    const ancestor = marker.closest<HTMLElement>('[data-antgo-component="selectbox"]');
    if (owner !== root.id) {
      if (!owner || ancestor?.id !== owner) throw Error("selectbox: invalid renderer text owner");
      continue;
    }
    if (
      marker.tagName !== "SPAN" ||
      marker.childElementCount ||
      (ancestor && ancestor.id !== root.id)
    )
      throw Error("selectbox: invalid renderer text carrier");
    const value = readComputed(JSON.parse(marker.dataset.antgoSelectRenderTextValue ?? ""));
    if (typeof value !== "string") throw Error("selectbox: invalid renderer text value");
    marker.replaceWith(marker.ownerDocument.createTextNode(value));
  }
}

export function renderSlot(
  key: string,
  kind: RenderSlot["kind"],
  value: unknown,
  label: unknown,
  info: Partial<
    Pick<RenderSlot, "index" | "path" | "disabled" | "closable" | "isMaxTag" | "omitted">
  > = {},
): RenderSlot {
  return {
    key,
    kind,
    value: computedValue(value),
    label: computedValue(label),
    disabled: false,
    closable: false,
    isMaxTag: false,
    omitted: [],
    ...info,
  };
}
function parseSlot(value: unknown, nested = false): RenderSlot {
  if (
    !isRecord(value) ||
    typeof value.key !== "string" ||
    !value.key ||
    value.key.length > 512 ||
    !kinds.includes(value.kind as string) ||
    (value.index !== undefined &&
      (!Number.isSafeInteger(value.index) || (value.index as number) < 0)) ||
    (value.path !== undefined &&
      (!Array.isArray(value.path) ||
        !value.path.length ||
        value.path.length > 2 ||
        value.path.some((index) => !Number.isSafeInteger(index) || index < 0))) ||
    typeof value.disabled !== "boolean" ||
    typeof value.closable !== "boolean" ||
    typeof value.isMaxTag !== "boolean" ||
    !Array.isArray(value.omitted) ||
    (nested && value.omitted.length > 0) ||
    Object.keys(value).some(
      (key) =>
        ![
          "key",
          "kind",
          "index",
          "path",
          "value",
          "label",
          "disabled",
          "closable",
          "isMaxTag",
          "omitted",
        ].includes(key),
    )
  )
    throw Error("selectbox: invalid renderer slot");
  parseComputedValue(value.value);
  parseComputedValue(value.label);
  for (const item of value.omitted) parseSlot(item, true);
  return value as RenderSlot;
}
function readFrame(tree: ParentNode, root: HTMLElement, role: RenderRole, version: string) {
  const frames = [...tree.querySelectorAll<HTMLElement>("[data-antgo-select-render-frame]")].filter(
    (node) =>
      node.dataset.antgoSelectRenderFrame === root.id &&
      node.dataset.antgoSelectRenderRole === role,
  );
  if (frames.length !== 1) throw Error("selectbox: missing or duplicate renderer frame");
  const frame = frames[0];
  if (!frame || frame.dataset.antgoSelectRenderVersion !== version)
    throw Error("selectbox: renderer source version changed");
  const sources = new Map<string, Source>();
  for (const node of frame.children) {
    if (!(node instanceof HTMLElement)) throw Error("selectbox: invalid renderer source");
    const key = node.dataset.antgoSelectRenderSlot;
    const slot = parseSlot(JSON.parse(node.dataset.antgoSelectRenderInput ?? ""));
    if (!key || slot.key !== key || sources.has(key))
      throw Error("selectbox: duplicate renderer slot");
    const label = JSON.parse(node.dataset.antgoSelectRenderLabel ?? "") as unknown;
    if (!isRecord(label) || typeof label.kind !== "string")
      throw Error("selectbox: invalid renderer display label");
    let display: unknown;
    if (label.kind === "null") display = null;
    else if (label.kind === "undefined") display = undefined;
    else if (label.kind === "element") display = {};
    else if (label.kind === "array") {
      display = readComputed(label.value);
      if (!Array.isArray(display)) throw Error("selectbox: invalid renderer array label");
    } else if (label.kind === "text" && typeof label.text === "string") display = label.text;
    else if (
      label.kind === "number" &&
      typeof label.number === "number" &&
      Number.isFinite(label.number)
    )
      display = label.number;
    else if (label.kind === "bool" && typeof label.boolean === "boolean") display = label.boolean;
    else throw Error("selectbox: invalid renderer display label");
    sources.set(key, { node, slot, display });
  }
  return { frame, sources };
}
function sameTheme(a: Map<string, number>, b: Map<string, number>): boolean {
  return a.size === b.size && [...a].every(([key, revision]) => b.get(key) === revision);
}
function samePlan(state: RoleState, search: string): boolean {
  return (
    state.search === search &&
    state.desired.size === state.sources.size &&
    [...state.desired].every(([key, item]) => equalJSON(item.slot, state.sources.get(key)?.slot))
  );
}
function sameRequest(state: RoleState, query: string, theme: Map<string, number>): boolean {
  const request = state.requested;
  return (
    !!request &&
    request.query === query &&
    sameTheme(request.theme, theme) &&
    request.targets.length === state.desired.size &&
    request.targets.every((item) => {
      const next = state.desired.get(item.slot.key);
      return next?.target === item.target && equalJSON(next.slot, item.slot);
    })
  );
}
function contents(target: RenderTarget, nodes: Node[]): void {
  if (target.keep && target.keep.parentNode !== target.target)
    throw Error("selectbox: renderer protected child moved");
  for (const child of [...target.target.childNodes]) if (child !== target.keep) child.remove();
  for (const node of nodes) target.target.insertBefore(node, target.keep ?? null);
}

// This owns projections only. Requests, model values, resources, themes, native
// snapshots and transaction publication remain in the existing runtime.
export function renderedContent(
  root: HTMLElement,
  config: SelectRendererConfig | undefined,
  context: ComponentContext,
  signal: AbortSignal,
  changed: () => void,
) {
  const states = new Map<RenderRole, RoleState>();
  const cancelTask = (role: RenderRole, state: RoleState) => {
    state.task = undefined;
    state.requested = undefined;
    context.events.cancel(root, `select.render.${role}`);
  };
  let pendingFocus: { snapshot: RenderFocus; active: Element | null } | undefined;
  const projectedRoles = new Set<RenderRole>();
  const restoreRenderedFocus = (role?: RenderRole) => {
    const pending = pendingFocus;
    if (!pending || (role && pending.snapshot.role !== role)) return;
    const candidate = findDOMID(pending.snapshot.focus.id);
    if (!candidate && !role) return;
    pendingFocus = undefined;
    const bank = states.get(pending.snapshot.role)?.bank;
    if (
      candidate &&
      bank &&
      document.activeElement === pending.active &&
      logicalContains(bank, candidate)
    )
      restoreFocusBookmark(pending.snapshot.focus);
  };
  let expectedChildren: string[] = [];
  const retained = new Map<string, InstanceSnapshot>();
  const restoreRetained = (state: RoleState) => {
    if (!retained.size) return;
    context.restoreTree(state.bank, retained);
    for (const [id, current] of context.captureTree(state.bank)) {
      const previous = retained.get(id);
      if (
        previous?.type === current.type &&
        (previous.root === current.root || (!!previous.key && previous.key === current.key))
      )
        retained.delete(id);
    }
  };
  const themeVersions = (bank: HTMLElement) => {
    const result = new Map<string, number>();
    const versions = context.themes.versions();
    let id = bank.dataset.antgoTheme ?? "";
    while (id) {
      if (result.has(id)) throw Error("selectbox: renderer theme ownership cycle");
      const record = context.themes.graph.require(id);
      const version = versions.get(id);
      if (version === undefined) throw Error("selectbox: renderer theme revision is missing");
      result.set(id, version);
      id = record.definition.parent;
    }
    return result;
  };
  if (config) {
    // A user or Ref may choose a new target while an async Go child is absent.
    // That intent wins over the focus retained by its replaced parent Region.
    const cancelFocus = (event: Event) => {
      if (event.type === "focusin" && event.target === pendingFocus?.active) return;
      pendingFocus = undefined;
    };
    for (const type of ["focusin", "pointerdown", "keydown"])
      document.addEventListener(type, cancelFocus, { capture: true, signal });
    restoreText(root, root);
    if (
      !config.version ||
      Object.keys(config.banks).length !== roles.length ||
      config.binding.kind !== "query" ||
      config.binding.targets?.length !== roles.length
    )
      throw Error("selectbox: invalid renderer configuration");
    for (const role of roles) {
      const bank = findDOMID(config.banks[role] ?? "");
      if (
        !bank ||
        bank.dataset.antgoRegion !== bank.id ||
        !root.contains(bank) ||
        !config.binding.targets.includes(bank.id)
      )
        throw Error("selectbox: renderer bank is missing");
      regionContext(bank);
      states.set(role, {
        role,
        bank,
        ...readFrame(bank, root, role, config.version),
        desired: new Map(),
        active: new Map(),
        search: "",
        theme: themeVersions(bank),
      });
    }
  }
  const unlink = (state: RoleState) => {
    for (const entry of state.active.values()) entry.release();
    state.active.clear();
  };
  const project = (state: RoleState) => {
    const pending = state.pending;
    if (!pending) return;
    unlink(state);
    for (const [key, source] of pending.sources) {
      const target = state.desired.get(key);
      if (!target?.target.isConnected || !equalJSON(target.slot, source.slot))
        throw Error("selectbox: obsolete renderer projection");
      restoreText(source.node, root);
      const markers = [
        ...source.node.querySelectorAll<HTMLElement>("[data-antgo-select-render-origin]"),
      ];
      if (
        markers.length > 1 ||
        markers.some((marker) => marker.dataset.antgoSelectRenderOrigin !== root.id) ||
        (markers.length && !target.origin)
      )
        throw Error("selectbox: invalid popup origin");
      if (state.role === "popup") {
        const window = states.get("window");
        if (!window) throw Error("selectbox: renderer window bank missing");
        const outlet = regionContext(markers[0] ?? state.bank);
        context.themes.graph.require(outlet.theme);
        setRegionContext(window.bank, outlet);
      }
      if (markers[0]) markers[0].replaceWith(...(target.origin ?? []));
      contents(target, [...source.node.childNodes]);
      target.target.dataset.antgoSelectRenderKey = key;
      target.target.removeAttribute("aria-busy");
      state.active.set(key, { target, release: linkPortal(target.target, state.bank) });
    }
    state.frame = pending.frame;
    state.sources = pending.sources;
    state.pending = undefined;
    projectedRoles.add(state.role);
  };
  const begin = (role?: RenderRole) => {
    for (const state of states.values()) if (!role || state.role === role) state.desired.clear();
  };
  return {
    enabled: !!config,
    begin,
    display(role: RenderRole, slot: RenderSlot): { value: unknown } | undefined {
      const source = states.get(role)?.sources.get(slot.key);
      return source && equalJSON(source.slot, slot) ? { value: source.display } : undefined;
    },
    fill(role: RenderRole, target: RenderTarget): void {
      const state = states.get(role);
      if (!state) throw Error("selectbox: renderer role is unavailable");
      const key = target.slot.key;
      if (state.desired.has(key)) throw Error("selectbox: duplicate renderer target");
      state.desired.set(key, target);
      let active = state.active.get(key);
      if (!active) {
        for (const [previousKey, entry] of state.active)
          if (entry.target.target === target.target) {
            state.active.delete(previousKey);
            state.sources.delete(previousKey);
            active = { target, release: entry.release };
            state.active.set(key, active);
            break;
          }
      }
      const source = state.sources.get(key);
      if (source && equalJSON(source.slot, target.slot)) {
        if (source.node.childNodes.length) {
          contents(target, [...source.node.childNodes]);
          target.target.dataset.antgoSelectRenderKey = key;
        }
        if (active && active.target.target !== target.target) {
          const nodes = [...active.target.target.childNodes].filter(
            (node) => node !== active.target.keep,
          );
          contents(target, nodes);
          target.target.dataset.antgoSelectRenderKey = key;
          active.release();
          state.active.delete(key);
        }
        if (!state.active.has(key)) {
          if (target.target.dataset.antgoSelectRenderKey === key) {
            state.active.set(key, { target, release: linkPortal(target.target, state.bank) });
          } else state.sources.delete(key);
        } else if (active) active.target = target;
        if (state.active.has(key)) return;
      }
      // Retain the previous Go tree in its hidden, already-owned source until
      // the replacement transaction reconciles it. It is neither visible nor
      // interactive while the new display input is waiting for its response.
      if (source && !equalJSON(source.slot, target.slot)) {
        const nodes = [...target.target.childNodes].filter((node) => node !== target.keep);
        source.node.append(...nodes);
        delete target.target.dataset.antgoSelectRenderKey;
      }
      if (role === "popup" && !active && !source) contents(target, []);
      if (!state.active.has(key))
        state.active.set(key, { target, release: linkPortal(target.target, state.bank) });
      target.target.setAttribute("aria-busy", "true");
    },
    cancelWindow(): void {
      if (!config) return;
      const state = states.get("window");
      if (!state) throw Error("selectbox: missing renderer window");
      cancelTask("window", state);
    },
    flush(search: string, open: boolean, menu = open, windowSearch = search): void {
      if (!config) return;
      for (const [role, state] of states) {
        let roleOpen = open;
        if (role === "window") roleOpen ||= menu;
        if (
          (role !== "selection" && !roleOpen) ||
          (role === "window" && !menu && states.get("popup")?.task)
        ) {
          cancelTask(role, state);
          continue;
        }
        for (const [key, item] of state.desired)
          if (!item.target.isConnected) state.desired.delete(key);
        for (const [key, entry] of state.active)
          if (!state.desired.has(key) || !entry.target.target.isConnected) {
            context.destroyOwned(entry.target.target);
            contents(entry.target, []);
            entry.release();
            state.active.delete(key);
            state.sources.delete(key);
          }
        let query = search;
        if (role === "selection") query = "";
        else if (role === "window") query = windowSearch;
        const theme = themeVersions(state.bank);
        if (samePlan(state, query) && sameTheme(state.theme, theme)) {
          if (state.task && !sameRequest(state, query, theme)) {
            context.events.cancel(root, `select.render.${role}`);
            state.task = undefined;
            state.requested = undefined;
          }
          if (!state.task)
            for (const item of state.desired.values()) item.target.removeAttribute("aria-busy");
          continue;
        }
        const requested = [...state.desired.values()];
        if (!requested.length) {
          state.task = undefined;
          state.requested = undefined;
          context.events.cancel(root, `select.render.${role}`);
          continue;
        }
        if (state.task && sameRequest(state, query, theme)) continue;
        const task = {};
        state.task = task;
        state.requested = { query, theme, targets: requested };
        for (const item of requested) item.target.setAttribute("aria-busy", "true");
        context.events.afterCommit(() => {
          if (state.task !== task || signal.aborted) return;
          const current = () =>
            state.task === task &&
            !signal.aborted &&
            sameTheme(theme, themeVersions(state.bank)) &&
            requested.length === state.desired.size &&
            requested.every(
              (item) =>
                state.desired.get(item.slot.key)?.target === item.target &&
                item.target.isConnected &&
                equalJSON(state.desired.get(item.slot.key)?.slot, item.slot),
            );
          void context.events
            .request(
              root,
              `select.render.${role}`,
              config.binding,
              {
                version: config.version,
                role,
                search: query,
                slots: requested.map((item) => item.slot) as JSONValue[],
              },
              current,
            )
            .then(() => {
              if (!current()) return;
              state.search = query;
              state.theme = theme;
              state.task = undefined;
              state.requested = undefined;
              changed();
            })
            .catch((error: unknown) => {
              if (current() && !(error instanceof DOMException && error.name === "AbortError")) {
                for (const item of requested) item.target.removeAttribute("aria-busy");
                context.report(error);
              }
            });
        });
      }
      if (pendingFocus) {
        const state = states.get(pendingFocus.snapshot.role);
        const awaitingOrigin =
          pendingFocus.snapshot.role === "window" && !!states.get("popup")?.task;
        if (state && !state.desired.size && !state.task && !awaitingOrigin)
          pendingFocus = undefined;
      }
    },
    prepareChange(change: TreeChange) {
      const savedFocus = pendingFocus;
      const contexts = [...states.values()].map((state) => ({
        bank: state.bank,
        value: regionContext(state.bank),
      }));
      const plans = [...states.values()].filter((state) => change.removed.includes(state.bank));
      const saved = plans.map((state) => ({
        state,
        frame: state.frame,
        sources: state.sources,
        desired: new Map(state.desired),
        targets: [...state.active.values()].map((entry) => ({
          entry,
          dom: checkpointDOM(entry.target.target),
        })),
        next: change.added
          .filter((tree) =>
            [...tree.querySelectorAll<HTMLElement>("[data-antgo-select-render-frame]")].some(
              (frame) =>
                frame.dataset.antgoSelectRenderFrame === root.id &&
                frame.dataset.antgoSelectRenderRole === state.role,
            ),
          )
          .map((tree) => readFrame(tree, root, state.role, config?.version ?? "")),
      }));
      return {
        commit: () => {
          for (const plan of saved) {
            if (plan.next.length !== 1 || !plan.next[0])
              throw Error("selectbox: ambiguous renderer update");
            plan.state.pending = plan.next[0];
          }
        },
        rollback: () => {
          pendingFocus = savedFocus;
          for (const saved of contexts) setRegionContext(saved.bank, saved.value);
          for (const plan of saved) {
            projectedRoles.delete(plan.state.role);
            unlink(plan.state);
            plan.state.frame = plan.frame;
            plan.state.sources = plan.sources;
            plan.state.desired = plan.desired;
            plan.state.pending = undefined;
            for (const { entry, dom } of plan.targets) {
              dom();
              plan.state.active.set(entry.target.slot.key, {
                target: entry.target,
                release: linkPortal(entry.target.target, plan.state.bank),
              });
            }
          }
        },
      };
    },
    beforeMount(tree: ParentNode): void {
      for (const state of states.values()) if (tree === state.bank) project(state);
    },
    afterMount(tree: ParentNode): void {
      for (const state of states.values())
        if (tree === state.bank) {
          restoreRetained(state);
          if (projectedRoles.delete(state.role)) restoreRenderedFocus(state.role);
        }
    },
    snapshotOwners(): string[] {
      return [
        ...new Set(
          [...states.values()].flatMap((state) => [...context.captureTree(state.bank).keys()]),
        ),
      ];
    },
    snapshotFocus(): JSONValue {
      if (pendingFocus && document.activeElement === pendingFocus.active)
        return { role: pendingFocus.snapshot.role, focus: { ...pendingFocus.snapshot.focus } };
      const focus = captureFocus();
      if (focus && focus.owner !== root) {
        const bookmark = captureFocusBookmark(focus);
        if (bookmark)
          for (const [role, state] of states)
            if (logicalContains(state.bank, focus.element)) return { role, focus: { ...bookmark } };
      }
      return null;
    },
    expectFocus(value: unknown): void {
      if (value === null) {
        pendingFocus = undefined;
        return;
      }
      if (
        !isRecord(value) ||
        Reflect.ownKeys(value).length !== 2 ||
        !Object.hasOwn(value, "role") ||
        !Object.hasOwn(value, "focus") ||
        !roles.includes(value.role as RenderRole) ||
        !states.has(value.role as RenderRole)
      )
        throw Error("selectbox: invalid rendered focus snapshot");
      pendingFocus = {
        snapshot: { role: value.role as RenderRole, focus: parseFocusBookmark(value.focus) },
        active: document.activeElement,
      };
    },
    expectOwned(value: unknown): void {
      if (
        !Array.isArray(value) ||
        value.some((id) => typeof id !== "string" || !id) ||
        new Set(value).size !== value.length
      )
        throw Error("selectbox: invalid rendered ownership snapshot");
      expectedChildren = value as string[];
    },
    restoreOwned(snapshots: Map<string, InstanceSnapshot>): void {
      for (const id of expectedChildren) {
        const snapshot = snapshots.get(id);
        if (snapshot) retained.set(id, snapshot);
      }
      expectedChildren = [];
      for (const state of states.values()) restoreRetained(state);
      restoreRenderedFocus();
    },
    checkpoint() {
      const savedFocus = pendingFocus;
      const saved = [...states.values()].map((state) => ({
        state,
        frame: state.frame,
        sources: new Map(state.sources),
        desired: new Map(state.desired),
        search: state.search,
        theme: state.theme,
        task: state.task,
        requested: state.requested,
        context: regionContext(state.bank),
        targets: [...state.active.values()].map(({ target }) => ({
          target,
          dom: checkpointDOM(target.target),
          snapshots: context.captureTree(target.target),
          regions: context.checkpointRegions(target.target),
        })),
      }));
      return {
        discard() {
          for (const state of states.values()) {
            for (const entry of state.active.values()) context.destroyOwned(entry.target.target);
            unlink(state);
          }
        },
        restore() {
          pendingFocus = savedFocus;
          projectedRoles.clear();
          for (const plan of saved) {
            setRegionContext(plan.state.bank, plan.context);
            Object.assign(plan.state, {
              frame: plan.frame,
              sources: plan.sources,
              desired: plan.desired,
              search: plan.search,
              theme: plan.theme,
              task: plan.task,
              requested: plan.requested,
              pending: undefined,
            });
            for (const { target, dom, regions, snapshots } of plan.targets) {
              dom();
              regions();
              plan.state.active.set(target.slot.key, {
                target,
                release: linkPortal(target.target, plan.state.bank),
              });
              if (target.target.isConnected) {
                context.mountOwned(target.target);
                context.restoreTree(target.target, snapshots);
              }
            }
          }
          for (const plan of saved) for (const target of plan.targets) target.dom();
        },
      };
    },
    invalidate(): void {
      if (!config) throw Error("selectbox: Refresh requires an explicit renderer");
      for (const state of states.values()) {
        state.search = "\0";
        state.task = undefined;
        state.requested = undefined;
      }
      changed();
    },
    dispose(): void {
      pendingFocus = undefined;
      projectedRoles.clear();
      for (const [role, state] of states) {
        state.task = undefined;
        context.events.cancel(root, `select.render.${role}`);
        for (const entry of state.active.values()) context.destroyOwned(entry.target.target);
        unlink(state);
      }
    },
  };
}
