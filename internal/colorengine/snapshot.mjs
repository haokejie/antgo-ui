// Decode the atomic color model without loading the editor or its color constructors.
import { readComputed } from "../browser/shared/computed";

export const cacheFields = {
  h: "_h",
  hslS: "_hsl_s",
  hsvS: "_hsv_s",
  l: "_l",
  v: "_v",
  max: "_max",
  min: "_min",
  brightness: "_brightness",
};
export const channels = ["r", "g", "b", "a"];
export const plain = (value) =>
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
export function decodeColor(value) {
  const decoded = readComputed(value);
  return decoded == null ? decoded : readColor(decoded);
}
