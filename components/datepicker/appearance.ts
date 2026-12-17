import type { DatePickerConfig } from "../../internal/browser/generated/protocol";
import type { Models } from "../../internal/browser/runtime/models";
import { readSizeBinding } from "../../internal/browser/shared/binding";

export function syncAppearance(
  c: DatePickerConfig,
  models: Pick<Models, "read">,
  flips: Record<string, boolean>,
) {
  if (c.sizeBinding) c.size = readSizeBinding(models, c.sizeBinding);
  if (!c.placementBinding) return;
  const next = models.read(c.placementBinding, "string");
  if (next !== "topLeft" && next !== "topRight" && next !== "bottomLeft" && next !== "bottomRight")
    throw Error("datepicker: invalid bound placement");
  if (next === c.placement) return;
  c.placement = next;
  for (const key of Object.keys(flips)) delete flips[key];
}
