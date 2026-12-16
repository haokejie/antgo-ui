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
      const publicName = namespace
        ? CSS.escape(variable(namespace.prefix, v.css.slice("--ant-".length))).replaceAll(
            "\\<",
            "\\3c ",
          )
        : v.css;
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
  const keySelector = namespace ? `.${CSS.escape(namespace.key).replaceAll("\\<", "\\3c ")}` : "";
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
