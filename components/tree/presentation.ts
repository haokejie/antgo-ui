import type {
  SemanticState,
  SemanticStyle,
  TreeConfig,
} from "../../internal/browser/generated/protocol";
import { readComputed } from "../../internal/browser/shared/computed";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import {
  calculateRange,
  getSpinSize,
  type HeightSource,
} from "../../internal/browser/shared/virtual-list";
import { preparedSpec as parentSpec } from "../treeselect/logic";
import {
  transition as parentTransition,
  readState as readParentState,
} from "../treeselect/native_gen.mjs";
import { createTreeModel, type TreeResult } from "./logic";
import { parentFrame } from "./parent-config";

export type ViewInput = {
  nodeStyles: readonly SemanticStyle[];
  top: number;
  left: number;
  itemHeight: number;
  holderWidth: number;
  holderHeight: number;
  fillerHeight: number;
  heights?: HeightSource;
  barVisible?: boolean;
  moving?: boolean;
  motion?: Record<string, string>;
  drop?: Record<string, string>;
};
export function mergeStyle(part: string, ...layers: (SemanticStyle | undefined)[]): SemanticStyle {
  const properties: Record<string, string> = {},
    order: string[] = [],
    numbers = new Set<string>();
  for (const layer of layers) {
    if (!layer) continue;
    for (const key of layer.order ?? Object.keys(layer.properties).sort()) {
      if (!Object.hasOwn(properties, key)) order.push(key);
      properties[key] = layer.properties[key] ?? "";
      if (layer.numberProperties?.includes(key)) numbers.add(key);
      else numbers.delete(key);
    }
  }
  return { part, properties, order, numberProperties: order.filter((key) => numbers.has(key)) };
}
const css = (part: string, properties: Record<string, string>): SemanticStyle => ({
  part,
  properties,
  order: Object.keys(properties),
});
const px = (value: number) => `${value}px`;
export function treePresentation(
  owner: string,
  c: TreeConfig,
  result: TreeResult,
  disabled: boolean,
  input: ViewInput,
) {
  const state = c.semantics.find((s) => s.key === (disabled ? "disabled" : "normal"));
  if (!state) throw Error("tree: missing semantic state");
  const range = calculateRange({
    itemCount: result.rows.length,
    scrollTop: input.top,
    virtual: c.virtual,
    itemHeight: input.itemHeight,
    ...(c.height === undefined ? {} : { height: c.height }),
    ...(input.heights ? { heights: input.heights } : {}),
    itemKeys: result.rows.map((row) => {
      const key = readComputed(row.key);
      if (typeof key !== "string" && typeof key !== "number")
        throw Error("tree: invalid virtual key");
      return key;
    }),
    fillerHeight: input.fillerHeight,
    ...(c.scrollWidth === undefined ? {} : { scrollWidth: c.scrollWidth }),
    holderWidth: input.holderWidth,
  });
  const style = (part: string) => state.styles.find((s) => s.part === part);
  const styles: SemanticStyle[] = [],
    parts: string[] = [];
  const add = (part: string, ...values: (SemanticStyle | undefined)[]) => {
    parts.push(part);
    styles.push(mergeStyle(part, ...values));
  };
  add("root", style("root"));
  add("list", c.listStyle, css("", { position: "relative" }));
  add(
    "measurer",
    css("", {
      position: "absolute",
      "pointer-events": "none",
      visibility: "hidden",
      height: "0",
      overflow: "hidden",
      border: "0",
      padding: "0",
    }),
  );
  const holder: Record<string, string> = {};
  if (c.height) {
    holder["max-height"] = px(c.height);
    holder["overflow-y"] = "auto";
    holder["overflow-anchor"] = "none";
    if (range.useVirtual) {
      holder["overflow-y"] = "hidden";
      if (c.scrollWidth) holder["overflow-x"] = "hidden";
      if (input.moving) holder["pointer-events"] = "none";
    }
  }
  add("holder", css("", holder));
  const filler: Record<string, string> = {},
    inner: Record<string, string> = { display: "flex", "flex-direction": "column" };
  if (range.offset !== undefined) {
    filler.height = px(range.scrollHeight ?? 0);
    filler.position = "relative";
    filler.overflow = "hidden";
    inner.transform = `translateY(${range.offset}px)`;
    inner[c.rtl ? "margin-right" : "margin-left"] = px(-input.left || 0);
    inner.position = "absolute";
    inner.left = "0";
    inner.right = "0";
    inner.top = "0";
  }
  add("filler", css("", filler));
  add("inner", css("", inner));
  // The semantic layer is shared by all nodes in this render.
  const item = style("item");
  const shared = ["itemSwitcher", "itemIcon", "itemTitle"].map(
    (part) => [part, style(part)] as const,
  );
  for (let i = 0; i < c.nodes.length; i++) {
    const style = input.nodeStyles[i];
    if (!style) throw Error("tree: missing source node style");
    if (Object.keys(style.properties).length || (item && Object.keys(item.properties).length))
      add(`node-${i}-item`, style, item);
    for (const [part, layer] of shared)
      if (layer && Object.keys(layer.properties).length) add(`node-${i}-${part}`, layer);
  }
  add("motion", css("", input.motion ?? {}));
  add("drop-indicator", css("", input.drop ?? {}));
  for (const horizontal of [false, true]) {
    const name = horizontal ? "h" : "v",
      containerSize = horizontal ? input.holderWidth : input.holderHeight,
      scrollRange = horizontal ? (c.scrollWidth ?? 0) : (range.scrollHeight ?? 0),
      offset = horizontal ? input.left : input.top;
    const spin = getSpinSize(containerSize, scrollRange),
      scrollable = scrollRange - containerSize || 0,
      offsetRange = containerSize - spin || 0;
    const top = offset === 0 || scrollable === 0 ? 0 : (offset / scrollable) * offsetRange;
    const bar: Record<string, string> = { position: "absolute" };
    if (input.barVisible === false) bar.visibility = "hidden";
    const thumb: Record<string, string> = {
      position: "absolute",
      "border-radius": "99px",
      background: "var(--rc-virtual-list-scrollbar-bg, rgba(0, 0, 0, 0.5))",
      cursor: "pointer",
      "user-select": "none",
    };
    if (horizontal) {
      Object.assign(bar, { height: "8px", left: "0", right: "0", bottom: "0" });
      Object.assign(thumb, {
        height: "100%",
        width: px(spin),
        [c.rtl ? "right" : "left"]: px(top),
      });
    } else {
      Object.assign(bar, { width: "8px", top: "0", bottom: "0", [c.rtl ? "left" : "right"]: "0" });
      Object.assign(thumb, { width: "100%", height: px(spin), top: px(top) });
    }
    add(`scrollbar-${name}`, css("", bar));
    add(`scrollbar-${name}-thumb`, css("", thumb));
  }
  const expanded: SemanticState[] = [{ key: state.key, classNames: {}, styles }];
  const prepared = prepareSemanticStyle(owner, expanded, parts, {
    ownedParts: true,
    ownerWeight: 8,
  });
  return {
    range: {
      start: range.start,
      end: range.end,
      ...(range.offset === undefined ? {} : { offset: range.offset }),
      ...(range.scrollHeight === undefined ? {} : { scrollHeight: range.scrollHeight }),
      useVirtual: range.useVirtual,
      inVirtual: !!range.inVirtual,
      verticalScrollbar: range.verticalScrollbar,
      horizontalScrollbar: range.horizontalScrollbar,
    },
    parts,
    styles: expanded,
    css: prepared.css,
    prepared,
  };
}
export function prepareConfigSSR(input: {
  id: string;
  config: TreeConfig;
  itemHeight: number;
  disabled?: boolean;
}) {
  const disabled = input.disabled ?? input.config.disabled;
  const frame = input.config.parent ? parentFrame(input.config.parent) : undefined;
  const model = createTreeModel(
    {
      ...input.config,
      disabled,
      hasLoadData: !!input.config.loadData,
    },
    frame ? { parent: () => frame } : {},
  );
  const result = model.result();
  const plan = treePresentation(input.id, input.config, result, disabled, {
    nodeStyles: model.nodeStyles,
    top: 0,
    left: 0,
    itemHeight: input.itemHeight,
    holderWidth: 0,
    holderHeight: 0,
    fillerHeight: 0,
  });
  const parent = input.config.parent;
  // parentFrame validates the TreeSelect source above. Without maxCount,
  // rc-tree-select passes leftMaxCount=null and nodeDisabled always returns
  // false. Keep the Tree's own disabled flags without re-running the parent
  // state machine for every visible row.
  if (parent && frame && parent.kind !== "table-filter" && parent.source?.maxCount !== undefined) {
    const config = parent;
    if (!config.source || config.state === undefined)
      throw Error("tree: missing original TreeSelect parent source");
    const source = {
      ...parentSpec(config.source, { semanticKey: config.semanticState }),
      optionListMounted: true,
    };
    let state = readParentState(config.state, source);
    const byIndex = new Map(result.all.map((row) => [row.index, row]));
    for (const row of result.rows.slice(plan.range.start, plan.range.end + 1)) {
      if (row.disabled) continue;
      const node = model.nodeProps(row.index).data;
      const checked = parentTransition(state, { type: "nodeDisabled", node }, source);
      state = checked.state;
      if (checked.nodeDisabled === undefined) throw Error("tree: missing parent disabled result");
      row.disabled ||= checked.nodeDisabled;
      const prepared = byIndex.get(row.index);
      if (!prepared) throw Error("tree: missing parent source row");
      prepared.disabled = row.disabled;
    }
  }
  return { ...result, range: plan.range, styles: plan.styles, parts: plan.parts, css: plan.css };
}
