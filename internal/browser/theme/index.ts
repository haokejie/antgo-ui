import componentMetadata from "../../schema/theme/components.json";
import { tokenWarningCatalog } from "../../schema/theme/source/deprecated-tokens";
import publicTokenTypes from "../../schema/theme/token-types.json";
import {
  type ComponentAlgorithm,
  type CSSVarConfig,
  parseThemeSpec,
  type ThemeResolved,
  type ThemeSpec,
} from "../generated/protocol";
import {
  compute as derive,
  merge,
  type Resolved as RulesResolved,
  resolve as resolveRules,
  seed,
  type Token,
} from "../generated/theme.mjs";
import { componentKinds, componentOptionalDefaults, tokenKinds } from "../generated/theme-kinds";
import { isRecord } from "../shared/schema";

import { validateCSSVar } from "./namespace";

export type { Token };
export type Algorithm = "default" | "dark" | "compact";
export interface Config {
  cssVar?: CSSVarConfig;
  algorithm?: Algorithm[];
  token?: Token;
  inherit?: boolean;
  hashed?: boolean;
  zeroRuntime?: boolean;
  components?: Record<string, { token?: Token; algorithm?: ComponentAlgorithm }>;
}

export function validateToken(token: unknown, component = ""): asserts token is Token {
  if (component && !Object.hasOwn(componentKinds, component))
    throw new Error(`theme: unsupported component ${component}`);
  if (token === null || typeof token !== "object" || Array.isArray(token))
    throw new Error("theme: token must be an object");
  for (const [name, value] of Object.entries(token)) {
    const own = componentKinds[component];
    let types: string[] | undefined;
    if (own && Object.hasOwn(own, name)) types = own[name];
    else if (Object.hasOwn(tokenKinds, name)) {
      const kind = tokenKinds[name];
      if (kind) types = (publicTokenTypes as Record<string, string[]>)[name] ?? [kind];
    }
    const aliases = (componentMetadata as Record<string, { aliases?: Record<string, string[]> }>)[
      component
    ]?.aliases;
    if (aliases && Object.hasOwn(aliases, name)) types = aliases[name];
    if (!types) throw new Error(`theme: unknown token ${component}.${name}`);
    if (!types.includes(typeof value)) throw new Error(`theme: token ${name} requires ${types}`);
    if (
      typeof value === "number" &&
      (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER)
    )
      throw new Error(`theme: token ${name} requires finite, safe number`);
  }
}

export function compute(config: Config = {}): Token {
  if (
    config.components !== undefined ||
    config.inherit !== undefined ||
    config.cssVar !== undefined ||
    config.hashed !== undefined ||
    config.zeroRuntime !== undefined
  )
    return resolve(config).token;
  const algorithm = config.algorithm ?? ["default"];
  if (config.algorithm === null || !Array.isArray(algorithm) || algorithm.length === 0)
    throw new Error("theme: algorithm list cannot be empty or null");
  for (const name of algorithm)
    if (!["default", "dark", "compact"].includes(name))
      throw new Error(`theme: unknown algorithm ${name}`);
  const token = config.token === undefined ? {} : config.token;
  validateToken(token);
  const result = derive(token, algorithm);
  validateToken(result);
  if (Object.keys(result).length !== Object.keys(tokenKinds).length)
    throw new Error("theme: incomplete derived result");
  return result;
}

export type Resolved = RulesResolved & Pick<ThemeResolved, "tokenWarnings">;
export { merge };

function validateAlgorithms(names: string[], registered: ReadonlySet<string>): void {
  if (!names.length) throw new Error("theme: algorithm list cannot be empty");
  for (const name of names)
    if (!["default", "dark", "compact"].includes(name) && !registered.has(name))
      throw new Error(`theme: unknown algorithm ${name}`);
}
export function specification(
  value: unknown,
  registered: ReadonlySet<string> = new Set(),
): ThemeSpec {
  const spec = parseThemeSpec(value);
  validateCSSVar(spec.cssVar);
  if (spec.algorithm !== undefined) validateAlgorithms(spec.algorithm, registered);
  if (spec.token !== undefined) validateToken(spec.token);
  for (const [name, settings] of Object.entries(spec.components ?? {})) {
    if (!Object.hasOwn(componentKinds, name))
      throw new Error(`theme: unsupported component ${name}`);
    if (settings.token !== undefined) validateToken(settings.token, name);
    if (settings.algorithm) {
      const algorithm = settings.algorithm;
      if (algorithm.mode === "custom") validateAlgorithms(algorithm.names, registered);
      else if (algorithm.names.length)
        throw new Error("theme: non-custom component algorithm has names");
    }
  }
  return spec;
}

const warningCatalog = tokenWarningCatalog();
function validateTokenWarnings(value: unknown): void {
  if (value === undefined) return;
  if (!isRecord(value)) throw Error("theme: invalid token warning facts");
  for (const [component, messages] of Object.entries(value)) {
    const catalog = warningCatalog[component];
    if (!Object.hasOwn(warningCatalog, component) || !Array.isArray(messages) || !messages.length)
      throw Error("theme: invalid token warning component");
    let previous = -1;
    for (const message of messages) {
      const index = typeof message === "string" ? (catalog?.indexOf(message) ?? -1) : -1;
      if (index <= previous) throw Error("theme: invalid token warning message");
      previous = index;
    }
  }
}
export function validateResolved(
  result: {
    effective: ThemeSpec;
    token: unknown;
    components: unknown;
    tokenWarnings?: unknown;
  },
  registered: ReadonlySet<string> = new Set(),
): asserts result is Resolved {
  validateTokenWarnings(result.tokenWarnings);
  specification(result.effective, registered);
  validateToken(result.token);
  if (
    Object.keys(result.token).length !== Object.keys(tokenKinds).length ||
    !isRecord(result.components) ||
    Object.keys(result.components).length !== Object.keys(componentKinds).length
  )
    throw new Error("theme: incomplete resolved tokens");
  for (const [name, kinds] of Object.entries(componentKinds)) {
    const tokens = result.components[name];
    validateToken(tokens, name);
    for (const key of Object.keys(kinds))
      if (!Object.hasOwn(tokens, key) && !componentOptionalDefaults[name]?.includes(key))
        throw new Error(`theme: missing default ${name}.${key}`);
  }
}
export function resolve(config: ThemeSpec, parent?: Resolved): Resolved {
  const spec = specification(config);
  const result = resolveRules(parent?.effective, spec);
  validateResolved(result);
  return result;
}

export function seedToken(): Token {
  return { ...seed };
}
