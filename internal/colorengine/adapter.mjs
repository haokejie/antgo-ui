import {
  AggregationColor,
  genAlphaColor,
  generateColor,
  getColorAlpha,
  getGradientPercentColor,
  RcColor,
} from "@antgo/color-native-source";
import { computedValue, readComputed } from "../browser/shared/computed";

export {
  AggregationColor,
  genAlphaColor,
  generateColor,
  getColorAlpha,
  getGradientPercentColor,
  RcColor,
};

const cacheFields = {
  h: "_h",
  hslS: "_hsl_s",
  hsvS: "_hsv_s",
  l: "_l",
  v: "_v",
  max: "_max",
  min: "_min",
  brightness: "_brightness",
};
const channels = ["r", "g", "b", "a"];
const plain = (value) =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const finite = (value) => typeof value === "number" && Number.isFinite(value);
function exact(value, required, optional = []) {
  if (
    !plain(value) ||
    required.some((key) => !Object.hasOwn(value, key)) ||
    Object.keys(value).some((key) => !required.includes(key) && !optional.includes(key))
  )
    throw Error("color: invalid snapshot fields");
}
function read(value, depth, budget) {
  if (depth > 64 || --budget.left < 0) throw Error("color: snapshot nesting limit");
  exact(value, ["version", "cleared", "meta"], ["colors"]);
  if (value.version !== 1 || typeof value.cleared !== "boolean")
    throw Error("color: invalid snapshot header");
  exact(value.meta, channels, Object.keys(cacheFields));
  if (Object.values(value.meta).some((item) => !finite(item)))
    throw Error("color: snapshot channels and caches must be finite");
  const out = { version: 1, cleared: value.cleared, meta: { ...value.meta } };
  if (Object.hasOwn(value, "colors")) {
    if (
      !Array.isArray(value.colors) ||
      value.colors.length === 0 ||
      Object.keys(value.colors).length !== value.colors.length ||
      Object.keys(value.colors).some((key, index) => key !== String(index))
    )
      throw Error("color: gradient snapshot requires its original nonempty stops");
    out.colors = value.colors.map((stop) => {
      exact(stop, ["color", "percent"]);
      if (!finite(stop.percent)) throw Error("color: gradient percent must be finite");
      return { color: read(stop.color, depth + 1, budget), percent: stop.percent };
    });
  }
  return out;
}
export function readColor(value) {
  return read(value, 0, { left: 200000 });
}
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
export function decodeColor(value) {
  const decoded = readComputed(value);
  return decoded == null ? decoded : readColor(decoded);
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
