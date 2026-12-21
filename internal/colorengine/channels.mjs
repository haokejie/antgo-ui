import { FastColor } from "./color.mjs";

const getRoundNumber = (value) => Math.round(Number(value || 0));
const convertHsb2Hsv = (color) => {
  if (color instanceof FastColor) {
    return color;
  }
  if (color && typeof color === "object" && "h" in color && "b" in color) {
    const { b, ...resets } = color;
    return {
      ...resets,
      v: b,
    };
  }
  if (typeof color === "string" && /hsb/.test(color)) {
    return color.replace(/hsb/, "hsv");
  }
  return color;
};
class Color extends FastColor {
  constructor(color) {
    super(convertHsb2Hsv(color));
  }
  toHsbString() {
    const hsb = this.toHsb();
    const saturation = getRoundNumber(hsb.s * 100);
    const lightness = getRoundNumber(hsb.b * 100);
    const hue = getRoundNumber(hsb.h);
    const alpha = hsb.a;
    const hsbString = `hsb(${hue}, ${saturation}%, ${lightness}%)`;
    const hsbaString = `hsba(${hue}, ${saturation}%, ${lightness}%, ${alpha.toFixed(alpha === 0 ? 0 : 2)})`;
    return alpha === 1 ? hsbString : hsbaString;
  }
  toHsb() {
    const { v, ...resets } = this.toHsv();
    return {
      ...resets,
      b: v,
      a: this.a,
    };
  }
}
const RcColor = Color;
const toHexFormat = (value, alpha) =>
  value?.replace(/[^0-9a-f]/gi, "").slice(0, alpha ? 8 : 6) || "";
const getHex = (value, alpha) => (value ? toHexFormat(value, alpha) : "");
class AggregationColor {
  constructor(color) {
    this.cleared = false;
    // Clone from another AggregationColor
    if (color instanceof AggregationColor) {
      this.metaColor = color.metaColor.clone();
      this.colors = color.colors?.map((info) => ({
        color: new AggregationColor(info.color),
        percent: info.percent,
      }));
      this.cleared = color.cleared;
      return;
    }
    const isArray = Array.isArray(color);
    if (isArray && color.length) {
      this.colors = color.map(({ color: c, percent }) => ({
        color: new AggregationColor(c),
        percent,
      }));
      this.metaColor = new RcColor(this.colors[0].color.metaColor);
    } else {
      this.metaColor = new RcColor(isArray ? "" : color);
    }
    if (!color || (isArray && !this.colors)) {
      this.metaColor = this.metaColor.setA(0);
      this.cleared = true;
    }
  }
  toHsb() {
    return this.metaColor.toHsb();
  }
  toHsbString() {
    return this.metaColor.toHsbString();
  }
  toHex() {
    return getHex(this.toHexString(), this.metaColor.a < 1);
  }
  toHexString() {
    return this.metaColor.toHexString();
  }
  toRgb() {
    return this.metaColor.toRgb();
  }
  toRgbString() {
    return this.metaColor.toRgbString();
  }
  isGradient() {
    return !!this.colors && !this.cleared;
  }
  getColors() {
    return (
      this.colors || [
        {
          color: this,
          percent: 0,
        },
      ]
    );
  }
  toCssString() {
    const { colors } = this;
    // CSS line-gradient
    if (colors) {
      const colorsStr = colors.map((c) => `${c.color.toRgbString()} ${c.percent}%`).join(", ");
      return `linear-gradient(90deg, ${colorsStr})`;
    }
    return this.metaColor.toRgbString();
  }
  equals(color) {
    if (!color || this.isGradient() !== color.isGradient()) {
      return false;
    }
    if (!this.isGradient()) {
      return this.toHexString() === color.toHexString();
    }
    return (
      this.colors.length === color.colors.length &&
      this.colors.every((c, i) => {
        const target = color.colors[i];
        return c.percent === target.percent && c.color.equals(target.color);
      })
    );
  }
}
const generateColor = (color) => {
  if (color instanceof AggregationColor) {
    return color;
  }
  return new AggregationColor(color);
};
const getColorAlpha = (color) => getRoundNumber(color.toHsb().a * 100);
/** Return the color whose `alpha` is 1 */
const genAlphaColor = (color, alpha) => {
  const rgba = color.toRgb();
  // Color from hsb input may get `rgb` is (0/0/0) when `hsb.b` is 0
  // So if rgb is empty, we should get from hsb
  if (!rgba.r && !rgba.g && !rgba.b) {
    const hsba = color.toHsb();
    hsba.a = alpha || 1;
    return generateColor(hsba);
  }
  rgba.a = alpha || 1;
  return generateColor(rgba);
};
/**
 * Get percent position color. e.g. [10%-#fff, 20%-#000], 15% => #888
 */
const getGradientPercentColor = (colors, percent) => {
  const filledColors = [
    {
      percent: 0,
      color: colors[0].color,
    },
  ].concat(Array.from(colors), [
    {
      percent: 100,
      color: colors[colors.length - 1].color,
    },
  ]);
  for (let i = 0; i < filledColors.length - 1; i += 1) {
    const startPtg = filledColors[i].percent;
    const endPtg = filledColors[i + 1].percent;
    const startColor = filledColors[i].color;
    const endColor = filledColors[i + 1].color;
    if (startPtg <= percent && percent <= endPtg) {
      const dist = endPtg - startPtg;
      if (dist === 0) {
        return startColor;
      }
      const ratio = ((percent - startPtg) / dist) * 100;
      const startRcColor = new RcColor(startColor);
      const endRcColor = new RcColor(endColor);
      return startRcColor.mix(endRcColor, ratio).toRgbString();
    }
  }
  // This will never reach
  /* istanbul ignore next */
  return "";
};

export {
  AggregationColor,
  genAlphaColor,
  generateColor,
  getColorAlpha,
  getGradientPercentColor,
  RcColor,
};
