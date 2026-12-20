import type { ThemeSpec } from "../generated/protocol";
import {
  componentDefaults,
  darkPalettes,
  darkPrimaryBackground,
  generateColorPalettes,
  genRadius,
  primaryAliases,
  primaryMap,
  resolveComponent,
  seed,
  type Token,
} from "../generated/theme.mjs";
import { equalJSON } from "../shared/json";
import { type Algorithm, compute, type Resolved, validateResolved } from "./index";

// Use the very same palette, dark background and alias functions as full SSR.
// Explicit map/alias overrides require the complete override ordering.
function globals(effective: ThemeSpec, previous?: Resolved): Token {
  const overrides = effective.token ?? {};
  const algorithms = effective.algorithm as Algorithm[];
  if (previous && equalJSON(algorithms, previous.effective.algorithm)) {
    const old = previous.effective.token ?? {};
    if (equalJSON(overrides, old)) return previous.token;
    const keys = new Set([...Object.keys(old), ...Object.keys(overrides)]);
    const primary = overrides.colorPrimary ?? seed.colorPrimary;
    const radius = overrides.borderRadius ?? seed.borderRadius;
    if (
      typeof primary === "string" &&
      typeof radius === "number" &&
      [...keys].every(
        (key) =>
          Object.hasOwn(seed, key) &&
          (key === "colorPrimary" || key === "borderRadius" || overrides[key] === old[key]),
      )
    ) {
      const next = { ...previous.token };
      if (old.colorPrimary !== overrides.colorPrimary) {
        const dark = [...algorithms].reverse().find((name) => name !== "compact") === "dark";
        const colors = primaryMap((dark ? darkPalettes : generateColorPalettes)(primary));
        if (dark) Object.assign(colors, darkPrimaryBackground(colors));
        Object.assign(next, colors);
        Object.assign(next, primaryAliases(next));
      }
      if (old.borderRadius !== overrides.borderRadius) Object.assign(next, genRadius(radius));
      return next;
    }
  }
  return compute({ token: overrides as Token, algorithm: algorithms });
}

// Dependencies belong to one evaluation, including its conditional branches.
// Track reads only for unconfigured components. Custom algorithms can read the
// entire seed and must keep the shared component resolution order.
const reads = new WeakMap<Token, Set<string>>();
function defaults(
  prepare: (values: Token) => Token,
  token: Token,
  previous: Resolved | undefined,
  name: string,
) {
  const before = previous?.components[name];
  const keys = before && reads.get(before);
  if (before && keys && previous) {
    let same = true;
    for (const key of keys)
      if (token[key] !== previous.token[key]) {
        same = false;
        break;
      }
    if (same) return before;
  }
  const dependencies = new Set<string>();
  const result = prepare(
    new Proxy(token, {
      get(target, key) {
        if (typeof key === "string") dependencies.add(key);
        return Reflect.get(target, key);
      },
    }),
  );
  reads.set(result, dependencies);
  return result;
}

export function deriveTheme(effective: ThemeSpec, previous?: Resolved): Resolved {
  const token = globals(effective, previous);
  const components: Record<string, Token> = {};
  const warnings: Record<string, string[]> = {};
  for (const [name, prepare] of Object.entries(componentDefaults)) {
    if (effective.components?.[name]) {
      const result = resolveComponent(name, token, effective);
      components[name] = result.token;
      if (result.warnings.length) warnings[name] = result.warnings;
    } else components[name] = defaults(prepare, token, previous, name);
  }
  const result: Resolved = { effective, token, components };
  if (Object.keys(warnings).length) result.tokenWarnings = warnings;
  validateResolved(result);
  return result;
}
