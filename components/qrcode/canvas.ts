import type { QRCodePlan, QRCodePlanInput } from "../../internal/browser/generated/protocol";

const isSupportPath2d = (() => {
  if (typeof Path2D === "undefined") return false;
  try {
    new Path2D().addPath(new Path2D());
    return true;
  } catch {
    // Some browsers expose a partial Path2D implementation.
    return false;
  }
})();
export function draw(
  canvas: HTMLCanvasElement,
  input: QRCodePlanInput,
  data: QRCodePlan,
  background: string,
  foreground: string,
  image: HTMLImageElement | null,
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const haveImage =
    data.image !== undefined &&
    image?.complete &&
    image.naturalHeight !== 0 &&
    image.naturalWidth !== 0;
  const ratio = window.devicePixelRatio || 1;
  canvas.height = canvas.width = input.size * ratio;
  const scale = (input.size / data.numCells) * ratio;
  ctx.scale(scale, scale);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, data.numCells, data.numCells);
  ctx.fillStyle = foreground;
  if (isSupportPath2d) ctx.fill(new Path2D(haveImage ? data.svgPath : data.path));
  else
    for (const [rowIndex, row] of data.cells.entries())
      for (const [columnIndex, cell] of row.entries())
        if (cell) ctx.fillRect(columnIndex + data.margin, rowIndex + data.margin, 1, 1);
  if (data.image) ctx.globalAlpha = data.image.opacity;
  if (haveImage && data.image && image)
    ctx.drawImage(
      image,
      data.image.x + data.margin,
      data.image.y + data.margin,
      data.image.w,
      data.image.h,
    );
}
