import type { SemanticStyle } from "../generated/protocol";
import { isRecord } from "./schema";
import {
  type CSSDeclaration,
  type DeclarationSource,
  type OrderedDeclarations,
  orderedDeclarations,
  writeOrderedDeclarations,
} from "./semantic-styles";

export type Declarations = Record<string, string | null>;
export const declarations = (value: unknown, component = "style"): Declarations => {
  if (!isRecord(value)) throw Error(`${component}: invalid style snapshot`);
  const result: Declarations = {};
  for (const [name, item] of Object.entries(value)) {
    if (
      !/^(?:-?[a-z][a-z0-9-]*|--[A-Za-z0-9_-]+)$/.test(name) ||
      (item !== null && typeof item !== "string")
    )
      throw Error(`${component}: invalid style declaration snapshot`);
    result[name] = item;
  }
  return result;
};

// Keep native assignment semantics and property order, with raw sources for
// every live longhand. CSSOM serialization cannot recover the original numbers.
// Only sources still owning a property remain reachable, bounding history size.
export function styleState(component = "style") {
  let css = document.createElement("span").style;
  let previous: Declarations = {};
  let previousNumbers = new Set<string>();
  const numbers = (value: unknown, props: Declarations): Set<string> => {
    if (
      !Array.isArray(value) ||
      value.some((name) => typeof name !== "string" || !Object.hasOwn(props, name) || !props[name])
    )
      throw Error(`${component}: invalid numeric style source`);
    const result = new Set<string>(value);
    if (result.size !== value.length) throw Error(`${component}: duplicate numeric style source`);
    return result;
  };
  let sequence = 0;
  const sources = new Map<string, DeclarationSource>();
  const names = () => Array.from({ length: css.length }, (_, i) => css.item(i));
  const assign = (name: string, value: string, priority = "") => {
    const probe = document.createElement("span").style;
    probe.setProperty(name, value, priority);
    const affected = Array.from({ length: probe.length }, (_, i) => probe.item(i));
    css.setProperty(name, value, priority);
    const source = { sequence: ++sequence, declaration: [name, value, priority] as CSSDeclaration };
    for (const property of affected) sources.set(property, source);
    prune();
  };
  const prune = () => {
    const live = new Set(names());
    for (const name of sources.keys()) if (!live.has(name)) sources.delete(name);
  };
  const ordered = (): OrderedDeclarations => {
    const order = names();
    if (order.some((name) => !sources.has(name)))
      throw Error(`${component}: missing raw style source`);
    const owners = [...new Set(sources.values())].sort((a, b) => a.sequence - b.sequence);
    return { order, declarations: owners.map((source) => source.declaration) };
  };
  return {
    apply(next: Declarations, numberProperties: readonly string[] = []) {
      const numeric = numbers(numberProperties, next);
      for (const name of Object.keys(previous))
        if (!Object.hasOwn(next, name)) css.removeProperty(name);
      prune();
      for (const [name, value] of Object.entries(next))
        if (
          !Object.hasOwn(previous, name) ||
          previous[name] !== value ||
          previousNumbers.has(name) !== numeric.has(name)
        ) {
          if (value === null || value === "") {
            css.removeProperty(name);
            prune();
          } else assign(name, value);
        }
      previous = { ...next };
      previousNumbers = numeric;
    },
    ordered,
    capture(live: CSSStyleDeclaration) {
      for (let i = 0; i < live.length; i++) {
        const name = live.item(i);
        assign(name, live.getPropertyValue(name), live.getPropertyPriority(name));
      }
    },
    snapshot: () => ({ ...ordered(), previous, numbers: [...previousNumbers] }),
    restore(value: unknown) {
      if (!isRecord(value)) throw Error(`${component}: invalid CSSOM snapshot`);
      const saved = orderedDeclarations(value);
      previous = declarations(value.previous, component);
      previousNumbers = numbers(value.numbers === undefined ? [] : value.numbers, previous);
      css = document.createElement("span").style;
      sequence = saved.declarations.length;
      sources.clear();
      for (const [name, source] of writeOrderedDeclarations(css, saved)) sources.set(name, source);
      prune();
      if (JSON.stringify(names()) !== JSON.stringify(saved.order))
        throw Error(`${component}: invalid property frontier`);
      ordered();
    },
  };
}
export const propsOf = (style: SemanticStyle): Declarations =>
  Object.fromEntries(
    (style.order ?? Object.keys(style.properties)).map((name) => [
      name,
      style.properties[name] as string,
    ]),
  );
