import { nearestLayout, readSiderState, validateFrame } from "./layout-frame";

export { readSiderState } from "./layout-frame";

import rules from "../../schema/layoutstyles/rules.json";
import { type LayoutConfig, type LayoutOwner, parseLayoutConfig } from "../generated/protocol";
import type { Themes } from "../theme/scopes";
import { componentPrefix } from "./configuration";
import { validatePreparedContent } from "./prepared-content";
import { semanticCSS } from "./semantic-styles";
export function readLayoutComponent(root: HTMLElement): LayoutConfig {
  const c = parseLayoutConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  const prefix = componentPrefix(root);
  const tag = {
    layout: "DIV",
    header: "HEADER",
    footer: "FOOTER",
    content: "MAIN",
    sider: "ASIDE",
  }[c.kind];
  if (
    root.tagName !== tag ||
    root.dataset.antgoLayoutKind !== c.kind ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoReset !== "false"
  )
    throw Error("layout: invalid root ownership");
  validateFrame(c.layout, c.sider);
  if (c.kind === "sider") {
    if (!c.options || c.hasSider !== undefined || c.declaredSider)
      throw Error("layout: invalid Sider options");
    const expected = ["false-false", "false-true", "true-false", "true-true"];
    if (c.states.length !== 4 || c.states.some((s, i) => s.key !== expected[i]))
      throw Error("layout: invalid Sider states");
    readSiderState(root);
    if (c.options.breakpoint && !Object.hasOwn(rules.breakpoints, c.options.breakpoint))
      throw Error("layout: invalid Sider breakpoint");
    if (!c.options.iconPrefix) throw Error("layout: missing icon prefix");
    const body = root.querySelector<HTMLElement>(
      `:scope > [data-antgo-semantic-part="body"][data-antgo-semantic-part-owner="${CSS.escape(root.id)}"]`,
    );
    if (!body) throw Error("layout: missing body");
    const source = root.querySelector<HTMLTemplateElement>(
      `:scope > template[data-antgo-layout-trigger-source="${CSS.escape(root.id)}"]`,
    );
    if (
      Boolean(source) !== c.options.prepared ||
      (c.options.prepared && c.options.trigger !== "custom")
    )
      throw Error("layout: invalid prepared trigger");
    if (source) validatePreparedContent(source.content);
  } else {
    if (
      c.options ||
      c.states.length !== 1 ||
      c.states[0]?.key !== "static" ||
      root.dataset.antgoSemanticState !== "static"
    )
      throw Error("layout: invalid static state");
    if (c.kind !== "layout" && (c.hasSider !== undefined || c.declaredSider))
      throw Error("layout: invalid part options");
    if (root.dataset.antgoLayoutBase !== String(c.baseClass.split(/\s+/).includes(prefix)))
      throw Error("layout: invalid base class flag");
  }
  semanticCSS(root.id, c.states, ["root", "body", "trigger"], { ownedParts: true });
  return c;
}

type Entry = { producer?: HTMLElement; consumers: Set<HTMLElement>; update?: () => void };
const services = new WeakMap<Themes, Map<HTMLElement, Entry>>();
function service(themes: Themes): Map<HTMLElement, Entry> {
  let s = services.get(themes);
  if (!s) {
    s = new Map();
    services.set(themes, s);
  }
  return s;
}
export function layoutProducer(
  root: HTMLElement,
  themes: Themes,
  update: (has: boolean) => void,
): () => void {
  const s = service(themes);
  let entry = s.get(root);
  if (!entry) {
    entry = { consumers: new Set() };
    s.set(root, entry);
  }
  if (entry.producer) throw Error("layout: duplicate Layout producer");
  entry.producer = root;
  entry.update = () => update(entry.consumers.size > 0);
  entry.update();
  return () => {
    delete entry.producer;
    delete entry.update;
    if (!entry.consumers.size) s.delete(root);
  };
}
export function registerSider(
  root: HTMLElement,
  owner: LayoutOwner | undefined,
  themes: Themes,
): () => void {
  const parent = nearestLayout(root, owner);
  if (!parent) return () => {};
  const s = service(themes);
  let entry = s.get(parent);
  if (!entry) {
    entry = { consumers: new Set() };
    s.set(parent, entry);
  }
  entry.consumers.add(root);
  entry.update?.();
  return () => {
    entry.consumers.delete(root);
    entry.update?.();
    if (!entry.consumers.size && !entry.producer) s.delete(parent);
  };
}
export function queryFor(breakpoint: string): string {
  const max = (rules.breakpoints as Record<string, string>)[breakpoint];
  if (!max) throw Error("layout: unknown query breakpoint");
  return `screen and (max-width: ${max}px)`;
}
export function setClasses(root: HTMLElement, value: string): void {
  value = [value, root.dataset.antgoStructuralHash].filter(Boolean).join(" ");
  root.dataset.antgoCssVarUser = value;
  root.className = `${root.dataset.antgoCssVar ?? ""} ${value}`.trim();
}
