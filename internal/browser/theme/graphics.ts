import * as rules from "../generated/theme.mjs";
import { isRecord } from "../shared/schema";

// The generator exports every trusted rule at runtime; its current declaration
// list contains the core API only. Keep this typed adapter outside generated files.
export function emptyColors(token: Record<string, unknown>): Record<string, string> {
  const calculate: unknown = Reflect.get(rules, "emptyColors");
  if (typeof calculate !== "function") throw Error("empty: missing trusted color rule");
  const palette: unknown = calculate(token);
  const keys = [
    "panel",
    "border",
    "detail",
    "shadow",
    "icon",
    "simpleBorder",
    "simpleShadow",
    "simpleContent",
  ];
  if (
    !isRecord(palette) ||
    Object.keys(palette).length !== keys.length ||
    keys.some((key) => typeof palette[key] !== "string")
  )
    throw Error("empty: invalid trusted palette");
  return palette as Record<string, string>;
}

// Keep the same presentation-attribute specificity as native React SVGs. The
// existing theme publication/rollback visits these declared theme nodes.
export function paintEmptyGraphic(root: SVGSVGElement, token: Record<string, unknown>): void {
  if (!["default", "simple"].includes(root.dataset.antgoEmptyGraphic ?? ""))
    throw Error("empty: invalid illustration");
  const palette = emptyColors(token);
  for (const node of root.querySelectorAll<SVGElement>(
    "[data-antgo-empty-fill],[data-antgo-empty-stroke]",
  )) {
    for (const attr of ["fill", "stroke"] as const) {
      const key = node.getAttribute(`data-antgo-empty-${attr}`);
      if (key === null) continue;
      if (!Object.hasOwn(palette, key)) throw Error("empty: unknown illustration color");
      const value = palette[key];
      if (typeof value !== "string") throw Error("empty: missing illustration color");
      if (node.getAttribute(attr) !== value) node.setAttribute(attr, value);
    }
  }
}
