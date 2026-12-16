import {
  type MessageConfigure,
  type MessageDestroy,
  type MessageOpen,
  type MessageRender,
  type PreparedContent,
  parseMessageConfigure,
  parseMessageDestroy,
  parseMessageOpen,
  parseMessageRender,
} from "../../internal/browser/generated/protocol";
import type { PreparedChange } from "../../internal/browser/runtime/lifecycle";
import { read, validateOpen } from "./descriptor";

export type Operation =
  | { kind: "message.open"; data: MessageOpen }
  | { kind: "message.destroy"; data: MessageDestroy }
  | { kind: "message.config"; data: MessageConfigure }
  | { kind: "message.render"; data: MessageRender };
export type Controller = {
  prepare: (op: Operation) => PreparedChange;
  contentTarget: (owner: string) => HTMLElement | undefined;
  contentDescriptions: () => readonly PreparedContent[];
};
const controllers = new WeakMap<HTMLElement, Controller>();

// 此登记只保存真实 Holder 的方法；队列和内容版本仍归该 Holder controller。
export function registerMessage(root: HTMLElement, controller: Controller): () => void {
  if (!root.id || root.dataset.antgoComponent !== "message" || !root.hidden)
    throw Error("message: invalid controller owner");
  if (controllers.has(root)) throw Error("message: duplicate controller");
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
    case "message.open":
      op = { kind, data: parseMessageOpen(raw) };
      break;
    case "message.destroy":
      op = { kind, data: parseMessageDestroy(raw) };
      break;
    case "message.config":
      op = { kind, data: parseMessageConfigure(raw) };
      break;
    case "message.render":
      op = { kind, data: parseMessageRender(raw) };
      break;
    default:
      throw Error("message: unknown command");
  }
  const described = read(root);
  if (op.kind === "message.open") validateOpen(op.data, described.sources);
  let change: PreparedChange | undefined,
    committedRoot: HTMLElement | undefined,
    committed: Controller | undefined;
  return {
    commit() {
      const actual = root.isConnected ? root : document.getElementById(root.id);
      if (!(actual instanceof HTMLElement) || actual.dataset.antgoComponent !== "message")
        throw Error("message: missing committed Holder");
      const controller = controllers.get(actual);
      if (!controller) throw Error("message: Holder was not mounted");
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
