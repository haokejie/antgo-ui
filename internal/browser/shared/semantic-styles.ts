import type { SemanticState } from "../generated/protocol";
import { cssValue } from "../theme/css";
import { sha256 } from "./sha256";

const property = /^(?:-?[a-z][a-z0-9-]*|--[A-Za-z0-9_-]+)$/;
export function validateCSSProperty(name: string): void {
  if (!property.test(name)) throw Error("semantic: invalid CSS property");
}
export function quote(value: string): string {
  // Ordinary IDs and generated part names need no CSS escaping. Avoid
  // allocating a character array for every repeated SSR selector.
  if (/^[a-zA-Z0-9_:.-]+$/.test(value)) return value;
  return Array.from(value, (char) => {
    if (char === "<") return "\\3c ";
    if (char === "\0") return "\\fffd ";
    if (char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)
      return `\\${char.charCodeAt(0).toString(16)} `;
    if (char === "\\" || char === '"') return `\\${char}`;
    return char;
  }).join("");
}
export const semanticStyleID = (owner: string): string =>
  `antgo-component-style-${sha256(new TextEncoder().encode(owner))}`;
type SemanticOptions = {
  directParts?: boolean;
  ownedParts?: boolean;
  ownerWeight?: number;
  namespace?: "semantic" | "search" | "button" | "menu" | "typography";
  partSuffix?: Readonly<Record<string, string>>;
};
export type CSSDeclaration = [name: string, value: string, priority: string];
export type OrderedDeclarations = { order: string[]; declarations: CSSDeclaration[] };
export type DeclarationSource = { sequence: number; declaration: CSSDeclaration };
export type SemanticOverrides = ReadonlyMap<string, ReadonlyMap<string, OrderedDeclarations>>;
export type SemanticRule = { selector: string; declarations: CSSDeclaration[]; order?: string[] };
const orderedStylePlans = new WeakMap<HTMLStyleElement, () => void>();

// Moving a <style> reparses its text and discards CSSOM-only changes. Restore
// the live raw plan after a real move, including deliberately empty sheets.
export function replayOrderedStyle(node: HTMLStyleElement): void {
  orderedStylePlans.get(node)?.();
}
export function orderedDeclarations(value: unknown): OrderedDeclarations {
  if (
    typeof value !== "object" ||
    value === null ||
    !("order" in value) ||
    !("declarations" in value) ||
    !Array.isArray(value.order) ||
    !Array.isArray(value.declarations)
  )
    throw Error("semantic: invalid ordered declarations");
  const order = value.order.map((name: unknown) => {
    if (typeof name !== "string") throw Error("semantic: invalid property order");
    validateCSSProperty(name);
    return name;
  });
  if (new Set(order).size !== order.length) throw Error("semantic: duplicate ordered property");
  const declarations: CSSDeclaration[] = value.declarations.map((entry: unknown) => {
    if (
      !Array.isArray(entry) ||
      entry.length !== 3 ||
      typeof entry[0] !== "string" ||
      typeof entry[1] !== "string" ||
      (entry[2] !== "" && entry[2] !== "important")
    )
      throw Error("semantic: invalid ordered declaration");
    validateCSSProperty(entry[0]);
    return [entry[0], cssValue(entry[1]), entry[2]];
  });
  return { order, declarations };
}

// Rebuild a native declaration frontier without serializing its numeric values.
// Priming every property can move logical longhands when a later shorthand is
// replayed. Build only the desired prefix and restore later surviving sources.
export function writeOrderedDeclarations(
  style: CSSStyleDeclaration,
  value: OrderedDeclarations,
): Map<string, DeclarationSource> {
  const names = () => Array.from({ length: style.length }, (_, i) => style.item(i));
  const sources = new Map<string, DeclarationSource>();
  for (const [index, declaration] of value.declarations.entries()) {
    const probe = document.createElement("span").style;
    probe.setProperty(...declaration);
    const source = { sequence: index + 1, declaration };
    for (let i = 0; i < probe.length; i++) sources.set(probe.item(i), source);
  }
  const wanted = new Set(value.order);
  const prune = (keep: ReadonlySet<string>) => {
    for (const name of names()) if (!keep.has(name)) style.removeProperty(name);
  };
  const matches = (order: string[]) => JSON.stringify(names()) === JSON.stringify(order);
  style.cssText = "";
  for (const declaration of value.declarations) style.setProperty(...declaration);
  prune(wanted);
  if (!matches(value.order)) {
    style.cssText = "";
    const placed = new Set<string>();
    const earlier = new Set<DeclarationSource>();
    for (const name of value.order) {
      const source = sources.get(name);
      if (!source) throw Error("semantic: missing raw declaration source");
      style.setProperty(...source.declaration);
      for (const restore of [...earlier]
        .filter((item) => item.sequence > source.sequence)
        .sort((a, b) => a.sequence - b.sequence))
        style.setProperty(...restore.declaration);
      placed.add(name);
      prune(placed);
      if (!matches([...placed])) throw Error("semantic: ordered property frontier mismatch");
      earlier.add(source);
    }
  }
  if (!matches(value.order)) throw Error("semantic: ordered property frontier mismatch");
  for (const name of sources.keys()) if (!wanted.has(name)) sources.delete(name);
  return sources;
}
function semanticRules(
  owner: string,
  states: SemanticState[],
  parts: string[],
  options: SemanticOptions,
  overrides?: SemanticOverrides,
): SemanticRule[] {
  const weight = options.ownerWeight ?? 1;
  const namespace = options.namespace ?? "semantic";
  if (
    namespace !== "semantic" &&
    namespace !== "search" &&
    namespace !== "button" &&
    namespace !== "menu" &&
    namespace !== "typography"
  )
    throw Error("semantic: invalid selector namespace");
  if (!Number.isInteger(weight) || weight < 1 || weight > 16)
    throw Error("semantic: invalid owner weight");
  const rules: SemanticRule[] = [];
  const allowedParts = new Set(parts);
  const escapedOwner = quote(owner);
  const ownerSelector = `[data-antgo-${namespace}-owner="${escapedOwner}"]`.repeat(weight);
  const keys = new Set<string>();
  for (const state of states) {
    if (keys.has(state.key)) throw Error("semantic: duplicate state");
    keys.add(state.key);
    if (Object.keys(state.classNames).some((part) => !allowedParts.has(part)))
      throw Error("semantic: unknown class part");
    const root = `${ownerSelector}[data-antgo-${namespace}-state="${quote(state.key)}"]`;
    const seen = new Set<string>();
    for (const style of state.styles) {
      if (!allowedParts.has(style.part) || seen.has(style.part))
        throw Error("semantic: invalid style part");
      seen.add(style.part);
      const names = style.order ?? Object.keys(style.properties).sort();
      if (
        names.length !== Object.keys(style.properties).length ||
        new Set(names).size !== names.length ||
        names.some((name) => !Object.hasOwn(style.properties, name))
      )
        throw Error("semantic: invalid declaration order");
      const numbers = style.numberProperties === undefined ? [] : style.numberProperties;
      if (
        !Array.isArray(numbers) ||
        new Set(numbers).size !== numbers.length ||
        numbers.some((name) => !Object.hasOwn(style.properties, name) || !style.properties[name])
      )
        throw Error("semantic: invalid numeric style source");
      // Empty semantic parts still participate in validation, but have no CSSOM work.
      if (!names.length && !overrides?.get(state.key)?.has(style.part)) continue;
      let selector: string;
      if (namespace === "menu") {
        const suffix = options.partSuffix?.[style.part] ?? "";
        const named = `[data-antgo-menu-part="${quote(style.part)}"][data-antgo-menu-part-owner="${escapedOwner}"]`;
        selector =
          style.part === "root"
            ? `${root}[data-antgo-component="menu"]${suffix}`
            : `${root}${named}${suffix},${root} ${named}${suffix}`;
      } else {
        selector =
          style.part === "root"
            ? root
            : `${root}${options.directParts ? " >" : ""} [data-antgo-${namespace}-part="${quote(style.part)}"]`;
        if (style.part !== "root" && options.ownedParts)
          selector += `[data-antgo-${namespace}-part-owner="${escapedOwner}"]`;
        selector += options.partSuffix?.[style.part] ?? "";
      }
      const declarations: CSSDeclaration[] = names.map((name) => {
        validateCSSProperty(name);
        return [name, cssValue(style.properties[name] as string), ""];
      });
      const replacement = overrides?.get(state.key)?.get(style.part);
      rules.push(
        replacement
          ? { selector, ...orderedDeclarations(replacement) }
          : { selector, declarations },
      );
    }
  }
  if (overrides)
    for (const [stateKey, replacements] of overrides) {
      const state = states.find((candidate) => candidate.key === stateKey);
      if (
        !state ||
        [...replacements.keys()].some((part) => !state.styles.some((style) => style.part === part))
      )
        throw Error("semantic: unknown ordered override");
    }
  return rules;
}
function semanticText(rules: SemanticRule[]): string {
  return rules
    .map(({ selector, declarations, order }) => {
      if (!declarations.length && !order?.length) return "";
      const css =
        (order ?? []).map((name) => `${name}:initial;`).join("") +
        declarations
          .filter(([, value]) => value !== "")
          .map(([name, value, priority]) => `${name}:${value}${priority ? " !important" : ""};`)
          .join("");
      return css ? `${selector}{${css}}` : "";
    })
    .join("");
}
export function semanticCSS(
  owner: string,
  states: SemanticState[],
  parts: string[],
  options: SemanticOptions = {},
): string {
  return semanticText(semanticRules(owner, states, parts, options));
}
// Raw SSR text and ordered CSSOM operations come from the same validated plan.
// Comparing this original plan (never CSSOM serialization) preserves collisions
// where distinct internal numbers stringify to the same CSS text.
class PreparedSemanticStyle {
  readonly css: string;
  private cachedSignature?: string;
  // A server render only consumes the CSS. The ordered signature is needed
  // when a browser first writes or compares a live stylesheet.
  private get signature(): string {
    this.cachedSignature ??= JSON.stringify(this.rules);
    return this.cachedSignature;
  }
  constructor(
    private readonly owner: string,
    private readonly rules: SemanticRule[],
  ) {
    this.css = semanticText(rules);
  }
  mount(root: HTMLElement): () => void {
    if (root.id !== this.owner) throw Error("semantic: plan owner mismatch");
    if (!this.css) return () => {};
    return this.own(root).dispose;
  }
  own(root: HTMLElement) {
    if (root.id !== this.owner) throw Error("semantic: plan owner mismatch");
    const config = document.getElementById("antgo-config");
    if (!(config instanceof HTMLScriptElement)) throw Error("semantic: missing page config");
    const id = semanticStyleID(this.owner);
    const existing = document.getElementById(id);
    if (
      existing &&
      (existing.parentElement !== document.head ||
        !(existing instanceof HTMLStyleElement) ||
        existing.nonce !== config.nonce)
    )
      throw Error("semantic: invalid ordered stylesheet ownership");
    // Mutable TextArea styles require an owner even before there are declarations.
    const release = ownSemanticStyle(root, this.css || ":root{}");
    const ownedNode = document.getElementById(id);
    if (!(ownedNode instanceof HTMLStyleElement)) {
      release();
      throw Error("semantic: ordered stylesheet unavailable");
    }
    const dispose = () => {
      orderedStylePlans.delete(ownedNode);
      release();
    };
    let installed: string | undefined;
    let active: PreparedSemanticStyle = this;
    const write = (next: PreparedSemanticStyle) => {
      if (next.owner !== this.owner) throw Error("semantic: replacement owner mismatch");
      const node = ownedNode;
      if (
        !(node instanceof HTMLStyleElement) ||
        document.getElementById(id) !== node ||
        node.parentElement !== document.head ||
        node.dataset.antgoComponentStyle !== this.owner ||
        node.nonce !== config.nonce ||
        !node.sheet
      )
        throw Error("semantic: ordered stylesheet unavailable");
      if (installed === next.signature) return;
      installed = undefined;
      const text = next.css || ":root{}";
      if (node.textContent !== text) node.textContent = text;
      const sheet = node.sheet;
      if (!sheet) throw Error("semantic: ordered stylesheet unavailable");
      while (sheet.cssRules.length) sheet.deleteRule(sheet.cssRules.length - 1);
      for (const { selector, declarations, order } of next.rules) {
        const index = sheet.insertRule(`${selector}{}`, sheet.cssRules.length);
        const rule = sheet.cssRules[index];
        if (!(rule instanceof CSSStyleRule)) throw Error("semantic: invalid ordered rule");
        if (order) {
          writeOrderedDeclarations(rule.style, { order, declarations });
        } else for (const declaration of declarations) rule.style.setProperty(...declaration);
        if (!rule.style.length) sheet.deleteRule(index);
      }
      installed = next.signature;
      active = next;
    };
    try {
      write(this);
    } catch (error) {
      try {
        dispose();
      } catch (cleanupError) {
        throw new AggregateError([error, cleanupError], "semantic: ordered style setup failed");
      }
      throw error;
    }
    orderedStylePlans.set(ownedNode, () => {
      installed = undefined;
      write(active);
    });
    return { write, dispose };
  }
}
export function prepareSemanticStyle(
  owner: string,
  states: SemanticState[],
  parts: string[],
  options: SemanticOptions = {},
  overrides?: SemanticOverrides,
  additionalRules: readonly SemanticRule[] = [],
) {
  return new PreparedSemanticStyle(owner, [
    ...semanticRules(owner, states, parts, options, overrides),
    ...additionalRules.filter((rule) => rule.declarations.length || rule.order?.length),
  ]);
}
// Recreated from the validated descriptor on every mount, including rollback.
// Fragment HTML never carries style elements or inline declarations.
export function ownSemanticStyle(
  root: HTMLElement,
  css: string,
  kind: "component" | "wave" | "motion" | "layout" = "component",
  key = "",
): () => void {
  if (!css) return () => {};
  let owner = root.id;
  let id = semanticStyleID(root.id);
  if (kind !== "component") {
    owner += `:${kind}`;
    id += `-${kind}`;
    if (key) {
      owner += `:${key}`;
      id += `-${key}`;
    }
  }
  let node = document.getElementById(id);
  if (
    node &&
    (!(node instanceof HTMLStyleElement) ||
      node.dataset.antgoComponentStyle !== owner ||
      node.textContent !== css)
  )
    throw Error("semantic: conflicting stylesheet");
  if (!node) {
    node = document.createElement("style");
    node.id = id;
    node.dataset.antgoComponentStyle = owner;
    (node as HTMLStyleElement).nonce = document.getElementById("antgo-config")?.nonce ?? "";
    node.textContent = css;
    try {
      document.head.append(node);
    } catch (error) {
      node.remove();
      throw error;
    }
  }
  const style = node as HTMLStyleElement;
  if (!style.sheet) {
    style.remove();
    throw Error("semantic: stylesheet is not ready");
  }
  return () => style.remove();
}

// Mutable geometry is trusted runtime data. The node keeps the same lifecycle,
// nonce, owner checks and rollback-visible identity as semantic styles.
export function ownMutableStyle(
  root: HTMLElement,
  key: string,
  initial: string,
  kind: "motion" | "component" = "motion",
): { write: (css: string) => void; read: () => string; dispose: () => void } {
  if (kind === "component" && key)
    throw Error("style: canonical mutable owner cannot have a secondary key");
  const dispose = ownSemanticStyle(root, initial, kind, key);
  let id = semanticStyleID(root.id),
    owner = root.id;
  if (kind === "motion") {
    id += "-motion";
    owner += ":motion";
    if (key) {
      id += `-${key}`;
      owner += `:${key}`;
    }
  }
  const node = document.getElementById(id);
  if (!(node instanceof HTMLStyleElement)) throw Error("style: missing mutable owner");
  return {
    write: (css) => {
      if (!node.isConnected || node.dataset.antgoComponentStyle !== owner)
        throw Error("style: mutable owner is detached");
      if (node.textContent !== css) node.textContent = css;
      if (!node.sheet) throw Error("style: mutable stylesheet unavailable");
    },
    read: () => node.textContent ?? "",
    dispose,
  };
}
