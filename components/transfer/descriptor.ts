import {
  type ComputedValue,
  parseTransferConfig,
  type TransferControl,
} from "../../internal/browser/generated/protocol";
import { readComputed } from "../../internal/browser/shared/computed";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
export function readKey(value: ComputedValue | undefined): string | number {
  if (!value) throw Error("transfer: missing key");
  const key = readComputed(value);
  if (typeof key !== "string" && typeof key !== "number") throw Error("transfer: invalid key");
  if (typeof key === "number" && (!Number.isFinite(key) || Math.abs(key) > Number.MAX_SAFE_INTEGER))
    throw Error("transfer: unsafe key");
  return key;
}
export function validateControl(data: TransferControl): void {
  if (data.action === "move") {
    if (!data.direction) throw Error("transfer: move requires direction");
    return;
  }
  if (!data.side) throw Error("transfer: selection requires side");
  if (data.action === "select") {
    readKey(data.key);
    if (data.checked === undefined) throw Error("transfer: select requires checked");
  } else if (data.action === "selectAll") {
    if (!data.keys || !data.checkAll) throw Error("transfer: selectAll requires keys and mode");
    const keys = readComputed(data.keys),
      mode = readComputed(data.checkAll);
    if (!Array.isArray(keys)) throw Error("transfer: selectAll keys must be array");
    for (const key of keys)
      if (typeof key !== "string" && typeof key !== "number")
        throw Error("transfer: invalid selection key");
    if (typeof mode !== "boolean" && mode !== "replace")
      throw Error("transfer: invalid selectAll mode");
  } else if (!data.menu) throw Error("transfer: menu action required");
}
export function validateSource(tree: ParentNode): void {
  validatePreparedContent(tree);
  for (const template of tree.querySelectorAll("template")) validateSource(template.content);
}
export function read(root: HTMLElement) {
  const c = parseTransferConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    bank = root.nextElementSibling;
  if (!(bank instanceof HTMLTemplateElement) || bank.dataset.antgoTransferSources !== root.id)
    throw Error("transfer: invalid source bank");
  const sources = new Map<string, string>();
  for (const source of bank.content.children) {
    if (
      !(source instanceof HTMLTemplateElement) ||
      !source.dataset.antgoTransferSource ||
      sources.has(source.dataset.antgoTransferSource)
    )
      throw Error("transfer: invalid source");
    validateSource(source.content);
    sources.set(source.dataset.antgoTransferSource, source.innerHTML);
  }
  for (const item of c.items) readKey(item.key);
  return { c, bank, sources, prefix: componentPrefix(root) };
}
