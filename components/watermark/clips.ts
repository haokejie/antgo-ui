import { type Color, type ContentLine, canvasFont, fontGap } from "./types";

function prepare(width: number, height: number, ratio = 1) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("watermark: canvas 2D context is unavailable");
  const realWidth = width * ratio,
    realHeight = height * ratio;
  canvas.setAttribute("width", `${realWidth}px`);
  canvas.setAttribute("height", `${realHeight}px`);
  ctx.save();
  return { ctx, canvas, width: realWidth, height: realHeight };
}

// Ant Design 6.7.4 useClips, including native canvas dimension parsing.
export function clips(
  content: ContentLine[] | HTMLImageElement,
  rotate: number,
  ratio: number,
  width: number,
  height: number,
  gapX: number,
  gapY: number,
  paint: (
    ctx: CanvasRenderingContext2D,
    color: Color,
  ) => string | CanvasGradient | CanvasPattern = (_ctx, color) =>
    color as string | CanvasGradient | CanvasPattern,
): [string, number, number] {
  const source = prepare(width, height, ratio);
  if (content instanceof HTMLImageElement)
    source.ctx.drawImage(content, 0, 0, source.width, source.height);
  else {
    source.ctx.textBaseline = "top";
    let top = 0;
    for (const { text, font } of content) {
      source.ctx.font = canvasFont(font, ratio, height);
      source.ctx.fillStyle = paint(source.ctx, font.color);
      source.ctx.textAlign = font.textAlign;
      source.ctx.fillText(text, source.width / 2, top);
      top += Number(font.fontSize) * ratio + fontGap * ratio;
    }
  }
  const angle = (Math.PI / 180) * Number(rotate);
  const maxSize = Math.max(width, height);
  const rotated = prepare(maxSize, maxSize, ratio);
  rotated.ctx.translate(rotated.width / 2, rotated.width / 2);
  rotated.ctx.rotate(angle);
  if (source.width > 0 && source.height > 0)
    rotated.ctx.drawImage(source.canvas, -source.width / 2, -source.height / 2);
  let left = 0,
    right = 0,
    top = 0,
    bottom = 0;
  const halfWidth = source.width / 2,
    halfHeight = source.height / 2;
  for (const [x, y] of [
    [0 - halfWidth, 0 - halfHeight],
    [0 + halfWidth, 0 - halfHeight],
    [0 + halfWidth, 0 + halfHeight],
    [0 - halfWidth, 0 + halfHeight],
  ] as [number, number][]) {
    const targetX = x * Math.cos(angle) - y * Math.sin(angle);
    const targetY = x * Math.sin(angle) + y * Math.cos(angle);
    left = Math.min(left, targetX);
    right = Math.max(right, targetX);
    top = Math.min(top, targetY);
    bottom = Math.max(bottom, targetY);
  }
  const cutLeft = left + rotated.width / 2,
    cutTop = top + rotated.width / 2;
  const cutWidth = right - left,
    cutHeight = bottom - top;
  const realGapX = gapX * ratio,
    realGapY = gapY * ratio;
  const filledWidth = (cutWidth + realGapX) * 2,
    filledHeight = cutHeight + realGapY;
  const filled = prepare(filledWidth, filledHeight);
  const draw = (x = 0, y = 0) => {
    if (cutWidth <= 0 || cutHeight <= 0) return;
    filled.ctx.drawImage(
      rotated.canvas,
      cutLeft,
      cutTop,
      cutWidth,
      cutHeight,
      x,
      y,
      cutWidth,
      cutHeight,
    );
  };
  draw();
  draw(cutWidth + realGapX, -cutHeight / 2 - realGapY / 2);
  draw(cutWidth + realGapX, cutHeight / 2 + realGapY / 2);
  return [filled.canvas.toDataURL(), filledWidth / ratio, filledHeight / ratio];
}
