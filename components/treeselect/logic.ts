import type { TreeKeySource, TreeSelectConfig } from "../../internal/browser/generated/protocol";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { evaluateExpression } from "../../internal/browser/shared/expression";
import { isRecord } from "../../internal/browser/shared/schema";
import { semanticCSS } from "../../internal/browser/shared/semantic-styles";
import { logicalValue } from "../../internal/browser/shared/sparse";
import {
  ARIA_LIVE_STYLE,
  fillFieldNames,
  initial,
  type Node,
  presentation,
  readState,
  type Spec,
  transition,
} from "./native_gen.mjs";

export * from "./native_gen.mjs";

export type Inputs = {
  value?: unknown;
  searchValue?: string;
  open?: boolean;
  expanded?: unknown;
  loaded?: unknown;
  optionListMounted?: boolean;
  semanticKey?: string;
  disabled?: boolean;
  listItemHeight?: number;
};
function keys(
  s: Spec,
  source: TreeKeySource,
  name: "treeExpandedKeys" | "treeLoadedKeys",
  input: Inputs,
) {
  const key = name === "treeExpandedKeys" ? "expanded" : "loaded";
  if (Object.hasOwn(input, key)) Object.assign(s, { [name]: input[key] });
  else if (Object.hasOwn(source, "value"))
    Object.assign(s, { [name]: logicalValue(source.codec, source.value) });
  if (name === "treeExpandedKeys" && Object.hasOwn(source, "defaultValue"))
    Object.assign(s, { treeDefaultExpandedKeys: logicalValue(source.codec, source.defaultValue) });
}
export function spec(c: TreeSelectConfig, input: Inputs = {}): Spec {
  const s: Spec = {
    id: c.baseRoot,
    treeData: c.treeData as Node[],
    open: input.open ?? c.open ?? c.defaultOpen ?? false,
    prefixCls: c.selectPrefix,
    multiple: c.multiple,
    treeCheckStrictly: c.treeCheckStrictly,
    labelInValue: c.labelInValue,
    fieldNames: c.fieldNames,
    treeDefaultExpandAll: c.treeDefaultExpandAll,
    listHeight: c.listHeight,
    listItemHeight: input.listItemHeight ?? c.listItemHeight,
    treeLine: Boolean(c.treeLine),
    treeMotion: null,
    callbacks: {
      change: !!c.binding || !!c.onChange,
      select: !!c.onSelect,
      deselect: !!c.onDeselect,
      search: !!c.searchBinding || !!c.onSearch,
      open: !!c.openBinding || !!c.onOpenChange,
      treeExpand: !!c.expanded.binding || !!c.onTreeExpand,
      treeLoad: !!c.loaded.binding || !!c.onTreeLoad,
      popupScroll: !!c.onPopupScroll,
      loadData: !!c.loadData,
    },
  };
  if (input.optionListMounted !== undefined) s.optionListMounted = input.optionListMounted;
  if (Object.hasOwn(input, "value")) Object.assign(s, { value: input.value });
  else if (Object.hasOwn(c, "value"))
    Object.assign(s, { value: logicalValue(c.valueCodec, c.value) });
  if (Object.hasOwn(c, "defaultValue"))
    Object.assign(s, { defaultValue: logicalValue(c.valueCodec, c.defaultValue) });
  if (input.searchValue !== undefined) s.searchValue = input.searchValue;
  else if (c.searchValue !== undefined) s.searchValue = c.searchValue;
  if (c.search.enabled !== undefined) s.showSearch = c.search.enabled;
  if (c.search.autoClearSearchValue !== undefined)
    s.autoClearSearchValue = c.search.autoClearSearchValue;
  if (c.search.treeNodeFilterProp !== undefined) s.treeNodeFilterProp = c.search.treeNodeFilterProp;
  const filter = c.search.filter;
  if (filter)
    s.filterTreeNode = (inputValue, treeNode) => {
      const result = evaluateExpression(filter, { value: { inputValue, treeNode } });
      if (typeof result !== "boolean")
        throw Error("treeselect: FilterTreeNode must return boolean");
      return result;
    };
  else if (c.search.filterEnabled !== undefined) s.filterTreeNode = c.search.filterEnabled;
  for (const name of [
    "treeCheckable",
    "treeDataSimpleMode",
    "treeExpandAction",
    "treeIcon",
    "showTreeIcon",
    "popupMatchSelectWidth",
    "popupStyle",
    "notFoundContent",
  ] as const)
    if (Object.hasOwn(c, name)) Object.assign(s, { [name]: c[name] });
  if (c.virtual !== undefined) s.virtual = c.virtual;
  if (c.listItemScrollOffset !== undefined) s.listItemScrollOffset = c.listItemScrollOffset;
  if (c.showCheckedStrategy !== undefined) s.showCheckedStrategy = c.showCheckedStrategy;
  if (c.treeNodeLabelProp !== undefined) s.treeNodeLabelProp = c.treeNodeLabelProp;
  if (c.maxCount !== undefined) s.maxCount = c.maxCount;
  keys(s, c.expanded, "treeExpandedKeys", input);
  keys(s, c.loaded, "treeLoadedKeys", input);
  if (c.titleLabels !== undefined) {
    const labels = new Map(
        c.titleLabels.map((entry) => [readComputed(entry.value), readComputed(entry.label)]),
      ),
      fields = fillFieldNames(c.fieldNames);
    s.treeTitleRender = (node) => {
      const value = node?.[fields.value];
      if (!labels.has(value))
        throw Error("treeselect: title renderer value requires prepared Renderer source");
      return labels.get(value);
    };
  }
  const semantic =
    input.semanticKey === undefined
      ? c.semantics[0]
      : c.semantics.find((value) => value.key === input.semanticKey);
  if (!semantic) throw Error("treeselect: missing semantic state");
  const classes: Record<string, string> = {},
    styles: Record<string, Record<string, string>> = {};
  for (const part of ["item", "itemTitle", "itemSwitcher"]) {
    classes[part] = semantic.classNames[`popup.${part}`] ?? "";
    const style = semantic.styles.find((value) => value.part === `popup.${part}`);
    if (style) styles[part] = style.properties;
  }
  s.classNames = { popup: classes };
  s.styles = { popup: styles };
  return s;
}
export function preparedSpec(c: TreeSelectConfig, input: Inputs = {}): Spec {
  if (c.renderContext === undefined) return spec(c, input);
  if (!isRecord(c.renderContext)) throw Error("treeselect: invalid renderer context");
  const resolved: Inputs = { ...input };
  for (const name of ["value", "expanded", "loaded"] as const)
    if (Object.hasOwn(c.renderContext, name))
      Object.assign(resolved, { [name]: c.renderContext[name] });
  if (typeof c.renderContext.searchValue === "string")
    resolved.searchValue = c.renderContext.searchValue;
  if (typeof c.renderContext.open === "boolean") resolved.open = c.renderContext.open;
  if (typeof c.renderContext.optionListMounted === "boolean")
    resolved.optionListMounted = c.renderContext.optionListMounted;
  return spec(c, resolved);
}
export function prepare(input: { config: TreeSelectConfig; semanticKey?: string; id?: string }) {
  const s = preparedSpec(
      input.config,
      input.semanticKey === undefined ? {} : { semanticKey: input.semanticKey },
    ),
    state =
      input.config.renderState === undefined ? initial(s) : readState(input.config.renderState, s),
    p = presentation(state, s),
    fields = fillFieldNames(input.config.fieldNames);
  const nodes: {
    path: number[];
    node: ReturnType<typeof computedValue>;
    key: ReturnType<typeof computedValue>;
    value: ReturnType<typeof computedValue>;
  }[] = [];
  const forest = (list: Node[], path: number[]): unknown[] =>
    list.map((node, index) => {
      const own = [...path, index],
        children = node[fields.children];
      return {
        path: own,
        node: computedValue(node),
        key: computedValue(node[fields.key]),
        value: computedValue(node[fields.value]),
        children: Array.isArray(children) ? forest(children, own) : [],
      };
    });
  const walk = (list: Node[], path: number[]) => {
    list.forEach((node, index) => {
      const own = [...path, index];
      nodes.push({
        path: own,
        node: computedValue(node),
        key: computedValue(node[fields.key]),
        value: computedValue(node[fields.value]),
      });
      const children = node[fields.children];
      if (Array.isArray(children)) walk(children, own);
    });
  };
  walk(p.mergedTreeData, []);
  const popup = transition(state, { type: "sync" }, { ...s, optionListMounted: true });
  const treeSource =
    popup.presentation.tree === null && p.mergedTreeData.length
      ? transition(state, { type: "sync" }, { ...s, optionListMounted: true, searchValue: "" })
      : popup;
  const displays = p.baseSelect.displayValues.map((item) => {
    const value = item.value,
      entity = nodes.find(
        (node) => Object.is(readComputed(node.value), value) || readComputed(node.value) === value,
      );
    const original = p.rawLabeledValues.find((node) => node.value === value);
    return {
      value: computedValue(value),
      label: computedValue(item.label),
      disabled: !!item.disabled,
      halfChecked: !!item.halfChecked,
      node: entity?.node ?? computedValue(original),
      path: entity?.path ?? [],
    };
  });
  return {
    state,
    ariaCSS: ariaCSS(input.id ?? input.config.baseRoot),
    presentation: p,
    nodes,
    forest: forest(p.mergedTreeData, []),
    displays,
    popupState: popup.state,
    popupPresentation: popup.presentation,
    treeSourceState: treeSource.state,
    treeSourcePresentation: treeSource.presentation,
  };
}
export function encode(input: { value: unknown }) {
  return computedValue(input.value);
}

export function ariaCSS(id: string) {
  return semanticCSS(
    id,
    [
      {
        key: "aria",
        classNames: {},
        styles: [
          {
            part: "root",
            properties: Object.fromEntries(
              Object.entries(ARIA_LIVE_STYLE).map(([name, value]) => [name, String(value)]),
            ),
          },
        ],
      },
    ],
    ["root"],
    { ownedParts: true, ownerWeight: 6 },
  );
}
