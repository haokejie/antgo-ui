import type { ComputedValue, SemanticStyle } from "../../internal/browser/generated/protocol";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { isRecord } from "../../internal/browser/shared/schema";
import { validateCSSProperty } from "../../internal/browser/shared/semantic-styles";

// React DOM 19.2.5 unitlessNumbers; the maintainer test checks both locked server and client sources.
const unitless = new Set(
  "animationIterationCount aspectRatio borderImageOutset borderImageSlice borderImageWidth boxFlex boxFlexGroup boxOrdinalGroup columnCount columns flex flexGrow flexPositive flexShrink flexNegative flexOrder gridArea gridRow gridRowEnd gridRowSpan gridRowStart gridColumn gridColumnEnd gridColumnSpan gridColumnStart fontWeight lineClamp lineHeight opacity order orphans scale tabSize widows zIndex zoom fillOpacity floodOpacity stopOpacity strokeDasharray strokeDashoffset strokeMiterlimit strokeOpacity strokeWidth MozAnimationIterationCount MozBoxFlex MozBoxFlexGroup MozLineClamp msAnimationIterationCount msFlex msZoom msFlexGrow msFlexNegative msFlexOrder msFlexPositive msFlexShrink msGridColumn msGridColumnSpan msGridRow msGridRowSpan WebkitAnimationIterationCount WebkitBoxFlex WebKitBoxFlexGroup WebkitBoxOrdinalGroup WebkitColumnCount WebkitColumns WebkitFlex WebkitFlexGrow WebkitFlexPositive WebkitFlexShrink WebkitLineClamp".split(
    " ",
  ),
);

function cssName(name: string): string {
  if (name.startsWith("--")) return name;
  return name.replace(/[A-Z]/g, "-$&").toLowerCase().replace(/^ms-/, "-ms-");
}

function reactName(name: string): string {
  validateCSSProperty(name);
  if (name.startsWith("--")) return name;
  const result = name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
  return name.startsWith("-ms-") ? `m${result.slice(1)}` : result;
}

function declaration(name: string, value: unknown): string | undefined {
  if (value === null || value === undefined || typeof value === "boolean" || value === "")
    return undefined;
  if (name.startsWith("--")) return String(value);
  if (typeof value === "number" && value !== 0 && !unitless.has(name)) return `${value}px`;
  return String(value).trim();
}

// Keep callback data in React's original style vocabulary. Only the CSS presentation uses kebab names.
export function resolveNodeStyle(node: { data: ComputedValue; style: SemanticStyle }): {
  data: ComputedValue;
  record: Record<string, unknown>;
  style: SemanticStyle;
} {
  const record = readComputed(node.data);
  if (!isRecord(record) || node.data.kind !== "object" || !node.data.object)
    throw Error("tree: node data must be an object");
  const raw = record.style;
  if (raw !== null && raw !== undefined && !isRecord(raw))
    throw Error("tree: node style must be an object");
  const own = node.style.order ?? Object.keys(node.style.properties).sort();
  if (
    own.length !== Object.keys(node.style.properties).length ||
    new Set(own).size !== own.length ||
    own.some((name) => !Object.hasOwn(node.style.properties, name))
  )
    throw Error("tree: invalid node style order");
  let merged: Record<string, unknown> = { ...raw };
  for (const name of own) {
    const value = node.style.properties[name];
    if (typeof value !== "string") throw Error("tree: node style values must be CSS strings");
    merged = { ...merged, [reactName(name)]: value };
  }
  const declarations = new Map<string, { value: string; number: boolean }>();
  for (const [name, value] of Object.entries(merged)) {
    const property = cssName(name);
    validateCSSProperty(property);
    const text = declaration(name, value);
    declarations.delete(property);
    if (text !== undefined && text !== "")
      declarations.set(property, { value: text, number: typeof value === "number" });
  }
  const data: ComputedValue = own.length
    ? {
        ...node.data,
        object: {
          fields: { ...node.data.object.fields, style: computedValue(merged) },
        },
      }
    : node.data;
  return {
    data,
    record: own.length ? { ...record, style: merged } : record,
    style: {
      part: node.style.part,
      properties: Object.fromEntries([...declarations].map(([name, item]) => [name, item.value])),
      order: [...declarations.keys()],
      numberProperties: [...declarations].filter(([, item]) => item.number).map(([name]) => name),
    },
  };
}
