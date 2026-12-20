import { parsePageConfig, VERSION } from "../generated/protocol";
import { manageShadow, releaseShadow } from "../shared/roots";
import { connectThemeBindings } from "../theme/bindings";
import { Themes } from "../theme/scopes";
import { Events } from "./events";
import { type Loader, Runtime } from "./lifecycle";
import { Models } from "./models";
import { Regions } from "./regions";
import { Resources } from "./resources";

export type { ComponentContext, Mount, Mounted } from "./lifecycle";

let active: Runtime | undefined;
let regions: Regions | undefined;
export function report(error: unknown): void {
  const value = error instanceof Error ? error : new Error(String(error));
  console.error(value);
  document.dispatchEvent(new CustomEvent("antgo:error", { detail: value }));
}
function mountKnown(
  runtime: Runtime,
  manager: Regions,
  tree: ParentNode,
  retained?: ReadonlySet<HTMLElement>,
  owned = false,
): void {
  const undo = manager.checkpoint(tree);
  try {
    manager.register(tree);
    runtime.mountKnown(tree, retained, owned);
  } catch (error) {
    undo();
    throw error;
  }
}
function destroyKnown(
  runtime: Runtime,
  manager: Regions,
  tree: ParentNode,
  retained?: ReadonlySet<HTMLElement>,
  owned = false,
): void {
  const undo = manager.checkpoint(tree);
  try {
    manager.invalidate(tree);
    runtime.destroy(tree, retained, owned);
  } catch (error) {
    undo();
    throw error;
  }
}
function replaceOwnedInputs(
  runtime: Runtime,
  manager: Regions,
  tree: HTMLElement,
  content: DocumentFragment,
): (() => void) | undefined {
  const swap = runtime.prepareInputSwap(tree, content);
  if (!swap) return;
  const { retained } = swap;
  const saved = runtime.capture(tree);
  const regions = manager.checkpoint(tree);
  const mount = () => {
    mountKnown(runtime, manager, tree, retained);
    runtime.restore(tree, saved, false, retained);
  };
  const rollback = () => {
    destroyKnown(runtime, manager, tree, retained);
    swap.rollback();
    regions();
    mount();
  };
  destroyKnown(runtime, manager, tree, retained);
  try {
    swap.commit();
    mount();
  } catch (error) {
    try {
      rollback();
    } catch (failure) {
      throw new AggregateError(
        [error, failure],
        "antgo: owned content replacement and rollback failed",
      );
    }
    throw error;
  }
  return rollback;
}
export async function mount(tree: ParentNode): Promise<void> {
  if (!active || !regions) throw Error("antgo: runtime has not booted");
  await active.load(active.nodes(tree).map((node) => node.dataset.antgoComponent ?? ""));
  const rollback = tree instanceof ShadowRoot ? manageShadow(tree) : () => {};
  try {
    mountKnown(active, regions, tree);
  } catch (error) {
    rollback();
    throw error;
  }
}
export function destroy(tree: ParentNode): void {
  if (!active || !regions) throw Error("antgo: runtime has not booted");
  destroyKnown(active, regions, tree);
  if (tree instanceof ShadowRoot) releaseShadow(tree);
}
export async function boot(
  build: string,
  loaders: Record<string, Loader>,
  statics: string[],
): Promise<void> {
  if (active) throw new Error("antgo: runtime is already booted");
  const node = document.getElementById("antgo-config");
  if (!node) throw new Error("antgo: missing page configuration");
  const configuration = parsePageConfig(JSON.parse(node.textContent ?? ""));
  if (
    configuration.protocol !== VERSION ||
    configuration.build !== build ||
    !/^[a-f0-9]{16}$/.test(build) ||
    !configuration.scope
  )
    throw new Error("antgo: HTML and runtime protocol/build mismatch");
  const resources = new Resources(configuration);
  await resources.initial();
  const themes = new Themes(configuration, (run, scopes) => runtime.changeNative(run, scopes));
  themes.validate(document);
  const models = new Models(configuration.models);
  const events = new Events(configuration, models, report, themes, (owners) =>
    runtime.checkpointNative(owners),
  );
  const runtime: Runtime = new Runtime(
    {
      models,
      events,
      themes,
      report,
      resetFields: (form, names) => runtime.resetFields(form, manager, names),
      mountOwned: (tree) => mountKnown(runtime, manager, tree, undefined, true),
      destroyOwned: (tree) => destroyKnown(runtime, manager, tree, undefined, true),
      replaceOwnedInputs: (tree, content) => replaceOwnedInputs(runtime, manager, tree, content),
      releaseContent: (owner) => {
        const previous = themes.graph;
        const roots = [...previous.records.values()]
          .filter((record) => record.definition.owner === owner)
          .map((record) => record.definition.id);
        const owners = new Set([owner]);
        for (const record of previous.records.values())
          if (roots.some((id) => previous.descendants(record.definition.id, id)))
            owners.add(record.definition.owner);
        const graph = previous.additions(owners, []);
        if (graph !== previous) {
          themes.install(themes.prepare(graph, themes.resources));
          themes.publish(previous);
        }
      },
      captureTree: (tree) => runtime.capture(tree),
      checkpointRegions: (tree) => manager.checkpoint(tree),
      restoreTree: (tree, snapshots) => runtime.restore(tree, snapshots),
      checkpointNative: (names) =>
        runtime.checkpointNative(names ? models.nativeOwners(names) : undefined),
    },
    loaders,
    new Set(statics),
  );
  const manager = new Regions(runtime, models, events, resources, themes);
  events.setCommit((...args) => manager.apply(...args));
  const disconnectBindings = connectThemeBindings(themes, models, report);
  await runtime.load(configuration.resources);
  await runtime.mount(document);
  active = runtime;
  regions = manager;
  const observer = new MutationObserver(() => runtime.cleanupRemoved());
  observer.observe(document.body, { childList: true, subtree: true });
  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) {
      observer.disconnect();
      disconnectBindings();
      runtime.destroy(document);
    }
  });
  document.documentElement.dataset.antgoReady = "true";
}
