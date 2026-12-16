import {
  type NotificationConfigure,
  type NotificationDestroy,
  type NotificationOpen,
  type NotificationRender,
  type PreparedContent,
  parseNotificationConfigure,
  parseNotificationDestroy,
  parseNotificationOpen,
  parseNotificationRender,
} from "../../internal/browser/generated/protocol";
import type { PreparedChange } from "../../internal/browser/runtime/lifecycle";
import { findDOMID } from "../../internal/browser/shared/roots";
import { read, validateOpen } from "./descriptor";

export type Operation =
  | { kind: "notification.open"; data: NotificationOpen }
  | { kind: "notification.destroy"; data: NotificationDestroy }
  | { kind: "notification.config"; data: NotificationConfigure }
  | { kind: "notification.render"; data: NotificationRender };
export type Controller = {
  prepare: (op: Operation) => PreparedChange;
  contentTarget: (owner: string) => HTMLElement | undefined;
  contentDescriptions: () => readonly PreparedContent[];
};
const controllers = new WeakMap<HTMLElement, Controller>();

// 此登记只保存真实 Holder 的方法；队列和内容版本仍归该 Holder controller。
export function registerNotification(root: HTMLElement, controller: Controller): () => void {
  if (!root.id || root.dataset.antgoComponent !== "notification" || !root.hidden)
    throw Error("notification: invalid controller owner");
  if (controllers.has(root)) throw Error("notification: duplicate controller");
  controllers.set(root, controller);
  return () => {
    if (controllers.get(root) === controller) controllers.delete(root);
  };
}

export function contentTarget(root: HTMLElement, owner: string): HTMLElement | undefined {
  return controllers.get(root)?.contentTarget(owner);
}

export function contentDescriptions(root: HTMLElement): readonly PreparedContent[] {
  return controllers.get(root)?.contentDescriptions() ?? [];
}

export function prepareCommand(root: HTMLElement, kind: string, raw: unknown): PreparedChange {
  let op: Operation;
  switch (kind) {
    case "notification.open":
      op = { kind, data: parseNotificationOpen(raw) };
      break;
    case "notification.destroy":
      op = { kind, data: parseNotificationDestroy(raw) };
      break;
    case "notification.config":
      op = { kind, data: parseNotificationConfigure(raw) };
      break;
    case "notification.render":
      op = { kind, data: parseNotificationRender(raw) };
      break;
    default:
      throw Error("notification: unknown command");
  }
  const described = read(root);
  if (op.kind === "notification.open") validateOpen(op.data, described.sources);
  let change: PreparedChange | undefined,
    committedRoot: HTMLElement | undefined,
    committed: Controller | undefined;
  return {
    commit() {
      const actual = root.isConnected ? root : findDOMID(root.id);
      if (!(actual instanceof HTMLElement) || actual.dataset.antgoComponent !== "notification")
        throw Error("notification: missing committed Holder");
      const controller = controllers.get(actual);
      if (!controller) throw Error("notification: Holder was not mounted");
      committedRoot = actual;
      committed = controller;
      change = controller.prepare(op);
      change.commit();
    },
    rollback() {
      if (committedRoot && committed && controllers.get(committedRoot) === committed)
        change?.rollback();
      change = undefined;
    },
  };
}

export function dispatch(root: HTMLElement, kind: string, raw: unknown): void {
  prepareCommand(root, kind, raw).commit();
}
