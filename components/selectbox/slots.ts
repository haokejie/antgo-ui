import type { SelectSlot } from "../../internal/browser/generated/protocol";
import { registerContent } from "./metadata";

// Preserve ReactNode scalar truth and explicit undefined/null distinctions.
export function slotValue(slot: SelectSlot | undefined): unknown {
  switch (slot?.kind) {
    case undefined:
    case "undefined":
      return undefined;
    case "null":
      return null;
    case "bool":
      return slot.boolean;
    case "text":
      return slot.text;
    case "number":
      return slot.number;
    case "element": {
      const label = { content: slot.content };
      registerContent(label, slot.content as string);
      return label;
    }
  }
}
export function slotRenderable(slot: SelectSlot | undefined): boolean {
  const value = slotValue(slot);
  return value !== undefined && value !== null && value !== false && value !== "";
}
export function slotDefined(slot: SelectSlot | undefined): boolean {
  return slot?.kind !== undefined && slot.kind !== "undefined";
}
