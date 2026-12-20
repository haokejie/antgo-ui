import type { Resolved } from "../generated/theme.mjs";
import { type CSSVariable, cssMetadata } from "../generated/theme-css";
import { emptyColors } from "./graphics";

import { type Namespace, variable } from "./namespace";

export const ROOT_SCOPE = "antgo-theme-root";
export const styleID = (id: string): string => `antgo-theme-style-${id}`;
export const validID = (id: string): boolean => /^[A-Za-z0-9_-]+$/.test(id);
const closing: Record<string, string> = { ")": "(", "]": "[", "}": "{" };

export function cssValue(value: string): string {
  let output = "";
  const stack: string[] = [];
  let quote = "";
  let comment = false;
  let escaped = false;
  for (let i = 0; i < value.length; i++) {
    const char = value[i] as string;
    if (char === "\0" || (char.charCodeAt(0) < 32 && !"\n\r\t\f".includes(char)))
      throw new Error("theme: invalid CSS control character");
    if (escaped) {
      output += char === "<" ? "\\3c " : `\\${char}`;
      escaped = false;
      continue;
    }
    if (comment) {
      if (char === "*" && value[i + 1] === "/") {
        output += "*/";
        i++;
        comment = false;
      } else output += char === "<" ? "\\3c " : char;
      continue;
    }
    if (char === "\\") {
      escaped = true;
      continue;
    }
    if (quote) {
      if ("\n\r\f".includes(char)) throw new Error("theme: newline in CSS string");
      if (char === quote) quote = "";
      output += char === "<" ? "\\3c " : char;
      continue;
    }
    if (char === "/" && value[i + 1] === "*") {
      output += "/*";
      i++;
      comment = true;
      continue;
    }
    if (char === "'" || char === '"') quote = char;
    else if ("([{".includes(char)) stack.push(char);
    else if (Object.hasOwn(closing, char)) {
      const opening = stack.pop();
      if (opening !== closing[char]) throw new Error("theme: mismatched CSS value delimiter");
    } else if (char === ";" && !stack.length)
      throw new Error("theme: CSS declaration separator in value");
    output += char === "<" ? "\\3c " : char;
  }
  if (escaped || comment || quote || stack.length) throw new Error("theme: incomplete CSS value");
  return output;
}

const defaultNames = new WeakMap<CSSVariable, string>();
function variableName(v: CSSVariable, namespace?: Namespace) {
  if (!namespace) return v.css;
  if (namespace.prefix === "ant") {
    const known = defaultNames.get(v);
    if (known !== undefined) return known;
  }
  const name = CSS.escape(variable(namespace.prefix, v.css.slice("--ant-".length))).replaceAll(
    "\\<",
    "\\3c ",
  );
  if (namespace.prefix === "ant") defaultNames.set(v, name);
  return name;
}

function declarations(
  variables: CSSVariable[],
  token: Resolved["token"],
  skip = new Set<string>(),
  namespace?: Namespace,
): string {
  return variables
    .filter(
      (v) =>
        Object.hasOwn(token, v.name) && !skip.has(v.name) && typeof token[v.name] !== "boolean",
    )
    .map((v) => {
      const value = token[v.name];
      if (typeof value !== "string" && typeof value !== "number")
        throw new Error(`theme: invalid CSS scalar ${v.name}`);
      const text = typeof value === "number" && !v.unitless ? `${value}px` : String(value);
      const publicName = variableName(v, namespace);
      return `${publicName}:${cssValue(text)};${publicName === v.css ? "" : `${v.css}:var(${publicName});`}`;
    })
    .join("");
}
export function serialize(
  id: string,
  result: Resolved,
  resources: ReadonlySet<string>,
  namespace?: Namespace,
): string {
  if (!validID(id)) throw new Error("theme: invalid scope id");
  const selector = `[data-antgo-theme="${id}"]`;
  const keySelector = namespace?.key
    ? `.${CSS.escape(namespace.key).replaceAll("\\<", "\\3c ")}`
    : "";
  // Validate consumed illustration colors before publishing a theme. Their
  // presentation attributes are owned by each SVG, not inherited variables.
  if (resources.has("empty")) emptyColors(result.token);
  let css = `${id === ROOT_SCOPE ? ":root," : ""}${selector}${keySelector ? `,${keySelector}` : ""}{${declarations(cssMetadata.global, result.token, new Set(), namespace)}}`;
  for (const name of Object.keys(cssMetadata.components).sort()) {
    const definition = cssMetadata.components[name];
    const token = result.components[name];
    if (!definition || !token) throw new Error(`theme: component CSS metadata missing ${name}`);
    if (!resources.has(definition.resource)) continue;
    const vars =
      declarations(
        cssMetadata.global,
        token,
        new Set(definition.variables.map((v) => v.name)),
        namespace,
      ) + declarations(definition.variables, token, new Set(), namespace);
    if (vars)
      css += `${definition.selectors.flatMap((name) => (keySelector ? [name + selector, name + keySelector] : [name + selector])).join(",")}{${vars}}`;
  }
  return css;
}

export type CSSPatch = { rule: number; name: string; value: string; paint: boolean };
const globalVariables = new Map(cssMetadata.global.map((v) => [v.name, v]));
const domains = Object.entries(cssMetadata.components)
  .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  .map(([name, domain]) => ({
    name,
    resource: domain.resource,
    variables: new Map(domain.variables.map((v) => [v.name, v])),
  }));

// Selectors and declaration sets stay stable for scalar updates. A new
// override or a boolean/scalar switch can add/remove a rule and needs serialization.
export function patchVariables(
  before: Resolved,
  next: Resolved,
  resources: ReadonlySet<string>,
  namespace: Namespace,
): CSSPatch[] | undefined {
  const patches: CSSPatch[] = [];
  let rule = 0;
  function compare(
    old: Resolved["token"],
    token: Resolved["token"],
    local?: Map<string, CSSVariable>,
  ) {
    if (old !== token && Object.keys(old).length !== Object.keys(token).length) return false;
    let visible = false;
    for (const key in token) {
      const value = token[key],
        prior = old[key];
      const item = local?.get(key) ?? globalVariables.get(key);
      if (!item) continue;
      if (prior === undefined || (typeof prior === "boolean") !== (typeof value === "boolean"))
        return false;
      if (typeof value === "boolean" || value === undefined) continue;
      visible = true;
      if (value === prior) continue;
      const name = variable(namespace.prefix, item.css.slice("--ant-".length));
      const text = cssValue(
        typeof value === "number" && !item.unitless ? `${value}px` : String(value),
      );
      if (!text || text.endsWith("!important")) return false;
      const paint =
        typeof value === "string" &&
        (/^(?:#|rgba?\(|hsla?\(|linear-gradient\()/.test(value) || key.endsWith("Shadow"));
      patches.push({ rule, name, value: text, paint });
    }
    if (visible) rule++;
    return true;
  }
  if (!compare(before.token, next.token)) return;
  for (const { name, resource, variables } of domains) {
    if (!resources.has(resource)) continue;
    const old = before.components[name],
      token = next.components[name];
    if (!old || !token) throw Error(`theme: missing component ${name}`);
    if (!compare(old, token, variables)) return;
  }
  return patches;
}
