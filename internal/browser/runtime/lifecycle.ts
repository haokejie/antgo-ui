import type { Command, JSONValue } from "../generated/protocol";
import type { NamePath } from "../shared/binding";
import { checkpointDOM } from "../shared/dom-checkpoint";
import { captureFocus, restoreFocus } from "../shared/focus";
import { boundaryNodes, fieldItem, formElements } from "../shared/form-boundaries";
import { resetBoundaries } from "../shared/form-reset";
import { logicalContains, logicalParent, queryLogical } from "../shared/logical-tree";
import type { ThemeGraph, Themes } from "../theme/scopes";
import type { Events } from "./events";
import { type InputSwap, nativeInputDeclaration, prepareInputSwap } from "./input-swap";
import type { ModelState, Models } from "./models";
import type { Regions } from "./regions";
import { TokenConsumers } from "./token-consumers";

export type Mounted = {
  autoFocus?: HTMLElement | undefined;
  update: () => void;
  destroy: () => void;
  snapshot: (mode?: "native") => JSONValue;
  restore: (value: JSONValue, replacedRoot?: boolean) => void;
  native?: {
    snapshot: () => JSONValue;
    restore: (value: JSONValue) => void;
    checkpoint?: (() => () => void) | undefined;
    change?: ((run: () => void) => void) | undefined;
  };
  restoreOwned?: (snapshots: Map<string, InstanceSnapshot>) => void;
  prepareChange?: (change: TreeChange, models: Models) => PreparedChange;
  // A removed owner may transfer a shared presentation to a surviving owner
  // before ordinary subtree destruction walks the logical portal links.
  prepareRemoval?: (change: TreeChange, models: Models) => PreparedChange;
  // Surviving owners project newly received Go nodes to their actual outlets
  // before collection, measurement and mounting. They do not mount children.
  beforeMount?: (tree: ParentNode) => void;
  // Defer registration that needs descendants to finish before their ancestor.
  afterChildren?: (() => void) | undefined;
  afterMount?: (tree: ParentNode) => void;
};
export type TreeChange = {
  removed: ParentNode[];
  added: ParentNode[];
  operations?: readonly Command[];
  reset?: readonly ParentNode[];
};
export type PreparedChange = { commit: () => void; rollback: () => void };
export type PreparedTreeChange = PreparedChange & {
  snapshots: ReadonlyMap<ParentNode, Map<string, InstanceSnapshot>>;
};
type Declaration = {
  read: (root: HTMLElement) => unknown;
  props: string | undefined;
  source: Element | null;
  value: unknown;
};
// Opt in only for readers of stable declaration data. A Region preview and a
// later commit must never share a cache, even if they refer to the same root.
export function readDeclaration<T>(
  root: HTMLElement,
  context: ComponentContext,
  read: (root: HTMLElement) => T,
): T {
  const cache = context.declarations;
  if (!cache) return read(root);
  const entry = cache.get(root);
  if (
    entry?.read === read &&
    entry.props === root.dataset.antgoProps &&
    entry.source === root.nextElementSibling
  )
    return entry.value as T;
  const value = read(root);
  cache.set(root, { read, props: root.dataset.antgoProps, source: root.nextElementSibling, value });
  return value;
}
export type ComponentContext = {
  declarations?: Map<HTMLElement, Declaration> | undefined;
  parentOf?: (node: Node) => ParentNode | null;
  models: Models;
  events: Events;
  themes: Themes;
  report: (error: unknown) => void;
  resetFields: (form: HTMLElement, names?: NamePath[]) => PreparedChange;
  mountOwned: (tree: ParentNode) => void;
  captureTree: (tree: ParentNode) => Map<string, InstanceSnapshot>;
  checkpointRegions: (tree: ParentNode) => () => void;
  destroyOwned: (tree: ParentNode) => void;
  replaceOwnedInputs: (tree: HTMLElement, content: DocumentFragment) => (() => void) | undefined;
  releaseContent: (owner: string) => void;
  restoreTree: (tree: ParentNode, snapshots: Map<string, InstanceSnapshot>) => void;
  checkpointNative: (models?: Iterable<string>) => () => void;
};
export type Mount = (root: HTMLElement, context: ComponentContext) => Mounted;
export type ClientModule = {
  // Native controls may change their outer element without changing ownership.
  // This pure hook returns an existing, unique native control ID; other modules
  // retain their root ID. It never creates a second instance or value store.
  identity?: (root: HTMLElement) => string;
  mount: Mount;
  validate: (root: HTMLElement, context: ComponentContext) => void;
  initialize?: (root: HTMLElement, context: ComponentContext) => void;
  project?: (
    root: HTMLElement,
    previous: JSONValue | undefined,
    context: ComponentContext,
    preserve: boolean,
    // Present only when the previous DOM has the same component and state key.
    previousRoot?: HTMLElement,
  ) => void;
  reconcile?: (
    root: HTMLElement | undefined,
    previous: JSONValue,
    context: ComponentContext,
    remount: boolean,
  ) => void;
};
export type Loader = () => Promise<ClientModule>;
type Owner = { signal: AbortSignal; cleanup: (dispose: () => void) => void };

// Failed initialization releases everything registered before the error as well.
export function lifecycle(setup: (owner: Owner) => Omit<Mounted, "destroy">): Mounted {
  const events = new AbortController();
  const cleanups: (() => void)[] = [];
  let destroyed = false;
  const dispose = () => {
    if (destroyed) return;
    destroyed = true;
    events.abort();
    const errors: unknown[] = [];
    for (const cleanup of cleanups.reverse()) {
      try {
        cleanup();
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) throw new AggregateError(errors, "antgo: component cleanup failed");
  };
  try {
    return {
      ...setup({ signal: events.signal, cleanup: (dispose) => cleanups.push(dispose) }),
      destroy: dispose,
    };
  } catch (error) {
    try {
      dispose();
    } catch (cleanup) {
      throw new AggregateError([error, cleanup], "antgo: component setup and cleanup failed");
    }
    throw error;
  }
}

export type InstanceSnapshot = {
  root: HTMLElement;
  type: string;
  key: string;
  data: JSONValue;
  token?: string | undefined;
};
// Replacing a component's private content (a slider label, popup or spinner)
// does not invalidate other controls. Field registration and reconciled model
// changes still require publication even when the owning element survives.
function needsRefresh(tree: ParentNode, owned: boolean, before: ModelState, preview: Models) {
  if (!owned) return true;
  const fields =
    "[data-antgo-form-item],[data-antgo-field-control],[data-antgo-item-content],[data-antgo-form-sync]";
  if ((tree instanceof Element && tree.matches(fields)) || tree.querySelector(fields)) return true;
  for (const [name, version] of before.versions) if (preview.version(name) !== version) return true;
  return false;
}

export class Runtime {
  private readonly instances = new Map<HTMLElement, Mounted>();
  private readonly inputDeclarations = new WeakMap<HTMLElement, Element>();
  private readonly modules = new Map<string, ClientModule>();
  private readonly tokenConsumers: TokenConsumers;
  private closing = false;
  get disposed() {
    return this.closing;
  }
  private snapshotMode: "native" | undefined;
  private retired = new Map<string, Pick<InstanceSnapshot, "type" | "data">>();
  constructor(
    readonly context: ComponentContext,
    private readonly loaders: Record<string, Loader>,
    private readonly statics: Set<string>,
  ) {
    this.tokenConsumers = new TokenConsumers(context);
  }
  known(id: string): boolean {
    return Object.hasOwn(this.loaders, id) || this.statics.has(id);
  }
  private identity(root: HTMLElement): string {
    const module = this.modules.get(root.dataset.antgoComponent ?? "");
    if (!module) throw new Error("antgo: identity module is not loaded");
    const id = module.identity ? module.identity(root) : root.id;
    if (!id) throw new Error("antgo: missing component identity");
    return id;
  }
  private readonly loading = new Map<string, Promise<ClientModule>>();
  async load(ids: string[]): Promise<void> {
    const missing = [...new Set(ids)].filter(
      (id) => !this.statics.has(id) && !this.modules.has(id),
    );
    for (const id of missing)
      if (!Object.hasOwn(this.loaders, id))
        throw new Error(`antgo: unknown component resource ${id}`);
    await Promise.all(
      missing.map(async (id) => {
        let pending = this.loading.get(id);
        if (!pending) {
          const load = this.loaders[id];
          if (!load) throw new Error(`antgo: missing component loader ${id}`);
          pending = load();
          this.loading.set(id, pending);
        }
        try {
          this.modules.set(id, await pending);
        } finally {
          if (this.loading.get(id) === pending) this.loading.delete(id);
        }
      }),
    );
  }
  nodes(tree: ParentNode): HTMLElement[] {
    const nodes = queryLogical<HTMLElement>(tree, "[data-antgo-component]");
    if (tree instanceof HTMLElement && tree.matches("[data-antgo-component]")) nodes.unshift(tree);
    return nodes;
  }
  prepareInputSwap(
    target: HTMLElement,
    content: DocumentFragment,
    owners?: { previous: HTMLElement; next: HTMLElement },
    fields = false,
  ): InputSwap | undefined {
    return prepareInputSwap(
      target,
      content,
      (input) => (this.instances.has(input) ? this.inputDeclarations.get(input) : undefined),
      owners,
      fields,
    );
  }
  validate(
    tree: ParentNode,
    models = this.context.models,
    themes: ThemeGraph = this.context.themes.graph,
    parent?: ParentNode,
    declarations?: Map<HTMLElement, Declaration>,
  ): void {
    this.context.themes.validate(tree, themes);
    this.tokenConsumers.validate(tree, themes);
    const identities = new Set<string>();
    for (const root of this.nodes(tree)) {
      themes.require(root.dataset.antgoTheme ?? "");
      const module = this.modules.get(root.dataset.antgoComponent ?? "");
      if (!root.id || !module) throw new Error("antgo: component module or identity missing");
      const identity = this.identity(root);
      if (identities.has(identity)) throw new Error("antgo: duplicate component identity");
      identities.add(identity);
      const context: ComponentContext = { ...this.context, models, declarations };
      if (parent)
        context.parentOf = (node) => (node.parentNode === tree ? parent : logicalParent(node));
      module.validate(root, context);
    }
  }
  async mount(tree: ParentNode): Promise<void> {
    await this.load(this.nodes(tree).map((node) => node.dataset.antgoComponent ?? ""));
    this.mountKnown(tree);
  }
  // For declared, already-loaded finite content. Reuses the normal atomic mount.
  mountKnown(tree: ParentNode, retained?: ReadonlySet<HTMLElement>, owned = false): void {
    const focus = captureFocus();
    const styleOrder = this.context.themes.styleOrder();
    const restoreDOM = checkpointDOM(tree, () => restoreFocus(focus));
    const models = this.context.models;
    const original = models.snapshot();
    const preview = models.preview([]);
    const transition = this.prepareChange({ removed: [], added: [tree] }, preview);
    const declarations = new Map<HTMLElement, Declaration>();
    this.validate(tree, preview, this.context.themes.graph, undefined, declarations);
    const restoreNative = this.checkpointNative();
    const batch = models.batch({ mount: owned });
    const publication = this.context.events.publication();
    try {
      transition.commit();
      models.restore(preview.snapshot());
      const autoFocus = this.mountPrepared(tree, retained, declarations);
      declarations.clear();
      if (needsRefresh(tree, owned, original, preview)) models.refresh();
      this.context.events.autoFocus(autoFocus);
      batch.commit();
    } catch (error) {
      declarations.clear();
      const errors: unknown[] = [error];
      const attempt = (action: () => void) => {
        try {
          action();
        } catch (rollbackError) {
          errors.push(rollbackError);
        }
      };
      attempt(() => models.restore(original));
      attempt(() => transition.rollback());
      attempt(() => batch.rollback());
      attempt(() => models.refresh());
      attempt(restoreDOM);
      attempt(() => publication.rollback());
      attempt(() => this.context.themes.restoreStyleOrder(styleOrder));
      attempt(restoreNative);
      if (errors.length > 1) throw new AggregateError(errors, "antgo: mount and rollback failed");
      throw error;
    }
    publication.commit();
  }
  mountPrepared(
    tree: ParentNode,
    retained?: ReadonlySet<HTMLElement>,
    declarations?: Map<HTMLElement, Declaration>,
  ): HTMLElement[] {
    const mounted: HTMLElement[] = [];
    const consumed: Node[] = [];
    const completions: { root: HTMLElement; complete: () => void }[] = [];
    try {
      for (const instance of this.instances.values()) instance.beforeMount?.(tree);
      const ordered = this.context.themes.development
        ? this.tokenConsumers.order(tree)
        : this.nodes(tree);
      for (const root of ordered) {
        if (this.tokenConsumers.attach(root)) consumed.push(root);
        if (
          !(root instanceof HTMLElement) ||
          !root.hasAttribute("data-antgo-component") ||
          this.instances.has(root)
        )
          continue;
        const module = this.modules.get(root.dataset.antgoComponent ?? "");
        if (!module) throw new Error("antgo: module not prepared");
        const declaration = this.inputDeclarations.get(root) ?? nativeInputDeclaration(root);
        const context = declarations?.has(root) ? { ...this.context, declarations } : this.context;
        const instance = this.context.models.mountingOwner(root, () => module.mount(root, context));
        this.instances.set(root, instance);
        if (declaration) this.inputDeclarations.set(root, declaration);
        mounted.push(root);
        if (instance.afterChildren) completions.push({ root, complete: instance.afterChildren });
      }
      // Complete in postorder while preserving the order between siblings.
      const pending: { root: HTMLElement; complete: () => void }[] = [];
      for (const entry of completions) {
        let parent = pending.at(-1);
        while (parent && !parent.root.contains(entry.root)) {
          pending.pop();
          parent.complete();
          parent = pending.at(-1);
        }
        pending.push(entry);
      }
      for (const { complete } of pending.reverse()) complete();
      for (const instance of this.instances.values()) instance.afterMount?.(tree);
      this.context.themes.apply(tree);
      return mounted.flatMap((root) => {
        const target = this.instances.get(root)?.autoFocus;
        return target ? [target] : [];
      });
    } catch (error) {
      const errors: unknown[] = [error];
      for (const root of mounted.reverse())
        try {
          this.destroyPrepared(root, retained);
        } catch (cleanup) {
          errors.push(cleanup);
        }
      this.tokenConsumers.removeNodes(consumed);
      if (errors.length > 1) throw new AggregateError(errors, "antgo: mount and cleanup failed");
      throw error;
    }
  }
  resetFields(
    form: HTMLElement,
    regions: Pick<Regions, "register" | "checkpoint">,
    names?: NamePath[],
  ): PreparedChange {
    const focused =
      document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    const selection =
      (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement) &&
      focused.selectionStart !== null
        ? {
            start: focused.selectionStart,
            end: focused.selectionEnd,
            direction: focused.selectionDirection,
          }
        : undefined;
    const registered = new Set(
      formElements(form, "[data-antgo-component]")
        .filter((node) => this.instances.has(node) && node.dataset.antgoForm === form.id)
        .map((node) => fieldItem(node).id),
    );
    const plans = resetBoundaries(form, names, registered).map((boundary) => {
      const original = boundaryNodes(boundary),
        parent = boundary.start.parentNode;
      if (!parent) throw Error("form: detached reset boundary");
      const snapshots = new Map<string, InstanceSnapshot>();
      for (const node of original)
        if (node instanceof HTMLElement)
          for (const [id, snapshot] of this.capture(node)) snapshots.set(id, snapshot);
      return {
        original,
        parent,
        snapshots,
        // Reset clones a field and its nested query regions. Restore the old
        // epochs on rollback, or subsequent responses target detached nodes.
        restoreRegions: original.flatMap((node) =>
          node instanceof HTMLElement ? [regions.checkpoint(node)] : [],
        ),
        fresh: original.map((node) => {
          const fresh = node.cloneNode(true);
          // Effects belong to the old mounted owner. Its cleanup releases their
          // listeners/styles; copying those nodes would create orphan effects.
          if (fresh instanceof Element)
            for (const wave of fresh.querySelectorAll("[data-antgo-wave]")) wave.remove();
          return fresh;
        }),
        marker: document.createComment("antgo reset"),
        started: false,
      };
    });
    const restoreFocus = () => {
      if (
        !focused?.isConnected ||
        !plans.some((plan) =>
          plan.original.some((node) => node === focused || node.contains(focused)),
        )
      )
        return;
      focused.focus({ preventScroll: true });
      if (
        (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement) &&
        selection
      )
        focused.setSelectionRange(selection.start, selection.end, selection.direction ?? undefined);
    };
    return {
      commit: () => {
        const autoFocus: HTMLElement[] = [];
        for (const plan of plans) {
          const first = plan.original[0];
          if (!first) throw Error("form: empty reset boundary");
          plan.parent.insertBefore(plan.marker, first);
          plan.started = true;
          for (const node of plan.original)
            if (node instanceof HTMLElement) this.destroyPrepared(node);
            else if (node instanceof Comment) this.tokenConsumers.remove(node);
          for (const node of plan.original) plan.parent.removeChild(node);
          for (const node of plan.fresh) plan.parent.insertBefore(node, plan.marker);
          for (const node of plan.fresh) if (node instanceof HTMLElement) regions.register(node);
          for (const node of plan.fresh)
            if (node instanceof HTMLElement) autoFocus.push(...this.mountPrepared(node));
            else if (node instanceof Comment) this.tokenConsumers.attach(node);
        }
        for (const plan of plans) plan.marker.remove();
        this.context.events.autoFocus(autoFocus);
      },
      rollback: () => {
        for (const plan of [...plans].reverse()) {
          if (!plan.started) continue;
          for (const node of plan.fresh)
            if (node instanceof HTMLElement) this.destroyPrepared(node);
            else if (node instanceof Comment) this.tokenConsumers.remove(node);
          const anchor =
            plan.marker.parentNode === plan.parent
              ? plan.marker
              : plan.fresh.find((node) => node.parentNode === plan.parent);
          if (!anchor) throw Error("form: reset rollback anchor missing");
          for (const node of plan.original) plan.parent.insertBefore(node, anchor);
          for (const node of plan.fresh)
            if (node.parentNode === plan.parent) plan.parent.removeChild(node);
          plan.marker.remove();
          for (const restore of plan.restoreRegions) restore();
          for (const node of plan.original)
            if (node instanceof HTMLElement) this.mountPrepared(node);
            else if (node instanceof Comment) this.tokenConsumers.attach(node);
          for (const node of plan.original)
            if (node instanceof HTMLElement) this.restore(node, plan.snapshots);
        }
        restoreFocus();
      },
    };
  }

  // Theme CSS can retarget a surviving native effect before model observers
  // paint. Enter its change boundary before writing any of those declarations.
  changeNative(action: () => void, scopes?: ReadonlySet<string>): void {
    let run = action;
    for (const [root, instance] of this.instances) {
      const change = instance.native?.change;
      if (!root.isConnected || !change) continue;
      if (scopes && !scopes.has(root.dataset.antgoTheme ?? "")) continue;
      const next = run;
      run = () => change(next);
    }
    run();
  }

  // Native form state can differ from a component's logical value. Capture it
  // once at the transaction boundary and restore only after all model observers.
  checkpointNative(owners?: ReadonlySet<HTMLElement>): () => void {
    if (this.closing) return () => {};
    const saved = this.nativeSnapshots(owners);
    return () => {
      const errors: unknown[] = [];
      for (const snapshot of saved) {
        if (!snapshot.root.isConnected) continue;
        try {
          if (this.instances.get(snapshot.root) === snapshot.instance) snapshot.content?.();
          this.instances.get(snapshot.root)?.native?.restore(snapshot.value);
        } catch (error) {
          errors.push(error);
        }
      }
      if (errors.length) throw new AggregateError(errors, "antgo: native rollback failed");
    };
  }
  private nativeSnapshots(owners?: ReadonlySet<HTMLElement>) {
    // An overlay may capture its children again while saving its own content.
    // Those checkpoints restore the original DOM, never a replacement tree.
    const previous = this.snapshotMode;
    this.snapshotMode = "native";
    try {
      const candidates = owners ?? this.instances.keys();
      return [...candidates].flatMap((root) => {
        const instance = this.instances.get(root);
        return instance?.native
          ? [
              {
                root,
                instance,
                value: instance.native.snapshot(),
                content: instance.native.checkpoint?.(),
              },
            ]
          : [];
      });
    } finally {
      this.snapshotMode = previous;
    }
  }
  capture(tree: ParentNode): Map<string, InstanceSnapshot> {
    const snapshots = new Map<string, InstanceSnapshot>();
    for (const [root, instance] of this.instances) {
      if (root !== tree && !logicalContains(tree, root)) continue;
      const identity = this.identity(root);
      if (snapshots.has(identity)) throw new Error("antgo: duplicate component identity");
      snapshots.set(identity, {
        root,
        type: root.dataset.antgoComponent ?? "",
        key: root.dataset.antgoStateKey ?? "",
        token: root.dataset.antgoInstance,
        data: instance.snapshot(this.snapshotMode),
      });
    }
    return snapshots;
  }
  restore(
    tree: ParentNode,
    snapshots: Map<string, InstanceSnapshot>,
    reset = false,
    retained?: ReadonlySet<HTMLElement>,
  ): void {
    if (reset) return;
    for (const root of this.nodes(tree)) {
      if (retained?.has(root)) continue;
      const previous = snapshots.get(this.identity(root));
      if (!previous || previous.type !== root.dataset.antgoComponent) continue;
      if (previous.root !== root && (!previous.key || previous.key !== root.dataset.antgoStateKey))
        continue;
      this.instances.get(root)?.restore(previous.data, previous.root !== root);
      this.instances.get(root)?.restoreOwned?.(snapshots);
      if (previous.token) root.dataset.antgoInstance = previous.token;
    }
  }
  preserveIdentities(tree: ParentNode, snapshots: Map<string, InstanceSnapshot>): void {
    for (const root of this.nodes(tree)) {
      const previous = snapshots.get(this.identity(root));
      if (
        previous?.token &&
        previous.type === root.dataset.antgoComponent &&
        previous.key &&
        previous.key === root.dataset.antgoStateKey
      )
        root.dataset.antgoInstance = previous.token;
    }
  }
  // Reconcile field stores in the same preview used by commands and themes.
  // Preparing is pure with respect to live models, registrations and DOM.
  prepareChange(change: TreeChange, models: Models): PreparedTreeChange {
    const previousRetired = this.retired;
    const retired = new Map(previousRetired);
    const removed = new Map<string, InstanceSnapshot>();
    // Projection and restoration use the same identities, clocks and native
    // models. A later planning attempt captures the then-current trees again.
    const snapshots = new Map<ParentNode, Map<string, InstanceSnapshot>>();
    for (const tree of change.removed) {
      const captured = this.capture(tree);
      snapshots.set(tree, captured);
      for (const [id, snapshot] of captured) removed.set(id, snapshot);
    }
    const additions = () => change.added.flatMap((tree) => this.nodes(tree));
    const identity = (root: HTMLElement) =>
      JSON.stringify([
        this.identity(root),
        root.dataset.antgoComponent ?? "",
        root.dataset.antgoStateKey ?? "",
      ]);
    const matched = new Set<HTMLElement>();
    const isAdded = (root: HTMLElement) =>
      change.added.some((tree) => tree === root || logicalContains(tree, root));
    const context = { ...this.context, models };
    // Project every added tree before field/model reconciliation. A settle may
    // preview the same response again after resources or Go theme computation.
    const projected = new Set<HTMLElement>();
    for (;;) {
      const pending = additions().filter((root) => !projected.has(root));
      if (!pending.length) break;
      for (const root of pending) {
        projected.add(root);
        if (!isAdded(root)) continue;
        const snapshot = removed.get(this.identity(root));
        const matches =
          snapshot &&
          snapshot.type === root.dataset.antgoComponent &&
          (snapshot.root === root ||
            (!!snapshot.key && snapshot.key === root.dataset.antgoStateKey));
        const preserve =
          !!matches && !change.reset?.some((tree) => tree === root || logicalContains(tree, root));
        this.modules
          .get(root.dataset.antgoComponent ?? "")
          ?.project?.(
            root,
            matches ? snapshot.data : undefined,
            context,
            preserve,
            preserve ? snapshot.root : undefined,
          );
      }
    }
    for (const snapshot of removed.values()) {
      const module = this.modules.get(snapshot.type);
      if (!module?.reconcile) continue;
      const next = additions().find(
        (root) =>
          isAdded(root) &&
          this.identity(root) === this.identity(snapshot.root) &&
          root.dataset.antgoComponent === snapshot.type &&
          (root === snapshot.root ||
            (!!snapshot.key && root.dataset.antgoStateKey === snapshot.key)),
      );
      module.reconcile(next, snapshot.data, context, false);
      if (next) {
        matched.add(next);
        retired.delete(identity(next));
      } else retired.set(identity(snapshot.root), { type: snapshot.type, data: snapshot.data });
    }
    for (const root of additions()) {
      if (
        !isAdded(root) ||
        matched.has(root) ||
        (this.instances.has(root) && !removed.has(this.identity(root)))
      )
        continue;
      const previous = retired.get(identity(root));
      if (!previous) {
        this.modules.get(root.dataset.antgoComponent ?? "")?.initialize?.(root, context);
        continue;
      }
      this.modules.get(previous.type)?.reconcile?.(root, previous.data, context, true);
      retired.delete(identity(root));
    }
    const owners: PreparedChange[] = [];
    for (const [root, instance] of this.instances) {
      const removed = change.removed.some((tree) => tree === root || logicalContains(tree, root));
      const prepared = removed
        ? instance.prepareRemoval?.(change, models)
        : instance.prepareChange?.(change, models);
      if (prepared) owners.push(prepared);
    }
    return {
      snapshots,
      commit: () => {
        this.retired = retired;
        for (const owner of owners) owner.commit();
      },
      rollback: () => {
        this.retired = previousRetired;
        for (const owner of [...owners].reverse()) owner.rollback();
      },
    };
  }
  // A discarded document has no future rollback target. Drain all instances,
  // including detached portals, exactly once even during recursive cleanup.
  disposeDocument(tree: Document): void {
    if (this.closing) return;
    this.closing = true;
    const errors: unknown[] = [];
    const attempt = (fn: () => void) => {
      try {
        fn();
      } catch (error) {
        errors.push(error);
      }
    };
    attempt(() => this.context.events.dispose());
    attempt(() => this.tokenConsumers.remove(tree));
    const instances = [...this.instances.values()];
    this.instances.clear();
    for (const instance of instances) attempt(() => instance.destroy());
    if (errors.length) throw new AggregateError(errors, "antgo: document cleanup failed");
  }
  destroy(tree: ParentNode, retained?: ReadonlySet<HTMLElement>, owned = false): void {
    if (this.closing) return;
    const models = this.context.models;
    const original = models.snapshot();
    const styleOrder = this.context.themes.styleOrder();
    const preview = models.preview([]);
    const transition = this.prepareChange({ removed: [tree], added: [] }, preview);
    const snapshots = transition.snapshots.get(tree);
    if (!snapshots) throw Error("antgo: missing removal checkpoint");
    const restoreNative = this.checkpointNative();
    const focus = captureFocus();
    const batch = models.batch();
    const publication = this.context.events.publication();
    try {
      transition.commit();
      this.destroyPrepared(tree, retained);
      models.restore(preview.snapshot());
      if (needsRefresh(tree, owned, original, preview)) models.refresh();
      batch.commit();
    } catch (error) {
      const errors: unknown[] = [error];
      const attempt = (action: () => void) => {
        try {
          action();
        } catch (rollbackError) {
          errors.push(rollbackError);
        }
      };
      attempt(() => models.restore(original));
      attempt(() => transition.rollback());
      attempt(() => {
        this.mountPrepared(tree, retained);
      });
      attempt(() => this.restore(tree, snapshots, false, retained));
      attempt(() => batch.rollback());
      attempt(() => models.refresh());
      attempt(() => restoreFocus(focus));
      attempt(() => publication.rollback());
      attempt(() => this.context.themes.restoreStyleOrder(styleOrder));
      attempt(restoreNative);
      if (errors.length > 1) throw new AggregateError(errors, "antgo: destroy and rollback failed");
      throw error;
    }
    publication.commit();
  }
  destroyPrepared(tree: ParentNode, retained?: ReadonlySet<HTMLElement>): void {
    this.tokenConsumers.remove(tree, retained);
    const errors: unknown[] = [];
    try {
      this.context.events.destroyTree(tree, retained);
    } catch (error) {
      errors.push(error);
    }
    for (const [root, instance] of this.instances) {
      if (retained?.has(root)) continue;
      if (root !== tree && !logicalContains(tree, root)) continue;
      this.instances.delete(root);
      try {
        instance.destroy();
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) throw new AggregateError(errors, "antgo: subtree cleanup failed");
  }
  cleanupRemoved(): void {
    this.tokenConsumers.cleanupRemoved();
    for (const root of this.instances.keys()) if (!root.isConnected) this.destroy(root);
  }
}

// Only newly mounted components request focus. Rollback remount requests are
// deliberately discarded; the transaction restores the previous focused node.
export function focusMounted(targets: HTMLElement[]): void {
  for (const target of targets)
    if (target.isConnected && !(target instanceof HTMLButtonElement && target.disabled))
      target.focus();
}
