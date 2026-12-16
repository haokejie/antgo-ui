import {
  parseTransferControl,
  type TransferControl,
} from "../../internal/browser/generated/protocol";
import type { PreparedChange } from "../../internal/browser/runtime/lifecycle";
import { read, validateControl } from "./descriptor";
export type TransferController = { prepare: (data: TransferControl) => PreparedChange };
const controls = new WeakMap<HTMLElement, TransferController>();
export function registerTransfer(root: HTMLElement, controller: TransferController): () => void {
  if (root.dataset.antgoComponent !== "transfer" || !root.id || controls.has(root))
    throw Error("transfer: invalid/duplicate controller");
  controls.set(root, controller);
  return () => {
    if (controls.get(root) === controller) controls.delete(root);
  };
}
export function prepareTransferControl(root: HTMLElement, raw: unknown): PreparedChange {
  read(root);
  const data = parseTransferControl(raw);
  validateControl(data);
  let actual: HTMLElement | undefined,
    controller: TransferController | undefined,
    change: PreparedChange | undefined;
  return {
    commit() {
      const node = root.isConnected ? root : document.getElementById(root.id);
      if (!(node instanceof HTMLElement) || node.dataset.antgoComponent !== "transfer")
        throw Error("transfer: missing committed owner");
      const registered = controls.get(node);
      if (!registered) throw Error("transfer: owner is not mounted");
      actual = node;
      controller = registered;
      change = registered.prepare(data);
      change.commit();
    },
    rollback() {
      if (actual && controller && controls.get(actual) === controller) change?.rollback();
      change = undefined;
    },
  };
}
