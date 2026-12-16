import {
  type ModalServiceConfig,
  type ModalServiceDestroy,
  type ModalServiceItem,
  type ModalServiceOpen,
  type ModalServiceRender,
  type PreparedContent,
  parseModalServiceConfig,
  parseModalServiceDestroy,
  parseModalServiceItem,
  parseModalServiceOpen,
  parseModalServiceRender,
} from "../../internal/browser/generated/protocol";
import type { PreparedChange } from "../../internal/browser/runtime/lifecycle";
import { readComputed } from "../../internal/browser/shared/computed";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { findDOMID } from "../../internal/browser/shared/roots";
export type Source = { item: ModalServiceItem; html: string };
export type Operation =
  | { kind: "modal.service.open"; data: ModalServiceOpen }
  | { kind: "modal.service.destroy"; data: ModalServiceDestroy }
  | { kind: "modal.service.render"; data: ModalServiceRender };
export type Controller = {
  prepare: (op: Operation) => PreparedChange;
  contentTarget: (owner: string) => HTMLElement | undefined;
  contentDescriptions: () => readonly PreparedContent[];
};
const controllers = new WeakMap<HTMLElement, Controller>();
const mounted = new Set<HTMLElement>();
export function keyOf(value: ModalServiceItem["key"]): string | number {
  const raw = readComputed(value);
  if (typeof raw !== "string" && (typeof raw !== "number" || !Number.isSafeInteger(raw)))
    throw Error("modal method: invalid typed key");
  return raw;
}
export function validateSource(node: ParentNode) {
  validatePreparedContent(node);
  for (const template of node.querySelectorAll("template")) validateSource(template.content);
}
export function read(root: HTMLElement): { c: ModalServiceConfig; sources: Map<string, Source> } {
  if (!root.hidden || root.dataset.antgoComponent !== "modal-service")
    throw Error("modal method: invalid Holder");
  const c = parseModalServiceConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    sources = new Map<string, Source>();
  const ownBanks = [
    ...root.querySelectorAll<HTMLTemplateElement>(
      ":scope>template[data-antgo-modal-service-sources]",
    ),
  ];
  const banks = (
    ownBanks.length
      ? ownBanks
      : [
          ...root.ownerDocument.querySelectorAll<HTMLTemplateElement>(
            "template[data-antgo-modal-service-sources]",
          ),
        ]
  ).filter((bank) => bank.dataset.antgoModalServiceSources === root.id);
  const seen = new Set<HTMLTemplateElement>();
  for (const bank of banks) {
    if (seen.has(bank)) continue;
    seen.add(bank);
    for (const node of bank.content.children) {
      if (!(node instanceof HTMLTemplateElement))
        throw Error("modal method: invalid source template");
      const item = parseModalServiceItem(JSON.parse(node.dataset.antgoModalServiceItem ?? ""));
      if (node.dataset.antgoModalServiceSource !== item.source || sources.has(item.source))
        throw Error("modal method: duplicate or malformed source");
      keyOf(item.key);
      validateSource(node.content);
      sources.set(item.source, { item, html: node.innerHTML });
    }
  }
  return { c, sources };
}
export function registerModalService(root: HTMLElement, controller: Controller) {
  if (controllers.has(root)) throw Error("modal method: duplicate controller");
  controllers.set(root, controller);
  mounted.add(root);
  return () => {
    if (controllers.get(root) === controller) {
      controllers.delete(root);
      mounted.delete(root);
    }
  };
}
export function contentTarget(root: HTMLElement, owner: string) {
  return controllers.get(root)?.contentTarget(owner);
}
export function contentDescriptions(root: HTMLElement) {
  return controllers.get(root)?.contentDescriptions() ?? [];
}
export function prepareCommand(root: HTMLElement, kind: string, raw: unknown): PreparedChange {
  let op: Operation;
  switch (kind) {
    case "modal.service.open":
      op = { kind, data: parseModalServiceOpen(raw) };
      break;
    case "modal.service.destroy":
      op = { kind, data: parseModalServiceDestroy(raw) };
      break;
    case "modal.service.render":
      op = { kind, data: parseModalServiceRender(raw) };
      break;
    default:
      throw Error("modal method: invalid operation");
  }
  read(root);
  const committed: { root: HTMLElement; controller: Controller; change: PreparedChange }[] = [];
  return {
    commit() {
      const actual = root.isConnected ? root : findDOMID(root.id);
      if (!(actual instanceof HTMLElement)) throw Error("modal method: missing committed Holder");
      const targets =
        op.kind === "modal.service.destroy" && op.data.all
          ? [...mounted].filter((node) => node.isConnected)
          : [actual];
      for (const target of targets) {
        const controller = controllers.get(target);
        if (!controller) throw Error("modal method: Holder not mounted");
        const local =
          op.kind === "modal.service.destroy" && op.data.all
            ? ({ kind: op.kind, data: {} } as Operation)
            : op;
        const change = controller.prepare(local);
        committed.push({ root: target, controller, change });
        change.commit();
      }
    },
    rollback() {
      const errors: unknown[] = [];
      for (const item of committed.reverse())
        if (controllers.get(item.root) === item.controller) {
          try {
            item.change.rollback();
          } catch (error) {
            errors.push(error);
          }
        }
      committed.length = 0;
      if (errors.length) throw new AggregateError(errors, "modal method: command rollback failed");
    },
  };
}
