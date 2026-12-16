export type ParentContribution = {
  source: HTMLElement;
  target: string;
  key: string;
  errors: readonly string[];
  warnings: readonly string[];
  meta?: {
    name: readonly (string | number)[];
    touched: boolean;
    validating: boolean;
    validated: boolean;
  };
};
type Options = {
  read: () => readonly ParentContribution[];
  targets: () => readonly string[];
  repaint: () => void;
};
type Snapshot = { target: string; key: string; fingerprint: string };
type Entry = Options & {
  root: HTMLElement;
  active: boolean;
  pending: boolean;
  previous: Map<HTMLElement, Snapshot>;
  owned: Set<string>;
};
type Pointer = { entry: Entry; source: HTMLElement };
type Registry = {
  entries: Map<HTMLElement, Entry>;
  targets: Map<string, Record<string, Pointer>>;
};
const registries = new WeakMap<object, Registry>();

function live(entry: Entry): Map<HTMLElement, ParentContribution> {
  const refs = new Map<HTMLElement, ParentContribution>();
  for (const ref of entry.read()) {
    if (!ref.source || !ref.target || typeof ref.key !== "string" || refs.has(ref.source))
      throw Error("form: invalid parent status contribution");
    refs.set(ref.source, ref);
  }
  return refs;
}
function notify(registry: Registry, targets: ReadonlySet<string>): void {
  for (const entry of registry.entries.values()) {
    if (entry.pending || ![...targets].some((target) => entry.owned.has(target))) continue;
    entry.pending = true;
    queueMicrotask(() => {
      entry.pending = false;
      if (entry.active && registry.entries.get(entry.root) === entry) entry.repaint();
    });
  }
}
function remove(registry: Registry, target: string, key: string): void {
  const refs = registry.targets.get(target);
  if (!refs) return;
  // The original notifier deletes this key even if another source last wrote it.
  delete refs[key];
  if (!Object.keys(refs).length) registry.targets.delete(target);
}

/** Source/target ownership and the original merged-name key are supplied by Form. */
export function registerParentStatus(
  events: object,
  root: HTMLElement,
  options: Options,
): {
  publish: () => void;
  read: (target: string) => readonly ParentContribution[];
  dispose: () => void;
} {
  let registry = registries.get(events);
  if (!registry) {
    registry = { entries: new Map(), targets: new Map() };
    registries.set(events, registry);
  }
  const current = registry;
  if (current.entries.has(root)) throw Error("form: parent status owner already registered");
  const entry: Entry = {
    ...options,
    root,
    active: true,
    pending: false,
    previous: new Map(),
    owned: new Set(),
  };
  const assertActive = () => {
    if (!entry.active || current.entries.get(root) !== entry)
      throw Error("form: inactive parent status owner");
  };
  const publish = () => {
    assertActive();
    const refs = live(entry),
      targetList = entry.targets(),
      owned = new Set(targetList),
      changed = new Set<string>(),
      next = new Map<HTMLElement, Snapshot>();
    if (owned.size !== targetList.length || [...owned].some((target) => !target))
      throw Error("form: invalid parent status targets");
    for (const other of current.entries.values())
      if (other !== entry && [...owned].some((target) => other.owned.has(target)))
        throw Error("form: parent status target has multiple owners");
    for (const [source, ref] of refs)
      next.set(source, {
        target: ref.target,
        key: ref.key,
        fingerprint: JSON.stringify([
          ref.target,
          ref.key,
          ref.errors,
          ref.warnings,
          ref.meta && [ref.meta.name, ref.meta.touched, ref.meta.validating, ref.meta.validated],
        ]),
      });
    for (const target of owned)
      if (!entry.owned.has(target) && current.targets.has(target)) changed.add(target);
    entry.owned = owned;
    for (const [source, previous] of entry.previous) {
      const next = refs.get(source);
      if (next?.target === previous.target && next.key === previous.key) continue;
      remove(current, previous.target, previous.key);
      changed.add(previous.target);
    }
    for (const [source, ref] of refs) {
      const fingerprint = next.get(source)?.fingerprint;
      if (entry.previous.get(source)?.fingerprint === fingerprint) continue;
      let target = current.targets.get(ref.target);
      if (!target) {
        target = Object.create(null) as Record<string, Pointer>;
        current.targets.set(ref.target, target);
      }
      target[ref.key] = { entry, source };
      changed.add(ref.target);
    }
    entry.previous = next;
    notify(current, changed);
  };
  current.entries.set(root, entry);
  try {
    publish();
  } catch (error) {
    current.entries.delete(root);
    entry.active = false;
    if (!current.entries.size) registries.delete(events);
    throw error;
  }
  return {
    publish,
    read(target) {
      assertActive();
      if (!entry.targets().includes(target)) throw Error("form: parent status target is not owned");
      const refs: ParentContribution[] = [],
        snapshots = new Map<Entry, Map<HTMLElement, ParentContribution>>();
      for (const [key, pointer] of Object.entries(current.targets.get(target) ?? {})) {
        if (!pointer.entry.active || current.entries.get(pointer.entry.root) !== pointer.entry)
          continue;
        let values = snapshots.get(pointer.entry);
        if (!values) {
          values = live(pointer.entry);
          snapshots.set(pointer.entry, values);
        }
        const ref = values.get(pointer.source);
        if (ref?.target === target && ref.key === key) refs.push(ref);
      }
      return refs;
    },
    dispose() {
      if (!entry.active) return;
      entry.active = false;
      if (current.entries.get(root) !== entry) return;
      const changed = new Set<string>();
      for (const previous of entry.previous.values()) {
        remove(current, previous.target, previous.key);
        changed.add(previous.target);
      }
      entry.previous.clear();
      current.entries.delete(root);
      notify(current, changed);
      if (!current.entries.size) registries.delete(events);
    },
  };
}
