// Geometry/flip/shift/arrow math adapted from the exact locked @rc-component/trigger useAlign. MIT.
import type { TooltipAlign } from "../generated/protocol";
export type Rect = {
  x: number;
  y: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
};
export type Area = { left: number; top: number; right: number; bottom: number };
function getUnitOffset(size: number, offset: unknown = 0): number {
  const s = String(offset),
    m = s.match(/^(.*)%$/);
  const value = m ? size * (parseFloat(m[1] ?? "") / 100) : parseFloat(s);
  if (!Number.isFinite(value)) throw Error("floating: invalid coordinate");
  return value;
}
function getNumberOffset(rect: Rect, offset: unknown[] | undefined): [number, number] {
  return [getUnitOffset(rect.width, offset?.[0]), getUnitOffset(rect.height, offset?.[1])];
}
function splitPoints(s: string): string[] {
  return [s[0] ?? "", s[1] ?? ""];
}
function getAlignPoint(r: Rect, p: string[]): { x: number; y: number } {
  let x = r.x + r.width / 2,
    y = r.y + r.height / 2;
  if (p[0] === "t") y = r.y;
  else if (p[0] === "b") y = r.y + r.height;
  if (p[1] === "l") x = r.x;
  else if (p[1] === "r") x = r.x + r.width;
  return { x, y };
}
function reversePoints(p: string[], index: number): string[] {
  const map: Record<string, string> = { t: "b", b: "t", l: "r", r: "l" };
  const copy = [...p];
  copy[index] = map[p[index] ?? ""] ?? "c";
  return copy;
}
function flatPoints(p: string[]): string {
  return p.join("");
}
export function computeAlign(
  popupRect: Rect,
  targetRect: Rect,
  mirror: Rect,
  placementInfo: TooltipAlign,
  visibleArea: Area,
  visibleRegionArea: Area,
  adjustCheckVisibleArea: Area,
  isVisibleFirst: boolean,
  scaleX: number,
  scaleY: number,
  flips: Record<string, boolean>,
) {
  const popupWidth = popupRect.width,
    popupHeight = popupRect.height,
    targetWidth = targetRect.width,
    targetHeight = targetRect.height;
  // Offset
  const { offset, targetOffset } = placementInfo;
  let [popupOffsetX, popupOffsetY] = getNumberOffset(popupRect, offset);
  const [targetOffsetX, targetOffsetY] = getNumberOffset(targetRect, targetOffset);
  targetRect.x -= targetOffsetX;
  targetRect.y -= targetOffsetY;

  // Points
  const [popupPoint, targetPoint] = placementInfo.points as [string, string];
  const targetPoints = splitPoints(targetPoint);
  const popupPoints = splitPoints(popupPoint);
  const targetAlignPoint = getAlignPoint(targetRect, targetPoints);
  const popupAlignPoint = getAlignPoint(popupRect, popupPoints);

  // Real align info may not same as origin one
  const nextAlignInfo: TooltipAlign = {
    ...placementInfo,
  };
  let nextPoints: [string[], string[]] = [popupPoints, targetPoints];

  // Next Offset
  let nextOffsetX = targetAlignPoint.x - popupAlignPoint.x + popupOffsetX;
  let nextOffsetY = targetAlignPoint.y - popupAlignPoint.y + popupOffsetY;

  // ============== Intersection ===============
  // Get area by position. Used for check if flip area is better
  function getIntersectionVisibleArea(offsetX: number, offsetY: number, area: Area = visibleArea) {
    const l = popupRect.x + offsetX;
    const t = popupRect.y + offsetY;
    const r = l + popupWidth;
    const b = t + popupHeight;
    const visibleL = Math.max(l, area.left);
    const visibleT = Math.max(t, area.top);
    const visibleR = Math.min(r, area.right);
    const visibleB = Math.min(b, area.bottom);
    return Math.max(0, (visibleR - visibleL) * (visibleB - visibleT));
  }
  const originIntersectionVisibleArea = getIntersectionVisibleArea(nextOffsetX, nextOffsetY);

  // As `visibleFirst`, we prepare this for check
  const originIntersectionRecommendArea = getIntersectionVisibleArea(
    nextOffsetX,
    nextOffsetY,
    visibleRegionArea,
  );

  // ========================== Overflow ===========================
  const targetAlignPointTL = getAlignPoint(targetRect, ["t", "l"]);
  const popupAlignPointTL = getAlignPoint(popupRect, ["t", "l"]);
  const targetAlignPointBR = getAlignPoint(targetRect, ["b", "r"]);
  const popupAlignPointBR = getAlignPoint(popupRect, ["b", "r"]);
  const overflow = placementInfo;
  const { adjustX, adjustY, shiftX, shiftY } = overflow;
  const supportAdjust = (val: unknown) => {
    if (typeof val === "boolean") {
      return val;
    }
    return typeof val === "number" && val >= 0;
  };

  // Prepare position
  let nextPopupY = 0;
  let nextPopupBottom = 0;
  let nextPopupX = 0;
  let nextPopupRight = 0;
  function syncNextPopupPosition() {
    nextPopupY = popupRect.y + nextOffsetY;
    nextPopupBottom = nextPopupY + popupHeight;
    nextPopupX = popupRect.x + nextOffsetX;
    nextPopupRight = nextPopupX + popupWidth;
  }
  syncNextPopupPosition();

  // >>>>>>>>>> Top & Bottom
  const needAdjustY = supportAdjust(adjustY);
  const sameTB = popupPoints[0] === targetPoints[0];

  // Bottom to Top
  if (
    needAdjustY &&
    popupPoints[0] === "t" &&
    (nextPopupBottom > adjustCheckVisibleArea.bottom || flips.bt)
  ) {
    let tmpNextOffsetY = nextOffsetY;
    if (sameTB) {
      tmpNextOffsetY -= popupHeight - targetHeight;
    } else {
      tmpNextOffsetY = targetAlignPointTL.y - popupAlignPointBR.y - popupOffsetY;
    }
    const newVisibleArea = getIntersectionVisibleArea(nextOffsetX, tmpNextOffsetY);
    const newVisibleRecommendArea = getIntersectionVisibleArea(
      nextOffsetX,
      tmpNextOffsetY,
      visibleRegionArea,
    );
    if (
      // Of course use larger one
      newVisibleArea > originIntersectionVisibleArea ||
      (newVisibleArea === originIntersectionVisibleArea &&
        (!isVisibleFirst ||
          // Choose recommend one
          newVisibleRecommendArea >= originIntersectionRecommendArea))
    ) {
      flips.bt = true;
      nextOffsetY = tmpNextOffsetY;
      popupOffsetY = -popupOffsetY;
      nextPoints = [reversePoints(nextPoints[0], 0), reversePoints(nextPoints[1], 0)];
    } else {
      flips.bt = false;
    }
  }

  // Top to Bottom
  if (
    needAdjustY &&
    popupPoints[0] === "b" &&
    (nextPopupY < adjustCheckVisibleArea.top || flips.tb)
  ) {
    let tmpNextOffsetY = nextOffsetY;
    if (sameTB) {
      tmpNextOffsetY += popupHeight - targetHeight;
    } else {
      tmpNextOffsetY = targetAlignPointBR.y - popupAlignPointTL.y - popupOffsetY;
    }
    const newVisibleArea = getIntersectionVisibleArea(nextOffsetX, tmpNextOffsetY);
    const newVisibleRecommendArea = getIntersectionVisibleArea(
      nextOffsetX,
      tmpNextOffsetY,
      visibleRegionArea,
    );
    if (
      // Of course use larger one
      newVisibleArea > originIntersectionVisibleArea ||
      (newVisibleArea === originIntersectionVisibleArea &&
        (!isVisibleFirst ||
          // Choose recommend one
          newVisibleRecommendArea >= originIntersectionRecommendArea))
    ) {
      flips.tb = true;
      nextOffsetY = tmpNextOffsetY;
      popupOffsetY = -popupOffsetY;
      nextPoints = [reversePoints(nextPoints[0], 0), reversePoints(nextPoints[1], 0)];
    } else {
      flips.tb = false;
    }
  }

  // >>>>>>>>>> Left & Right
  const needAdjustX = supportAdjust(adjustX);

  // >>>>> Flip
  const sameLR = popupPoints[1] === targetPoints[1];

  // Right to Left
  if (
    needAdjustX &&
    popupPoints[1] === "l" &&
    (nextPopupRight > adjustCheckVisibleArea.right || flips.rl)
  ) {
    let tmpNextOffsetX = nextOffsetX;
    if (sameLR) {
      tmpNextOffsetX -= popupWidth - targetWidth;
    } else {
      tmpNextOffsetX = targetAlignPointTL.x - popupAlignPointBR.x - popupOffsetX;
    }
    const newVisibleArea = getIntersectionVisibleArea(tmpNextOffsetX, nextOffsetY);
    const newVisibleRecommendArea = getIntersectionVisibleArea(
      tmpNextOffsetX,
      nextOffsetY,
      visibleRegionArea,
    );
    if (
      // Of course use larger one
      newVisibleArea > originIntersectionVisibleArea ||
      (newVisibleArea === originIntersectionVisibleArea &&
        (!isVisibleFirst ||
          // Choose recommend one
          newVisibleRecommendArea >= originIntersectionRecommendArea))
    ) {
      flips.rl = true;
      nextOffsetX = tmpNextOffsetX;
      popupOffsetX = -popupOffsetX;
      nextPoints = [reversePoints(nextPoints[0], 1), reversePoints(nextPoints[1], 1)];
    } else {
      flips.rl = false;
    }
  }

  // Left to Right
  if (
    needAdjustX &&
    popupPoints[1] === "r" &&
    (nextPopupX < adjustCheckVisibleArea.left || flips.lr)
  ) {
    let tmpNextOffsetX = nextOffsetX;
    if (sameLR) {
      tmpNextOffsetX += popupWidth - targetWidth;
    } else {
      tmpNextOffsetX = targetAlignPointBR.x - popupAlignPointTL.x - popupOffsetX;
    }
    const newVisibleArea = getIntersectionVisibleArea(tmpNextOffsetX, nextOffsetY);
    const newVisibleRecommendArea = getIntersectionVisibleArea(
      tmpNextOffsetX,
      nextOffsetY,
      visibleRegionArea,
    );
    if (
      // Of course use larger one
      newVisibleArea > originIntersectionVisibleArea ||
      (newVisibleArea === originIntersectionVisibleArea &&
        (!isVisibleFirst ||
          // Choose recommend one
          newVisibleRecommendArea >= originIntersectionRecommendArea))
    ) {
      flips.lr = true;
      nextOffsetX = tmpNextOffsetX;
      popupOffsetX = -popupOffsetX;
      nextPoints = [reversePoints(nextPoints[0], 1), reversePoints(nextPoints[1], 1)];
    } else {
      flips.lr = false;
    }
  }
  nextAlignInfo.points = [flatPoints(nextPoints[0]), flatPoints(nextPoints[1])];

  // ============================ Shift ============================
  syncNextPopupPosition();
  const numShiftX = shiftX === true ? 0 : shiftX;
  if (typeof numShiftX === "number") {
    // Left
    if (nextPopupX < visibleRegionArea.left) {
      nextOffsetX -= nextPopupX - visibleRegionArea.left - popupOffsetX;
      if (targetRect.x + targetWidth < visibleRegionArea.left + numShiftX) {
        nextOffsetX += targetRect.x - visibleRegionArea.left + targetWidth - numShiftX;
      }
    }

    // Right
    if (nextPopupRight > visibleRegionArea.right) {
      nextOffsetX -= nextPopupRight - visibleRegionArea.right - popupOffsetX;
      if (targetRect.x > visibleRegionArea.right - numShiftX) {
        nextOffsetX += targetRect.x - visibleRegionArea.right + numShiftX;
      }
    }
  }
  const numShiftY = shiftY === true ? 0 : shiftY;
  if (typeof numShiftY === "number") {
    // Top
    if (nextPopupY < visibleRegionArea.top) {
      nextOffsetY -= nextPopupY - visibleRegionArea.top - popupOffsetY;

      // When target if far away from visible area
      // Stop shift
      if (targetRect.y + targetHeight < visibleRegionArea.top + numShiftY) {
        nextOffsetY += targetRect.y - visibleRegionArea.top + targetHeight - numShiftY;
      }
    }

    // Bottom
    if (nextPopupBottom > visibleRegionArea.bottom) {
      nextOffsetY -= nextPopupBottom - visibleRegionArea.bottom - popupOffsetY;
      if (targetRect.y > visibleRegionArea.bottom - numShiftY) {
        nextOffsetY += targetRect.y - visibleRegionArea.bottom + numShiftY;
      }
    }
  }

  // ============================ Arrow ============================
  // Arrow center align
  const popupLeft = popupRect.x + nextOffsetX;
  const popupRight = popupLeft + popupWidth;
  const popupTop = popupRect.y + nextOffsetY;
  const popupBottom = popupTop + popupHeight;
  const targetLeft = targetRect.x;
  const targetRight = targetLeft + targetWidth;
  const targetTop = targetRect.y;
  const targetBottom = targetTop + targetHeight;

  /** Max left of the popup and target element */
  const maxLeft = Math.max(popupLeft, targetLeft);
  /** Min right of the popup and target element */
  const minRight = Math.min(popupRight, targetRight);

  /** The center X of popup & target cross area */
  const xCenter = (maxLeft + minRight) / 2;
  /** Arrow X of popup offset */
  const nextArrowX = xCenter - popupLeft;
  const maxTop = Math.max(popupTop, targetTop);
  const minBottom = Math.min(popupBottom, targetBottom);
  const yCenter = (maxTop + minBottom) / 2;
  const nextArrowY = yCenter - popupTop;

  let offsetR = mirror.right - popupRect.x - (nextOffsetX + popupWidth),
    offsetB = mirror.bottom - popupRect.y - (nextOffsetY + popupHeight);
  if (scaleX === 1) {
    nextOffsetX = Math.floor(nextOffsetX);
    offsetR = Math.floor(offsetR);
  }
  if (scaleY === 1) {
    nextOffsetY = Math.floor(nextOffsetY);
    offsetB = Math.floor(offsetB);
  }
  return {
    left: nextOffsetX / scaleX,
    top: nextOffsetY / scaleY,
    right: offsetR / scaleX,
    bottom: offsetB / scaleY,
    arrowX: nextArrowX / scaleX,
    arrowY: nextArrowY / scaleY,
    align: nextAlignInfo,
  };
}
