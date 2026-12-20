import type { Envelope, Fragment, Response } from "../generated/protocol";
import { readLayout } from "../shared/compact";
import { captureFocus, type Focus, focusKey, restoreFocus } from "../shared/focus";
import { closestLogical, logicalContains, queryLogical } from "../shared/logical-tree";
import { ownedContents, transferredContents } from "../shared/owned-content";
import {
  readRegionRevision as readRevision,
  validatePreparedContent,
} from "../shared/prepared-content";
import { findDOMID } from "../shared/roots";
import { beginStyleTransfer } from "../shared/shared-styles";
import type { Resolved } from "../theme/index";
import type { ThemeAddition, Themes } from "../theme/scopes";
import type { Events, ResponseSource } from "./events";
import type { Runtime } from "./lifecycle";
import type { Models, ModelVersions } from "./models";
import type { Resources } from "./resources";

type Plan = {
  fragment: Fragment;
  target: HTMLElement;
  content: DocumentFragment;
  ids: Map<string, HTMLElement>;
};
type Epoch = { node: HTMLElement | undefined; revision: number };
type Continuity = { region: HTMLElement; from: number; through: number };
type Position = { element: HTMLElement; left: number; top: number; key: string; type: string };

function positions(targets: HTMLElement[]): Position[] {
  const nodes = new Set<HTMLElement>();
  for (const target of targets) {
    nodes.add(target);
    for (const node of queryLogical<HTMLElement>(target, "[id]"))
      if (node.scrollTop || node.scrollLeft) nodes.add(node);
  }
  return [...nodes].map((element) => ({
    element,
    left: element.scrollLeft,
    top: element.scrollTop,
    key: focusKey(element.closest<HTMLElement>("[data-antgo-component]")),
    type: element.closest<HTMLElement>("[data-antgo-component]")?.dataset.antgoComponent ?? "",
  }));
}
function restorePosition(
  scroll: Position[],
  focus: Focus | null,
  viewport: { left: number; top: number },
): void {
  restoreFocus(focus);
  for (const position of scroll) {
    const target = position.element.isConnected ? position.element : findDOMID(position.element.id);
    const owner = target?.closest<HTMLElement>("[data-antgo-component]");
    if (
      target &&
      target.tagName === position.element.tagName &&
      (target === position.element ||
        (position.key &&
          focusKey(owner) === position.key &&
          owner?.dataset.antgoComponent === position.type))
    ) {
      target.scrollLeft = position.left;
      target.scrollTop = position.top;
    }
  }
  window.scrollTo(viewport.left, viewport.top);
}

export class Regions {
  private epochs = new Map<string, Epoch>();
  private readonly continuity = new WeakMap<HTMLElement, Continuity>();
  constructor(
    private readonly runtime: Runtime,
    private readonly models: Models,
    private readonly events: Events,
    private readonly resources: Resources,
    private readonly themes: Themes,
  ) {
    this.register(document);
  }
  checkpoint(tree: ParentNode): () => void {
    const nodes = queryLogical<HTMLElement>(tree, "[data-antgo-region]");
    if (tree instanceof HTMLElement && tree.matches("[data-antgo-region]")) nodes.unshift(tree);
    const saved = nodes.map((node) => ({
      node,
      revision: node.getAttribute("data-antgo-revision"),
      epoch: this.epochs.get(node.id),
    }));
    return () => {
      for (const { node, revision, epoch } of saved) {
        if (epoch) this.epochs.set(node.id, epoch);
        else this.epochs.delete(node.id);
        if (revision === null) node.removeAttribute("data-antgo-revision");
        else node.setAttribute("data-antgo-revision", revision);
      }
    };
  }
  register(tree: ParentNode): void {
    const nodes = queryLogical<HTMLElement>(tree, "[data-antgo-region]");
    if (tree instanceof HTMLElement && tree.matches("[data-antgo-region]")) nodes.unshift(tree);
    for (const node of nodes) {
      readLayout(node);
      const revision = readRevision(node);
      const previous = this.epochs.get(node.id);
      const next = previous && previous.node !== node ? previous.revision + 1 : revision;
      node.dataset.antgoRevision = String(next);
      this.epochs.set(node.id, { node, revision: next });
    }
  }
  invalidate(tree: ParentNode): void {
    const nodes = queryLogical<HTMLElement>(tree, "[data-antgo-region]");
    if (tree instanceof HTMLElement && tree.matches("[data-antgo-region]")) nodes.unshift(tree);
    for (const node of nodes) {
      const revision = readRevision(node) + 1;
      node.dataset.antgoRevision = String(revision);
      this.epochs.set(node.id, { node: undefined, revision });
    }
  }
  cleanupRemoved(): void {
    for (const epoch of this.epochs.values()) {
      if (epoch.node && !epoch.node.isConnected) epoch.node = undefined;
    }
  }
  private currentRegion(node: HTMLElement, revision: number): boolean {
    const epoch = this.epochs.get(node.id);
    return (
      epoch?.node === node &&
      epoch.revision === revision &&
      Number(node.dataset.antgoRevision) === revision
    );
  }
  private validOrigin(envelope: Envelope): boolean {
    if (!envelope.region) return envelope.revision === 0;
    const origin = findDOMID(envelope.region);
    return (
      origin !== null &&
      origin.dataset.antgoRegion === envelope.region &&
      this.currentRegion(origin, envelope.revision)
    );
  }
  async apply(
    response: Response,
    envelope: Envelope,
    versions: ModelVersions,
    current: () => boolean,
    allowed: readonly string[],
    themeVersions: Map<string, number>,
    signal: AbortSignal,
    source: ResponseSource,
  ): Promise<boolean> {
    // A retained Input can still acknowledge or write an existing model across
    // its own renderer's frames. Fragment and instance commands use strict epochs.
    const canContinue =
      !response.fragments.length &&
      !response.resources.length &&
      response.operations.every(
        (command) => command.type === "model.set" && versions.has(command.target),
      );
    const validOrigin = () => {
      if (this.validOrigin(envelope)) return true;
      const continuation = canContinue ? this.continuity.get(source.root) : undefined;
      return (
        continuation !== undefined &&
        source.origin === continuation.region &&
        envelope.region === continuation.region.id &&
        envelope.revision >= continuation.from &&
        envelope.revision < continuation.through &&
        findDOMID(envelope.region) === continuation.region &&
        closestLogical(source.root, "[data-antgo-region]") === continuation.region &&
        this.currentRegion(continuation.region, continuation.through)
      );
    };
    // An empty acknowledgement has no transaction to prepare. Its liveness
    // and Region generation still govern whether completion is published.
    if (!response.fragments.length && !response.operations.length && !response.resources.length)
      return current() && validOrigin();
    // A model-only response commits through the same indexed subscriptions as
    // local writes. Restoring its projected values first would hide the change.
    const modelOnly =
      !response.fragments.length &&
      !response.resources.length &&
      response.operations.every((op) => op.type.startsWith("model."));
    const plans: Plan[] = [];
    const seen = new Set<string>();
    for (const fragment of response.fragments) {
      if (
        seen.has(fragment.region) ||
        !allowed.includes(fragment.region) ||
        fragment.previous !== envelope.regions[fragment.region] ||
        fragment.previous < 1 ||
        fragment.revision !== fragment.previous + 1
      )
        throw new Error("antgo: invalid fragment target or revision");
      seen.add(fragment.region);
      const target = findDOMID(fragment.region);
      if (
        !target ||
        target.dataset.antgoRegion !== fragment.region ||
        !this.currentRegion(target, fragment.previous)
      )
        return false;
      const template = document.createElement("template");
      template.innerHTML = fragment.html;
      const ids = validatePreparedContent(template.content);
      plans.push({ fragment, target, content: template.content, ids });
    }
    const targets = plans.map((plan) => plan.target);
    for (let i = 0; i < targets.length; i++)
      for (let j = i + 1; j < targets.length; j++)
        if (
          logicalContains(targets[i] as HTMLElement, targets[j] as HTMLElement) ||
          logicalContains(targets[j] as HTMLElement, targets[i] as HTMLElement)
        )
          throw new Error("antgo: overlapping Region replacements");
    const ownedTargets: HTMLElement[] = [];
    const removed = (node: HTMLElement): boolean =>
      targets.some((target) => target !== node && logicalContains(target, node)) ||
      ownedTargets.some((target) => logicalContains(target, node));
    const allIDs = new Map<string, HTMLElement>();
    for (const plan of plans)
      for (const [id, node] of plan.ids) {
        const existing = findDOMID(id);
        if (allIDs.has(id) || (existing && !removed(existing)))
          throw new Error(`antgo: fragment ID conflicts with document: ${id}`);
        allIDs.set(id, node);
      }
    const contentTrees: ParentNode[] = plans.map((plan) => plan.content);
    const lookup = (id: string): HTMLElement | null => {
      const next = allIDs.get(id);
      if (next)
        return contentTrees.some((tree) => logicalContains(tree, next)) ||
          plans.some((plan) => logicalContains(plan.target, next))
          ? next
          : null;
      const node = findDOMID(id);
      return node && !removed(node) ? node : null;
    };
    const contents = ownedContents(response.operations, lookup);
    const explicitOwners = new Set(contents.map((plan) => plan.description.owner));
    for (const plan of plans)
      if (!plan.fragment.reset)
        contents.push(...transferredContents(plan.target, plan.content, explicitOwners));
    contentTrees.push(...contents.map((plan) => plan.content));
    const contentOwners = new Set<string>();
    for (const plan of contents) {
      if (contentOwners.has(plan.description.owner))
        throw Error("antgo: duplicate prepared content owner in response");
      contentOwners.add(plan.description.owner);
      if (plan.previous) ownedTargets.push(plan.previous);
    }
    for (const plan of contents)
      for (const [id, node] of plan.ids) {
        const existing = findDOMID(id);
        if (allIDs.has(id) || (existing && !removed(existing)))
          throw Error(`antgo: prepared content ID conflicts with document: ${id}`);
        allIDs.set(id, node);
      }
    const changedTrees = [...targets, ...ownedTargets];
    const additions = [
      ...plans.map((plan) => plan.content),
      ...contents.map((plan) => plan.content),
    ];
    const descriptions = new Set(response.resources.map((resource) => resource.id));
    for (const content of additions)
      for (const node of this.runtime.nodes(content))
        if (
          !descriptions.has(node.dataset.antgoComponent ?? "") &&
          !(
            contents.some((plan) => plan.content === content && plan.retained) &&
            this.themes.resources.has(node.dataset.antgoComponent ?? "")
          )
        )
          throw new Error("antgo: fragment component resource was not declared");
    // Canonical identity and projection belong to the declared component module.
    // Verify and lease resources before either preview; release on every exit.
    const lease = await this.resources.prepare(response.resources, (id) => this.runtime.known(id));
    try {
      await this.runtime.load(response.resources.map((resource) => resource.id));
      for (const plan of plans)
        if (!plan.fragment.reset)
          this.runtime.preserveIdentities(plan.content, this.runtime.capture(plan.target));
      for (const plan of contents)
        if (plan.previous)
          this.runtime.preserveIdentities(plan.content, this.runtime.capture(plan.previous));
      const merge = () => {
        const preview = this.models.preview([
          ...plans.flatMap((plan) => plan.fragment.models),
          ...contents.flatMap((plan) => plan.description.models),
        ]);
        const transition = preview.withResponse(versions, () =>
          this.runtime.prepareChange(
            {
              removed: changedTrees,
              added: additions,
              operations: response.operations,
              reset: plans.filter((plan) => plan.fragment.reset).map((plan) => plan.content),
            },
            preview,
          ),
        );
        return { preview, transition };
      };
      const themePreview = (answers: Resolved[]) => {
        const removed = new Set<string>();
        const additions: ThemeAddition[] = [];
        for (const plan of plans) {
          removed.add(plan.target.id);
          for (const node of queryLogical<HTMLElement>(plan.target, "[data-antgo-region]"))
            removed.add(node.id);
          for (const node of queryLogical<HTMLElement>(plan.target, "[data-antgo-content-owner]")) {
            const owner = node.dataset.antgoContentOwner;
            if (owner) removed.add(owner);
          }
          const owners = new Set([
            plan.target.id,
            ...[...plan.content.querySelectorAll<HTMLElement>("[data-antgo-region]")].map(
              (node) => node.id,
            ),
          ]);
          const parent = plan.target.dataset.antgoTheme ?? "";
          if (
            !this.themes.graph.records.has(parent) &&
            !additions.some((addition) => addition.scope.definition.id === parent)
          )
            throw Error("antgo: prepared content parent theme was not declared");
          for (const scope of plan.fragment.themes) additions.push({ scope, parent, owners });
          const allowedScopes = new Set([
            parent,
            ...plan.fragment.themes.map((scope) => scope.definition.id),
          ]);
          for (const node of plan.content.querySelectorAll<HTMLElement>("[data-antgo-theme]"))
            if (!allowedScopes.has(node.dataset.antgoTheme ?? ""))
              throw new Error("antgo: fragment theme was not declared in its Region");
        }
        for (const plan of contents) {
          removed.add(plan.description.owner);
          if (plan.previous)
            for (const node of queryLogical<HTMLElement>(plan.previous, "[data-antgo-region]"))
              removed.add(node.id);
          const parent = plan.target.dataset.antgoTheme ?? "";
          if (
            !this.themes.graph.records.has(parent) &&
            !additions.some((addition) => addition.scope.definition.id === parent)
          )
            throw Error("antgo: prepared content parent theme was not declared");
          const owners = new Set([
            plan.description.owner,
            ...[...plan.content.querySelectorAll<HTMLElement>("[data-antgo-region]")].map(
              (node) => node.id,
            ),
          ]);
          for (const scope of plan.description.themes) additions.push({ scope, parent, owners });
          const allowedScopes = new Set([
            parent,
            ...plan.description.themes.map((scope) => scope.definition.id),
          ]);
          for (const node of plan.content.querySelectorAll<HTMLElement>("[data-antgo-theme]"))
            if (!allowedScopes.has(node.dataset.antgoTheme ?? ""))
              throw Error("antgo: prepared content theme was not declared by its owner");
        }
        return this.themes.prepare(
          this.themes.graph.additions(removed, additions, answers),
          new Set([...this.themes.resources, ...response.resources.map((resource) => resource.id)]),
          changedTrees,
        );
      };
      const answers: Resolved[] = [];
      const active = () =>
        current() &&
        validOrigin() &&
        plans.every(
          (plan) =>
            findDOMID(plan.fragment.region) === plan.target &&
            this.currentRegion(plan.target, plan.fragment.previous),
        );
      const valid = await this.themes.computer.settle(
        (computed) => {
          const { preview } = merge();
          const theme = themePreview(computed);
          this.events.operations(
            response.operations,
            preview,
            lookup,
            versions,
            theme.graph,
            theme.resources,
            themeVersions,
            computed,
            changedTrees,
          );
          return true;
        },
        active,
        signal,
        answers,
      );
      if (!valid) return false;
      // A renderer must not tear down a child while its submitted change is in flight.
      // Wait after resource preparation so changes made during loading are covered too.
      if (source.waitForMutations) {
        while (active()) {
          const pending = this.events.pendingMutation(targets, signal);
          if (!pending) break;
          await pending;
        }
      }
      const committed = await this.themes.computer.settle(
        (computed) => {
          const { preview, transition } = merge();
          const theme = themePreview(computed);
          const operations = this.events.operations(
            response.operations,
            preview,
            lookup,
            versions,
            theme.graph,
            theme.resources,
            themeVersions,
            computed,
            changedTrees,
          );
          preview.withResponse(versions, () => {
            for (const [name, value] of operations.values) preview.set(name, value);
          });
          for (const plan of plans)
            this.runtime.validate(plan.content, preview, theme.graph, plan.target);
          for (const plan of contents)
            this.runtime.validate(plan.content, preview, theme.graph, plan.target);
          const snapshots = plans.map((plan) => {
            const instances = transition.snapshots.get(plan.target);
            if (!instances) throw new Error("antgo: missing Region transition snapshot");
            const next = plan.ids.get(source.root.id);
            const formList =
              source.root.dataset.antgoComponent === "form" &&
              response.operations.some(
                (command) => command.type === "form.sync" && command.target === source.root.id,
              ) &&
              response.operations.every(
                (command) =>
                  command.target === source.root.id &&
                  (command.type === "form.sync" || command.type === "form.change"),
              );
            const sameOwner =
              next?.dataset.antgoComponent === source.root.dataset.antgoComponent &&
              next?.dataset.antgoStateKey === source.root.dataset.antgoStateKey;
            const swap =
              plans.length === 1 &&
              !plan.fragment.reset &&
              plan.target.id === source.rendererRegion &&
              ((formList && (sameOwner || source.root.contains(plan.target))) ||
                (!response.operations.length && plan.target === source.origin && sameOwner))
                ? this.runtime.prepareInputSwap(
                    plan.target,
                    plan.content,
                    next ? { previous: source.root, next } : undefined,
                    formList,
                  )
                : undefined;
            return {
              plan,
              swap,
              children: [...plan.target.childNodes],
              instances,
              nested: queryLogical<HTMLElement>(plan.target, "[data-antgo-region]"),
            };
          });
          const originalModels = this.models.snapshot();
          const originalThemes = this.themes.snapshot();
          const originalEpochs = new Map(this.epochs);
          const scroll = positions(targets);
          const focus = captureFocus();
          const resetPlans = plans.filter((plan) => plan.fragment.reset);
          const preservedFocus =
            focus &&
            (resetPlans.some((plan) => logicalContains(plan.target, focus.element)) ||
              snapshots.some(
                (snapshot) =>
                  snapshot.swap &&
                  [...snapshot.swap.retained].some((root) => root.contains(focus.element)),
              ))
              ? null
              : focus;
          const preservedScroll = scroll.filter(
            (position) =>
              !resetPlans.some((plan) => logicalContains(plan.target, position.element)),
          );
          const viewport = { left: window.scrollX, top: window.scrollY };
          const restoreNative = this.runtime.checkpointNative();
          const batch = this.models.batch();
          const publication = this.events.publication();
          const autoFocus: HTMLElement[] = [];
          const finishStyles = snapshots.length ? beginStyleTransfer() : undefined;
          try {
            this.themes.install(operations.theme);
            transition.commit();
            for (const { plan, swap } of snapshots)
              this.runtime.destroyPrepared(plan.target, swap?.retained);
            if (!modelOnly) this.models.restore(preview.snapshot());
            for (const snapshot of snapshots) {
              const { plan, swap } = snapshot;
              if (swap) swap.commit();
              else plan.target.replaceChildren(plan.content);
              autoFocus.push(...this.runtime.mountPrepared(plan.target, swap?.retained));
              this.runtime.restore(
                plan.target,
                snapshot.instances,
                plan.fragment.reset,
                swap?.retained,
              );
            }
            for (const snapshot of snapshots) {
              const target = snapshot.plan.target;
              target.dataset.antgoRevision = String(snapshot.plan.fragment.revision);
              this.epochs.set(target.id, {
                node: target,
                revision: snapshot.plan.fragment.revision,
              });
              const oldNested = new Set(snapshot.nested.map((node) => node.id));
              for (const id of oldNested) {
                const epoch = this.epochs.get(id);
                if (epoch) this.epochs.set(id, { node: undefined, revision: epoch.revision });
              }
              for (const nested of queryLogical<HTMLElement>(target, "[data-antgo-region]")) {
                const previous = this.epochs.get(nested.id);
                const revision = previous ? previous.revision + 1 : 1;
                nested.dataset.antgoRevision = String(revision);
                this.epochs.set(nested.id, { node: nested, revision });
              }
            }
            for (const plan of resetPlans) {
              plan.target.scrollLeft = 0;
              plan.target.scrollTop = 0;
            }
            restorePosition(preservedScroll, preservedFocus, viewport);
            this.events.autoFocus(autoFocus);
            operations.commit();
            if (!modelOnly) this.models.refresh();
            batch.commit();
            lease.commit();
            if (!modelOnly) this.themes.publish(originalThemes.graph);
          } catch (error) {
            const errors: unknown[] = [error];
            try {
              for (const { plan, swap } of snapshots)
                this.runtime.destroyPrepared(plan.target, swap?.retained);
              this.themes.restore(originalThemes);
              this.models.restore(originalModels);
              transition.rollback();
              this.epochs = originalEpochs;
              for (const snapshot of snapshots) {
                if (snapshot.swap) snapshot.swap.rollback();
                else snapshot.plan.target.replaceChildren(...snapshot.children);
                snapshot.plan.target.dataset.antgoRevision = String(
                  snapshot.plan.fragment.previous,
                );
                this.runtime.mountPrepared(snapshot.plan.target, snapshot.swap?.retained);
                this.runtime.restore(
                  snapshot.plan.target,
                  snapshot.instances,
                  false,
                  snapshot.swap?.retained,
                );
              }
              batch.rollback();
              this.models.refresh();
              operations.rollback();
              restorePosition(scroll, focus, viewport);
            } catch (rollbackError) {
              errors.push(rollbackError);
            } finally {
              for (const restore of [
                () => publication.rollback(),
                () => this.themes.restoreStyleOrder(originalThemes.order),
                restoreNative,
              ]) {
                try {
                  restore();
                } catch (rollbackError) {
                  errors.push(rollbackError);
                }
              }
            }
            if (errors.length > 1)
              throw new AggregateError(errors, "antgo: Region update and rollback failed");
            throw error;
          } finally {
            finishStyles?.();
          }
          for (const { plan, swap } of snapshots) {
            if (!swap) continue;
            const { target, fragment } = plan;
            for (const input of swap.retained) {
              if (closestLogical(input, "[data-antgo-region]") !== target) continue;
              const previous = this.continuity.get(input);
              this.continuity.set(input, {
                region: target,
                from:
                  previous?.region === target && previous.through === fragment.previous
                    ? previous.from
                    : fragment.previous,
                through: fragment.revision,
              });
            }
          }
          publication.commit();
          return true;
        },
        active,
        signal,
        answers,
      );
      return committed ?? false;
    } finally {
      lease.rollback();
    }
  }
}
