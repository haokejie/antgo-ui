import { isRecord } from "../../internal/browser/shared/schema";
import type { TreeParentFrame } from "../../internal/browser/shared/tree-parent";
import { fillFieldNames, NativeTree } from "./native_gen.mjs";

// The private parent supplies the original OptionList props. Resolve the same
// class defaults and field names that rc-tree receives, without child bindings.
export function resolveParentProps(frame: TreeParentFrame): Record<string, unknown> {
  const result: Record<string, unknown> = { ...NativeTree.defaultProps, ...frame.props };
  for (const [name, value] of Object.entries(NativeTree.defaultProps))
    if (result[name] === undefined) result[name] = value;
  if (!Array.isArray(result.treeData)) throw Error("tree: parent treeData must be an array");
  if (result.fieldNames !== undefined && !isRecord(result.fieldNames))
    throw Error("tree: parent fieldNames must be an object");
  result.fieldNames = fillFieldNames(result.fieldNames as Parameters<typeof fillFieldNames>[0]);
  return result;
}
