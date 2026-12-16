// Renderer identities are private capabilities, separate from application data.
// Enumerable symbols survive rc-select's record spreads without appearing in
// callbacks or JSON. Labels use object identity, never a public property test.
import type { JSONValue, SelectOptionMetadata } from "../../internal/browser/generated/protocol";
import { isRecord } from "../../internal/browser/shared/schema";
import type { Option, OptionValue, ResolvedFieldNames } from "./data";

const metadata = Symbol("select-option-metadata");
const sourcePath = Symbol("select-option-source-path");
const labels = new WeakMap<object, string>();
type PrivateMetadata = { labels?: Record<string, string>; styleKey?: string };
type PrivateOption = Option & { [metadata]?: PrivateMetadata; [sourcePath]?: readonly number[] };

export function optionSourcePath(option: Option): readonly number[] | undefined {
  return (option as PrivateOption)[sourcePath];
}

export function getOptionMeta(option: Option | undefined): PrivateMetadata | undefined {
  return (option as PrivateOption | undefined)?.[metadata];
}

export function contentID(label: unknown): string | undefined {
  return label !== null && typeof label === "object" ? labels.get(label) : undefined;
}

export function registerContent(label: unknown, id: string): void {
  if (!isRecord(label) || Object.keys(label).length !== 1 || label.content !== id || !id)
    throw Error("selectbox: invalid prepared label identity");
  labels.set(label, id);
}

export function renderText(label: unknown): string {
  if (label == null || typeof label === "boolean") return "";
  if (typeof label === "string" || typeof label === "number") return String(label);
  if (Array.isArray(label)) return label.map(renderText).join("");
  if (contentID(label)) return "";
  throw Error("selectbox: label must be a scalar, array or declared Go content");
}

// A labelInValue model is JSON, so its declared Go label loses object identity
// across HTTP. Reassociate only against the selected option's actual registered
// source. A marker in an ordinary raw option never grants this capability.
export function resolveValueContent(
  value: unknown,
  valueOptions: ReadonlyMap<OptionValue, Option>,
): unknown {
  if (Array.isArray(value)) return value.map((item) => resolveValueContent(item, valueOptions));
  if (!isRecord(value) || !isRecord(value.label)) return value;
  const option = valueOptions.get(value.value as OptionValue);
  const sources = getOptionMeta(option)?.labels;
  if (!option || !sources) return value;
  for (const [field, id] of Object.entries(sources))
    if (Object.keys(value.label).length === 1 && value.label.content === id)
      return { ...value, label: option[field] };
  return value;
}

export function declaredLabelSources(
  options: Option[],
  fields: ResolvedFieldNames,
): Map<string, OptionValue> {
  const sources = new Map<string, OptionValue>();
  const visit = (list: Option[], children: boolean) => {
    for (const option of list) {
      for (const id of Object.values(getOptionMeta(option)?.labels ?? {}))
        sources.set(id, option[fields.value] as OptionValue);
      if (children && Array.isArray(option[fields.options]))
        visit(option[fields.options] as Option[], false);
    }
  };
  visit(options, true);
  return sources;
}

export function validateCachedLabelSource(
  label: unknown,
  value: OptionValue,
  sources: ReadonlyMap<string, OptionValue>,
): void {
  const id = contentID(label);
  // A replacement Region may reuse a positional source ID for a different
  // option. Never redirect an old cached Go label to that new component.
  if (id !== undefined && sources.has(id) && sources.get(id) !== value)
    throw Error("selectbox: cached Go label source changed; a renderer is required");
}

export function hydrateOptions(
  raw: unknown,
  entries: readonly SelectOptionMetadata[],
  fields: ResolvedFieldNames,
  cachedLeaf = false,
): Option[] {
  if (!Array.isArray(raw)) throw Error("selectbox: options must be an array");
  const visit = (list: unknown[], children: boolean, path: number[]) => {
    for (const [index, item] of list.entries()) {
      if (!isRecord(item)) throw Error("selectbox: option must be a JSON record");
      if (!cachedLeaf) (item as PrivateOption)[sourcePath] = [...path, index];
      if (children && Array.isArray(item[fields.options]))
        visit(item[fields.options] as unknown[], false, [...path, index]);
    }
  };
  visit(raw, !cachedLeaf, []);
  const paths = new Set<string>();
  for (const entry of entries) {
    if (
      !entry.path.length ||
      entry.path.length > (cachedLeaf ? 1 : 2) ||
      entry.path.some((index) => !Number.isSafeInteger(index) || index < 0)
    )
      throw Error("selectbox: invalid option metadata path");
    const key = JSON.stringify(entry.path);
    if (paths.has(key)) throw Error("selectbox: duplicate option metadata path");
    paths.add(key);
    let list: unknown = raw;
    let item: Option | undefined;
    for (const index of entry.path) {
      if (!Array.isArray(list) || !isRecord(list[index]))
        throw Error("selectbox: option metadata target missing");
      item = list[index] as Option;
      list = item[fields.options];
    }
    if (!item) throw Error("selectbox: option metadata target missing");
    const privateData: PrivateMetadata = {};
    if (entry.labels !== undefined) {
      if (!isRecord(entry.labels)) throw Error("selectbox: invalid label metadata");
      const mapped: Record<string, string> = Object.create(null);
      for (const [field, id] of Object.entries(entry.labels)) {
        if (typeof id !== "string") throw Error("selectbox: invalid label metadata");
        registerContent(item[field], id);
        mapped[field] = id;
      }
      privateData.labels = mapped;
    }
    if (entry.styleKey !== undefined) {
      if (!entry.styleKey || !isRecord(item.style))
        throw Error("selectbox: invalid option style identity");
      privateData.styleKey = entry.styleKey;
    }
    (item as PrivateOption)[metadata] = privateData;
  }
  return raw as Option[];
}

// Snapshots carry capabilities explicitly; JSON alone would discard symbols and
// object identity. Restoration never treats user content/styleKey as metadata.
export function packOption(
  option: Option,
  fields: ResolvedFieldNames,
  cachedLeaf = false,
): JSONValue {
  const entries: SelectOptionMetadata[] = [];
  // useCache stores selectable leaves. Their mapped options field is opaque
  // application data, even when it contains non-option JSON array entries.
  const privateData = getOptionMeta(option);
  if (privateData) entries.push({ path: [0], ...privateData });
  if (!cachedLeaf && Array.isArray(option[fields.options]))
    (option[fields.options] as Option[]).forEach((child, index) => {
      const data = getOptionMeta(child);
      if (data) entries.push({ path: [0, index], ...data });
    });
  return JSON.parse(JSON.stringify({ data: option, metadata: entries, cachedLeaf })) as JSONValue;
}

export function unpackOption(value: unknown, fields: ResolvedFieldNames): Option {
  if (
    !isRecord(value) ||
    !isRecord(value.data) ||
    !Array.isArray(value.metadata) ||
    typeof value.cachedLeaf !== "boolean"
  )
    throw Error("selectbox: invalid cached option metadata");
  return hydrateOptions(
    [value.data],
    value.metadata as SelectOptionMetadata[],
    fields,
    value.cachedLeaf,
  )[0] as Option;
}

export function packLabel(label: unknown): JSONValue {
  const id = contentID(label);
  return JSON.parse(
    JSON.stringify({
      ...(label === undefined ? {} : { value: label }),
      ...(id ? { content: id } : {}),
    }),
  ) as JSONValue;
}

export function unpackLabel(value: unknown): unknown {
  if (!isRecord(value)) throw Error("selectbox: invalid cached label");
  if (value.content !== undefined) {
    if (typeof value.content !== "string") throw Error("selectbox: invalid cached label identity");
    registerContent(value.value, value.content);
  }
  return value.value;
}
