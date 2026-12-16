import type { ConfigResolved, CSSVarConfig, ThemeDefinition } from "../generated/protocol";

export type Namespace = { prefix: string; key: string; contextPrefix?: string };
export function validateCSSVar(spec: CSSVarConfig | undefined): void {
  if (!spec) return;
  if (spec.prefix !== undefined)
    for (const character of spec.prefix) {
      const code = character.codePointAt(0) ?? 0;
      if (code >= 0xa0 || character === "_" || character === "-" || /^[a-zA-Z0-9]$/.test(character))
        continue;
      throw Error("theme: invalid cssVar.prefix");
    }
  if (spec.key !== undefined)
    for (const character of spec.key) {
      const code = character.charCodeAt(0);
      if (code <= 0x20 || (code >= 0x7f && code <= 0x9f))
        throw Error("theme: cssVar.key must be one valid class name");
    }
  for (const value of [spec.prefix, spec.key])
    if (value !== undefined)
      for (const character of value)
        if (
          character.length === 1 &&
          character.charCodeAt(0) >= 0xd800 &&
          character.charCodeAt(0) <= 0xdfff
        )
          throw Error("theme: malformed cssVar string");
}
export function namespace(
  definition: ThemeDefinition,
  settings: ConfigResolved,
  parent?: Namespace,
): Namespace {
  const spec = definition.spec.cssVar;
  validateCSSVar(spec);
  let contextPrefix = parent?.contextPrefix;
  let key = parent?.key ?? "css-var-root";
  if (definition.explicitTheme) {
    contextPrefix = spec?.prefix ?? contextPrefix ?? settings.prefixCls;
    key = spec?.key || `css-var-${definition.id}`;
  }
  validateCSSVar({ key });
  return contextPrefix === undefined
    ? { prefix: settings.prefixCls, key }
    : { prefix: contextPrefix, key, contextPrefix };
}
export function variable(prefix: string, suffix: string): string {
  return `--${prefix ? `${prefix}-` : ""}${suffix}`
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z]+)([A-Z][a-z0-9]+)/g, "$1-$2")
    .replace(/([a-z])([A-Z0-9])/g, "$1-$2")
    .toLowerCase();
}
