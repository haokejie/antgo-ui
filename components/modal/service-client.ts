import {
  type JSONValue,
  type ModalServiceItem,
  type PreparedContent,
  parseModalConfig,
  parseModalServiceItem,
} from "../../internal/browser/generated/protocol";
import { lifecycle, type Mount } from "../../internal/browser/runtime/lifecycle";
import { setButtonLoading } from "../../internal/browser/shared/button-loading";
import { readComputed } from "../../internal/browser/shared/computed";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import { domSnapshot } from "../../internal/browser/shared/dom-events";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { logicalContains } from "../../internal/browser/shared/logical-tree";
import { isRecord } from "../../internal/browser/shared/schema";
import { sha256 } from "../../internal/browser/shared/sha256";
import { observeMousePosition } from "./click-position";
import { type ActionState, nativeActionClick } from "./method-native_gen.mjs";
import {
  keyOf,
  type Operation,
  read,
  registerModalService,
  type Source,
  validateSource,
} from "./service-control";
import { registerModalParent } from "./service-parent";

type Entry = {
  item: ModalServiceItem;
  source: Source;
  prepared: PreparedContent | undefined;
  root: HTMLElement;
  handle: ReturnType<typeof registerModalParent> | undefined;
  open: boolean;
  ok: ActionState;
  cancel: ActionState;
  sequence: number;
  resetPendingOnRestore: boolean;
};
const identity = (key: string | number) => JSON.stringify([typeof key, String(key)]);
const ownerFor = (holder: string, key: string | number) =>
  `${holder}-modal-method-${sha256(new TextEncoder().encode(identity(key))).slice(0, 24)}`;
export const validate = (root: HTMLElement) => {
  read(root);
};
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    // A method can open the first Modal in a document. Its triggering click
    // precedes the creation of the individual dialog controllers.
    observeMousePosition(root.ownerDocument);
    const { c, sources } = read(root),
      entries = new Map<string, Entry>(),
      requests = new Map<string, number>();
    let busy = false,
      disposed = false,
      transferring = false;
    function report(error: unknown) {
      context.report(error);
    }
    function button(entry: Entry, kind: "ok" | "cancel") {
      return root.ownerDocument
        .getElementById(`${entry.item.modalID}-panel`)
        ?.querySelector<HTMLElement>(`[data-antgo-modal-action="${kind}"]`);
    }
    function loading(entry: Entry, kind: "ok" | "cancel", value: boolean) {
      if (!entries.has(identity(keyOf(entry.item.key)))) return;
      const config = parseModalConfig(JSON.parse(entry.root.dataset.antgoProps ?? "")),
        overridden =
          kind === "ok" ? config.parent?.okLoadingOverride : config.parent?.cancelLoadingOverride;
      if (overridden) return;
      const actual = button(entry, kind);
      if (!actual) throw Error("modal method: missing actual action Button");
      setButtonLoading(actual, value);
    }
    function close(entry: Entry) {
      if (disposed || entries.get(identity(keyOf(entry.item.key))) !== entry) return;
      entry.open = false;
      entry.handle?.sync();
    }
    function act(
      entry: Entry,
      kind: "ok" | "cancel",
      event: MouseEvent | KeyboardEvent,
      target: EventTarget | null,
    ) {
      const binding = kind === "ok" ? entry.item.onOk : entry.item.onCancel,
        data = {
          key: entry.item.key,
          event: domSnapshot(target instanceof Element ? target : entry.root, event),
        } as JSONValue;
      const buttonAction =
        target instanceof HTMLElement && target.dataset.antgoModalAction === kind;
      if (kind === "cancel" && !buttonAction) {
        close(entry);
        if (binding) {
          const source = context.events.captureSource(root, entry.root, binding.targets ?? []);
          context.events.emitOwned(root, source, "modal.service.cancel", binding, data);
        }
        return;
      }
      const state = kind === "ok" ? entry.ok : entry.cancel,
        sequence = entry.sequence,
        current = () =>
          !disposed &&
          entries.get(identity(keyOf(entry.item.key))) === entry &&
          entry.sequence === sequence;
      nativeActionClick(
        state,
        {
          close: () => {
            if (current()) close(entry);
          },
          onLoading: (value) => {
            if (current()) loading(entry, kind, value);
          },
          isSilent: () => true,
          ...(binding
            ? {
                actionFn:
                  binding.kind === "local"
                    ? () => {
                        const source = context.events.captureSource(
                          root,
                          entry.root,
                          binding.targets ?? [],
                        );
                        context.events.emitOwned(
                          root,
                          source,
                          `modal.service.${kind}`,
                          binding,
                          data,
                        );
                      }
                    : () =>
                        context.events
                          .request(
                            root,
                            `modal.service.${kind}`,
                            binding,
                            data,
                            () =>
                              !disposed &&
                              entries.get(identity(keyOf(entry.item.key))) === entry &&
                              entry.sequence === sequence,
                            `${identity(keyOf(entry.item.key))}:${kind}`,
                          )
                          .catch((error) => {
                            if (!(error instanceof DOMException && error.name === "AbortError"))
                              report(error);
                            throw error;
                          }),
              }
            : {}),
        },
        event,
      );
    }
    function afterClose(entry: Entry) {
      if (entry.open) return;
      const binding = entry.item.afterClose;
      if (binding) {
        const source = context.events.captureSource(root, entry.root, binding.targets ?? []);
        context.events.emitOwned(root, source, "modal.service.afterClose", binding, {
          key: entry.item.key,
        } as JSONValue);
      }
      context.events.afterCommit(() => {
        if (!disposed && !entry.open && entries.get(identity(keyOf(entry.item.key))) === entry)
          remove(entry);
      });
    }
    function bind(entry: Entry) {
      entry.handle = registerModalParent(entry.root, {
        frame: () => {
          const auto = readComputed(entry.item.autoFocusButton);
          if (auto !== null && auto !== "ok" && auto !== "cancel")
            throw Error("modal method: invalid autofocus");
          return {
            open: entry.open,
            okLoading: entry.ok.loading,
            cancelLoading: entry.cancel.loading,
            autoFocusButton: auto,
          };
        },
        action: (kind, event, target) => act(entry, kind, event, target),
        afterClose: () => afterClose(entry),
        checkpoint: () => {
          const open = entry.open,
            ok = { ...entry.ok },
            cancel = { ...entry.cancel };
          return () => {
            entry.open = open;
            Object.assign(entry.ok, ok);
            Object.assign(entry.cancel, cancel);
          };
        },
      });
    }
    function make(source: Source, prepared?: PreparedContent): Entry {
      const template = document.createElement("template");
      template.innerHTML = source.html;
      const roles = [...template.content.children];
      if (
        roles.length !== 1 ||
        !(roles[0] instanceof HTMLTemplateElement) ||
        roles[0].dataset.antgoModalServiceRole !== "modal"
      )
        throw Error("modal method: source must contain the actual Modal role");
      const fragment = roles[0].content.cloneNode(true) as DocumentFragment,
        node = fragment.firstElementChild;
      if (
        !(node instanceof HTMLElement) ||
        node.id !== source.item.modalID ||
        node.dataset.antgoComponent !== "modal" ||
        fragment.children.length !== 1
      )
        throw Error("modal method: invalid actual Modal");
      const entry: Entry = {
        item: source.item,
        source,
        prepared,
        root: node,
        handle: undefined,
        open: true,
        ok: { clicked: false, loading: false },
        cancel: { clicked: false, loading: false },
        sequence: 0,
        resetPendingOnRestore: false,
      };
      if (prepared) node.dataset.antgoContentOwner = prepared.owner;
      root.append(fragment);
      entries.set(identity(keyOf(entry.item.key)), entry);
      bind(entry);
      context.mountOwned(node);
      return entry;
    }
    function remove(entry: Entry) {
      const id = identity(keyOf(entry.item.key));
      if (entries.get(id) !== entry) return;
      entries.delete(id);
      entry.sequence++;
      context.destroyOwned(entry.root);
      entry.handle?.dispose();
      entry.root.remove();
      if (entry.prepared && !transferring) context.releaseContent(entry.prepared.owner);
    }
    function resolve(op: Extract<Operation, { kind: "modal.service.open" }>) {
      const data = op.data;
      if (data.source !== undefined) {
        if (data.item || data.prepared)
          throw Error("modal method: source and prepared are exclusive");
        const source = sources.get(data.source);
        if (!source) throw Error("modal method: undeclared source");
        return { source, prepared: undefined };
      }
      if (!data.item || !data.prepared) throw Error("modal method: missing prepared source");
      const item = parseModalServiceItem(data.item),
        prepared = data.prepared;
      if (prepared.owner !== ownerFor(root.id, keyOf(item.key)) || prepared.source !== item.source)
        throw Error("modal method: prepared owner mismatch");
      const template = document.createElement("template");
      template.innerHTML = prepared.html;
      validateSource(template.content);
      const node = template.content.firstElementChild;
      if (
        !(node instanceof HTMLTemplateElement) ||
        node.dataset.antgoModalServiceSource !== item.source
      )
        throw Error("modal method: invalid prepared wrapper");
      return { source: { item, html: node.innerHTML }, prepared };
    }
    function apply(op: Operation) {
      if (op.kind === "modal.service.open") {
        const { source, prepared } = resolve(op),
          id = identity(keyOf(source.item.key)),
          previous = entries.get(id);
        if (op.data.update && !previous) throw Error("modal method: cannot update missing key");
        if (
          previous?.source.html === source.html &&
          previous.item.modalID === source.item.modalID
        ) {
          previous.item = source.item;
          previous.open = true;
          previous.handle?.sync();
          return;
        }
        const owned = previous ? context.captureTree(previous.root) : undefined,
          previousPreparedOwner = previous?.prepared?.owner,
          focus = captureFocus();
        if (previous) {
          context.destroyOwned(previous.root);
          previous.handle?.dispose();
          previous.root.remove();
          entries.delete(id);
        }
        const fresh = make(source, prepared);
        if (previous) {
          // An update can select a different finite source for the same keyed
          // dialog. Keep its open motion and click origin, and leave descendant
          // identities to the normal keyed restoration.
          if (owned && previous.open && previous.root.id !== fresh.root.id) {
            const dialog = owned.get(previous.root.id);
            if (
              !dialog ||
              dialog.root !== previous.root ||
              dialog.type !== "modal" ||
              owned.has(fresh.root.id)
            )
              throw Error("modal method: invalid dialog identity during update");
            owned.delete(previous.root.id);
            owned.set(fresh.root.id, dialog);
          }
          fresh.handle?.dispose();
          previous.item = fresh.item;
          previous.source = fresh.source;
          previous.prepared = fresh.prepared;
          previous.root = fresh.root;
          entries.set(id, previous);
          bind(previous);
          if (owned) context.restoreTree(previous.root, owned);
          previous.handle?.sync();
          const previousOwner = previousPreparedOwner;
          if (previousOwner && previousOwner !== prepared?.owner)
            context.events.afterCommit(() => context.releaseContent(previousOwner));
          restoreFocus(focus);
        }
      } else if (op.kind === "modal.service.destroy") {
        const key = op.data.key === undefined ? undefined : keyOf(op.data.key);
        for (const entry of entries.values())
          if (key === undefined || keyOf(entry.item.key) === key) {
            entry.sequence++;
            entry.ok = { clicked: false, loading: false };
            entry.cancel = { clicked: false, loading: false };
            if (button(entry, "ok")) loading(entry, "ok", false);
            if (button(entry, "cancel")) loading(entry, "cancel", false);
            close(entry);
          }
        for (const [id, value] of requests)
          if (key === undefined || id === identity(key)) requests.set(id, value + 1);
      } else {
        const renderer = c.renderer,
          key = keyOf(op.data.key);
        if (!renderer || renderer.version !== op.data.version)
          throw Error("modal method: obsolete Renderer");
        const id = identity(key),
          sequence = (requests.get(id) ?? 0) + 1;
        requests.set(id, sequence);
        context.events.afterCommit(() => {
          void context.events
            .request(
              root,
              "modal.service.render",
              renderer.binding,
              { key: op.data.key, data: op.data.data, version: op.data.version },
              () => !disposed && requests.get(id) === sequence,
              id,
            )
            .catch(report);
        });
      }
    }
    function checkpoint() {
      const before = new Map(entries),
        dom = checkpointDOM(root),
        owned = context.captureTree(root),
        regions = context.checkpointRegions(root),
        focus = captureFocus(),
        requestState = new Map(requests),
        states = new Map(
          [...entries.values()].map((entry) => [
            entry,
            {
              item: entry.item,
              source: entry.source,
              prepared: entry.prepared,
              root: entry.root,
              open: entry.open,
              ok: { ...entry.ok },
              cancel: { ...entry.cancel },
              okReference: entry.ok,
              cancelReference: entry.cancel,
              sequence: entry.sequence,
            },
          ]),
        );
      return () => {
        // A Region rollback can reconnect this root under a new controller.
        if (disposed) return;
        for (const entry of entries.values())
          if (
            !before.has(identity(keyOf(entry.item.key))) ||
            before.get(identity(keyOf(entry.item.key))) !== entry ||
            states.get(entry)?.root !== entry.root
          ) {
            context.destroyOwned(entry.root);
            entry.handle?.dispose();
            entry.root.remove();
          }
        dom();
        regions();
        entries.clear();
        for (const [id, entry] of before) {
          entry.handle?.dispose();
          const saved = states.get(entry);
          if (!saved) throw Error("modal method: missing saved entry");
          const { ok, cancel, okReference, cancelReference, ...rest } = saved;
          Object.assign(entry, rest);
          entry.ok = okReference;
          entry.cancel = cancelReference;
          Object.assign(entry.ok, ok);
          Object.assign(entry.cancel, cancel);
          entries.set(id, entry);
          bind(entry);
          context.mountOwned(entry.root);
        }
        requests.clear();
        for (const [id, value] of requestState) requests.set(id, value);
        context.restoreTree(root, owned);
        restoreFocus(focus);
      };
    }
    function transaction(action: () => void) {
      if (busy) {
        action();
        return;
      }
      const undo = checkpoint(),
        native = context.checkpointNative(),
        models = context.models.snapshot(),
        batch = context.models.batch(),
        publication = context.events.publication();
      busy = true;
      try {
        action();
        batch.commit();
      } catch (error) {
        const failures = [error];
        for (const restore of [
          () => batch.rollback(),
          () => context.models.restore(models),
          undo,
          native,
          () => publication.rollback(),
        ])
          try {
            restore();
          } catch (e) {
            failures.push(e);
          }
        throw failures.length === 1
          ? error
          : new AggregateError(failures, "modal method: rollback failed");
      } finally {
        busy = false;
      }
      publication.commit();
    }
    const snapshot = (): JSONValue => ({
      version: 1,
      entries: [...entries.values()].map((entry) => ({
        item: entry.item as unknown as JSONValue,
        source: entry.source as unknown as JSONValue,
        prepared: (entry.prepared as unknown as JSONValue) ?? null,
        open: entry.open,
        ok: entry.ok as unknown as JSONValue,
        cancel: entry.cancel as unknown as JSONValue,
        sequence: entry.sequence,
      })),
    });
    function restore(raw: JSONValue) {
      if (!isRecord(raw) || raw.version !== 1 || !Array.isArray(raw.entries))
        throw Error("modal method: invalid snapshot");
      for (const row of raw.entries) {
        if (!isRecord(row) || !isRecord(row.source) || typeof row.open !== "boolean")
          throw Error("modal method: invalid entry snapshot");
        const savedSource = row.source as unknown as Source,
          savedKey = keyOf(savedSource.item.key),
          prepared =
            row.prepared === null ? undefined : (row.prepared as unknown as PreparedContent),
          declared = prepared ? undefined : sources.get(savedSource.item.source);
        if (!prepared && (!declared || keyOf(declared.item.key) !== savedKey))
          throw Error("modal method: restored finite source is not declared");
        const source = declared ?? savedSource,
          id = identity(savedKey);
        let entry = entries.get(id);
        const fresh = !entry;
        if (!entry) entry = make(source, prepared);
        entry.open = row.open;
        if (fresh) {
          Object.assign(entry.ok, { clicked: false, loading: false });
          Object.assign(entry.cancel, { clicked: false, loading: false });
          entry.sequence = (row.sequence as number) + 1;
          entry.resetPendingOnRestore = true;
        } else {
          Object.assign(entry.ok, row.ok as unknown as ActionState);
          Object.assign(entry.cancel, row.cancel as unknown as ActionState);
          entry.sequence = row.sequence as number;
        }
        entry.handle?.sync();
      }
    }
    const unregister = registerModalService(root, {
      prepare(op) {
        let undo: (() => void) | undefined;
        return {
          commit() {
            undo = checkpoint();
            transaction(() => apply(op));
          },
          rollback() {
            undo?.();
            undo = undefined;
          },
        };
      },
      contentTarget(contentOwner) {
        return [...entries.values()].find((entry) => entry.prepared?.owner === contentOwner)?.root;
      },
      contentDescriptions() {
        return [...entries.values()].flatMap((entry) =>
          entry.prepared ? [structuredClone(entry.prepared)] : [],
        );
      },
    });
    owner.cleanup(() => {
      disposed = true;
      unregister();
      context.events.cancel(root, "modal.service.render");
      for (const entry of [...entries.values()]) remove(entry);
    });
    return {
      update: () => {},
      snapshot,
      restore,
      restoreOwned: (saved) => {
        for (const entry of entries.values()) {
          context.restoreTree(entry.root, saved);
          if (entry.resetPendingOnRestore) {
            if (button(entry, "ok")) loading(entry, "ok", false);
            if (button(entry, "cancel")) loading(entry, "cancel", false);
            entry.resetPendingOnRestore = false;
          }
        }
      },
      native: { snapshot, restore, checkpoint },
      prepareRemoval(change) {
        const candidates = change.added.flatMap((tree) => [
          ...(tree instanceof HTMLElement ? [tree] : []),
          ...tree.querySelectorAll<HTMLElement>('[data-antgo-component="modal-service"]'),
        ]);
        const next = candidates.find(
          (candidate) =>
            candidate.id === root.id &&
            candidate.dataset.antgoComponent === "modal-service" &&
            !!root.dataset.antgoStateKey &&
            candidate.dataset.antgoStateKey === root.dataset.antgoStateKey &&
            !change.reset?.some((tree) => tree === candidate || logicalContains(tree, candidate)),
        );
        const previous = transferring;
        return {
          commit() {
            transferring = !!next;
          },
          rollback() {
            transferring = previous;
          },
        };
      },
    };
  });
