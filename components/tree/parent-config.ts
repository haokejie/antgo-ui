import type {
  SemanticState,
  SemanticStyle,
  TreeParentConfig,
} from "../../internal/browser/generated/protocol";
import { readComputed } from "../../internal/browser/shared/computed";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  type TreeParentFrame,
  validateTreeParentFrame,
} from "../../internal/browser/shared/tree-parent";
import { resolveParentProps } from "./parent-props";

export function parentFrame(config: TreeParentConfig): TreeParentFrame {
  if (config.kind === "table-filter") {
    if (config.source !== undefined || config.state !== undefined)
      throw Error("tree: Table filter parent cannot carry a TreeSelect source");
  } else if (!config.source || config.state === undefined)
    throw Error("tree: missing original TreeSelect parent source");
  const plan = readComputed(config.plan);
  if (!isRecord(plan)) throw Error("tree: invalid original parent plan");
  const frame = {
    props: plan.props,
    filterKeys: plan.filterMatches,
    loadDataEnabled: plan.loadDataEnabled,
    semanticOwner: config.semanticOwner,
    semanticState: config.semanticState,
  };
  validateTreeParentFrame(frame);
  return frame;
}

// The same original props drive both the Go shell and the live Tree. Only the
// adapter's JSON-friendly fields are returned; callbacks stay with the parent.
export function prepareParent(config: TreeParentConfig) {
  const frame = parentFrame(config),
    props = resolveParentProps(frame);
  if (!isRecord(props.fieldNames) || !Array.isArray(props.fieldNames._title))
    throw Error("tree: missing original field names");
  const fields = props.fieldNames;
  const semantics = parentSemantics(frame);
  return {
    prefix: props.prefixCls,
    fields: { title: fields.title, key: fields.key, children: fields.children },
    titles: fields._title,
    rtl: props.direction === "rtl",
    disabled: Boolean(props.disabled),
    multiple: Boolean(props.multiple),
    checkable: Boolean(props.checkable),
    checkStrictly: Boolean(props.checkStrictly),
    selectable: Boolean(props.selectable),
    defaultExpandAll: Boolean(props.defaultExpandAll),
    defaultExpandParent: Boolean(props.defaultExpandParent),
    autoExpandParent: Boolean(props.autoExpandParent),
    showIcon: Boolean(props.showIcon),
    blockNode: Boolean(props.blockNode),
    showLine: Boolean(props.showLine),
    virtual: Boolean(props.virtual),
    focusable: Boolean(props.focusable),
    motion: Boolean(props.motion),
    expandAction: props.expandAction || "none",
    height: props.height,
    itemHeight: props.itemHeight,
    itemScrollOffset: props.itemScrollOffset,
    className: props.className ?? "",
    semantics,
  };
}

export function parentSemantics(frame: TreeParentFrame): SemanticState[] {
  const classes = frame.props.classNames,
    styles = frame.props.styles;
  if ((classes !== undefined && !isRecord(classes)) || (styles !== undefined && !isRecord(styles)))
    throw Error("tree: invalid parent semantics");
  const classNames: Record<string, string> = {};
  const declarations: SemanticStyle[] = [];
  for (const part of ["root", "item", "itemTitle", "itemSwitcher"]) {
    const name = classes?.[part];
    if (name !== undefined && typeof name !== "string") throw Error("tree: invalid parent class");
    classNames[part] = name ?? "";
    const values = styles?.[part];
    if (values !== undefined && !isRecord(values)) throw Error("tree: invalid parent styles");
    const properties: Record<string, string> = {};
    for (const [key, value] of Object.entries(values ?? {})) {
      if (typeof value !== "string") throw Error("tree: parent CSS requires encoded values");
      properties[key] = value;
    }
    declarations.push({ part, properties, order: Object.keys(properties), numberProperties: [] });
  }
  return ["normal", "disabled"].map((key) => ({ key, classNames, styles: declarations }));
}
