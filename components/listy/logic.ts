import type { ListyConfig, SemanticState } from "../../internal/browser/generated/protocol";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  quote,
  semanticCSS,
  validateCSSProperty,
} from "../../internal/browser/shared/semantic-styles";
import { cssValue } from "../../internal/browser/theme/css";
import {
  calculateRange,
  flattenRows,
  groupSegments,
  itemKey,
  type Key,
  type OptionsInput,
  rawLayout,
  resolveOptions,
  scrollbar,
  toTaggedKey,
} from "./native_gen.mjs";

export { resolveOptions } from "./native_gen.mjs";

export function key(raw: unknown): Key {
  if (
    typeof raw === "string" ||
    (typeof raw === "number" && Number.isFinite(raw) && Math.abs(raw) <= Number.MAX_SAFE_INTEGER)
  )
    return raw;
  throw Error("listy: keys require strings or safe finite numbers");
}
export function scrollArgument(raw: unknown) {
  if (raw === null || raw === undefined) return raw;
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) throw Error("listy: scroll position must be finite");
    return raw;
  }
  if (
    !isRecord(raw) ||
    Object.keys(raw).some(
      (name) => !["key", "groupKey", "top", "left", "offset", "align"].includes(name),
    )
  )
    throw Error("listy: invalid scroll argument");
  const item = Object.hasOwn(raw, "key"),
    group = Object.hasOwn(raw, "groupKey"),
    position = Object.hasOwn(raw, "top") || Object.hasOwn(raw, "left");
  if ((item && group) || ((item || group) && position))
    throw Error("listy: scroll target and position branches cannot be mixed");
  if (!item && !group && (Object.hasOwn(raw, "offset") || Object.hasOwn(raw, "align")))
    throw Error("listy: alignment needs a key or groupKey");
  if (item) key(raw.key);
  if (group) key(raw.groupKey);
  for (const name of ["top", "left", "offset"])
    if (Object.hasOwn(raw, name) && (typeof raw[name] !== "number" || !Number.isFinite(raw[name])))
      throw Error("listy: invalid scroll coordinate");
  if (Object.hasOwn(raw, "align") && !["top", "bottom", "auto"].includes(raw.align as string))
    throw Error("listy: invalid scroll alignment");
  return raw;
}
export function normalize(input: {
  items: unknown[];
  keys?: unknown[];
  rowKey?: string;
  groupKeys?: unknown[];
}) {
  const seen = new Set<string>();
  const items = input.items.map((record, index) => {
    let raw: unknown;
    if (input.keys) raw = input.keys[index];
    else {
      if (!isRecord(record) || input.rowKey === undefined)
        throw Error("listy: RowKey field needs object records");
      raw = itemKey(record, input.rowKey, index);
    }
    const value = key(raw),
      taggedKey = toTaggedKey(value, "item");
    if (seen.has(taggedKey)) throw Error("listy: duplicate native item key");
    seen.add(taggedKey);
    return {
      key: value,
      taggedKey,
      index,
      ...(input.groupKeys ? { groupKey: key(input.groupKeys[index]) } : {}),
    };
  });
  const groups = groupSegments(items, input.groupKeys ? (item) => item.groupKey as Key : undefined);
  const groupSeen = new Set<string>();
  return {
    items,
    groups: groups.map((group) => {
      const taggedKey = toTaggedKey(group.key, "group");
      if (groupSeen.has(taggedKey))
        throw Error("listy: numeric and string group keys collide in the native list");
      groupSeen.add(taggedKey);
      return { key: group.key, taggedKey, indices: group.items.map((item) => item.index) };
    }),
  };
}
export function tokenInput(raw: unknown, component: unknown = {}): OptionsInput["token"] {
  if (
    !isRecord(raw) ||
    !isRecord(component) ||
    typeof raw.fontHeight !== "number" ||
    typeof raw.paddingSM !== "number"
  )
    throw Error("listy: missing numeric theme metrics");
  const result: OptionsInput["token"] = { fontHeight: raw.fontHeight, paddingSM: raw.paddingSM };
  const local: NonNullable<OptionsInput["token"]["Listy"]> = {};
  for (const name of ["fontHeight", "paddingSM", "itemPaddingBlock"] as const) {
    const value = component[name];
    if (value === undefined) continue;
    if (typeof value !== "number" || !Number.isFinite(value))
      throw Error("listy: invalid component metric");
    local[name] = value;
  }
  result.Listy = local;
  return result;
}
export function semantic(c: ListyConfig): SemanticState {
  const state = c.semantics.find((state) => state.key === "static");
  if (!state) throw Error("listy: missing semantic state");
  return state;
}
export function stylePlan(owner: string, c: ListyConfig) {
  return semanticCSS(owner, c.semantics, ["root", "item", "groupHeader"], {
    ownedParts: true,
    ownerWeight: 8,
  });
}
export function listRows(c: ListyConfig) {
  const groups = groupSegments(c.items, c.grouped ? (item) => key(item.groupKey) : undefined);
  const flattened = flattenRows(c.items, groups, (item) => key(item.key), c.grouped);
  return { ...flattened, groups, keys: flattened.rows.map((row) => row.taggedKey) };
}
export function plan(
  c: ListyConfig,
  scrollTop = 0,
  heights: ReadonlyMap<unknown, number> = new Map(),
  token = c.token,
  holderWidth = 0,
  flattened = listRows(c),
) {
  const options = resolveOptions({
    token: token as OptionsInput["token"],
    ...(c.virtual === undefined ? {} : { virtual: c.virtual }),
    ...(c.contextVirtual === undefined ? {} : { contextVirtual: c.contextVirtual }),
  });
  const range = calculateRange({
    itemCount: flattened.rows.length,
    itemHeight: options.itemHeight,
    scrollTop,
    virtual: options.virtual,
    ...(c.height === undefined ? {} : { height: c.height }),
    ...(c.scrollWidth === undefined ? {} : { scrollWidth: c.scrollWidth, holderWidth }),
    heights,
    itemKeys: flattened.keys,
  });
  return { ...flattened, options, range };
}
export type Plan = ReturnType<typeof plan>;
export function declarations(style: Record<string, unknown>): string {
  let out = "";
  for (const [raw, value] of Object.entries(style)) {
    if (value === undefined || value === null || typeof value === "boolean") continue;
    const name = raw.startsWith("--")
      ? raw
      : raw.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
    validateCSSProperty(name);
    const text =
      typeof value === "number" &&
      value !== 0 &&
      !["z-index", "opacity", "flex", "flex-grow", "flex-shrink"].includes(name)
        ? `${value}px`
        : String(value);
    out += `${name}:${cssValue(text)};`;
  }
  return out;
}
function rootStyles(c: ListyConfig) {
  return Object.assign(
    {},
    ...semantic(c)
      .styles.filter((style) => style.part === "root")
      .map((style) => style.properties),
  );
}
export function geometryStyle(
  id: string,
  c: ListyConfig,
  p: Plan,
  stickyStyle?: Record<string, unknown>,
  barStyle?: Record<string, unknown>,
  thumbStyle?: Record<string, unknown>,
  moving = false,
  left = 0,
  horizontalBar?: ReturnType<typeof scrollbar>,
) {
  const owner = `[data-antgo-listy-owner="${quote(id)}"]`,
    root = `[id="${quote(id)}"]`,
    rules: string[] = [];
  const rule = (part: string, style: Record<string, unknown>) =>
    rules.push(
      `[data-antgo-listy-${part}]${owner.repeat(part === "sticky" ? 12 : 9)}{${declarations(style)}}`,
    );
  if (!p.options.virtual) {
    const layout = rawLayout({
      prefixCls: c.prefix,
      ...(c.height === undefined ? {} : { height: c.height }),
      direction: c.rtl ? "rtl" : "ltr",
      styles: { root: rootStyles(c) },
    });
    rules.push(`${root.repeat(9)}{${declarations(layout.style)}}`);
  } else {
    rules.push(`${root.repeat(9)}{position:relative;}`);
    const holder: Record<string, unknown> = {};
    if (c.height)
      Object.assign(holder, {
        maxHeight: c.height,
        overflowY: p.range.useVirtual ? "hidden" : "auto",
        overflowAnchor: "none",
        ...(p.range.useVirtual && c.scrollWidth ? { overflowX: "hidden" } : {}),
        ...(moving ? { pointerEvents: "none" } : {}),
      });
    rule("holder", holder);
    const filler: Record<string, unknown> = {},
      inner: Record<string, unknown> = { display: "flex", flexDirection: "column" };
    if (p.range.offset !== undefined) {
      Object.assign(filler, {
        height: p.range.scrollHeight,
        position: "relative",
        overflow: "hidden",
      });
      Object.assign(inner, {
        transform: `translateY(${p.range.offset}px)`,
        [c.rtl ? "marginRight" : "marginLeft"]: -left || 0,
        position: "absolute",
        left: 0,
        right: 0,
        top: 0,
      });
    }
    if (c.scrollWidth) rule("row", { width: c.scrollWidth });
    if (horizontalBar) {
      rule("bar-x", horizontalBar.style);
      rule("thumb-x", horizontalBar.thumbStyle);
    }
    rule("filler", filler);
    rule("inner", inner);
    if (stickyStyle) rule("sticky", stickyStyle);
    if (barStyle) rule("bar", barStyle);
    if (thumbStyle) rule("thumb", thumbStyle);
  }
  return rules.join("");
}
export function prepare(input: { id: string; config: ListyConfig }) {
  const c = input.config,
    p = plan(c),
    state = semantic(c);
  const rows = p.rows.slice(p.range.start, p.range.end + 1).map((row) => ({
    key: row.taggedKey,
    type: row.type,
    source:
      row.type === "item"
        ? row.item.source
        : c.groups.find((group) => group.key === row.groupKey)?.source,
    index: row.type === "item" ? row.index : -1,
    groupKey: row.type === "group" ? row.groupKey : null,
  }));
  const bar = p.range.verticalScrollbar
    ? scrollbar({
        prefixCls: c.prefix,
        rtl: c.rtl,
        scrollOffset: 0,
        scrollRange: p.range.scrollHeight as number,
        containerSize: 0,
        visible: "optional",
      })
    : undefined;
  const horizontalBar =
    p.range.horizontalScrollbar && c.scrollWidth
      ? scrollbar({
          prefixCls: c.prefix,
          rtl: c.rtl,
          horizontal: true,
          scrollOffset: 0,
          scrollRange: c.scrollWidth,
          containerSize: 0,
          visible: "optional",
        })
      : undefined;
  return {
    rows,
    groups: p.groups.map((group) => ({
      key: group.key,
      taggedKey: toTaggedKey(group.key, "group"),
      source: c.groups.find((source) => source.key === group.key)?.source,
      rows: group.items.map(({ item }) => ({
        key: toTaggedKey(key(item.key), "item"),
        type: "item",
        source: item.source,
        index: c.items.indexOf(item),
      })),
    })),
    virtual: p.options.virtual,
    styleCSS: stylePlan(input.id, c),
    geometryCSS: geometryStyle(
      input.id,
      c,
      p,
      undefined,
      bar?.style,
      bar?.thumbStyle,
      false,
      0,
      horizontalBar,
    ),
    horizontalBar: !!horizontalBar,
    horizontalBarClass: horizontalBar?.className ?? "",
    horizontalThumbClass: horizontalBar?.thumbClassName ?? "",
    bar: !!bar,
    barClass: bar?.className ?? "",
    thumbClass: bar?.thumbClassName ?? "",
    classes: [
      c.prefix,
      c.rtl ? `${c.prefix}-rtl` : "",
      c.callerClass,
      state.classNames.root,
      c.rootClass,
      c.rowHoverable !== false ? `${c.prefix}-hoverable` : "",
      c.hashClass,
      `${c.prefix}-css-var`,
    ]
      .filter(Boolean)
      .join(" "),
  };
}
