import type { DateValue, FormRule } from "../../internal/browser/generated/protocol";
import { isRecord } from "../../internal/browser/shared/schema";
import { dateValueStatus } from "../../internal/datevalue/native_gen.mjs";

type Kind = NonNullable<FormRule["type"]>;
type Catalog = Record<string, unknown>;
type Issue = (key: string, ...args: unknown[]) => void;

// The Form locale supplies the normal messages. A partial user catalog can
// override just one leaf, including a format with the original field name.
const defaults: Record<string, string> = {
  required: "%s is required",
  enum: "%s must be one of %s",
  whitespace: "%s cannot be empty",
  "pattern.mismatch": "%s value %s does not match pattern %s",
  "string.len": "%s must be exactly %s characters",
  "string.min": "%s must be at least %s characters",
  "string.max": "%s cannot be longer than %s characters",
  "string.range": "%s must be between %s and %s characters",
  "array.len": "%s must be exactly %s in length",
  "array.min": "%s cannot be less than %s in length",
  "array.max": "%s cannot be greater than %s in length",
  "array.range": "%s must be between %s and %s in length",
  "number.len": "%s must equal %s",
  "number.min": "%s cannot be less than %s",
  "number.max": "%s cannot be greater than %s",
  "number.range": "%s must be between %s and %s",
};
function defaultMessage(key: string) {
  if (Object.hasOwn(defaults, key)) return defaults[key] as string;
  if (!key.startsWith("types.")) throw Error(`form: unknown message ${key}`);
  switch (key.slice(6)) {
    case "method":
      return "%s is not a %s (function)";
    case "integer":
    case "array":
    case "object":
      return "%s is not an %s";
    case "url":
    case "hex":
    case "regexp":
    case "email":
    case "tel":
      return "%s is not a valid %s";
    default:
      return "%s is not a %s";
  }
}

function message(messages: Catalog, key: string, args: unknown[]) {
  let template: unknown = messages;
  for (const part of key.split(".")) {
    if (!isRecord(template) || !Object.hasOwn(template, part)) {
      template = defaultMessage(key);
      break;
    }
    template = template[part];
  }
  if (typeof template !== "string") throw Error(`form: invalid validation message for ${key}`);
  let index = 0;
  return template.replace(/%[sdj%]/g, (spec) => {
    if (spec === "%%") return "%";
    if (index >= args.length) return spec;
    const arg = args[index++];
    if (spec === "%d") return String(Number(arg));
    if (spec === "%j") return String(JSON.stringify(arg));
    return String(arg);
  });
}

const unicodeDomain = "[a-z\\u00a0-\\ud7ff\\uf900-\\ufdcf\\ufdf0-\\uffef]";
const emailDomain = new RegExp(
  `^(?:[a-z0-9\\u00a0-\\ud7ff\\uf900-\\ufdcf\\ufdf0-\\uffef-]+\\.)+${unicodeDomain}{2,}$`,
  "i",
);
function email(value: string) {
  const at = value.lastIndexOf("@");
  if (at <= 0 || value.length > 320) return false;
  const local = value.slice(0, at),
    domain = value.slice(at + 1);
  const quoted = /^".+"$/.test(local);
  if (!quoted && local.split(".").some((part) => !part || /[<>()[\]\\,;:\s@"]/.test(part)))
    return false;
  return emailDomain.test(domain) || /^\[\d{1,3}(?:\.\d{1,3}){3}\]$/.test(domain);
}

function ipv4(host: string) {
  const pieces = host.split(".");
  return (
    pieces.length === 4 && pieces.every((p) => /^(0|[1-9]\d{0,2})$/.test(p) && Number(p) < 256)
  );
}
function ipv6(host: string) {
  const address = host.replace(/%[a-z0-9]+$/i, "");
  if (!address.includes(":")) return false;
  const groups = address.split("::");
  if (groups.length > 2) return false;
  let count = 0;
  for (const group of groups) {
    if (!group) continue;
    for (const part of group.split(":")) {
      if (/^[0-9a-f]{1,4}$/i.test(part)) count++;
      else if (address.endsWith(`:${part}`) && ipv4(part)) count += 2;
      else return false;
    }
  }
  return groups.length === 2 ? count < 8 : count === 8;
}
function url(value: string) {
  if (value.length > 2048 || /\s/.test(value)) return false;
  const prefix = /^(?:(?:[a-z]+:)?\/\/|www\.)/i.exec(value);
  if (!prefix) return false;
  const rest = value.slice(prefix[0].length);
  const authority = rest.split(/[/?#]/, 1)[0] as string;
  if (rest.slice(authority.length).includes('"') || authority.startsWith("@")) return false;
  const endpoint = authority.slice(authority.lastIndexOf("@") + 1);
  const host = endpoint.replace(/:\d{2,5}$/, "");
  if (/^localhost$/i.test(host) || ipv4(host) || ipv6(host) || ipv6(endpoint)) return true;
  const labels = host.split(".");
  if (labels.length < 2 || !/^[a-z\u00a1-\uffff]{2,}$/i.test(labels.pop() as string)) return false;
  return labels.every((label, index) => {
    if (!label || /^[-_]|[-_]$/.test(label)) return false;
    return /^[a-z0-9\u00a1-\uffff_-]+$/i.test(label) && (!index || !label.includes("_"));
  });
}

function typeMatches(kind: Kind, value: unknown) {
  switch (kind) {
    case "integer":
    case "float": {
      if (typeof value !== "number" || Number.isNaN(value)) return false;
      const whole = Number.parseInt(String(value), 10) === value;
      return kind === "integer" ? whole : !whole;
    }
    case "number":
      return typeof value === "number" && !Number.isNaN(value);
    case "boolean":
      return typeof value === "boolean";
    case "string":
      return typeof value === "string";
    case "array":
      return Array.isArray(value);
    case "object":
      return typeof value === "object" && !Array.isArray(value);
    case "method":
      return typeof value === "function";
    case "regexp":
      try {
        new RegExp(String(value));
        return true;
      } catch {
        return false;
      }
    case "email":
      return typeof value === "string" && email(value);
    case "tel":
      return (
        typeof value === "string" &&
        value.length <= 32 &&
        /^(?:\+\d{1,3}[-\s\u2011]?)?(?:\(\d{1,4}\)[-\s\u2011]?)?\d+(?:[-\s\u2011]\d+)*$/.test(value)
      );
    case "url":
      return typeof value === "string" && url(value);
    case "hex":
      return typeof value === "string" && /^#?(?:[a-f\d]{3}|[a-f\d]{6})$/i.test(value);
    default:
      throw Error(`form: unsupported type ${kind}`);
  }
}
function bounds({ min, max, len }: FormRule, value: unknown, issue: Issue) {
  let group: string, size: number;
  if (typeof value === "number") {
    group = "number";
    size = value;
  } else if (typeof value === "string") {
    group = "string";
    size = Array.from(value).length;
  } else if (Array.isArray(value)) {
    group = "array";
    size = value.length;
  } else return;
  if (len !== undefined) {
    if (size !== len) issue(`${group}.len`, len);
  } else if (min !== undefined && max !== undefined) {
    if (size < min || size > max) issue(`${group}.range`, min, max);
  } else if (min !== undefined && size < min) issue(`${group}.min`, min);
  else if (max !== undefined && size > max) issue(`${group}.max`, max);
}
function inferredType(value: unknown): Kind {
  if (Array.isArray(value)) return "array";
  if (typeof value === "boolean") return "boolean";
  if (typeof value === "number") return "number";
  if (typeof value === "object") return "object";
  return "string";
}
function check(rule: FormRule, value: unknown, nested: boolean, typedDate: boolean, issue: Issue) {
  if (typedDate && (!rule.type || rule.type === "date")) {
    const status = value == null ? "empty" : dateValueStatus(value);
    if (status === "empty" && rule.required) issue("required");
    if (status === "invalid") issue("types.date", "date");
    if (
      status === "valid" &&
      (rule.min !== undefined || rule.max !== undefined || rule.len !== undefined)
    ) {
      const epoch = (value as DateValue).epochMs;
      if (epoch === undefined)
        throw Error(
          "form: numeric date bounds require an explicit instant; civil dates have no epoch",
        );
      bounds(rule, epoch, issue);
    }
    return;
  }
  if (typedDate && !rule.transform && value != null && dateValueStatus(value) === "empty")
    value = undefined;
  // A bare required check accepts any nonempty value. In nested field
  // descriptors the upstream default string rule is also applied.
  if (
    !nested &&
    rule.required !== undefined &&
    Object.keys(rule).every((k) => k === "required" || k === "message")
  ) {
    if (rule.required && (value == null || value === "" || (Array.isArray(value) && !value.length)))
      issue("required");
    return;
  }
  let kind = rule.type;
  if (!kind && rule.transform && value != null) kind = inferredType(value);
  const pattern = rule.pattern === undefined ? undefined : new RegExp(rule.pattern);
  kind ??= pattern ? "pattern" : "string";
  if (kind === "number" && value === "") value = undefined;
  const stringLike = ["string", "pattern", "email", "url", "tel", "hex", "date"].includes(kind);
  const empty = value == null || (stringLike && value === "");
  if (rule.required && (empty || (kind === "array" && Array.isArray(value) && !value.length)))
    issue("required");
  // A required null can also fail a numeric, enum or boolean check.
  if (
    empty &&
    (!rule.required || value !== null || stringLike || kind === "array" || kind === "regexp")
  )
    return;
  if (kind === "any") return;
  if (kind === "enum") {
    const choices = rule.enum ?? [];
    if (!choices.some((choice) => choice === value)) issue("enum", choices.join(", "));
    return;
  }
  if (kind === "date") {
    const time = new Date(value as string | number).getTime();
    if (Number.isNaN(time)) issue("types.date", "date");
    bounds(rule, time, issue);
    return;
  }
  if (kind !== "pattern" && !typeMatches(kind, value)) issue(`types.${kind}`, kind);
  if (["string", "array", "number", "integer", "float"].includes(kind)) bounds(rule, value, issue);
  if ((kind === "pattern" || kind === "string") && pattern && !pattern.test(String(value)))
    issue("pattern.mismatch", value, pattern);
  if (kind === "string" && rule.whitespace && /^\s+$/.test(String(value))) issue("whitespace");
}

export function checkConstraints(
  rule: FormRule,
  value: unknown,
  nested: boolean,
  typedDate: boolean,
  name: string,
  messages: Catalog,
) {
  const errors: string[] = [];
  check(rule, value, nested, typedDate, (key, ...args) =>
    errors.push(message(messages, key, [name, ...args])),
  );
  return errors;
}
