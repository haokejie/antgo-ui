// OptionList's pickAttrs/omit pipeline. JSON records carry data, never inline
// event programs. Controlled row attributes are applied after these attributes.
import type { Option, ResolvedFieldNames } from "./data";

const names = new Set(
  `accept acceptCharset accessKey action allowFullScreen allowTransparency
alt async autoComplete autoFocus autoPlay capture cellPadding cellSpacing challenge charSet checked
classID colSpan cols content contentEditable contextMenu controls coords crossOrigin data dateTime
default defer dir download draggable encType form formAction formEncType formMethod formNoValidate
formTarget frameBorder headers height hidden high href hrefLang htmlFor httpEquiv icon id inputMode
integrity is keyParams keyType kind label lang list loop low manifest marginHeight marginWidth max
maxLength media mediaGroup method min minLength multiple muted name noValidate nonce open optimum
pattern placeholder poster preload radioGroup readOnly rel required reversed role rowSpan rows sandbox
scope scoped scrolling seamless selected shape size sizes span spellCheck src srcDoc srcLang srcSet
start step summary tabIndex target type useMap value width wmode wrap`.split(/\s+/),
);
const aliases: Record<string, string> = {
  acceptCharset: "accept-charset",
  classID: "classid",
  htmlFor: "for",
  httpEquiv: "http-equiv",
  crossOrigin: "crossorigin",
  tabIndex: "tabindex",
  readOnly: "readonly",
};
const booleans = new Set(
  `allowFullScreen async autoPlay controls default defer
formNoValidate hidden loop noValidate open readOnly required reversed scoped seamless`.split(/\s+/),
);
const booleanStrings = new Set(["contentEditable", "draggable", "spellCheck", "value"]);
const propertyOnly = new Set(["autoFocus", "multiple", "muted"]);
const url = new Set(["href", "src", "action", "formAction"]);
const scriptURL =
  // biome-ignore lint/suspicious/noControlCharactersInRegex: Native URL handling includes leading ASCII controls.
  /^[\u0000-\u001F ]*j[\r\n\t]*a[\r\n\t]*v[\r\n\t]*a[\r\n\t]*s[\r\n\t]*c[\r\n\t]*r[\r\n\t]*i[\r\n\t]*p[\r\n\t]*t[\r\n\t]*:/i;
const overloaded = new Set(["capture", "download"]);
const positive = new Set(["cols", "rows", "size", "span"]);
const numeric = new Set(["rowSpan", "start"]);

export function optionAttributes(
  option: Option,
  fields: ResolvedFieldNames,
  ariaOnly = false,
): Record<string, string> {
  const omitted = new Set(Object.values(fields));
  const result: Record<string, string> = Object.create(null);
  for (const [name, value] of Object.entries(option)) {
    if (!ariaOnly && omitted.has(name)) continue;
    const aria = name === "role" || name.startsWith("aria-");
    const data = name.startsWith("data-");
    if (!aria && (ariaOnly || (!data && !names.has(name)))) continue;
    if (name.startsWith("data-antgo-")) throw Error("selectbox: reserved option attribute");
    if (value == null || propertyOnly.has(name)) continue;
    if (booleans.has(name)) {
      if (value) result[aliases[name] ?? name.toLowerCase()] = "";
      continue;
    }
    if (overloaded.has(name)) {
      if (value === false) continue;
      result[name] = value === true ? "" : String(value);
      continue;
    }
    if (url.has(name)) {
      if (typeof value === "boolean" || ((name === "src" || name === "href") && value === ""))
        continue;
      result[name.toLowerCase()] = scriptURL.test(String(value))
        ? "javascript:throw new Error('React has blocked a javascript: URL as a security precaution.')"
        : String(value);
      continue;
    }
    if (
      (positive.has(name) && (Number.isNaN(Number(value)) || Number(value) < 1)) ||
      (numeric.has(name) && Number.isNaN(Number(value)))
    )
      continue;
    if (
      typeof value === "boolean" &&
      !name.startsWith("aria-") &&
      !data &&
      !booleanStrings.has(name) &&
      !positive.has(name) &&
      !numeric.has(name)
    )
      continue;
    result[aliases[name] ?? name.toLowerCase()] = String(value);
  }
  return result;
}

const applied = new WeakMap<HTMLElement, Set<string>>();
export function applyOptionAttributes(node: HTMLElement, next: Record<string, string>): void {
  // DOM rollback can restore an earlier attribute set. Retain ownership of all
  // names used by this surviving row so the next paint also clears that set.
  const owned = applied.get(node) ?? new Set<string>();
  for (const name of owned) if (!(name in next)) node.removeAttribute(name);
  for (const [name, value] of Object.entries(next)) {
    if (node.getAttribute(name) !== value) node.setAttribute(name, value);
    owned.add(name);
  }
  applied.set(node, owned);
}
