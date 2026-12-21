// Keep the editing draft separate from its exact signed, scaled integer. In
// particular an empty draft and an invalid draft have different commit rules.
export type ValueType = number | string;

export function validateNumber(value: ValueType) {
  if (typeof value === "number") return !Number.isNaN(value);
  return /^\s*-?(?:\d+\.?\d*|\.\d+)\s*$/.test(value);
}

export function trimNumber(input: string) {
  const raw = input.trim();
  const [integer = "", fraction = ""] = raw.replace(/^-/, "").split(".");
  const whole = integer.replace(/^0+/, "") || "0";
  const tail = fraction.replace(/0+$/, "");
  const sign = raw.startsWith("-") && (whole !== "0" || tail) ? "-" : "";
  return { fullStr: sign + whole + (tail ? "." + tail : ""), whole, tail, sign };
}

export function getNumberPrecision(value: ValueType) {
  const text = String(value);
  if (text.includes("e") && !Number.isNaN(Number(text))) {
    const [base = "", power = "0"] = text.split("e");
    return Math.max(0, (base.split(".")[1]?.length ?? 0) - Number(power));
  }
  return validateNumber(text) && text.includes(".") ? text.length - text.indexOf(".") - 1 : 0;
}

export function num2str(value: number) {
  const text = String(value);
  if (!text.includes("e")) return trimNumber(text).fullStr;
  if (Math.abs(value) > Number.MAX_SAFE_INTEGER) return String(BigInt(value));
  const precision = getNumberPrecision(value);
  if (precision <= 100) return trimNumber(value.toFixed(precision)).fullStr;
  // Number.toFixed only supports up to 100 fractional digits.
  const [base = "", power = "0"] = Math.abs(value).toString().split("e");
  return (value < 0 ? "-" : "") + "0." + "0".repeat(-Number(power) - 1) + base.replace(".", "");
}

function render(units: bigint, scale: number) {
  const digits = (units < 0n ? -units : units).toString().padStart(scale + 1, "0");
  const text = scale === 0 ? digits : digits.slice(0, -scale) + "." + digits.slice(-scale);
  return trimNumber((units < 0n ? "-" : "") + text).fullStr;
}

export function toFixed(
  input: string,
  separator: string,
  precision?: number,
  cutOnly = false,
): string {
  if (input === "") return "";
  const { whole, tail, sign } = trimNumber(input);
  if (precision === undefined || precision < 0) {
    if (separator === "." && !tail) return sign + whole;
    return sign + whole + separator + (tail || "0");
  }
  const kept = tail.padEnd(precision, "0").slice(0, precision);
  let absolute = BigInt(whole + kept);
  if (!cutOnly && Number(tail[precision]) >= 5) absolute++;
  const digits = absolute.toString().padStart(precision + 1, "0");
  if (precision === 0) return sign + digits;
  return sign + digits.slice(0, -precision) + separator + digits.slice(-precision);
}

export class Decimal {
  readonly draft: string;
  readonly text: string;
  readonly scale: number;
  readonly units: bigint;
  constructor(input: ValueType) {
    this.draft = String(input).trim() ? String(input) : "";
    let value = input;
    if (this.draft.includes("e") && !Number.isNaN(Number(input))) value = Number(input);
    if (typeof value === "number") value = num2str(value);
    const { fullStr, whole, tail, sign } = trimNumber(value);
    this.text = validateNumber(value) ? fullStr : "";
    this.scale = tail.length;
    this.units = this.text ? BigInt(sign + whole + tail) : 0n;
  }
  isEmpty() {
    return !this.draft;
  }
  isNaN() {
    return !this.isEmpty() && !this.text;
  }
  isInvalidate() {
    return !this.text;
  }
  toNumber() {
    return this.isNaN() ? Number.NaN : Number(this.text);
  }
  toString(normalize = true) {
    return normalize ? this.text : this.draft;
  }
  equals(value: Decimal) {
    return this.text === value.text;
  }
  negate() {
    return new Decimal(this.text ? render(-this.units, this.scale) : "");
  }
  private aligned(scale: number) {
    return this.units * 10n ** BigInt(scale - this.scale);
  }
  lessEquals(value: Decimal) {
    const scale = Math.max(this.scale, value.scale);
    return this.aligned(scale) <= value.aligned(scale);
  }
  add(value: ValueType) {
    const delta = new Decimal(value);
    if (!this.text) return delta;
    if (!delta.text) return this;
    const scale = Math.max(this.scale, delta.scale);
    return new Decimal(render(this.aligned(scale) + delta.aligned(scale), scale));
  }
}
