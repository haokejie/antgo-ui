import type {
  ComputedValue,
  JSONValue,
  SemanticState,
  TransferConfig,
  TransferRenderFrame,
} from "../../internal/browser/generated/protocol";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { evaluateExpression } from "../../internal/browser/shared/expression";
import {
  prepareSemanticStyle,
  quote,
  type SemanticRule,
} from "../../internal/browser/shared/semantic-styles";
import { logicalValue, storedValue } from "../../internal/browser/shared/sparse";
import {
  checkStatus,
  type DataRecord,
  type Direction,
  filterItems,
  type Key,
  pagination,
  renderedText,
  type SelectionState,
  sectionDirection,
  selection,
  splitData,
} from "./native_gen.mjs";

export const sectionParts = [
  "section",
  "header",
  "title",
  "body",
  "list",
  "item",
  "itemIcon",
  "itemContent",
  "footer",
];
export const parts = [
  "root",
  "actions",
  ...sectionParts,
  ...["source", "target"].flatMap((side) => sectionParts.map((part) => `${side}.${part}`)),
];
export type Side = "source" | "target";
export type Local = {
  selected: Key[];
  source: { query: string; current: number; pageSize: number };
  target: { query: string; current: number; pageSize: number };
  anchors: Pick<SelectionState, "prevSelectedIndex" | "prevDataKeys">;
};
export function keys(raw: unknown): Key[] {
  if (
    !Array.isArray(raw) ||
    raw.some((value) => typeof value !== "string" && typeof value !== "number")
  )
    throw Error("transfer: key array required");
  for (const value of raw)
    if (
      typeof value === "number" &&
      (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER)
    )
      throw Error("transfer: unsafe key");
  return [...raw] as Key[];
}
export function initial(c: TransferConfig): Local {
  const state: Local = {
    selected: keys(logicalValue(c.keysCodec, c.selectedKeys)),
    source: { query: c.search.defaultValue, current: 1, pageSize: 10 },
    target: { query: c.search.defaultValue, current: 1, pageSize: 10 },
    anchors: {
      prevSelectedIndex: { left: null, right: null },
      prevDataKeys: { left: [], right: [] },
    },
  };
  if (c.renderFrame) readFrame(c.renderFrame, state);
  return state;
}
function readFrame(frame: TransferRenderFrame, state: Local) {
  for (const side of ["source", "target"] as const) {
    const current = frame[side];
    if (!Number.isFinite(current.current) || !Number.isFinite(current.pageSize))
      throw Error("transfer: invalid render page");
    state[side] = { ...current };
  }
  state.selected = keys(frame.selectedKeys);
  return keys(frame.targetKeys);
}
export function data(c: TransferConfig): DataRecord[] {
  return c.items.map((meta) => {
    const raw = readComputed(meta.record);
    if (raw === null || typeof raw !== "object" || Array.isArray(raw))
      throw Error("transfer: record must be an object");
    const record = raw as DataRecord;
    keys([record.key]);
    return record;
  });
}
export function layout(c: TransferConfig, state: Local, target: Key[], selected: Key[]) {
  const records = data(c),
    split = splitData(records, target),
    shown = selection(split.left, split.right, selected),
    metadata = new Map(
      c.items.map((item, index) => [readComputed(item.key) as Key, { item, index }]),
    );
  const metadataFor = (key: Key) => {
    const meta = metadata.get(key);
    if (!meta) throw Error("transfer: item metadata missing");
    return meta;
  };
  const side = (name: Side) => {
    const logical = name === "source" ? "left" : "right",
      items = logical === "left" ? split.left : split.right,
      checked = logical === "left" ? shown.sourceSelectedKeys : shown.targetSelectedKeys,
      current = state[name],
      direction = sectionDirection(c.rtl, logical);
    const texts = items.map((item) => {
      const meta = metadata.get(item.key);
      if (!meta) throw Error("transfer: item metadata missing");
      return meta.item.renderedText;
    });
    const filterExpression = c.filter;
    const filter = filterExpression
      ? (query: string, item: DataRecord, direction: string) => {
          const result = evaluateExpression(filterExpression, {
            value: { inputValue: query, item, direction },
          });
          if (typeof result !== "boolean")
            throw Error("transfer: filter expression must return boolean");
          return result;
        }
      : undefined;
    const filtered = filterItems(items, current.query, texts, direction, filter),
      page = pagination(
        c.pagination.enabled ? c.pagination : false,
        current.current,
        current.pageSize,
        filtered.items.length,
      ),
      visible = page.config ? filtered.items.slice(page.start, page.end) : filtered.items,
      status = checkStatus(filtered.items, checked);
    return {
      side: name,
      logical: logical as Direction,
      direction,
      items,
      filtered: filtered.items,
      checked,
      status,
      page,
      query: current.query,
      dataIndexes: items.map((item) => metadataFor(item.key).index),
      indexes: visible.map((item) => metadataFor(item.key).index),
      filteredIndexes: filtered.items.map((item) => metadataFor(item.key).index),
      active: items.some((item) => checked.includes(item.key) && !item.disabled),
    };
  };
  return { records, split, shown, source: side("source"), target: side("target") };
}
export type Layout = ReturnType<typeof layout>;
export function selectionState(c: TransferConfig, state: Local, view: Layout): SelectionState {
  return {
    ...state.anchors,
    sourceSelectedKeys: view.shown.sourceSelectedKeys,
    targetSelectedKeys: view.shown.targetSelectedKeys,
    controlled: c.selectedControlled,
  };
}
export function semantics(c: TransferConfig, disabled = c.disabled): SemanticState {
  const result = c.semantics.find((s) => s.key === String(disabled));
  if (!result) throw Error("transfer: semantic state missing");
  return result;
}
export function stylePlan(owner: string, prefix: string, c: TransferConfig, disabled = c.disabled) {
  const state = semantics(c, disabled),
    additional: SemanticRule[] = [];
  for (const side of ["source", "target"]) {
    const style = state.styles.find((s) => s.part === `${side}.itemIcon`);
    if (style)
      additional.push({
        selector: `${`[id="${quote(owner)}"]`.repeat(8)} [data-antgo-transfer-section="${side}"] [data-antgo-transfer-item] > [class~="${quote(prefix)}-list-checkbox"]`,
        declarations: (style.order ?? Object.keys(style.properties).sort()).map((name) => [
          name,
          style.properties[name] ?? "",
          "",
        ]),
      });
  }
  return prepareSemanticStyle(
    owner,
    [state],
    parts,
    { ownedParts: true, ownerWeight: 8 },
    undefined,
    additional,
  );
}
export function css(
  owner: string,
  prefix: string,
  c: TransferConfig,
  disabled = c.disabled,
): string {
  return stylePlan(owner, prefix, c, disabled).css;
}
export function prepare(input: { id: string; prefix: string; config: TransferConfig }) {
  const c = input.config,
    state = initial(c),
    target = c.renderFrame
      ? keys(c.renderFrame.targetKeys)
      : keys(logicalValue(c.keysCodec, c.targetKeys)),
    view = layout(c, state, target, state.selected);
  return {
    source: view.source,
    target: view.target,
    cleaned: computedValue(view.shown.cleanedSelectedKeys),
    css: css(input.id, input.prefix, c),
  };
}
export function encode(input: unknown): ComputedValue {
  return computedValue(input);
}
export function text(input: { result: unknown; item: DataRecord }) {
  return renderedText(input.result, input.item);
}
export function decodeKeys(input: { codec: TransferConfig["keysCodec"]; raw: JSONValue }) {
  return computedValue(keys(logicalValue(input.codec, input.raw)));
}
export function store(input: { codec: TransferConfig["keysCodec"]; value: unknown }) {
  return storedValue(input.codec, input.value);
}
