import rules from "../../schema/grid/rules.json";
import { type GridConfig, type GridRowContext, parseGridConfig } from "../generated/protocol";
import { cssValue } from "../theme/css";
import type { Themes } from "../theme/scopes";
import { componentPrefix } from "./configuration";
import { equalJSON } from "./json";
import { closestLogical, logicalParent } from "./logical-tree";
import {
  pointKeys,
  points,
  screenQueries,
  validateGridContext,
  validateQueries,
} from "./responsive";
import { prepareSemanticStyle, quote } from "./semantic-styles";

export function variable(root: string, component: string, suffix: string): string {
  return `--${root.replaceAll(".", "")}-${component}-${suffix}`;
}
const escaped = (name: string) => CSS.escape(name).replaceAll("<", "\\3c ");
export function gridCSS(id: string, prefix: string, c: GridConfig): string {
  if (c.kind === "observer") return "";
  const selector = `[data-antgo-grid-${c.kind === "row" ? "row" : "column"}="${quote(id)}"]`;
  let css = `${rules.resetSelectors.map((suffix) => selector + suffix.replaceAll("__PREFIX__", quote(prefix))).join(",")}{box-sizing:border-box}`;
  const allowed: readonly string[] =
    c.kind === "row" ? ["flex-wrap", "justify-content", "align-items"] : rules.columnProperties;
  for (const rule of c.rules) {
    if (!(c.kind === "row" ? pointKeys : ["base", ...points]).includes(rule.point))
      throw Error("grid: unknown rule point");
    let declarations = "";
    for (const name of Object.keys(rule.properties).sort()) {
      if (!allowed.includes(name) && name !== variable(c.rootPrefix, "grid", "display"))
        throw Error("grid: invalid column property");
      declarations += `${escaped(name)}:${cssValue(rule.properties[name] ?? "")};`;
    }
    const target =
      c.kind === "row"
        ? `${selector}:where([data-antgo-semantic-state="${quote(rule.point)}"])`
        : selector;
    let text = `${target}{${declarations}}`;
    if (c.kind === "col" && rule.point !== "base" && rule.point !== "xs") {
      const min = c.media[rule.point];
      if (typeof min !== "number" || !Number.isFinite(min))
        throw Error("grid: missing media threshold");
      text = `@media (min-width:${min}px){${text}}`;
    }
    css += text;
  }
  if (Object.keys(c.variables).length) {
    if (c.kind !== "col" || Object.keys(c.variables).some((p) => !points.includes(p)))
      throw Error("grid: invalid flex variable");
    css += `[data-antgo-semantic-owner="${quote(id)}"][data-antgo-semantic-state]{`;
    for (const point of points) {
      const value = c.variables[point];
      if (value !== undefined)
        css += `${escaped(variable(c.rootPrefix, "col", `${point}-flex`))}:${cssValue(value)};`;
    }
    css += "}";
  }
  return css;
}
export function readGrid(root: HTMLElement): GridConfig {
  const c = parseGridConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (root.dataset.antgoGridKind !== c.kind || !c.rootPrefix) throw Error("grid: kind mismatch");
  validateGridContext(c.row);
  if (
    c.kind === "col" &&
    !c.row &&
    closestLogical(root, '[data-antgo-component="grid"][data-antgo-grid-kind="row"]')
  )
    throw Error("grid: missing parent Row context");
  if (c.kind === "observer") {
    if (
      !(root instanceof HTMLTemplateElement) ||
      c.row ||
      c.semantics.length ||
      c.rules.length ||
      Object.keys(c.variables).length ||
      Object.keys(c.media).length
    )
      throw Error("grid: invalid observer root");
  } else {
    if (
      !(root instanceof HTMLDivElement) ||
      root.dataset.antgoSemanticOwner !== root.id ||
      root.dataset.antgoReset !== "false"
    )
      throw Error("grid: invalid root ownership");
    const expected = c.row ? pointKeys : ["static"];
    if (
      c.semantics.length !== expected.length ||
      c.semantics.some(
        (s, i) => s.key !== expected[i] || s.styles.length !== 1 || s.styles[0]?.part !== "root",
      ) ||
      !expected.includes(root.dataset.antgoSemanticState ?? "")
    )
      throw Error("grid: invalid layout states");
    if (
      c.kind === "row" &&
      (!c.row || c.row.owner !== root.id || root.dataset.antgoGridRow !== root.id)
    )
      throw Error("grid: missing Row owner");
    if (c.kind === "col" && root.dataset.antgoGridColumn !== root.id)
      throw Error("grid: invalid column owner");
  }
  if (c.kind !== "observer" && (c.binding || c.onChange))
    throw Error("grid: only observer can own a screen binding");
  if (c.kind !== "col") validateQueries(c.queries);
  else if (
    Object.keys(c.queries).length ||
    Object.keys(c.media).sort().join() !== Object.keys(rules.mediaTokens).sort().join()
  )
    throw Error("grid: invalid Col media profile");
  prepareSemanticStyle(root.id, c.semantics, ["root"]);
  gridCSS(root.id, componentPrefix(root), c);
  return c;
}
type RowEntry = { point: string; producer?: HTMLElement; listeners: Set<(point: string) => void> };
type Service = {
  rows: Map<HTMLElement, RowEntry>;
  profiles: Map<
    string,
    { media: Record<string, number>; owners: Set<HTMLElement>; published: boolean }
  >;
};
const services = new WeakMap<Themes, Service>();
function service(themes: Themes): Service {
  let s = services.get(themes);
  if (!s) {
    s = { rows: new Map(), profiles: new Map() };
    services.set(themes, s);
  }
  return s;
}
export function mediaConfig(
  root: HTMLElement,
  c: GridConfig,
  themes: Themes,
): { config: GridConfig; dispose: () => void } {
  // Explicit finite content is rendered ahead of activation. Its first actual
  // mount must capture the current global structural tokens, not SSR's theme.
  if (root.closest('[data-antgo-prepared-content="true"]')) {
    const token = themes.graph.require(root.dataset.antgoTheme ?? "").result.token;
    if (c.kind === "col") {
      const media: Record<string, number> = {};
      for (const point of points.slice(1)) {
        const value = token[`screen${point.toUpperCase()}Min`];
        if (typeof value !== "number" || !Number.isFinite(value))
          throw Error("grid: invalid prepared media token");
        media[point] = value;
      }
      c = { ...c, media };
    } else {
      c = { ...c, queries: screenQueries(token) };
    }
  }
  if (c.kind !== "col") return { config: c, dispose: () => {} };
  const s = service(themes),
    key = `${root.dataset.antgoPrefix}\0${c.rootPrefix}`;
  let entry = s.profiles.get(key);
  if (!entry) {
    entry = { media: { ...c.media }, owners: new Set(), published: false };
    s.profiles.set(key, entry);
  }
  entry.owners.add(root);
  const current = entry;
  queueMicrotask(() => {
    if (root.isConnected && current.owners.has(root)) current.published = true;
  });
  return {
    config: { ...c, media: entry.media },
    dispose: () => {
      current.owners.delete(root);
      if (!current.published && !current.owners.size && s.profiles.get(key) === current)
        s.profiles.delete(key);
    },
  };
}
export function findColumnParent(root: HTMLElement, row: GridRowContext): HTMLElement {
  const logical = logicalParent(root);
  const local = logical
    ? closestLogical<HTMLElement>(
        logical,
        '[data-antgo-component="grid"][data-antgo-grid-kind="row"]',
      )
    : null;
  let parent = local;
  // A response fragment is validated before insertion into its logical tree.
  // Once connected, a declared owner must match the actual logical ancestor.
  if (!parent && !root.isConnected) parent = document.getElementById(row.owner);
  if (!parent || parent.id !== row.owner) throw Error("grid: parent Row missing");
  const config = readGrid(parent);
  if (config.kind !== "row" || !config.row) throw Error("grid: invalid parent");
  const strip = (value: GridRowContext) => {
    const copy = { ...value };
    delete (copy as Partial<GridRowContext>).point;
    return copy;
  };
  if (!equalJSON(strip(row), strip(config.row))) throw Error("grid: parent declaration mismatch");
  return parent;
}
export function rowProducer(
  root: HTMLElement,
  themes: Themes,
): { set: (point: string) => void; dispose: () => void } {
  const s = service(themes);
  let entry = s.rows.get(root);
  if (!entry) {
    entry = { point: root.dataset.antgoSemanticState ?? "ssr", listeners: new Set() };
    s.rows.set(root, entry);
  }
  if (entry.producer) throw Error("grid: duplicate Row producer");
  entry.producer = root;
  const set = (point: string) => {
    if (!pointKeys.includes(point)) throw Error("grid: invalid Row point");
    entry.point = point;
    for (const listener of [...entry.listeners]) listener(point);
  };
  return {
    set,
    dispose: () => {
      delete entry.producer;
      if (!entry.listeners.size) s.rows.delete(root);
    },
  };
}
export function columnParent(
  root: HTMLElement,
  row: GridRowContext,
  themes: Themes,
  select: (point: string) => void,
): () => void {
  const parent = findColumnParent(root, row);
  const s = service(themes);
  let entry = s.rows.get(parent);
  if (!entry) {
    entry = { point: parent.dataset.antgoSemanticState ?? row.point, listeners: new Set() };
    s.rows.set(parent, entry);
  }
  entry.listeners.add(select);
  const dispose = () => {
    entry.listeners.delete(select);
    if (!entry.producer && !entry.listeners.size) s.rows.delete(parent);
  };
  try {
    select(entry.point);
  } catch (error) {
    dispose();
    throw error;
  }
  return dispose;
}
