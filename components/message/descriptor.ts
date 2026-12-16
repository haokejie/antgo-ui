import {
  type MessageArgs,
  type MessageOpen,
  parseMessageConfig,
} from "../../internal/browser/generated/protocol";
import { readComputed } from "../../internal/browser/shared/computed";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import type { Key } from "../notification/native_gen.mjs";

export type Source = { key: string; html: string };

export function validateOpen(data: MessageOpen, sources: ReadonlyMap<string, Source>): void {
  if ((data.source === undefined) === (data.args === undefined))
    throw Error("message: open requires exactly one Args/source");
  if (data.prepared && data.source !== undefined)
    throw Error("message: prepared source cannot name a local source");
  if (data.source !== undefined && (data.source === "defaults" || !sources.has(data.source)))
    throw Error("message: undeclared source");
}

export function validateSource(tree: ParentNode): void {
  const seen = new Set<string>();
  const visit = (node: ParentNode) => {
    for (const id of validatePreparedContent(node).keys()) {
      if (seen.has(id)) throw Error("message: duplicate prepared ID");
      seen.add(id);
    }
    for (const template of node.querySelectorAll("template")) visit(template.content);
  };
  visit(tree);
}

export const keyOf = (raw: MessageArgs["key"]): Key | undefined => {
  if (raw === undefined) return undefined;
  const value = readComputed(raw);
  if (typeof value !== "string" && typeof value !== "number")
    throw Error("message: invalid typed key");
  if (
    typeof value === "number" &&
    (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER)
  )
    throw Error("message: unsafe key");
  return value;
};

function sourceBank(root: HTMLElement) {
  const bank = root.querySelector<HTMLTemplateElement>(
    ":scope>template[data-antgo-message-sources]",
  );
  if (!root.hidden || bank?.dataset.antgoMessageSources !== root.id)
    throw Error("message: invalid Holder");
  const sources = new Map<string, Source>();
  for (const source of bank.content.children) {
    if (
      !(source instanceof HTMLTemplateElement) ||
      !source.dataset.antgoMessageSource ||
      sources.has(source.dataset.antgoMessageSource)
    )
      throw Error("message: invalid prepared source");
    for (const role of source.content.children) {
      if (!(role instanceof HTMLTemplateElement) || !role.dataset.antgoMessageRole)
        throw Error("message: invalid prepared role");
      validateSource(role.content);
    }
    sources.set(source.dataset.antgoMessageSource, {
      key: source.dataset.antgoMessageSource,
      html: source.innerHTML,
    });
  }
  if (!sources.has("defaults")) throw Error("message: missing default glyphs");
  return sources;
}

export function read(root: HTMLElement) {
  const c = parseMessageConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    sources = sourceBank(root);
  for (const args of c.sources)
    if (keyOf(args.key) === undefined) throw Error("message: prepared source needs a key");
  return { c, sources, prefix: componentPrefix(root) };
}
