import rules from "../../schema/inputstyles/rules.json";
import type { ComponentContext } from "../runtime/lifecycle";
import { sha256 } from "./sha256";
import { ownSharedStyle, prefixCSS } from "./shared-styles";

// Native CSS-in-JS keeps the Input component hook for the document after its
// first committed activation. This is stylesheet metadata, not a value store.
const activated = new Set<string>();
export function activateInputComponentStyle(
  prefix: string,
  context: ComponentContext,
  kind: "component" | "textarea" | "otp" = "component",
): void {
  const id = `antgo-input-${kind}-style-${sha256(new TextEncoder().encode(prefix))}`;
  const css = prefixCSS(rules[kind], prefix, "");
  if (activated.has(id)) {
    const node = document.getElementById(id);
    if (
      !(node instanceof HTMLStyleElement) ||
      node.dataset.antgoSharedStyle !== id ||
      node.textContent !== css ||
      !node.sheet
    )
      throw Error("Input: invalid document style hook");
    return;
  }
  const dispose = ownSharedStyle(document.documentElement, id, css);
  activated.add(id);
  context.events.onRollback(() => {
    if (activated.delete(id)) dispose();
  });
}
