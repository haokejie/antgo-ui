import {
  type FormProviderConfig,
  type JSONValue,
  parseFormConfig,
  parseFormProviderConfig,
} from "../../internal/browser/generated/protocol";
import type { Events } from "../../internal/browser/runtime/events";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { computedValue } from "../../internal/browser/shared/computed";
import { isRecord } from "../../internal/browser/shared/schema";

type ProviderState = {
  root: HTMLElement;
  config: FormProviderConfig;
  forms: Map<string, HTMLElement>;
};
function config(root: HTMLElement) {
  return parseFormProviderConfig(JSON.parse(root.dataset.antgoProps ?? ""));
}
function findProvider(root: HTMLElement, id: string): HTMLElement | undefined {
  const scope = root.getRootNode();
  const candidates =
    "querySelectorAll" in scope
      ? [...(scope as ParentNode).querySelectorAll<HTMLElement>("[data-antgo-form-provider]")]
      : [];
  return candidates.find((node) => node.id === id) ?? document.getElementById(id) ?? undefined;
}
export function validateProvider(root: HTMLElement): void {
  if (!(root instanceof HTMLTemplateElement) || !root.id)
    throw Error("form: invalid Provider marker");
  const seen = new Set<string>();
  let node: HTMLElement | undefined = root;
  while (node) {
    if (seen.size >= 64 || seen.has(node.id) || node.dataset.antgoFormProvider !== "true")
      throw Error("form: invalid/cyclic Provider context");
    seen.add(node.id);
    const parent = config(node).parent;
    if (!parent) break;
    node = findProvider(root, parent);
    if (!node) throw Error("form: missing parent Provider");
  }
}
export function validateProviderForm(root: HTMLElement, provider: string | undefined): void {
  if (provider === undefined) return;
  const parent = findProvider(root, provider);
  if (!parent) throw Error("form: missing Form Provider");
  validateProvider(parent);
}
class Registry {
  readonly providers = new Map<string, ProviderState>();
  constructor(readonly context: ComponentContext) {
    context.events.observeFormMounts((root, mounted) => this.registration(root, mounted));
  }
  chain(id: string | undefined): ProviderState[] {
    const result: ProviderState[] = [];
    const seen = new Set<string>();
    while (id) {
      if (seen.has(id) || seen.size >= 64) throw Error("form: cyclic mounted Provider");
      seen.add(id);
      const state = this.providers.get(id);
      if (!state) break;
      result.push(state);
      id = state.config.parent;
    }
    return result;
  }
  registration(root: HTMLElement, mounted: boolean): () => void {
    const form = parseFormConfig(JSON.parse(root.dataset.antgoProps ?? ""));
    if (
      mounted &&
      this.context.themes.graph.require(root.dataset.antgoTheme ?? "").settings.formProvider !==
        form.provider
    )
      throw Error("form: Provider context disagrees with configuration");
    if (!form.name) return () => {};
    const undo: (() => void)[] = [];
    for (const state of this.chain(form.provider)) {
      const previous = state.forms.get(form.name),
        name = form.name;
      undo.push(() => {
        if (previous) state.forms.set(name, previous);
        else state.forms.delete(name);
      });
      if (mounted) state.forms.set(name, root);
      else state.forms.delete(name);
    }
    return () => {
      for (const restore of undo.reverse()) restore();
    };
  }
  members(state: ProviderState): { id: string; name: string }[] {
    return this.context.events.mountedForms().flatMap((root) => {
      const form = parseFormConfig(JSON.parse(root.dataset.antgoProps ?? ""));
      return form.name && this.chain(form.provider).includes(state)
        ? [{ id: root.id, name: form.name }]
        : [];
    });
  }
}
const registries = new WeakMap<Events, Registry>();
function registry(context: ComponentContext): Registry {
  let saved = registries.get(context.events);
  if (!saved) {
    saved = new Registry(context);
    registries.set(context.events, saved);
  }
  return saved;
}
export function hasProviderCallback(
  context: ComponentContext,
  provider: string | undefined,
  kind: "change" | "finish",
): boolean {
  if (!provider) return false;
  return registry(context)
    .chain(provider)
    .some((state) => (kind === "change" ? !!state.config.onChange : !!state.config.onFinish));
}
export function notifyProvider(
  root: HTMLElement,
  context: ComponentContext,
  kind: "change" | "finish",
  payload: JSONValue,
): void {
  const form = parseFormConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (!form.provider) return;
  for (const state of registry(context).chain(form.provider)) {
    const binding = kind === "change" ? state.config.onChange : state.config.onFinish;
    if (!binding) continue;
    const forms = Object.fromEntries(
      [...state.forms].map(([name, node]) => [name, context.events.formHandle(node)]),
    );
    context.events.emit(state.root, `form.provider-${kind}`, binding, {
      name: computedValue(form.name),
      forms,
      ...(kind === "change" ? { changedFields: payload } : { values: payload }),
    });
  }
}
export const mountProvider: Mount = (root, context) =>
  lifecycle((owner) => {
    validateProvider(root);
    const graph = registry(context),
      state: ProviderState = { root, config: config(root), forms: new Map() };
    if (graph.providers.has(root.id)) throw Error("form: duplicate mounted Provider");
    if (state.config.parent && !graph.providers.has(state.config.parent))
      throw Error("form: parent Provider is not mounted");
    const scope = context.themes.graph.require(root.dataset.antgoTheme ?? "");
    if (scope.settings.formProvider !== root.id)
      throw Error("form: invalid Provider configuration scope");
    const parent = scope.definition.parent
      ? context.themes.graph.require(scope.definition.parent).settings.formProvider
      : undefined;
    if ((parent ?? "") !== state.config.parent)
      throw Error("form: Provider parent context mismatch");
    graph.providers.set(root.id, state);
    const undone: (() => void)[] = [];
    let ready = false;
    owner.cleanup(() => {
      if (!ready) {
        for (const undo of undone.reverse()) undo();
      } else
        for (const node of context.events.mountedForms()) {
          const form = parseFormConfig(JSON.parse(node.dataset.antgoProps ?? ""));
          if (graph.chain(form.provider).includes(state)) graph.registration(node, false);
        }
      graph.providers.delete(root.id);
    });
    for (const node of context.events.mountedForms()) {
      const form = parseFormConfig(JSON.parse(node.dataset.antgoProps ?? ""));
      if (graph.chain(form.provider).includes(state)) undone.push(graph.registration(node, true));
    }
    ready = true;
    return {
      update: () => {},
      snapshot: () => ({
        kind: "provider",
        members: graph.members(state),
        forms: [...state.forms].map(([name, node]) => ({ name, id: node.id })),
      }),
      restore: (snapshot) => {
        if (
          !isRecord(snapshot) ||
          snapshot.kind !== "provider" ||
          !Array.isArray(snapshot.members) ||
          !Array.isArray(snapshot.forms)
        )
          throw Error("form: invalid Provider snapshot");
        const prior = new Map<string, string>();
        for (const member of snapshot.members) {
          if (!isRecord(member) || typeof member.id !== "string" || typeof member.name !== "string")
            throw Error("form: invalid Provider member");
          prior.set(member.id, member.name);
        }
        const current = new Map(context.events.mountedForms().map((node) => [node.id, node]));
        const fresh = [...state.forms].filter(([name, node]) => prior.get(node.id) !== name);
        state.forms.clear();
        for (const entry of snapshot.forms) {
          if (!isRecord(entry) || typeof entry.id !== "string" || typeof entry.name !== "string")
            throw Error("form: invalid Provider registration");
          const node = current.get(entry.id);
          if (!node) continue;
          const form = parseFormConfig(JSON.parse(node.dataset.antgoProps ?? ""));
          if (form.name === entry.name && graph.chain(form.provider).includes(state))
            state.forms.set(entry.name, node);
        }
        for (const [name, node] of fresh) state.forms.set(name, node);
      },
    };
  });
