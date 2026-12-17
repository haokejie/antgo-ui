import {
  AggregationColor,
  genAlphaColor,
  generateColor,
  getColorAlpha,
  getGradientPercentColor,
  RcColor,
} from "@antgo/color-native-source";
import { computedValue } from "../browser/shared/computed";
import { cacheFields, channels, decodeColor, plain, readColor } from "./snapshot.mjs";

export {
  AggregationColor,
  decodeColor,
  genAlphaColor,
  generateColor,
  getColorAlpha,
  getGradientPercentColor,
  RcColor,
  readColor,
};

export function snapshotColor(value) {
  if (
    value === null ||
    typeof value !== "object" ||
    value.metaColor === null ||
    typeof value.metaColor !== "object" ||
    typeof value.cleared !== "boolean" ||
    (value.colors !== undefined && !Array.isArray(value.colors))
  )
    throw Error("color: expected original AggregationColor data");
  const meta = Object.fromEntries(channels.map((channel) => [channel, value.metaColor[channel]]));
  for (const [key, field] of Object.entries(cacheFields))
    if (value.metaColor[field] !== undefined) meta[key] = value.metaColor[field];
  return readColor({
    version: 1,
    cleared: value.cleared,
    meta,
    ...(value.colors
      ? {
          colors: value.colors.map((stop) => ({
            color: snapshotColor(stop.color),
            percent: stop.percent,
          })),
        }
      : {}),
  });
}
function hydrate(value) {
  const color = Object.create(AggregationColor.prototype);
  // Restoring the original fields avoids both RGB rounding and a gradient
  // constructor replacing its independent meta color with the first stop.
  color.metaColor = Object.create(RcColor.prototype);
  color.metaColor.isValid = true;
  for (const channel of channels) color.metaColor[channel] = value.meta[channel];
  for (const [key, field] of Object.entries(cacheFields)) color.metaColor[field] = value.meta[key];
  color.cleared = value.cleared;
  if (value.colors)
    color.colors = value.colors.map((stop) => ({
      color: hydrate(stop.color),
      percent: stop.percent,
    }));
  return color;
}
export function restoreColor(value) {
  return hydrate(readColor(value));
}
function sourceInput(input) {
  if (plain(input) && Object.hasOwn(input, "version")) return restoreColor(input);
  if (Array.isArray(input))
    return input.map((stop) => ({ ...stop, color: sourceInput(stop.color) }));
  return input;
}
export function construct(input) {
  return snapshotColor(generateColor(sourceInput(input)));
}
export function describe(value) {
  const color = restoreColor(value);
  return {
    cleared: color.cleared,
    isGradient: color.isGradient(),
    hsb: color.toHsb(),
    rgb: color.toRgb(),
    hsl: color.metaColor.toHsl(),
    hex: color.toHex(),
    hexString: color.toHexString(),
    rgbString: color.toRgbString(),
    hsbString: color.toHsbString(),
    css: color.toCssString(),
    alphaPercent: getColorAlpha(color),
    colors: color
      .getColors()
      .map((stop) => ({ color: snapshotColor(stop.color), percent: stop.percent })),
  };
}
export function encodeColor(value) {
  return computedValue(value == null ? value : readColor(value));
}
export function constructEncoded(input) {
  return encodeColor(construct(input));
}
export function equal({ value, other }) {
  return restoreColor(value).equals(other == null ? other : restoreColor(other));
}
export function gradientAt({ colors, percent }) {
  return getGradientPercentColor(colors, percent);
}

export function describeEncoded(value) {
  const result = describe(decodeColor(value));
  return {
    ...result,
    colors: result.colors.map((stop) => ({
      color: encodeColor(stop.color),
      percent: stop.percent,
    })),
  };
}
export function gradientEncoded(stops) {
  if (!Array.isArray(stops)) throw Error("color: gradient requires stops");
  return constructEncoded(
    stops.map((stop) => ({ color: decodeColor(stop.color), percent: stop.percent })),
  );
}
