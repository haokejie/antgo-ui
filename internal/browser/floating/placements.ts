import type { TooltipAlign } from "../generated/protocol";

const points: Record<string, [string, string]> = {
  left: ["cr", "cl"],
  right: ["cl", "cr"],
  top: ["bc", "tc"],
  bottom: ["tc", "bc"],
  topLeft: ["bl", "tl"],
  leftTop: ["tr", "tl"],
  topRight: ["br", "tr"],
  rightTop: ["tl", "tr"],
  bottomRight: ["tr", "br"],
  rightBottom: ["bl", "br"],
  bottomLeft: ["tl", "bl"],
  leftBottom: ["br", "bl"],
};
const centers: Record<string, [string, string]> = {
  topLeft: ["bl", "tc"],
  leftTop: ["tr", "cl"],
  topRight: ["br", "tc"],
  rightTop: ["tl", "cr"],
  bottomRight: ["tr", "bc"],
  rightBottom: ["bl", "cr"],
  bottomLeft: ["tl", "bc"],
  leftBottom: ["br", "cl"],
};
export function nativePlacements(
  arrowWidth: number,
  radius: number,
  margin: number,
  center: boolean,
  adjust: boolean,
  overflow?: TooltipAlign,
): Record<string, TooltipAlign> {
  const out: Record<string, TooltipAlign> = {},
    horizontal = radius > 12 ? radius + 2 : 12,
    vertical = 8,
    half = arrowWidth / 2;
  for (const key of Object.keys(points)) {
    const offset: [number, number] = [0, 0];
    if (key.startsWith("top")) offset[1] = -half - margin;
    else if (key.startsWith("bottom")) offset[1] = half + margin;
    else if (key.startsWith("left")) offset[0] = -half - margin;
    else offset[0] = half + margin;
    if (center) {
      if (key === "topLeft" || key === "bottomLeft") offset[0] = -horizontal - half;
      else if (key === "topRight" || key === "bottomRight") offset[0] = horizontal + half;
      else if (key === "leftTop" || key === "rightTop") offset[1] = -horizontal * 2 + half;
      else if (key === "leftBottom" || key === "rightBottom") offset[1] = horizontal * 2 - half;
    }
    const pair = center && centers[key] ? centers[key] : points[key];
    if (!pair) throw Error("floating: missing points");
    const a: TooltipAlign = {
      points: pair,
      offset,
      dynamicInset: true,
      htmlRegion: "visibleFirst",
    };
    if (centers[key]) a.autoArrow = false;
    if (!adjust) {
      a.adjustX = false;
      a.adjustY = false;
    } else if (key === "top" || key === "bottom") {
      a.shiftX = horizontal * 2 + arrowWidth;
      a.shiftY = true;
      a.adjustY = true;
    } else if (key === "left" || key === "right") {
      a.shiftY = vertical * 2 + arrowWidth;
      a.shiftX = true;
      a.adjustX = true;
    } else {
      a.adjustX = true;
      a.adjustY = true;
    }
    if (adjust) {
      Object.assign(a, overflow);
      if (!a.shiftX) a.adjustX = true;
      if (!a.shiftY) a.adjustY = true;
    }
    out[key] = a;
  }
  return out;
}
