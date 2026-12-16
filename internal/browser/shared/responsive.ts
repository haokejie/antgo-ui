import rules from "../../schema/grid/rules.json";
import { type GridRowContext, parseGridConfig } from "../generated/protocol";
import type { Themes } from "../theme/scopes";
import { equalJSON } from "./json";
import { closestLogical, logicalParent } from "./logical-tree";

export const points: readonly string[] = rules.points;
export const pointKeys = ["ssr", "none", "xs", ...points.slice(1).flatMap((p) => [p, `${p}-xs`])];
export function validateBreakpoints(token: Record<string, unknown>): void {
  const number = (name: string): number => {
    const value = token[name];
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      Math.abs(value) > Number.MAX_SAFE_INTEGER
    )
      throw Error(`grid: invalid numeric token ${name}`);
    return value;
  };
  for (const [i, point] of points.entries()) {
    const prefix = `screen${point.toUpperCase()}`;
    if (number(`${prefix}Min`) > number(prefix)) throw Error(`grid: ${prefix}Min exceeds screen`);
    const next = points[i + 1];
    if (
      next &&
      (number(prefix) > number(`${prefix}Max`) ||
        number(`${prefix}Max`) > number(`screen${next.toUpperCase()}Min`))
    )
      throw Error(`grid: unordered breakpoint ${point}`);
  }
}
export function validateQueries(queries: Record<string, string>): void {
  if (
    Object.keys(queries).length !== points.length ||
    Object.keys(queries).some((p) => !points.includes(p))
  )
    throw Error("grid: invalid query set");
  for (const point of points) {
    const match = /^\((min|max)-width: (-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)px\)$/.exec(
      queries[point] ?? "",
    );
    if (
      !match ||
      match[1] !== (point === "xs" ? "max" : "min") ||
      !Number.isFinite(Number(match[2]))
    )
      throw Error("grid: invalid media query");
  }
}
export function screenQueries(token: Record<string, unknown>): Record<string, string> {
  validateBreakpoints(token);
  const result: Record<string, string> = {};
  for (const point of points) {
    const name = point === "xs" ? "screenXSMax" : `screen${point.toUpperCase()}`;
    result[point] = `(${point === "xs" ? "max" : "min"}-width: ${token[name]}px)`;
  }
  return result;
}
export function screenPoint(screens: Record<string, boolean>): string {
  for (const point of [...points].reverse())
    if (point !== "xs" && screens[point]) return `${point}${screens.xs ? "-xs" : ""}`;
  return screens.xs ? "xs" : "none";
}
type Query = { mql: MediaQueryList; listeners: Set<() => void>; listener: () => void };
const services = new WeakMap<Themes, Map<string, Query>>();
export function observeScreens(
  themes: Themes,
  queries: Record<string, string>,
  update: (value: Record<string, boolean>) => void,
): () => void {
  validateQueries(queries);
  let service = services.get(themes);
  if (!service) {
    service = new Map();
    services.set(themes, service);
  }
  const owned: [string, Query][] = [];
  let previous: Record<string, boolean> | undefined;
  const notify = () => {
    const value: Record<string, boolean> = {};
    for (const point of points) {
      const q = service.get(queries[point] ?? "");
      if (!q) throw Error("grid: missing media registration");
      value[point] = q.mql.matches;
    }
    if (!equalJSON(value, previous)) {
      previous = value;
      update(value);
    }
  };
  const dispose = () => {
    const errors: unknown[] = [];
    for (const [name, entry] of owned.reverse()) {
      entry.listeners.delete(notify);
      if (entry.listeners.size === 0) {
        service.delete(name);
        try {
          entry.mql.removeEventListener?.("change", entry.listener);
        } catch (error) {
          errors.push(error);
        }
      }
    }
    owned.length = 0;
    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) throw new AggregateError(errors, "grid: media cleanup failed");
  };
  try {
    for (const query of new Set(Object.values(queries))) {
      let entry = service.get(query);
      if (!entry) {
        const mql = window.matchMedia(query);
        const listeners = new Set<() => void>();
        const listener = () => {
          for (const fn of [...listeners]) fn();
        };
        entry = { mql, listeners, listener };
        service.set(query, entry);
        // Register ownership before calling an injectable native method.
        entry.listeners.add(notify);
        owned.push([query, entry]);
        mql.addEventListener?.("change", listener);
      } else {
        entry.listeners.add(notify);
        owned.push([query, entry]);
      }
    }
    notify();
  } catch (error) {
    try {
      dispose();
    } catch (cleanup) {
      throw new AggregateError([error, cleanup], "grid: media setup and cleanup failed");
    }
    throw error;
  }
  return dispose;
}
export function validateGridContext(row: GridRowContext | undefined): void {
  if (!row) return;
  if (!row.owner || !pointKeys.includes(row.point)) throw Error("grid: invalid Row context");
  for (const gutter of [row.horizontal, row.vertical]) {
    if (!gutter) continue;
    if ((gutter.scalar === undefined) === (gutter.responsive === undefined))
      throw Error("grid: invalid gutter union");
    if (gutter.responsive && Object.keys(gutter.responsive.values).some((p) => !points.includes(p)))
      throw Error("grid: unknown gutter breakpoint");
    const gaps = gutter.scalar ? [gutter.scalar] : Object.values(gutter.responsive?.values ?? {});
    for (const gap of gaps) {
      if (
        Number(gap.number !== undefined) +
          Number(gap.text !== undefined) +
          Number(gap.empty !== undefined) !==
          1 ||
        gap.empty === false
      )
        throw Error("grid: invalid gap scalar");
    }
  }
}
export function currentGridLayout(
  root: HTMLElement,
  row: GridRowContext | undefined,
): GridRowContext | undefined {
  const parent = logicalParent(root);
  const actual = parent
    ? closestLogical<HTMLElement>(
        parent,
        '[data-antgo-grid-kind="row"][data-antgo-component="grid"]',
      )
    : null;
  if (!row) {
    if (actual) throw Error("grid: missing Region context");
    return undefined;
  }
  if (!actual || actual.id !== row.owner) throw Error("grid: Region Row owner mismatch");
  const config = parseGridConfig(JSON.parse(actual.dataset.antgoProps ?? ""));
  if (config.kind !== "row" || !config.row) throw Error("grid: invalid parent Row");
  const strip = (r: GridRowContext) => {
    const copy = { ...r };
    delete (copy as Partial<GridRowContext>).point;
    return copy;
  };
  if (!equalJSON(strip(config.row), strip(row))) throw Error("grid: stale Region Row declaration");
  const point = actual.dataset.antgoSemanticState ?? "";
  if (!pointKeys.includes(point)) throw Error("grid: invalid current Row state");
  return { ...config.row, point: point as GridRowContext["point"] };
}
