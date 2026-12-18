import { QrCode, QrSegment } from "@rc-component/qrcode/es/libs/qrcodegen";
import {
  ERROR_LEVEL_MAP,
  excavateModules,
  generatePath,
  getImageSettings,
  getMarginSize,
} from "@rc-component/qrcode/es/utils";
import type { QRCodePlan, QRCodePlanInput } from "../../internal/browser/generated/protocol";

export function segments(input: QRCodePlanInput) {
  const values = Array.isArray(input.value) ? input.value : [input.value];
  if (values.some((value) => typeof value !== "string"))
    throw Error("qrcode: value must be a string or string[]");
  return values as string[];
}

// The fixed rc-qrcode encoder and geometry run in both the browser and trusted SSR bundle.
export function plan(input: QRCodePlanInput): QRCodePlan {
  const level = ERROR_LEVEL_MAP[input.level as keyof typeof ERROR_LEVEL_MAP];
  if (!level) throw Error("qrcode: invalid error level");
  const parts = segments(input).flatMap((value) => QrSegment.makeSegments(value));
  const code = QrCode.encodeSegments(parts, level, 1, undefined, undefined, input.boostLevel);
  const cells = code.getModules(),
    margin = getMarginSize(false, input.marginSize);
  const image = getImageSettings(
    cells,
    input.size,
    margin,
    input.icon
      ? {
          src: "",
          width: input.iconWidth,
          height: input.iconHeight,
          excavate: true,
          crossOrigin: "anonymous",
        }
      : undefined,
  );
  const path = generatePath(cells, margin);
  const result: QRCodePlan = {
    cells,
    margin,
    numCells: cells.length + margin * 2,
    path,
    svgPath: path,
  };
  if (image) {
    result.image = {
      x: image.x,
      y: image.y,
      w: image.w,
      h: image.h,
      opacity: image.opacity,
      crossOrigin: "anonymous",
    };
    if (image.excavation) {
      result.image.excavation = image.excavation;
      result.svgPath = generatePath(excavateModules(cells, image.excavation), margin);
    }
  }
  return result;
}
