import rules from "../../schema/dividerstyles/rules.json";
import type { ComponentContext } from "../runtime/lifecycle";
import { activateStructuralStyle } from "./structural-style";
export function activateDividerStyle(
  prefix: string,
  hash: string,
  variablePrefix: string,
  context: ComponentContext,
): void {
  activateStructuralStyle("divider", rules.component, prefix, hash, variablePrefix, context);
}
