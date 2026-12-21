import type {
  QRCodeExcavation,
  QRCodeImage,
  QRCodePlan,
  QRCodePlanInput,
} from "../../internal/browser/generated/protocol";
import { encode } from "./encode";

export function segments(input: QRCodePlanInput) {
  const values = Array.isArray(input.value) ? input.value : [input.value];
  if (values.some((value) => typeof value !== "string"))
    throw Error("qrcode: value must be a string or string[]");
  return values as string[];
}

function iconGeometry(input: QRCodePlanInput, side: number, margin: number): QRCodeImage {
  const scale = (side + 2 * margin) / input.size;
  const standard = Math.floor(input.size * 0.1);
  const w = (input.iconWidth || standard) * scale,
    h = (input.iconHeight || standard) * scale;
  const x = (side - w) / 2,
    y = (side - h) / 2;
  const left = Math.floor(x),
    top = Math.floor(y);
  return {
    x,
    y,
    w,
    h,
    opacity: 1,
    crossOrigin: "anonymous",
    excavation: { x: left, y: top, w: Math.ceil(w + x - left), h: Math.ceil(h + y - top) },
  };
}

// Emit horizontal runs without mutating the matrix. A failed image load must
// still be able to draw all modules, including those behind the icon.
function pathFor(cells: boolean[][], margin: number, hole?: QRCodeExcavation) {
  const parts: string[] = [];
  cells.forEach((row, y) => {
    const cut = hole && y >= hole.y && y < hole.y + hole.h;
    let start = -1;
    for (let x = 0; x <= row.length; x++) {
      if (row[x] && !(cut && x >= hole.x && x < hole.x + hole.w)) {
        if (start < 0) start = x;
      } else if (start >= 0) {
        const left = start + margin,
          top = y + margin;
        const move = x === row.length ? `M${left},${top} ` : `M${left} ${top}`;
        parts.push(`${move}h${x - start}v1H${left}z`);
        start = -1;
      }
    }
  });
  return parts.join("");
}

export function plan(input: QRCodePlanInput): QRCodePlan {
  const cells = encode(segments(input), input.level, input.boostLevel);
  const margin = Math.max(0, Math.floor(input.marginSize ?? 0));
  const path = pathFor(cells, margin);
  const result: QRCodePlan = {
    cells,
    margin,
    numCells: cells.length + 2 * margin,
    path,
    svgPath: path,
  };
  if (input.icon) {
    result.image = iconGeometry(input, cells.length, margin);
    result.svgPath = pathFor(cells, margin, result.image.excavation);
  }
  return result;
}
