import {
  type NotificationRender,
  type NotificationRendererConfig,
  parseMessageRender,
  parseNotificationRender,
} from "../../internal/browser/generated/protocol";
import type { ComponentContext, InstanceSnapshot } from "../../internal/browser/runtime/lifecycle";
import { equalJSON } from "../../internal/browser/shared/json";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownSemanticStyle, quote } from "../../internal/browser/shared/semantic-styles";
import type { createTimer } from "./logic";
import type { Key } from "./native_gen.mjs";

type Timer = ReturnType<typeof createTimer>;
type State = {
  timer?: ReturnType<Timer["snapshot"]>;
  children?: Map<string, InstanceSnapshot>;
};
type Pending = { request: NotificationRender; state?: State | undefined };

// Message and Notification share the same typed-key query contract. Keep the
// original input only on a successful open, never the most recent rejected one.
export function rendererQueries(
  root: HTMLElement,
  context: ComponentContext,
  signal: AbortSignal,
  service: "message" | "notification",
  renderer: () => NotificationRendererConfig | undefined,
  ids: (key: Key) => string,
  readKey: (key: NotificationRender["key"]) => Key | undefined,
  sequences: Map<string, number>,
) {
  const pending = new Map<string, Pending>();
  const restoring = new Set<State>();
  const parseRequest = service === "message" ? parseMessageRender : parseNotificationRender;
  function submit(data: NotificationRender, state?: State) {
    const source = renderer(),
      key = readKey(data.key);
    if (!source || source.version !== data.version || key === undefined)
      throw Error(`${service}: obsolete renderer source`);
    const id = ids(key),
      sequence = (sequences.get(id) ?? 0) + 1;
    sequences.set(id, sequence);
    const current = () => !signal.aborted && sequences.get(id) === sequence;
    context.events.afterCommit(() => {
      if (!current()) return;
      const request = { request: data, state };
      pending.set(id, request);
      void context.events
        .request(
          root,
          `${service}.render`,
          source.binding,
          { version: data.version, key: data.key, data: data.data },
          current,
          id,
        )
        .finally(() => {
          if (pending.get(id) === request) pending.delete(id);
        })
        .catch(context.report);
    });
  }
  return {
    submit,
    current: (key: Key) => pending.get(ids(key)),
    // A replacement may change endpoints without changing the Provider.
    // Keep the displayed card but never forward its data to that new binding.
    retained(config: unknown, request: unknown) {
      if (request === null) return;
      if (!isRecord(config)) throw Error(`${service}: invalid Holder snapshot`);
      if (equalJSON(config.renderer, renderer())) return parseRequest(request);
    },
    // A changed Provider identity invalidates previously rendered Go content.
    // Re-run the same Renderer under the committed Holder, after Region succeeds.
    move(item: unknown, oldRows: unknown[]) {
      if (!isRecord(item)) throw Error(`${service}: invalid renderer snapshot`);
      if (item.request === null) throw Error(`${service}: original Renderer binding changed`);
      const request = parseRequest(item.request),
        key = readKey(request.key);
      if (key === undefined || readKey(item.key as NotificationRender["key"]) !== key)
        throw Error(`${service}: renderer key mismatch`);
      const previous = oldRows.find((row) => isRecord(row) && row.id === ids(key));
      const state: State = {};
      if (isRecord(previous)) state.timer = previous.timer as ReturnType<Timer["snapshot"]>;
      restoring.add(state);
      submit(request, state);
    },
    children(snapshots: Map<string, InstanceSnapshot>) {
      for (const state of restoring) state.children = snapshots;
      restoring.clear();
    },
    restore(id: string, node: HTMLElement, timer: Timer) {
      const old = pending.get(id)?.state;
      if (!old) return;
      if (old.timer) timer.restore(old.timer);
      if (old.children) context.restoreTree(node, old.children);
    },
  };
}

// Input installs its semantic CSS while mounting. A layout read during the
// owned-tree transaction can otherwise animate from the base 100% width to
// the declared width. Only the newly inserted controls need this first layout.
export function mountNoticeContent(
  node: HTMLElement,
  context: ComponentContext,
  saved: Map<string, InstanceSnapshot>,
) {
  const inputs = '[data-antgo-component="input"]';
  const release = node.querySelector(inputs)
    ? ownSemanticStyle(
        node,
        `[id="${quote(node.id)}"] ${inputs}{transition-property:none!important}`,
        "motion",
        "mount-input",
      )
    : undefined;
  try {
    context.mountOwned(node);
    context.restoreTree(node, saved);
    if (release) node.getBoundingClientRect();
  } finally {
    release?.();
  }
}
