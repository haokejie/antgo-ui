// Track classes are flags. The slide may supply one additional class string.
function slideClassesText(flags, extra) {
  const names = Object.keys(flags).filter((key) => key && flags[key]);
  if (extra) names.push(extra);
  return names.join(" ");
}
let childPosition;
const viewOps = {
  Children: {
    count: (children) => children.length,
    toArray: (children) => children.slice(),
    forEach(children, callback) {
      children.forEach((child, index) => {
        const before = childPosition;
        childPosition = index;
        try {
          callback(child, index);
        } finally {
          childPosition = before;
        }
      });
    },
  },
  createElement(type, props, ...children) {
    const next = { ...(props || {}) };
    if (children.length) next.children = children.length === 1 ? children[0] : children;
    const key = next.key == null ? null : String(next.key);
    delete next.key;
    return { type, key, props: next };
  },
  cloneElement(child, props) {
    const next = { ...child.props, ...props };
    const key = next.key == null ? child.key : String(next.key);
    delete next.key;
    return { ...child, key, props: next, __sourceIndex: child.__sourceIndex ?? childPosition };
  },
};
// Goja and the supported browsers use the modern branch of Slick's IE8 test.
const window = { addEventListener: true };
function childrenOf(input) {
  return (
    typeof input === "number"
      ? Array.from({ length: input }, (_, index) => ({ key: index, props: {} }))
      : input
  ).map((child, index) => ({
    ...child,
    key: child.key == null ? null : String(child.key),
    props: { ...child.props },
    __sourceIndex: index,
    __prepared: true,
  }));
}
function measured(spec, metrics) {
  const result = {
    ...spec,
    children: childrenOf(spec.children === undefined ? spec.slideCount : spec.children),
    trackRef: spec.trackRef,
    listRef: spec.listRef,
  };
  if (metrics) {
    const slides = metrics.slides.map((slide) => ({
      ...slide,
      dataset: { index: String(slide.index) },
    }));
    result.trackRef = {
      node: { offsetWidth: metrics.trackWidth, children: slides, childNodes: slides },
    };
    result.listRef = {
      offsetWidth: metrics.listWidth,
      querySelector: () => ({ offsetHeight: metrics.firstSlideHeight }),
      querySelectorAll: () => slides,
    };
  }
  return result;
}
const defaultProps = {
  accessibility: true,
  adaptiveHeight: false,
  afterChange: null,
  appendDots: function appendDots(dots) {
    return viewOps.createElement(
      "ul",
      {
        style: {
          display: "block",
        },
      },
      dots,
    );
  },
  arrows: true,
  autoplay: false,
  autoplaySpeed: 3000,
  beforeChange: null,
  centerMode: false,
  centerPadding: "50px",
  className: "",
  cssEase: "ease",
  customPaging: function customPaging(i) {
    return viewOps.createElement("button", null, i + 1);
  },
  dots: false,
  dotsClass: "slick-dots",
  draggable: true,
  easing: "linear",
  edgeFriction: 0.35,
  fade: false,
  focusOnSelect: false,
  infinite: true,
  initialSlide: 0,
  lazyLoad: null,
  nextArrow: null,
  onEdge: null,
  onInit: null,
  onLazyLoadError: null,
  onReInit: null,
  pauseOnDotsHover: false,
  pauseOnFocus: false,
  pauseOnHover: true,
  prevArrow: null,
  responsive: null,
  rows: 1,
  rtl: false,
  slide: "div",
  slidesPerRow: 1,
  slidesToScroll: 1,
  slidesToShow: 1,
  speed: 500,
  swipe: true,
  swipeEvent: null,
  swipeToSlide: false,
  touchMove: true,
  touchThreshold: 5,
  useCSS: true,
  useTransform: true,
  variableWidth: false,
  vertical: false,
  verticalSwiping: false,
  waitForAnimate: true,
  asNavFor: null,
  unslick: false,
};

export const defaultSettings = {
  accessibility: true,
  adaptiveHeight: false,
  afterChange: null,
  arrows: true,
  autoplay: false,
  autoplaySpeed: 3000,
  beforeChange: null,
  centerMode: false,
  centerPadding: "50px",
  className: "",
  cssEase: "ease",
  dots: false,
  dotsClass: "slick-dots",
  draggable: true,
  easing: "linear",
  edgeFriction: 0.35,
  fade: false,
  focusOnSelect: false,
  infinite: true,
  initialSlide: 0,
  lazyLoad: null,
  nextArrow: null,
  onEdge: null,
  onInit: null,
  onLazyLoadError: null,
  onReInit: null,
  pauseOnDotsHover: false,
  pauseOnFocus: false,
  pauseOnHover: true,
  prevArrow: null,
  responsive: null,
  rows: 1,
  rtl: false,
  slide: "div",
  slidesPerRow: 1,
  slidesToScroll: 1,
  slidesToShow: 1,
  speed: 500,
  swipe: true,
  swipeEvent: null,
  swipeToSlide: false,
  touchMove: true,
  touchThreshold: 5,
  useCSS: true,
  useTransform: true,
  variableWidth: false,
  vertical: false,
  verticalSwiping: false,
  waitForAnimate: true,
  asNavFor: null,
  unslick: false,
};
export function initialState() {
  return {
    animating: false,
    autoplaying: null,
    currentDirection: 0,
    currentLeft: null,
    currentSlide: 0,
    direction: 1,
    dragging: false,
    edgeDragged: false,
    initialized: false,
    lazyLoadedList: [],
    listHeight: null,
    listWidth: null,
    scrolling: false,
    slideCount: null,
    slideHeight: null,
    slideWidth: null,
    swipeLeft: null,
    swiped: false,
    // used by swipeEvent. differentites between touch and swipe.
    swiping: false,
    touchObject: {
      startX: 0,
      startY: 0,
      curX: 0,
      curY: 0,
    },
    trackStyle: {},
    trackWidth: 0,
    targetSlide: 0,
  };
}
function clamp(number, lowerBound, upperBound) {
  return Math.max(lowerBound, Math.min(number, upperBound));
}
const safePreventDefault = function safePreventDefault(event) {
  const passiveEvents = ["onTouchStart", "onTouchMove", "onWheel"];
  if (!passiveEvents.includes(event._reactName)) {
    event.preventDefault();
  }
};
const getOnDemandLazySlides = function getOnDemandLazySlides(spec) {
  const onDemandSlides = [];
  const startIndex = lazyStartIndex(spec);
  const endIndex = lazyEndIndex(spec);
  for (let slideIndex = startIndex; slideIndex < endIndex; slideIndex++) {
    if (spec.lazyLoadedList.indexOf(slideIndex) < 0) {
      onDemandSlides.push(slideIndex);
    }
  }
  return onDemandSlides;
};
const getRequiredLazySlides = function getRequiredLazySlides(spec) {
  const requiredSlides = [];
  const startIndex = lazyStartIndex(spec);
  const endIndex = lazyEndIndex(spec);
  for (let slideIndex = startIndex; slideIndex < endIndex; slideIndex++) {
    requiredSlides.push(slideIndex);
  }
  return requiredSlides;
};
const lazyStartIndex = function lazyStartIndex(spec) {
  return spec.currentSlide - lazySlidesOnLeft(spec);
};
const lazyEndIndex = function lazyEndIndex(spec) {
  return spec.currentSlide + lazySlidesOnRight(spec);
};
const lazySlidesOnLeft = function lazySlidesOnLeft(spec) {
  return spec.centerMode
    ? Math.floor(spec.slidesToShow / 2) + (parseInt(spec.centerPadding) > 0 ? 1 : 0)
    : 0;
};
const lazySlidesOnRight = function lazySlidesOnRight(spec) {
  return spec.centerMode
    ? Math.floor((spec.slidesToShow - 1) / 2) + 1 + (parseInt(spec.centerPadding) > 0 ? 1 : 0)
    : spec.slidesToShow;
};
const getWidth = function getWidth(elem) {
  return elem?.offsetWidth || 0;
};
const getHeight = function getHeight(elem) {
  return elem?.offsetHeight || 0;
};
const getSwipeDirection = function getSwipeDirection(touchObject, verticalSwiping = false) {
  let xDist, yDist, r, swipeAngle;
  xDist = touchObject.startX - touchObject.curX;
  yDist = touchObject.startY - touchObject.curY;
  r = Math.atan2(yDist, xDist);
  swipeAngle = Math.round((r * 180) / Math.PI);
  if (swipeAngle < 0) {
    swipeAngle = 360 - Math.abs(swipeAngle);
  }
  if ((swipeAngle <= 45 && swipeAngle >= 0) || (swipeAngle <= 360 && swipeAngle >= 315)) {
    return "left";
  }
  if (swipeAngle >= 135 && swipeAngle <= 225) {
    return "right";
  }
  if (verticalSwiping === true) {
    if (swipeAngle >= 35 && swipeAngle <= 135) {
      return "up";
    } else {
      return "down";
    }
  }
  return "vertical";
};
const canGoNext = function canGoNext(spec) {
  let canGo = true;
  if (!spec.infinite) {
    if (spec.centerMode && spec.currentSlide >= spec.slideCount - 1) {
      canGo = false;
    } else if (
      spec.slideCount <= spec.slidesToShow ||
      spec.currentSlide >= spec.slideCount - spec.slidesToShow
    ) {
      canGo = false;
    }
  }
  return canGo;
};
const _extractObject = function extractObject(spec, keys) {
  const newObject = {};
  for (const key of keys) newObject[key] = spec[key];
  return newObject;
};
const sourceInitializedState = function sourceInitializedState(spec) {
  // spec also contains listRef, trackRef
  const slideCount = viewOps.Children.count(spec.children);
  const listNode = spec.listRef;
  const listWidth = Math.ceil(getWidth(listNode));
  const trackNode = spec.trackRef?.node;
  const trackWidth = Math.ceil(getWidth(trackNode));
  let slideWidth;
  if (!spec.vertical) {
    let centerPaddingAdj = spec.centerMode && parseInt(spec.centerPadding) * 2;
    if (typeof spec.centerPadding === "string" && spec.centerPadding.slice(-1) === "%") {
      centerPaddingAdj *= listWidth / 100;
    }
    slideWidth = Math.ceil((listWidth - centerPaddingAdj) / spec.slidesToShow);
  } else {
    slideWidth = listWidth;
  }
  const slideHeight = listNode && getHeight(listNode.querySelector('[data-index="0"]'));
  const listHeight = slideHeight * spec.slidesToShow;
  let currentSlide = spec.currentSlide === undefined ? spec.initialSlide : spec.currentSlide;
  if (spec.rtl && spec.currentSlide === undefined) {
    currentSlide = slideCount - 1 - spec.initialSlide;
  }
  let lazyLoadedList = spec.lazyLoadedList || [];
  const slidesToLoad = getOnDemandLazySlides(
    Object.assign(
      Object.assign({}, spec),
      {},
      {
        currentSlide: currentSlide,
        lazyLoadedList: lazyLoadedList,
      },
    ),
  );
  lazyLoadedList = lazyLoadedList.concat(slidesToLoad);
  const state = {
    slideCount: slideCount,
    slideWidth: slideWidth,
    listWidth: listWidth,
    trackWidth: trackWidth,
    currentSlide: currentSlide,
    slideHeight: slideHeight,
    listHeight: listHeight,
    lazyLoadedList: lazyLoadedList,
  };
  if (spec.autoplaying === null && spec.autoplay) {
    state["autoplaying"] = "playing";
  }
  return state;
};
const sourceSlideHandler = function sourceSlideHandler(spec) {
  const waitForAnimate = spec.waitForAnimate,
    animating = spec.animating,
    fade = spec.fade,
    infinite = spec.infinite,
    index = spec.index,
    slideCount = spec.slideCount,
    lazyLoad = spec.lazyLoad,
    currentSlide = spec.currentSlide,
    centerMode = spec.centerMode,
    slidesToScroll = spec.slidesToScroll,
    slidesToShow = spec.slidesToShow,
    useCSS = spec.useCSS;
  let lazyLoadedList = spec.lazyLoadedList;
  if (waitForAnimate && animating) return {};
  let animationSlide = index,
    finalSlide,
    animationLeft,
    finalLeft;
  let state = {},
    nextState = {};
  const targetSlide = infinite ? index : clamp(index, 0, slideCount - 1);
  if (fade) {
    if (!infinite && (index < 0 || index >= slideCount)) return {};
    if (index < 0) {
      animationSlide = index + slideCount;
    } else if (index >= slideCount) {
      animationSlide = index - slideCount;
    }
    if (lazyLoad && lazyLoadedList.indexOf(animationSlide) < 0) {
      lazyLoadedList = lazyLoadedList.concat(animationSlide);
    }
    state = {
      animating: true,
      currentSlide: animationSlide,
      lazyLoadedList: lazyLoadedList,
      targetSlide: animationSlide,
    };
    nextState = {
      animating: false,
      targetSlide: animationSlide,
    };
  } else {
    finalSlide = animationSlide;
    if (animationSlide < 0) {
      finalSlide = animationSlide + slideCount;
      if (!infinite) finalSlide = 0;
      else if (slideCount % slidesToScroll !== 0)
        finalSlide = slideCount - (slideCount % slidesToScroll);
    } else if (!canGoNext(spec) && animationSlide > currentSlide) {
      animationSlide = finalSlide = currentSlide;
    } else if (centerMode && animationSlide >= slideCount) {
      animationSlide = infinite ? slideCount : slideCount - 1;
      finalSlide = infinite ? 0 : slideCount - 1;
    } else if (animationSlide >= slideCount) {
      finalSlide = animationSlide - slideCount;
      if (!infinite) finalSlide = slideCount - slidesToShow;
      else if (slideCount % slidesToScroll !== 0) finalSlide = 0;
    }
    if (!infinite && animationSlide + slidesToShow >= slideCount) {
      finalSlide = slideCount - slidesToShow;
    }
    animationLeft = sourceGetTrackLeft(
      Object.assign(
        Object.assign({}, spec),
        {},
        {
          slideIndex: animationSlide,
        },
      ),
    );
    finalLeft = sourceGetTrackLeft(
      Object.assign(
        Object.assign({}, spec),
        {},
        {
          slideIndex: finalSlide,
        },
      ),
    );
    if (!infinite) {
      if (animationLeft === finalLeft) animationSlide = finalSlide;
      animationLeft = finalLeft;
    }
    if (lazyLoad) {
      lazyLoadedList = lazyLoadedList.concat(
        getOnDemandLazySlides(
          Object.assign(
            Object.assign({}, spec),
            {},
            {
              currentSlide: animationSlide,
            },
          ),
        ),
      );
    }
    if (!useCSS) {
      state = {
        currentSlide: finalSlide,
        trackStyle: getTrackCSS(
          Object.assign(
            Object.assign({}, spec),
            {},
            {
              left: finalLeft,
            },
          ),
        ),
        lazyLoadedList: lazyLoadedList,
        targetSlide: targetSlide,
      };
    } else {
      state = {
        animating: true,
        currentSlide: finalSlide,
        trackStyle: getTrackAnimateCSS(
          Object.assign(
            Object.assign({}, spec),
            {},
            {
              left: animationLeft,
            },
          ),
        ),
        lazyLoadedList: lazyLoadedList,
        targetSlide: targetSlide,
      };
      nextState = {
        animating: false,
        currentSlide: finalSlide,
        trackStyle: getTrackCSS(
          Object.assign(
            Object.assign({}, spec),
            {},
            {
              left: finalLeft,
            },
          ),
        ),
        swipeLeft: null,
        targetSlide: targetSlide,
      };
    }
  }
  return {
    state: state,
    nextState: nextState,
  };
};
const changeSlide = function changeSlide(spec, options) {
  let indexOffset, previousInt, slideOffset, unevenOffset, targetSlide;
  const slidesToScroll = spec.slidesToScroll,
    slidesToShow = spec.slidesToShow,
    slideCount = spec.slideCount,
    currentSlide = spec.currentSlide,
    previousTargetSlide = spec.targetSlide,
    lazyLoad = spec.lazyLoad,
    infinite = spec.infinite;
  unevenOffset = slideCount % slidesToScroll !== 0;
  indexOffset = unevenOffset ? 0 : (slideCount - currentSlide) % slidesToScroll;
  if (options.message === "previous") {
    slideOffset = indexOffset === 0 ? slidesToScroll : slidesToShow - indexOffset;
    targetSlide = currentSlide - slideOffset;
    if (lazyLoad && !infinite) {
      previousInt = currentSlide - slideOffset;
      targetSlide = previousInt === -1 ? slideCount - 1 : previousInt;
    }
    if (!infinite) {
      targetSlide = previousTargetSlide - slidesToScroll;
    }
  } else if (options.message === "next") {
    slideOffset = indexOffset === 0 ? slidesToScroll : indexOffset;
    targetSlide = currentSlide + slideOffset;
    if (lazyLoad && !infinite) {
      targetSlide = ((currentSlide + slidesToScroll) % slideCount) + indexOffset;
    }
    if (!infinite) {
      targetSlide = previousTargetSlide + slidesToScroll;
    }
  } else if (options.message === "dots") {
    // Click on dots
    targetSlide = options.index * options.slidesToScroll;
  } else if (options.message === "children") {
    // Click on the slides
    targetSlide = options.index;
    if (infinite) {
      const direction = siblingDirection(
        Object.assign(
          Object.assign({}, spec),
          {},
          {
            targetSlide: targetSlide,
          },
        ),
      );
      if (targetSlide > options.currentSlide && direction === "left") {
        targetSlide = targetSlide - slideCount;
      } else if (targetSlide < options.currentSlide && direction === "right") {
        targetSlide = targetSlide + slideCount;
      }
    }
  } else if (options.message === "index") {
    targetSlide = Number(options.index);
  }
  return targetSlide;
};
const keyHandler = function keyHandler(e, accessibility, rtl) {
  if (e.target.tagName.match("TEXTAREA|INPUT|SELECT") || !accessibility) return "";
  if (e.keyCode === 37) return rtl ? "next" : "previous";
  if (e.keyCode === 39) return rtl ? "previous" : "next";
  return "";
};
const swipeStart = function swipeStart(e, swipe, draggable) {
  e.target.tagName === "IMG" && safePreventDefault(e);
  if (!swipe || (!draggable && e.type.indexOf("mouse") !== -1)) return "";
  return {
    dragging: true,
    touchObject: {
      startX: e.touches ? e.touches[0].pageX : e.clientX,
      startY: e.touches ? e.touches[0].pageY : e.clientY,
      curX: e.touches ? e.touches[0].pageX : e.clientX,
      curY: e.touches ? e.touches[0].pageY : e.clientY,
    },
  };
};
const sourceSwipeMove = function sourceSwipeMove(e, spec) {
  // spec also contains, trackRef and slideIndex
  const scrolling = spec.scrolling,
    animating = spec.animating,
    vertical = spec.vertical,
    swipeToSlide = spec.swipeToSlide,
    verticalSwiping = spec.verticalSwiping,
    rtl = spec.rtl,
    currentSlide = spec.currentSlide,
    edgeFriction = spec.edgeFriction,
    edgeDragged = spec.edgeDragged,
    onEdge = spec.onEdge,
    swiped = spec.swiped,
    swiping = spec.swiping,
    slideCount = spec.slideCount,
    slidesToScroll = spec.slidesToScroll,
    infinite = spec.infinite,
    touchObject = spec.touchObject,
    swipeEvent = spec.swipeEvent,
    listHeight = spec.listHeight,
    listWidth = spec.listWidth;
  if (scrolling) return;
  if (animating) return safePreventDefault(e);
  if (vertical && swipeToSlide && verticalSwiping) safePreventDefault(e);
  let swipeLeft,
    state = {};
  const curLeft = sourceGetTrackLeft(spec);
  touchObject.curX = e.touches ? e.touches[0].pageX : e.clientX;
  touchObject.curY = e.touches ? e.touches[0].pageY : e.clientY;
  touchObject.swipeLength = Math.round(Math.sqrt((touchObject.curX - touchObject.startX) ** 2));
  const verticalSwipeLength = Math.round(Math.sqrt((touchObject.curY - touchObject.startY) ** 2));
  if (!verticalSwiping && !swiping && verticalSwipeLength > 10) {
    return {
      scrolling: true,
    };
  }
  if (verticalSwiping) touchObject.swipeLength = verticalSwipeLength;
  let positionOffset = (!rtl ? 1 : -1) * (touchObject.curX > touchObject.startX ? 1 : -1);
  if (verticalSwiping) positionOffset = touchObject.curY > touchObject.startY ? 1 : -1;
  const dotCount = Math.ceil(slideCount / slidesToScroll);
  const swipeDirection = getSwipeDirection(spec.touchObject, verticalSwiping);
  let touchSwipeLength = touchObject.swipeLength;
  if (!infinite) {
    if (
      (currentSlide === 0 && (swipeDirection === "right" || swipeDirection === "down")) ||
      (currentSlide + 1 >= dotCount && (swipeDirection === "left" || swipeDirection === "up")) ||
      (!canGoNext(spec) && (swipeDirection === "left" || swipeDirection === "up"))
    ) {
      touchSwipeLength = touchObject.swipeLength * edgeFriction;
      if (edgeDragged === false && onEdge) {
        onEdge(swipeDirection);
        state["edgeDragged"] = true;
      }
    }
  }
  if (!swiped && swipeEvent) {
    swipeEvent(swipeDirection);
    state["swiped"] = true;
  }
  if (!vertical) {
    if (!rtl) {
      swipeLeft = curLeft + touchSwipeLength * positionOffset;
    } else {
      swipeLeft = curLeft - touchSwipeLength * positionOffset;
    }
  } else {
    swipeLeft = curLeft + touchSwipeLength * (listHeight / listWidth) * positionOffset;
  }
  if (verticalSwiping) {
    swipeLeft = curLeft + touchSwipeLength * positionOffset;
  }
  state = Object.assign(
    Object.assign({}, state),
    {},
    {
      touchObject: touchObject,
      swipeLeft: swipeLeft,
      trackStyle: getTrackCSS(
        Object.assign(
          Object.assign({}, spec),
          {},
          {
            left: swipeLeft,
          },
        ),
      ),
    },
  );
  if (
    Math.abs(touchObject.curX - touchObject.startX) <
    Math.abs(touchObject.curY - touchObject.startY) * 0.8
  ) {
    return state;
  }
  if (touchObject.swipeLength > 10) {
    state["swiping"] = true;
    safePreventDefault(e);
  }
  return state;
};
const sourceSwipeEnd = function sourceSwipeEnd(e, spec) {
  const dragging = spec.dragging,
    swipe = spec.swipe,
    touchObject = spec.touchObject,
    listWidth = spec.listWidth,
    touchThreshold = spec.touchThreshold,
    verticalSwiping = spec.verticalSwiping,
    listHeight = spec.listHeight,
    swipeToSlide = spec.swipeToSlide,
    scrolling = spec.scrolling,
    onSwipe = spec.onSwipe,
    targetSlide = spec.targetSlide,
    currentSlide = spec.currentSlide,
    infinite = spec.infinite;
  if (!dragging) {
    if (swipe) safePreventDefault(e);
    return {};
  }
  const minSwipe = verticalSwiping ? listHeight / touchThreshold : listWidth / touchThreshold;
  const swipeDirection = getSwipeDirection(touchObject, verticalSwiping);
  // reset the state of touch related state variables.
  const state = {
    dragging: false,
    edgeDragged: false,
    scrolling: false,
    swiping: false,
    swiped: false,
    swipeLeft: null,
    touchObject: {},
  };
  if (scrolling) {
    return state;
  }
  if (!touchObject.swipeLength) {
    return state;
  }
  if (touchObject.swipeLength > minSwipe) {
    safePreventDefault(e);
    if (onSwipe) {
      onSwipe(swipeDirection);
    }
    let slideCount, newSlide;
    const activeSlide = infinite ? currentSlide : targetSlide;
    switch (swipeDirection) {
      case "left":
      case "up":
        newSlide = activeSlide + sourceGetSlideCount(spec);
        slideCount = swipeToSlide ? checkNavigable(spec, newSlide) : newSlide;
        state["currentDirection"] = 0;
        break;
      case "right":
      case "down":
        newSlide = activeSlide - sourceGetSlideCount(spec);
        slideCount = swipeToSlide ? checkNavigable(spec, newSlide) : newSlide;
        state["currentDirection"] = 1;
        break;
      default:
        slideCount = activeSlide;
    }
    state["triggerSlideHandler"] = slideCount;
  } else {
    // Adjust the track back to it's original position.
    const currentLeft = sourceGetTrackLeft(spec);
    state["trackStyle"] = getTrackAnimateCSS(
      Object.assign(
        Object.assign({}, spec),
        {},
        {
          left: currentLeft,
        },
      ),
    );
  }
  return state;
};
const getNavigableIndexes = function getNavigableIndexes(spec) {
  const max = spec.infinite ? spec.slideCount * 2 : spec.slideCount;
  let breakpoint = spec.infinite ? spec.slidesToShow * -1 : 0;
  let counter = spec.infinite ? spec.slidesToShow * -1 : 0;
  const indexes = [];
  while (breakpoint < max) {
    indexes.push(breakpoint);
    breakpoint = counter + spec.slidesToScroll;
    counter += Math.min(spec.slidesToScroll, spec.slidesToShow);
  }
  return indexes;
};
const checkNavigable = function checkNavigable(spec, index) {
  const navigables = getNavigableIndexes(spec);
  let prevNavigable = 0;
  if (index > navigables[navigables.length - 1]) {
    index = navigables[navigables.length - 1];
  } else {
    for (const n in navigables) {
      if (index < navigables[n]) {
        index = prevNavigable;
        break;
      }
      prevNavigable = navigables[n];
    }
  }
  return index;
};
const sourceGetSlideCount = function sourceGetSlideCount(spec) {
  const centerOffset = spec.centerMode ? spec.slideWidth * Math.floor(spec.slidesToShow / 2) : 0;
  if (spec.swipeToSlide) {
    let swipedSlide;
    const slickList = spec.listRef;
    const slides = slickList.querySelectorAll?.(".slick-slide") || [];
    Array.from(slides).every((slide) => {
      if (!spec.vertical) {
        if (slide.offsetLeft - centerOffset + getWidth(slide) / 2 > spec.swipeLeft * -1) {
          swipedSlide = slide;
          return false;
        }
      } else {
        if (slide.offsetTop + getHeight(slide) / 2 > spec.swipeLeft * -1) {
          swipedSlide = slide;
          return false;
        }
      }
      return true;
    });
    if (!swipedSlide) {
      return 0;
    }
    const currentIndex =
      spec.rtl === true ? spec.slideCount - spec.currentSlide : spec.currentSlide;
    const slidesTraversed = Math.abs(swipedSlide.dataset.index - currentIndex) || 1;
    return slidesTraversed;
  } else {
    return spec.slidesToScroll;
  }
};
const checkSpecKeys = function checkSpecKeys(spec, keysArray) {
  return keysArray.reduce((value, key) => value && Object.hasOwn(spec, key), true)
    ? null
    : console.error("Keys Missing:", spec);
};
const getTrackCSS = function getTrackCSS(spec) {
  checkSpecKeys(spec, ["left", "variableWidth", "slideCount", "slidesToShow", "slideWidth"]);
  let trackWidth, trackHeight;
  if (!spec.vertical) {
    trackWidth = getTotalSlides(spec) * spec.slideWidth;
  } else {
    const trackChildren = spec.unslick ? spec.slideCount : spec.slideCount + 2 * spec.slidesToShow;
    trackHeight = trackChildren * spec.slideHeight;
  }
  let style = {
    opacity: 1,
    transition: "",
    WebkitTransition: "",
  };
  if (spec.useTransform) {
    const WebkitTransform = !spec.vertical
      ? `translate3d(${spec.left}px, 0px, 0px)`
      : `translate3d(0px, ${spec.left}px, 0px)`;
    const transform = !spec.vertical
      ? `translate3d(${spec.left}px, 0px, 0px)`
      : `translate3d(0px, ${spec.left}px, 0px)`;
    const msTransform = !spec.vertical
      ? `translateX(${spec.left}px)`
      : `translateY(${spec.left}px)`;
    style = Object.assign(
      Object.assign({}, style),
      {},
      {
        WebkitTransform: WebkitTransform,
        transform: transform,
        msTransform: msTransform,
      },
    );
  } else {
    if (spec.vertical) {
      style["top"] = spec.left;
    } else {
      style["left"] = spec.left;
    }
  }
  if (spec.fade)
    style = {
      opacity: 1,
    };
  if (trackWidth) style.width = trackWidth;
  if (trackHeight) style.height = trackHeight;
  // Fallback for IE8
  if (window && !window.addEventListener && window.attachEvent) {
    if (!spec.vertical) {
      style.marginLeft = `${spec.left}px`;
    } else {
      style.marginTop = `${spec.left}px`;
    }
  }
  return style;
};
const getTrackAnimateCSS = function getTrackAnimateCSS(spec) {
  checkSpecKeys(spec, [
    "left",
    "variableWidth",
    "slideCount",
    "slidesToShow",
    "slideWidth",
    "speed",
    "cssEase",
  ]);
  const style = getTrackCSS(spec);
  // useCSS is true by default so it can be undefined
  if (spec.useTransform) {
    style.WebkitTransition = `-webkit-transform ${spec.speed}ms ${spec.cssEase}`;
    style.transition = `transform ${spec.speed}ms ${spec.cssEase}`;
  } else {
    if (spec.vertical) {
      style.transition = `top ${spec.speed}ms ${spec.cssEase}`;
    } else {
      style.transition = `left ${spec.speed}ms ${spec.cssEase}`;
    }
  }
  return style;
};
const sourceGetTrackLeft = function sourceGetTrackLeft(spec) {
  if (spec.unslick) {
    return 0;
  }
  checkSpecKeys(spec, [
    "slideIndex",
    "trackRef",
    "infinite",
    "centerMode",
    "slideCount",
    "slidesToShow",
    "slidesToScroll",
    "slideWidth",
    "listWidth",
    "variableWidth",
    "slideHeight",
  ]);
  const slideIndex = spec.slideIndex,
    trackRef = spec.trackRef,
    infinite = spec.infinite,
    centerMode = spec.centerMode,
    slideCount = spec.slideCount,
    slidesToShow = spec.slidesToShow,
    slidesToScroll = spec.slidesToScroll,
    slideWidth = spec.slideWidth,
    listWidth = spec.listWidth,
    variableWidth = spec.variableWidth,
    slideHeight = spec.slideHeight,
    fade = spec.fade,
    vertical = spec.vertical;
  let slideOffset = 0;
  let targetLeft;
  let targetSlide;
  let verticalOffset = 0;
  if (fade || spec.slideCount === 1) {
    return 0;
  }
  let slidesToOffset = 0;
  if (infinite) {
    slidesToOffset = -getPreClones(spec); // bring active slide to the beginning of visual area
    // if next scroll doesn't have enough children, just reach till the end of original slides instead of shifting slidesToScroll children
    if (slideCount % slidesToScroll !== 0 && slideIndex + slidesToScroll > slideCount) {
      slidesToOffset = -(slideIndex > slideCount
        ? slidesToShow - (slideIndex - slideCount)
        : slideCount % slidesToScroll);
    }
    // shift current slide to center of the frame
    if (centerMode) {
      slidesToOffset += parseInt(slidesToShow / 2);
    }
  } else {
    if (slideCount % slidesToScroll !== 0 && slideIndex + slidesToScroll > slideCount) {
      slidesToOffset = slidesToShow - (slideCount % slidesToScroll);
    }
    if (centerMode) {
      slidesToOffset = parseInt(slidesToShow / 2);
    }
  }
  slideOffset = slidesToOffset * slideWidth;
  verticalOffset = slidesToOffset * slideHeight;
  if (!vertical) {
    targetLeft = slideIndex * slideWidth * -1 + slideOffset;
  } else {
    targetLeft = slideIndex * slideHeight * -1 + verticalOffset;
  }
  if (variableWidth === true) {
    let targetSlideIndex;
    const trackElem = trackRef?.node;
    targetSlideIndex = slideIndex + getPreClones(spec);
    targetSlide = trackElem?.childNodes[targetSlideIndex];
    targetLeft = targetSlide ? targetSlide.offsetLeft * -1 : 0;
    if (centerMode === true) {
      targetSlideIndex = infinite ? slideIndex + getPreClones(spec) : slideIndex;
      targetSlide = trackElem?.children[targetSlideIndex];
      targetLeft = 0;
      for (let slide = 0; slide < targetSlideIndex; slide++) {
        targetLeft -= trackElem?.children[slide]?.offsetWidth;
      }
      targetLeft -= parseInt(spec.centerPadding);
      targetLeft += targetSlide && (listWidth - targetSlide.offsetWidth) / 2;
    }
  }
  return targetLeft;
};
const getPreClones = function getPreClones(spec) {
  if (spec.unslick || !spec.infinite) {
    return 0;
  }
  if (spec.variableWidth) {
    return spec.slideCount;
  }
  return spec.slidesToShow + (spec.centerMode ? 1 : 0);
};
const getPostClones = function getPostClones(spec) {
  if (spec.unslick || !spec.infinite) {
    return 0;
  }
  if (spec.variableWidth) {
    return spec.slideCount;
  }
  return spec.slidesToShow + (spec.centerMode ? 1 : 0);
};
const getTotalSlides = function getTotalSlides(spec) {
  return spec.slideCount === 1 ? 1 : getPreClones(spec) + spec.slideCount + getPostClones(spec);
};
const siblingDirection = function siblingDirection(spec) {
  if (spec.targetSlide > spec.currentSlide) {
    if (spec.targetSlide > spec.currentSlide + slidesOnRight(spec)) {
      return "left";
    }
    return "right";
  } else {
    if (spec.targetSlide < spec.currentSlide - slidesOnLeft(spec)) {
      return "right";
    }
    return "left";
  }
};
const slidesOnRight = function slidesOnRight(_ref) {
  const slidesToShow = _ref.slidesToShow,
    centerMode = _ref.centerMode,
    rtl = _ref.rtl,
    centerPadding = _ref.centerPadding;
  // returns no of slides on the right of active slide
  if (centerMode) {
    let right = (slidesToShow - 1) / 2 + 1;
    if (parseInt(centerPadding) > 0) right += 1;
    if (rtl && slidesToShow % 2 === 0) right += 1;
    return right;
  }
  if (rtl) {
    return 0;
  }
  return slidesToShow - 1;
};
const slidesOnLeft = function slidesOnLeft(_ref2) {
  const slidesToShow = _ref2.slidesToShow,
    centerMode = _ref2.centerMode,
    rtl = _ref2.rtl,
    centerPadding = _ref2.centerPadding;
  // returns no of slides on the left of active slide
  if (centerMode) {
    let left = (slidesToShow - 1) / 2 + 1;
    if (parseInt(centerPadding) > 0) left += 1;
    if (!rtl && slidesToShow % 2 === 0) left += 1;
    return left;
  }
  if (rtl) {
    return slidesToShow - 1;
  }
  return 0;
};
const _canUseDOM = function canUseDOM() {
  return !!window?.document?.createElement;
};
const validSettings = Object.keys(defaultProps);
function filterSettings(settings) {
  return validSettings.reduce((acc, settingName) => {
    if (Object.hasOwn(settings, settingName)) {
      acc[settingName] = settings[settingName];
    }
    return acc;
  }, {});
}
const getSlideClasses = function getSlideClasses(spec) {
  let slickActive, slickCenter, slickCloned;
  let centerOffset, index;
  if (spec.rtl) {
    index = spec.slideCount - 1 - spec.index;
  } else {
    index = spec.index;
  }
  slickCloned = index < 0 || index >= spec.slideCount;
  if (spec.centerMode) {
    centerOffset = Math.floor(spec.slidesToShow / 2);
    slickCenter = (index - spec.currentSlide) % spec.slideCount === 0;
    if (index > spec.currentSlide - centerOffset - 1 && index <= spec.currentSlide + centerOffset) {
      slickActive = true;
    }
  } else {
    slickActive = spec.currentSlide <= index && index < spec.currentSlide + spec.slidesToShow;
  }
  let focusedSlide;
  if (spec.targetSlide < 0) {
    focusedSlide = spec.targetSlide + spec.slideCount;
  } else if (spec.targetSlide >= spec.slideCount) {
    focusedSlide = spec.targetSlide - spec.slideCount;
  } else {
    focusedSlide = spec.targetSlide;
  }
  const slickCurrent = index === focusedSlide;
  return {
    "slick-slide": true,
    "slick-active": slickActive,
    "slick-center": slickCenter,
    "slick-cloned": slickCloned,
    "slick-current": slickCurrent, // dubious in case of RTL
  };
};
const getSlideStyle = function getSlideStyle(spec) {
  const style = {};
  if (spec.variableWidth === undefined || spec.variableWidth === false) {
    style.width = spec.slideWidth;
  }
  if (spec.fade) {
    style.position = "relative";
    if (spec.vertical && spec.slideHeight) {
      style.top = -spec.index * parseInt(spec.slideHeight);
    } else {
      style.left = -spec.index * parseInt(spec.slideWidth);
    }
    style.opacity = spec.currentSlide === spec.index ? 1 : 0;
    style.zIndex = spec.currentSlide === spec.index ? 999 : 998;
    if (spec.useCSS) {
      style.transition =
        "opacity " +
        spec.speed +
        "ms " +
        spec.cssEase +
        ", " +
        "visibility " +
        spec.speed +
        "ms " +
        spec.cssEase;
    }
  }
  return style;
};
const getKey = function getKey(child, fallbackKey) {
  return `${child.key}-${fallbackKey}`;
};
const renderSlides = function renderSlides(spec) {
  let key;
  const slides = [];
  const preCloneSlides = [];
  const postCloneSlides = [];
  const childrenCount = viewOps.Children.count(spec.children);
  const startIndex = lazyStartIndex(spec);
  const endIndex = lazyEndIndex(spec);
  viewOps.Children.forEach(spec.children, (elem, index) => {
    let child;
    const childOnClickOptions = {
      message: "children",
      index: index,
      slidesToScroll: spec.slidesToScroll,
      currentSlide: spec.currentSlide,
    };
    // in case of lazyLoad, whether or not we want to fetch the slide
    if (!spec.lazyLoad || (spec.lazyLoad && spec.lazyLoadedList.indexOf(index) >= 0)) {
      child = elem;
    } else {
      child = viewOps.createElement("div", null);
    }
    const childStyle = getSlideStyle(
      Object.assign(
        Object.assign({}, spec),
        {},
        {
          index: index,
        },
      ),
    );
    const slideClass = child.props.className || "";
    let slideClasses = getSlideClasses(
      Object.assign(
        Object.assign({}, spec),
        {},
        {
          index: index,
        },
      ),
    );
    // push a cloned element of the desired slide
    slides.push(
      viewOps.cloneElement(child, {
        key: `original${getKey(child, index)}`,
        "data-index": index,
        className: slideClassesText(slideClasses, slideClass),
        tabIndex: "-1",
        "aria-hidden": !slideClasses["slick-active"],
        style: Object.assign(
          Object.assign(
            {
              outline: "none",
            },
            child.props.style || {},
          ),
          childStyle,
        ),
        onClick: function onClick(e) {
          child.props?.onClick?.(e);
          if (spec.focusOnSelect) {
            spec.focusOnSelect(childOnClickOptions);
          }
        },
      }),
    );
    // if slide needs to be precloned or postcloned
    if (spec.infinite && childrenCount > 1 && spec.fade === false && !spec.unslick) {
      const preCloneNo = childrenCount - index;
      if (preCloneNo <= getPreClones(spec)) {
        key = -preCloneNo;
        if (key >= startIndex) {
          child = elem;
        }
        slideClasses = getSlideClasses(
          Object.assign(
            Object.assign({}, spec),
            {},
            {
              index: key,
            },
          ),
        );
        preCloneSlides.push(
          viewOps.cloneElement(child, {
            key: `precloned${getKey(child, key)}`,
            "data-index": key,
            tabIndex: "-1",
            className: slideClassesText(slideClasses, slideClass),
            "aria-hidden": !slideClasses["slick-active"],
            style: Object.assign(Object.assign({}, child.props.style || {}), childStyle),
            onClick: function onClick(e) {
              child.props?.onClick?.(e);
              if (spec.focusOnSelect) {
                spec.focusOnSelect(childOnClickOptions);
              }
            },
          }),
        );
      }
      if (index < getPostClones(spec)) {
        key = childrenCount + index;
        if (key < endIndex) {
          child = elem;
        }
        slideClasses = getSlideClasses(
          Object.assign(
            Object.assign({}, spec),
            {},
            {
              index: key,
            },
          ),
        );
        postCloneSlides.push(
          viewOps.cloneElement(child, {
            key: `postcloned${getKey(child, key)}`,
            "data-index": key,
            tabIndex: "-1",
            className: slideClassesText(slideClasses, slideClass),
            "aria-hidden": !slideClasses["slick-active"],
            style: Object.assign(Object.assign({}, child.props.style || {}), childStyle),
            onClick: function onClick(e) {
              child.props?.onClick?.(e);
              if (spec.focusOnSelect) {
                spec.focusOnSelect(childOnClickOptions);
              }
            },
          }),
        );
      }
    }
  });
  if (spec.rtl) {
    return preCloneSlides.concat(slides, postCloneSlides).reverse();
  } else {
    return preCloneSlides.concat(slides, postCloneSlides);
  }
};
const getDotCount = function getDotCount(spec) {
  let dots;
  if (spec.infinite) {
    dots = Math.ceil(spec.slideCount / spec.slidesToScroll);
  } else {
    dots = Math.ceil((spec.slideCount - spec.slidesToShow) / spec.slidesToScroll) + 1;
  }
  return dots;
};

export {
  canGoNext,
  changeSlide,
  checkNavigable,
  getDotCount,
  getNavigableIndexes,
  getOnDemandLazySlides,
  getPostClones,
  getPreClones,
  getRequiredLazySlides,
  getSlideClasses,
  getSlideStyle,
  getSwipeDirection,
  getTotalSlides,
  getTrackAnimateCSS,
  getTrackCSS,
  keyHandler,
  lazyEndIndex,
  lazyStartIndex,
  siblingDirection,
  swipeStart,
};
export function initializedState(spec, metrics) {
  return sourceInitializedState(measured(spec, metrics));
}
export function slideHandler(spec, metrics) {
  return sourceSlideHandler(measured(spec, metrics));
}
export function getTrackLeft(spec, metrics) {
  return sourceGetTrackLeft(measured(spec, metrics));
}
export function getSlideCount(spec, metrics) {
  return sourceGetSlideCount(measured(spec, metrics));
}
export function swipeMove(event, spec, metrics) {
  return sourceSwipeMove(event, measured(spec, metrics));
}
export function swipeEnd(event, spec, metrics) {
  return sourceSwipeEnd(event, measured(spec, metrics));
}
export function ssrInit(props, state) {
  const _this = {
    props: {
      ...props,
      children: childrenOf(props.children === undefined ? props.slideCount : props.children),
    },
    state,
  };
  return (() => {
    if (_this.props.variableWidth) {
      let _trackWidth = 0,
        _trackLeft = 0;
      const childrenWidths = [];
      const preClones = getPreClones(
        Object.assign(
          Object.assign(Object.assign({}, _this.props), _this.state),
          {},
          {
            slideCount: _this.props.children.length,
          },
        ),
      );
      const postClones = getPostClones(
        Object.assign(
          Object.assign(Object.assign({}, _this.props), _this.state),
          {},
          {
            slideCount: _this.props.children.length,
          },
        ),
      );
      _this.props.children.forEach((child) => {
        childrenWidths.push(child.props.style.width);
        _trackWidth += child.props.style.width;
      });
      for (let i = 0; i < preClones; i++) {
        _trackLeft += childrenWidths[childrenWidths.length - 1 - i];
        _trackWidth += childrenWidths[childrenWidths.length - 1 - i];
      }
      for (let _i = 0; _i < postClones; _i++) {
        _trackWidth += childrenWidths[_i];
      }
      for (let _i2 = 0; _i2 < _this.state.currentSlide; _i2++) {
        _trackLeft += childrenWidths[_i2];
      }
      const _trackStyle = {
        width: `${_trackWidth}px`,
        left: `${-_trackLeft}px`,
      };
      if (_this.props.centerMode) {
        const currentWidth = "".concat(childrenWidths[_this.state.currentSlide], "px");
        _trackStyle.left = "calc("
          .concat(_trackStyle.left, " + (100% - ")
          .concat(currentWidth, ") / 2 ) ");
      }
      return {
        trackStyle: _trackStyle,
      };
    }
    const childrenCount = viewOps.Children.count(_this.props.children);
    const spec = Object.assign(
      Object.assign(Object.assign({}, _this.props), _this.state),
      {},
      {
        slideCount: childrenCount,
      },
    );
    const slideCount = getPreClones(spec) + getPostClones(spec) + childrenCount;
    const trackWidth = (100 / _this.props.slidesToShow) * slideCount;
    const slideWidth = 100 / slideCount;
    let trackLeft =
      (-slideWidth * (getPreClones(spec) + _this.state.currentSlide) * trackWidth) / 100;
    if (_this.props.centerMode) {
      trackLeft += (100 - (slideWidth * trackWidth) / 100) / 2;
    }
    const trackStyle = {
      width: `${trackWidth}%`,
      left: `${trackLeft}%`,
    };
    return {
      slideWidth: `${slideWidth}%`,
      trackStyle: trackStyle,
    };
  })();
}
export function sliderSettings(raw, children, breakpoint = null) {
  return function render() {
    let settings;
    let newProps;
    if (this.state.breakpoint) {
      newProps = this.props.responsive.filter((resp) => resp.breakpoint === this.state.breakpoint);
      settings =
        newProps[0].settings === "unslick"
          ? "unslick"
          : Object.assign(
              Object.assign(Object.assign({}, defaultProps), this.props),
              newProps[0].settings,
            );
    } else {
      settings = Object.assign(Object.assign({}, defaultProps), this.props);
    }
    // force scrolling by one if centerMode is on
    if (settings.centerMode) {
      settings.slidesToScroll = 1;
    }
    // force showing one slide and scrolling by one if the fade mode is on
    if (settings.fade) {
      settings.slidesToShow = 1;
      settings.slidesToScroll = 1;
    }
    // makes sure that children is an array, even when there is only 1 child
    let children = viewOps.Children.toArray(this.props.children);
    // Children may contain false or null, so we should filter them
    // children may also contain string filled with spaces (in certain cases where we use jsx strings)
    children = children.filter((child) => {
      if (typeof child === "string") {
        return !!child.trim();
      }
      return !!child;
    });
    // rows and slidesPerRow logic is handled here
    if (settings.variableWidth && (settings.rows > 1 || settings.slidesPerRow > 1)) {
      console.warn("variableWidth is not supported in case of rows > 1 or slidesPerRow > 1");
      settings.variableWidth = false;
    }
    const newChildren = [];
    let currentWidth = null;
    for (let i = 0; i < children.length; i += settings.rows * settings.slidesPerRow) {
      const newSlide = [];
      for (let j = i; j < i + settings.rows * settings.slidesPerRow; j += settings.slidesPerRow) {
        const row = [];
        for (let k = j; k < j + settings.slidesPerRow; k += 1) {
          if (settings.variableWidth && children[k].props.style) {
            currentWidth = children[k].props.style.width;
          }
          if (k >= children.length) break;
          row.push(
            viewOps.cloneElement(children[k], {
              key: 100 * i + 10 * j + k,
              tabIndex: -1,
              style: {
                width: "".concat(100 / settings.slidesPerRow, "%"),
                display: "inline-block",
              },
            }),
          );
        }
        newSlide.push(
          viewOps.createElement(
            "div",
            {
              key: 10 * i + j,
            },
            row,
          ),
        );
      }
      if (settings.variableWidth) {
        newChildren.push(
          viewOps.createElement(
            "div",
            {
              key: i,
              style: {
                width: currentWidth,
              },
            },
            newSlide,
          ),
        );
      } else {
        newChildren.push(
          viewOps.createElement(
            "div",
            {
              key: i,
            },
            newSlide,
          ),
        );
      }
    }
    if (settings === "unslick") {
      const _className = `regular slider ${this.props.className || ""}`;
      return {
        settings: settings === "unslick" ? settings : filterSettings(settings),
        groups: newChildren,
        children,
      };
    } else if (newChildren.length <= settings.slidesToShow) {
      settings.unslick = true;
    }
    return {
      settings: settings === "unslick" ? settings : filterSettings(settings),
      groups: newChildren,
      children,
    };
  }.call({ props: { ...raw, children: childrenOf(children) }, state: { breakpoint } });
}
export function slideDescriptors(spec) {
  const input = measured(spec),
    count = input.children.length;
  return renderSlides(input).map((child) => {
    const index = child.props["data-index"],
      sourceIndex = ((index % count) + count) % count;
    return {
      role: child.key.startsWith("precloned")
        ? "pre"
        : child.key.startsWith("postcloned")
          ? "post"
          : "original",
      sourceIndex,
      index,
      key: child.key,
      classes: child.props.className.split(/\s+/).filter(Boolean),
      ariaHidden: child.props["aria-hidden"],
      style: spec.variableWidth
        ? { ...child.props.style, width: input.children[sourceIndex].props.style?.width }
        : child.props.style,
      present: child.__prepared === true,
    };
  });
}
export function dots(spec) {
  const dotRecord = (leftBound, rightBound, className, options) => ({
    leftBound,
    rightBound,
    active: className === "slick-active",
    options,
  });
  return function render() {
    const _this$props = this.props,
      onMouseEnter = _this$props.onMouseEnter,
      onMouseOver = _this$props.onMouseOver,
      onMouseLeave = _this$props.onMouseLeave,
      infinite = _this$props.infinite,
      slidesToScroll = _this$props.slidesToScroll,
      slidesToShow = _this$props.slidesToShow,
      slideCount = _this$props.slideCount,
      currentSlide = _this$props.currentSlide;
    const dotCount = getDotCount({
      slideCount: slideCount,
      slidesToScroll: slidesToScroll,
      slidesToShow: slidesToShow,
      infinite: infinite,
    });
    const mouseEvents = {
      onMouseEnter: onMouseEnter,
      onMouseOver: onMouseOver,
      onMouseLeave: onMouseLeave,
    };
    let dots = [];
    for (let i = 0; i < dotCount; i++) {
      const _rightBound = (i + 1) * slidesToScroll - 1;
      const rightBound = infinite ? _rightBound : clamp(_rightBound, 0, slideCount - 1);
      const _leftBound = rightBound - (slidesToScroll - 1);
      const leftBound = infinite ? _leftBound : clamp(_leftBound, 0, slideCount - 1);
      const className = slideClassesText({
        "slick-active": infinite
          ? currentSlide >= leftBound && currentSlide <= rightBound
          : currentSlide === leftBound,
      });
      const dotOptions = {
        message: "dots",
        index: i,
        slidesToScroll: slidesToScroll,
        currentSlide: currentSlide,
      };
      const _onClick = this.clickHandler.bind(this, dotOptions);
      dots = dots.concat(dotRecord(leftBound, rightBound, className, dotOptions));
    }
    return viewOps.cloneElement(
      this.props.appendDots(dots),
      Object.assign(
        {
          className: this.props.dotsClass,
        },
        mouseEvents,
      ),
    );
  }.call({
    props: {
      ...spec,
      customPaging: defaultProps.customPaging,
      appendDots: defaultProps.appendDots,
    },
    clickHandler() {},
  }).props.children;
}
export function autoplay(spec, type, timerActive = false) {
  const result = { autoplaying: spec.autoplaying, clearInterval: false };
  const _this = {
    props: spec,
    state: { autoplaying: spec.autoplaying },
    autoplayTimer: timerActive ? 1 : null,
    play() {},
    setState(next) {
      Object.assign(this.state, next);
      result.autoplaying = this.state.autoplaying;
    },
  };
  const clearInterval = () => {
      result.clearInterval = true;
    },
    setInterval = (_play, interval) => {
      result.interval = interval;
      return 1;
    };
  ((playType) => {
    if (_this.autoplayTimer) {
      clearInterval(_this.autoplayTimer);
    }
    const autoplaying = _this.state.autoplaying;
    if (playType === "update") {
      if (autoplaying === "hovered" || autoplaying === "focused" || autoplaying === "paused") {
        return;
      }
    } else if (playType === "leave") {
      if (autoplaying === "paused" || autoplaying === "focused") {
        return;
      }
    } else if (playType === "blur") {
      if (autoplaying === "paused" || autoplaying === "hovered") {
        return;
      }
    }
    _this.autoplayTimer = setInterval(_this.play, _this.props.autoplaySpeed + 50);
    _this.setState({
      autoplaying: "playing",
    });
  })(type);
  return result;
}
export function pause(spec, type, timerActive = false) {
  const result = { autoplaying: spec.autoplaying, clearInterval: false };
  const _this = {
    props: spec,
    state: { autoplaying: spec.autoplaying },
    autoplayTimer: timerActive ? 1 : null,
    play() {},
    setState(next) {
      Object.assign(this.state, next);
      result.autoplaying = this.state.autoplaying;
    },
  };
  const clearInterval = () => {
      result.clearInterval = true;
    },
    _setInterval = (_play, interval) => {
      result.interval = interval;
      return 1;
    };
  ((pauseType) => {
    if (_this.autoplayTimer) {
      clearInterval(_this.autoplayTimer);
      _this.autoplayTimer = null;
    }
    const autoplaying = _this.state.autoplaying;
    if (pauseType === "paused") {
      _this.setState({
        autoplaying: "paused",
      });
    } else if (pauseType === "focused") {
      if (autoplaying === "hovered" || autoplaying === "playing") {
        _this.setState({
          autoplaying: "focused",
        });
      }
    } else {
      // pauseType  is 'hovered'
      if (autoplaying === "playing") {
        _this.setState({
          autoplaying: "hovered",
        });
      }
    }
  })(type);
  return result;
}
export function play(spec) {
  let index;
  const _this = {
    props: spec,
    state: spec,
    slideHandler(next) {
      index = next;
    },
  };
  const result = (() => {
    let nextIndex;
    if (_this.props.rtl) {
      nextIndex = _this.state.currentSlide - _this.props.slidesToScroll;
    } else {
      if (canGoNext(Object.assign(Object.assign({}, _this.props), _this.state))) {
        nextIndex = _this.state.currentSlide + _this.props.slidesToScroll;
      } else {
        return false;
      }
    }
    _this.slideHandler(nextIndex);
  })();
  return result === false ? false : index;
}
