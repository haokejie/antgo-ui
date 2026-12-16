import type { Color, Paint } from "./types";

const repetitions = ["", "repeat", "repeat-x", "repeat-y", "no-repeat"];
function finite(values: unknown, length: number): asserts values is number[] {
  if (
    !Array.isArray(values) ||
    values.length !== length ||
    values.some(
      (n) => typeof n !== "number" || !Number.isFinite(n) || Math.abs(n) > Number.MAX_SAFE_INTEGER,
    )
  )
    throw Error("watermark: invalid paint geometry");
}
export function validatePaint(paint: Paint): void {
  if (paint.kind === "string") {
    if (
      typeof paint.value !== "string" ||
      Object.keys(paint).some((key) => key !== "kind" && key !== "value")
    )
      throw Error("watermark: invalid color string");
    return;
  }
  const lengths: Record<string, number> = { linear: 4, radial: 6, conic: 3 };
  if (paint.kind === "pattern") {
    if (
      Boolean(paint.sourceURL) === Boolean(paint.sourceElement) ||
      !repetitions.includes(paint.repetition ?? "")
    )
      throw Error("watermark: invalid pattern source");
    if (paint.geometry !== undefined || paint.stops !== undefined || paint.value !== undefined)
      throw Error("watermark: invalid pattern representation");
  } else {
    const length = lengths[paint.kind];
    if (length === undefined) throw Error("watermark: unknown paint kind");
    finite(paint.geometry, length);
    if (
      paint.kind === "radial" &&
      ((paint.geometry[2] as number) < 0 || (paint.geometry[5] as number) < 0)
    )
      throw Error("watermark: negative radial radius");
    if (
      !Array.isArray(paint.stops) ||
      paint.stops.some(
        (stop) =>
          !Number.isFinite(stop.offset) ||
          stop.offset < 0 ||
          stop.offset > 1 ||
          typeof stop.color !== "string",
      )
    )
      throw Error("watermark: invalid gradient stops");
    if (
      paint.sourceURL !== undefined ||
      paint.sourceElement !== undefined ||
      paint.repetition !== undefined ||
      paint.value !== undefined
    )
      throw Error("watermark: invalid gradient representation");
  }
  if (paint.transform !== undefined) finite(paint.transform, 6);
}

export function loadImage(url: string, signal: AbortSignal): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const clear = () => {
      image.onload = null;
      image.onerror = null;
      signal.removeEventListener("abort", abort);
    };
    const abort = () => {
      clear();
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
    };
    image.onload = () => {
      clear();
      resolve(image);
    };
    image.onerror = () => {
      clear();
      reject(Error("watermark: image failed to load"));
    };
    if (signal.aborted) {
      abort();
      return;
    }
    signal.addEventListener("abort", abort, { once: true });
    image.crossOrigin = "anonymous";
    image.referrerPolicy = "no-referrer";
    image.src = url;
  });
}

function waitForElement(
  source: HTMLImageElement | HTMLVideoElement,
  signal: AbortSignal,
): Promise<void> {
  const ready = source instanceof HTMLImageElement ? source.complete : source.readyState >= 2;
  if (ready) {
    if (source instanceof HTMLImageElement && !source.naturalWidth)
      return Promise.reject(Error("watermark: pattern image failed to load"));
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const name = source instanceof HTMLImageElement ? "load" : "loadeddata";
    const clear = () => {
      source.removeEventListener(name, loaded);
      source.removeEventListener("error", failed);
      signal.removeEventListener("abort", aborted);
    };
    const loaded = () => {
      clear();
      resolve();
    };
    const failed = () => {
      clear();
      reject(Error("watermark: pattern element failed to load"));
    };
    const aborted = () => {
      clear();
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
    };
    if (signal.aborted) {
      aborted();
      return;
    }
    source.addEventListener(name, loaded, { once: true });
    source.addEventListener("error", failed, { once: true });
    signal.addEventListener("abort", aborted, { once: true });
  });
}

export async function patternSources(
  paints: Paint[],
  signal: AbortSignal,
): Promise<Map<Paint, CanvasImageSource>> {
  const sources = new Map<Paint, CanvasImageSource>();
  await Promise.all(
    paints
      .filter((paint) => paint.kind === "pattern")
      .map(async (paint) => {
        if (paint.sourceURL) {
          sources.set(paint, await loadImage(paint.sourceURL, signal));
          return;
        }
        const source = document.getElementById(paint.sourceElement ?? "");
        if (
          !(
            source instanceof HTMLCanvasElement ||
            source instanceof HTMLImageElement ||
            source instanceof HTMLVideoElement ||
            source instanceof SVGImageElement
          )
        )
          throw Error("watermark: pattern element must be a canvas, image or video");
        if (source instanceof HTMLImageElement || source instanceof HTMLVideoElement)
          await waitForElement(source, signal);
        sources.set(paint, source);
      }),
  );
  return sources;
}

export function nativePaint(
  ctx: CanvasRenderingContext2D,
  color: Color,
  sources: ReadonlyMap<Paint, CanvasImageSource>,
): string | CanvasGradient | CanvasPattern {
  if (typeof color === "string") return color;
  if (!("kind" in color)) return color;
  validatePaint(color);
  if (color.kind === "string") return color.value as string;
  const matrix = color.transform;
  if (color.kind === "pattern") {
    const source = sources.get(color);
    if (!source) throw Error("watermark: pattern source was not prepared");
    const pattern = ctx.createPattern(source, color.repetition ?? "repeat");
    if (!pattern) throw Error("watermark: native pattern creation returned null");
    if (matrix) pattern.setTransform(new DOMMatrix(matrix));
    return pattern;
  }
  const values = color.geometry as number[];
  ctx.save();
  try {
    if (matrix) ctx.setTransform(new DOMMatrix(matrix));
    let gradient: CanvasGradient;
    if (color.kind === "linear")
      gradient = ctx.createLinearGradient(
        values[0] as number,
        values[1] as number,
        values[2] as number,
        values[3] as number,
      );
    else if (color.kind === "radial")
      gradient = ctx.createRadialGradient(
        values[0] as number,
        values[1] as number,
        values[2] as number,
        values[3] as number,
        values[4] as number,
        values[5] as number,
      );
    else
      gradient = ctx.createConicGradient(
        values[0] as number,
        values[1] as number,
        values[2] as number,
      );
    for (const stop of color.stops ?? []) gradient.addColorStop(stop.offset, stop.color);
    return gradient;
  } finally {
    ctx.restore();
  }
}
