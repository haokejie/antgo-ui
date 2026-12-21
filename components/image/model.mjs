export function zoom(
  transform,
  minScale,
  maxScale,
  image,
  viewport,
  ratio,
  centerX,
  centerY,
  isTouch,
) {
  const imgRef = { current: image };
  const innerWidth = viewport.innerWidth,
    innerHeight = viewport.innerHeight;
  const getClientSize = () => viewport;
  let result;
  const updateTransform = (value) => {
    result = value;
  };
  const action = "zoom";
  const { width, height, offsetWidth, offsetHeight, offsetLeft, offsetTop } = imgRef.current;
  let newRatio = ratio;
  let newScale = transform.scale * ratio;
  if (newScale > maxScale) {
    newScale = maxScale;
    newRatio = maxScale / transform.scale;
  } else if (newScale < minScale) {
    // For mobile interactions, allow scaling down to the minimum scale.
    newScale = isTouch ? newScale : minScale;
    newRatio = newScale / transform.scale;
  }
  /** Default center point scaling */
  const mergedCenterX = centerX ?? innerWidth / 2;
  const mergedCenterY = centerY ?? innerHeight / 2;
  const diffRatio = newRatio - 1;
  /** Deviation calculated from image size */
  const diffImgX = diffRatio * width * 0.5;
  const diffImgY = diffRatio * height * 0.5;
  /** The difference between the click position and the edge of the document */
  const diffOffsetLeft = diffRatio * (mergedCenterX - transform.x - offsetLeft);
  const diffOffsetTop = diffRatio * (mergedCenterY - transform.y - offsetTop);
  /** Final positioning */
  let newX = transform.x - (diffOffsetLeft - diffImgX);
  let newY = transform.y - (diffOffsetTop - diffImgY);
  /**
   * When zooming the image
   * When the image size is smaller than the width and height of the window, the position is initialized
   */
  if (ratio < 1 && newScale === 1) {
    const mergedWidth = offsetWidth * newScale;
    const mergedHeight = offsetHeight * newScale;
    const { width: clientWidth, height: clientHeight } = getClientSize();
    if (mergedWidth <= clientWidth && mergedHeight <= clientHeight) {
      newX = 0;
      newY = 0;
    }
  }
  updateTransform(
    {
      x: newX,
      y: newY,
      scale: newScale,
    },
    action,
  );
  return result;
}
function fixPoint(key, start, width, clientWidth) {
  const startAddWidth = start + width;
  const offsetStart = (width - clientWidth) / 2;
  if (width > clientWidth) {
    if (start > 0) {
      return {
        [key]: offsetStart,
      };
    }
    if (start < 0 && startAddWidth < clientWidth) {
      return {
        [key]: -offsetStart,
      };
    }
  } else if (start < 0 || startAddWidth > clientWidth) {
    return {
      [key]: start < 0 ? offsetStart : -offsetStart,
    };
  }
  return {};
}
export function fixPosition(width, height, left, top, viewport) {
  const getClientSize = () => viewport;
  const { width: clientWidth, height: clientHeight } = getClientSize();
  let fixPos = null;
  if (width <= clientWidth && height <= clientHeight) {
    fixPos = {
      x: 0,
      y: 0,
    };
  } else if (width > clientWidth || height > clientHeight) {
    fixPos = {
      ...fixPoint("x", left, width, clientWidth),
      ...fixPoint("y", top, height, clientHeight),
    };
  }
  return fixPos;
}
export function getDistance(a, b) {
  const x = a.x - b.x;
  const y = a.y - b.y;
  return Math.hypot(x, y);
}
export function getCenter(oldPoint1, oldPoint2, newPoint1, newPoint2) {
  // Calculate the distance each point has moved
  const distance1 = getDistance(oldPoint1, newPoint1);
  const distance2 = getDistance(oldPoint2, newPoint2);
  // If both distances are 0, return the original points
  if (distance1 === 0 && distance2 === 0) {
    return [oldPoint1.x, oldPoint1.y];
  }
  // Calculate the ratio of the distances
  const ratio = distance1 / (distance1 + distance2);
  // Calculate the new center point based on the ratio
  const x = oldPoint1.x + ratio * (oldPoint2.x - oldPoint1.x);
  const y = oldPoint1.y + ratio * (oldPoint2.y - oldPoint1.y);
  return [x, y];
}
export function wheelRatio(deltaY, scaleStep) {
  const event = { deltaY };
  const open = true,
    wheel = true,
    BASE_SCALE_RATIO = 1,
    WHEEL_MAX_SCALE_RATIO = 1;
  let result;
  const dispatchZoomChange = (value) => {
    result = value;
  };
  if (!open || !wheel || Number(event.deltaY) === 0) return;
  // Scale ratio depends on the deltaY size
  const scaleRatio = Math.abs(event.deltaY / 100);
  // Limit the maximum scale ratio
  const mergedScaleRatio = Math.min(scaleRatio, WHEEL_MAX_SCALE_RATIO);
  // Scale the ratio each time
  let ratio = BASE_SCALE_RATIO + mergedScaleRatio * scaleStep;
  if (event.deltaY > 0) {
    ratio = BASE_SCALE_RATIO / ratio;
  }
  dispatchZoomChange(ratio, "wheel", event.clientX, event.clientY);
  return result;
}
