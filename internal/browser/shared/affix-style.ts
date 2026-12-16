import rules from "../../schema/affixstyles/rules.json";
import type { ComponentContext } from "../runtime/lifecycle";
import { activateStructuralStyle } from "./structural-style";
export function activateAffixStyle(
  prefix: string,
  hash: string,
  variablePrefix: string,
  context: ComponentContext,
): void {
  activateStructuralStyle("affix", rules.component, prefix, hash, variablePrefix, context);
}
