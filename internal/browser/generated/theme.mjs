// Generated from internal/schema/theme/source. DO NOT EDIT.
// internal/schema/theme/source/third_party/color/presetColors.js
var presetColors_default = {
  aliceblue: "9ehhb",
  antiquewhite: "9sgk7",
  aqua: "1ekf",
  aquamarine: "4zsno",
  azure: "9eiv3",
  beige: "9lhp8",
  bisque: "9zg04",
  black: "0",
  blanchedalmond: "9zhe5",
  blue: "73",
  blueviolet: "5e31e",
  brown: "6g016",
  burlywood: "8ouiv",
  cadetblue: "3qba8",
  chartreuse: "4zshs",
  chocolate: "87k0u",
  coral: "9yvyo",
  cornflowerblue: "3xael",
  cornsilk: "9zjz0",
  crimson: "8l4xo",
  cyan: "1ekf",
  darkblue: "3v",
  darkcyan: "rkb",
  darkgoldenrod: "776yz",
  darkgray: "6mbhl",
  darkgreen: "jr4",
  darkgrey: "6mbhl",
  darkkhaki: "7ehkb",
  darkmagenta: "5f91n",
  darkolivegreen: "3bzfz",
  darkorange: "9yygw",
  darkorchid: "5z6x8",
  darkred: "5f8xs",
  darksalmon: "9441m",
  darkseagreen: "5lwgf",
  darkslateblue: "2th1n",
  darkslategray: "1ugcv",
  darkslategrey: "1ugcv",
  darkturquoise: "14up",
  darkviolet: "5rw7n",
  deeppink: "9yavn",
  deepskyblue: "11xb",
  dimgray: "442g9",
  dimgrey: "442g9",
  dodgerblue: "16xof",
  firebrick: "6y7tu",
  floralwhite: "9zkds",
  forestgreen: "1cisi",
  fuchsia: "9y70f",
  gainsboro: "8m8kc",
  ghostwhite: "9pq0v",
  goldenrod: "8j4f4",
  gold: "9zda8",
  gray: "50i2o",
  green: "pa8",
  greenyellow: "6senj",
  grey: "50i2o",
  honeydew: "9eiuo",
  hotpink: "9yrp0",
  indianred: "80gnw",
  indigo: "2xcoy",
  ivory: "9zldc",
  khaki: "9edu4",
  lavenderblush: "9ziet",
  lavender: "90c8q",
  lawngreen: "4vk74",
  lemonchiffon: "9zkct",
  lightblue: "6s73a",
  lightcoral: "9dtog",
  lightcyan: "8s1rz",
  lightgoldenrodyellow: "9sjiq",
  lightgray: "89jo3",
  lightgreen: "5nkwg",
  lightgrey: "89jo3",
  lightpink: "9z6wx",
  lightsalmon: "9z2ii",
  lightseagreen: "19xgq",
  lightskyblue: "5arju",
  lightslategray: "4nwk9",
  lightslategrey: "4nwk9",
  lightsteelblue: "6wau6",
  lightyellow: "9zlcw",
  lime: "1edc",
  limegreen: "1zcxe",
  linen: "9shk6",
  magenta: "9y70f",
  maroon: "4zsow",
  mediumaquamarine: "40eju",
  mediumblue: "5p",
  mediumorchid: "79qkz",
  mediumpurple: "5r3rv",
  mediumseagreen: "2d9ip",
  mediumslateblue: "4tcku",
  mediumspringgreen: "1di2",
  mediumturquoise: "2uabw",
  mediumvioletred: "7rn9h",
  midnightblue: "z980",
  mintcream: "9ljp6",
  mistyrose: "9zg0x",
  moccasin: "9zfzp",
  navajowhite: "9zest",
  navy: "3k",
  oldlace: "9wq92",
  olive: "50hz4",
  olivedrab: "472ub",
  orange: "9z3eo",
  orangered: "9ykg0",
  orchid: "8iu3a",
  palegoldenrod: "9bl4a",
  palegreen: "5yw0o",
  paleturquoise: "6v4ku",
  palevioletred: "8k8lv",
  papayawhip: "9zi6t",
  peachpuff: "9ze0p",
  peru: "80oqn",
  pink: "9z8wb",
  plum: "8nba5",
  powderblue: "6wgdi",
  purple: "4zssg",
  rebeccapurple: "3zk49",
  red: "9y6tc",
  rosybrown: "7cv4f",
  royalblue: "2jvtt",
  saddlebrown: "5fmkz",
  salmon: "9rvci",
  sandybrown: "9jn1c",
  seagreen: "1tdnb",
  seashell: "9zje6",
  sienna: "6973h",
  silver: "7ir40",
  skyblue: "5arjf",
  slateblue: "45e4t",
  slategray: "4e100",
  slategrey: "4e100",
  snow: "9zke2",
  springgreen: "1egv",
  steelblue: "2r1kk",
  tan: "87yx8",
  teal: "pds",
  thistle: "8ggk8",
  tomato: "9yqfb",
  turquoise: "2j4r4",
  violet: "9b10u",
  wheat: "9ld4j",
  white: "9zldr",
  whitesmoke: "9lhpx",
  yellow: "9zl6o",
  yellowgreen: "61fzm"
};

// internal/schema/theme/source/third_party/color/FastColor.js
var round = Math.round;
function splitColorStr(str, parseNum) {
  const match = str.replace(/^[^(]*\((.*)/, "$1").replace(/\).*/, "").match(/\d*\.?\d+%?/g) || [];
  const numList = match.map((item) => parseFloat(item));
  for (let i = 0; i < 3; i += 1) {
    numList[i] = parseNum(numList[i] || 0, match[i] || "", i);
  }
  if (match[3]) {
    numList[3] = match[3].includes("%") ? numList[3] / 100 : numList[3];
  } else {
    numList[3] = 1;
  }
  return numList;
}
var parseHSVorHSL = (num, _, index) => index === 0 ? num : num / 100;
function limitRange(value, max) {
  const mergedMax = max || 255;
  if (value > mergedMax) {
    return mergedMax;
  }
  if (value < 0) {
    return 0;
  }
  return value;
}
var FastColor = class _FastColor {
  /**
   * All FastColor objects are valid. So isValid is always true. This property is kept to be compatible with TinyColor.
   */
  isValid = true;
  /**
   * Red, R in RGB
   */
  r = 0;
  /**
   * Green, G in RGB
   */
  g = 0;
  /**
   * Blue, B in RGB
   */
  b = 0;
  /**
   * Alpha/Opacity, A in RGBA/HSLA
   */
  a = 1;
  // HSV privates
  _h;
  _hsl_s;
  _hsv_s;
  _l;
  _v;
  // intermediate variables to calculate HSL/HSV
  _max;
  _min;
  _brightness;
  constructor(input) {
    function matchFormat(str) {
      return str[0] in input && str[1] in input && str[2] in input;
    }
    if (!input) {
    } else if (typeof input === "string") {
      let matchPrefix = function(prefix) {
        return trimStr.startsWith(prefix);
      };
      const trimStr = input.trim();
      if (/^#?[A-F\d]{3,8}$/i.test(trimStr)) {
        this.fromHexString(trimStr);
      } else if (matchPrefix("rgb")) {
        this.fromRgbString(trimStr);
      } else if (matchPrefix("hsl")) {
        this.fromHslString(trimStr);
      } else if (matchPrefix("hsv") || matchPrefix("hsb")) {
        this.fromHsvString(trimStr);
      } else {
        const presetColor = presetColors_default[trimStr.toLowerCase()];
        if (presetColor) {
          this.fromHexString(
            // Convert 36 hex to 16 hex
            parseInt(presetColor, 36).toString(16).padStart(6, "0")
          );
        }
      }
    } else if (input instanceof _FastColor) {
      this.r = input.r;
      this.g = input.g;
      this.b = input.b;
      this.a = input.a;
      this._h = input._h;
      this._hsl_s = input._hsl_s;
      this._hsv_s = input._hsv_s;
      this._l = input._l;
      this._v = input._v;
    } else if (matchFormat("rgb")) {
      this.r = limitRange(input.r);
      this.g = limitRange(input.g);
      this.b = limitRange(input.b);
      this.a = typeof input.a === "number" ? limitRange(input.a, 1) : 1;
    } else if (matchFormat("hsl")) {
      this.fromHsl(input);
    } else if (matchFormat("hsv")) {
      this.fromHsv(input);
    } else {
      throw new Error("@ant-design/fast-color: unsupported input " + JSON.stringify(input));
    }
  }
  // ======================= Setter =======================
  setR(value) {
    return this._sc("r", value);
  }
  setG(value) {
    return this._sc("g", value);
  }
  setB(value) {
    return this._sc("b", value);
  }
  setA(value) {
    return this._sc("a", value, 1);
  }
  setHue(value) {
    const hsv = this.toHsv();
    hsv.h = value;
    return this._c(hsv);
  }
  // ======================= Getter =======================
  /**
   * Returns the perceived luminance of a color, from 0-1.
   * @see http://www.w3.org/TR/2008/REC-WCAG20-20081211/#relativeluminancedef
   */
  getLuminance() {
    function adjustGamma(raw) {
      const val = raw / 255;
      return val <= 0.03928 ? val / 12.92 : Math.pow((val + 0.055) / 1.055, 2.4);
    }
    const R = adjustGamma(this.r);
    const G = adjustGamma(this.g);
    const B = adjustGamma(this.b);
    return 0.2126 * R + 0.7152 * G + 0.0722 * B;
  }
  getHue() {
    if (typeof this._h === "undefined") {
      const delta = this.getMax() - this.getMin();
      if (delta === 0) {
        this._h = 0;
      } else {
        this._h = round(60 * (this.r === this.getMax() ? (this.g - this.b) / delta + (this.g < this.b ? 6 : 0) : this.g === this.getMax() ? (this.b - this.r) / delta + 2 : (this.r - this.g) / delta + 4));
      }
    }
    return this._h;
  }
  /**
   * @deprecated should use getHSVSaturation or getHSLSaturation instead
   */
  getSaturation() {
    return this.getHSVSaturation();
  }
  getHSVSaturation() {
    if (typeof this._hsv_s === "undefined") {
      const delta = this.getMax() - this.getMin();
      if (delta === 0) {
        this._hsv_s = 0;
      } else {
        this._hsv_s = delta / this.getMax();
      }
    }
    return this._hsv_s;
  }
  getHSLSaturation() {
    if (typeof this._hsl_s === "undefined") {
      const delta = this.getMax() - this.getMin();
      if (delta === 0) {
        this._hsl_s = 0;
      } else {
        const l = this.getLightness();
        this._hsl_s = delta / 255 / (1 - Math.abs(2 * l - 1));
      }
    }
    return this._hsl_s;
  }
  getLightness() {
    if (typeof this._l === "undefined") {
      this._l = (this.getMax() + this.getMin()) / 510;
    }
    return this._l;
  }
  getValue() {
    if (typeof this._v === "undefined") {
      this._v = this.getMax() / 255;
    }
    return this._v;
  }
  /**
   * Returns the perceived brightness of the color, from 0-255.
   * Note: this is not the b of HSB
   * @see http://www.w3.org/TR/AERT#color-contrast
   */
  getBrightness() {
    if (typeof this._brightness === "undefined") {
      this._brightness = (this.r * 299 + this.g * 587 + this.b * 114) / 1e3;
    }
    return this._brightness;
  }
  // ======================== Func ========================
  darken(amount = 10) {
    const h = this.getHue();
    const s = this.getSaturation();
    let l = this.getLightness() - amount / 100;
    if (l < 0) {
      l = 0;
    }
    return this._c({
      h,
      s,
      l,
      a: this.a
    });
  }
  lighten(amount = 10) {
    const h = this.getHue();
    const s = this.getSaturation();
    let l = this.getLightness() + amount / 100;
    if (l > 1) {
      l = 1;
    }
    return this._c({
      h,
      s,
      l,
      a: this.a
    });
  }
  /**
   * Mix the current color a given amount with another color, from 0 to 100.
   * 0 means no mixing (return current color).
   */
  mix(input, amount = 50) {
    const color = this._c(input);
    const p = amount / 100;
    const calc = (key) => (color[key] - this[key]) * p + this[key];
    const rgba = {
      r: round(calc("r")),
      g: round(calc("g")),
      b: round(calc("b")),
      a: round(calc("a") * 100) / 100
    };
    return this._c(rgba);
  }
  /**
   * Mix the color with pure white, from 0 to 100.
   * Providing 0 will do nothing, providing 100 will always return white.
   */
  tint(amount = 10) {
    return this.mix({
      r: 255,
      g: 255,
      b: 255,
      a: 1
    }, amount);
  }
  /**
   * Mix the color with pure black, from 0 to 100.
   * Providing 0 will do nothing, providing 100 will always return black.
   */
  shade(amount = 10) {
    return this.mix({
      r: 0,
      g: 0,
      b: 0,
      a: 1
    }, amount);
  }
  onBackground(background) {
    const bg = this._c(background);
    const alpha = this.a + bg.a * (1 - this.a);
    const calc = (key) => {
      return round((this[key] * this.a + bg[key] * bg.a * (1 - this.a)) / alpha);
    };
    return this._c({
      r: calc("r"),
      g: calc("g"),
      b: calc("b"),
      a: alpha
    });
  }
  // ======================= Status =======================
  isDark() {
    return this.getBrightness() < 128;
  }
  isLight() {
    return this.getBrightness() >= 128;
  }
  // ======================== MISC ========================
  equals(other) {
    return this.r === other.r && this.g === other.g && this.b === other.b && this.a === other.a;
  }
  clone() {
    return this._c(this);
  }
  // ======================= Format =======================
  toHexString() {
    let hex = "#";
    const rHex = (this.r || 0).toString(16);
    hex += rHex.length === 2 ? rHex : "0" + rHex;
    const gHex = (this.g || 0).toString(16);
    hex += gHex.length === 2 ? gHex : "0" + gHex;
    const bHex = (this.b || 0).toString(16);
    hex += bHex.length === 2 ? bHex : "0" + bHex;
    if (typeof this.a === "number" && this.a >= 0 && this.a < 1) {
      const aHex = round(this.a * 255).toString(16);
      hex += aHex.length === 2 ? aHex : "0" + aHex;
    }
    return hex;
  }
  /** CSS support color pattern */
  toHsl() {
    return {
      h: this.getHue(),
      s: this.getHSLSaturation(),
      l: this.getLightness(),
      a: this.a
    };
  }
  /** CSS support color pattern */
  toHslString() {
    const h = this.getHue();
    const s = round(this.getHSLSaturation() * 100);
    const l = round(this.getLightness() * 100);
    return this.a !== 1 ? `hsla(${h},${s}%,${l}%,${this.a})` : `hsl(${h},${s}%,${l}%)`;
  }
  /** Same as toHsb */
  toHsv() {
    return {
      h: this.getHue(),
      s: this.getHSVSaturation(),
      v: this.getValue(),
      a: this.a
    };
  }
  toRgb() {
    return {
      r: this.r,
      g: this.g,
      b: this.b,
      a: this.a
    };
  }
  toRgbString() {
    return this.a !== 1 ? `rgba(${this.r},${this.g},${this.b},${this.a})` : `rgb(${this.r},${this.g},${this.b})`;
  }
  toString() {
    return this.toRgbString();
  }
  // ====================== Privates ======================
  /** Return a new FastColor object with one channel changed */
  _sc(rgb, value, max) {
    const clone = this.clone();
    clone[rgb] = limitRange(value, max);
    return clone;
  }
  _c(input) {
    return new this.constructor(input);
  }
  getMax() {
    if (typeof this._max === "undefined") {
      this._max = Math.max(this.r, this.g, this.b);
    }
    return this._max;
  }
  getMin() {
    if (typeof this._min === "undefined") {
      this._min = Math.min(this.r, this.g, this.b);
    }
    return this._min;
  }
  fromHexString(trimStr) {
    const withoutPrefix = trimStr.replace("#", "");
    function connectNum(index1, index2) {
      return parseInt(withoutPrefix[index1] + withoutPrefix[index2 || index1], 16);
    }
    if (withoutPrefix.length < 6) {
      this.r = connectNum(0);
      this.g = connectNum(1);
      this.b = connectNum(2);
      this.a = withoutPrefix[3] ? connectNum(3) / 255 : 1;
    } else {
      this.r = connectNum(0, 1);
      this.g = connectNum(2, 3);
      this.b = connectNum(4, 5);
      this.a = withoutPrefix[6] ? connectNum(6, 7) / 255 : 1;
    }
  }
  fromHsl({
    h: _h,
    s,
    l,
    a
  }) {
    const h = (_h % 360 + 360) % 360;
    this._h = h;
    this._hsl_s = s;
    this._l = l;
    this.a = typeof a === "number" ? a : 1;
    if (s <= 0) {
      const rgb = round(l * 255);
      this.r = rgb;
      this.g = rgb;
      this.b = rgb;
      return;
    }
    let r = 0, g = 0, b = 0;
    const huePrime = h / 60;
    const chroma = (1 - Math.abs(2 * l - 1)) * s;
    const secondComponent = chroma * (1 - Math.abs(huePrime % 2 - 1));
    if (huePrime >= 0 && huePrime < 1) {
      r = chroma;
      g = secondComponent;
    } else if (huePrime >= 1 && huePrime < 2) {
      r = secondComponent;
      g = chroma;
    } else if (huePrime >= 2 && huePrime < 3) {
      g = chroma;
      b = secondComponent;
    } else if (huePrime >= 3 && huePrime < 4) {
      g = secondComponent;
      b = chroma;
    } else if (huePrime >= 4 && huePrime < 5) {
      r = secondComponent;
      b = chroma;
    } else if (huePrime >= 5 && huePrime < 6) {
      r = chroma;
      b = secondComponent;
    }
    const lightnessModification = l - chroma / 2;
    this.r = round((r + lightnessModification) * 255);
    this.g = round((g + lightnessModification) * 255);
    this.b = round((b + lightnessModification) * 255);
  }
  fromHsv({
    h: _h,
    s,
    v,
    a
  }) {
    const h = (_h % 360 + 360) % 360;
    this._h = h;
    this._hsv_s = s;
    this._v = v;
    this.a = typeof a === "number" ? a : 1;
    const vv = round(v * 255);
    this.r = vv;
    this.g = vv;
    this.b = vv;
    if (s <= 0) {
      return;
    }
    const hh = h / 60;
    const i = Math.floor(hh);
    const ff = hh - i;
    const p = round(v * (1 - s) * 255);
    const q = round(v * (1 - s * ff) * 255);
    const t = round(v * (1 - s * (1 - ff)) * 255);
    switch (i) {
      case 0:
        this.g = t;
        this.b = p;
        break;
      case 1:
        this.r = q;
        this.b = p;
        break;
      case 2:
        this.r = p;
        this.b = t;
        break;
      case 3:
        this.r = p;
        this.g = q;
        break;
      case 4:
        this.r = t;
        this.g = p;
        break;
      case 5:
      default:
        this.g = p;
        this.b = q;
        break;
    }
  }
  fromHsvString(trimStr) {
    const cells = splitColorStr(trimStr, parseHSVorHSL);
    this.fromHsv({
      h: cells[0],
      s: cells[1],
      v: cells[2],
      a: cells[3]
    });
  }
  fromHslString(trimStr) {
    const cells = splitColorStr(trimStr, parseHSVorHSL);
    this.fromHsl({
      h: cells[0],
      s: cells[1],
      l: cells[2],
      a: cells[3]
    });
  }
  fromRgbString(trimStr) {
    const cells = splitColorStr(trimStr, (num, txt) => (
      // Convert percentage to number. e.g. 50% -> 128
      txt.includes("%") ? round(num / 100 * 255) : num
    ));
    this.r = cells[0];
    this.g = cells[1];
    this.b = cells[2];
    this.a = cells[3];
  }
};

// internal/schema/theme/source/primitives/formats.json
var formats_default = {
  hex: "^#?(?:[a-fA-F\\d]{3}|[a-fA-F\\d]{4}|[a-fA-F\\d]{6}|[a-fA-F\\d]{8})$",
  functional: "^(?:rgb|rgba|hsl|hsla|hsv|hsva|hsb|hsba)\\(\\s*[-+]?\\d*\\.?\\d+(?:deg|%)?(?:[\\s,/]+[-+]?\\d*\\.?\\d+(?:deg|%)?){2,3}\\s*\\)$"
};

// internal/schema/theme/source/primitives/color.ts
var hexPattern = new RegExp(formats_default.hex);
var functionalPattern = new RegExp(formats_default.functional);
var FastColor2 = class extends FastColor {
  constructor(input) {
    if (typeof input === "string") {
      const value = input.trim();
      const hex = hexPattern.test(value);
      const functional = functionalPattern.test(value);
      if (!hex && !functional && !Object.hasOwn(presetColors_default, value.toLowerCase())) {
        throw new Error(`theme: unsupported color ${value}`);
      }
    }
    super(input);
  }
};

// internal/schema/theme/source/third_party/colors/generate.js
var hueStep = 2;
var saturationStep = 0.16;
var saturationStep2 = 0.05;
var brightnessStep1 = 0.05;
var brightnessStep2 = 0.15;
var lightColorCount = 5;
var darkColorCount = 4;
var darkColorMap = [{
  index: 7,
  amount: 15
}, {
  index: 6,
  amount: 25
}, {
  index: 5,
  amount: 30
}, {
  index: 5,
  amount: 45
}, {
  index: 5,
  amount: 65
}, {
  index: 5,
  amount: 85
}, {
  index: 4,
  amount: 90
}, {
  index: 3,
  amount: 95
}, {
  index: 2,
  amount: 97
}, {
  index: 1,
  amount: 98
}];
function getHue(hsv, i, light) {
  let hue;
  if (Math.round(hsv.h) >= 60 && Math.round(hsv.h) <= 240) {
    hue = light ? Math.round(hsv.h) - hueStep * i : Math.round(hsv.h) + hueStep * i;
  } else {
    hue = light ? Math.round(hsv.h) + hueStep * i : Math.round(hsv.h) - hueStep * i;
  }
  if (hue < 0) {
    hue += 360;
  } else if (hue >= 360) {
    hue -= 360;
  }
  return hue;
}
function getSaturation(hsv, i, light) {
  if (hsv.h === 0 && hsv.s === 0) {
    return hsv.s;
  }
  let saturation;
  if (light) {
    saturation = hsv.s - saturationStep * i;
  } else if (i === darkColorCount) {
    saturation = hsv.s + saturationStep;
  } else {
    saturation = hsv.s + saturationStep2 * i;
  }
  if (saturation > 1) {
    saturation = 1;
  }
  if (light && i === lightColorCount && saturation > 0.1) {
    saturation = 0.1;
  }
  if (saturation < 0.06) {
    saturation = 0.06;
  }
  return Math.round(saturation * 100) / 100;
}
function getValue(hsv, i, light) {
  let value;
  if (light) {
    value = hsv.v + brightnessStep1 * i;
  } else {
    value = hsv.v - brightnessStep2 * i;
  }
  value = Math.max(0, Math.min(1, value));
  return Math.round(value * 100) / 100;
}
function generate(color, opts = {}) {
  const patterns = [];
  const pColor = new FastColor2(color);
  const hsv = pColor.toHsv();
  for (let i = lightColorCount; i > 0; i -= 1) {
    const c = new FastColor2({
      h: getHue(hsv, i, true),
      s: getSaturation(hsv, i, true),
      v: getValue(hsv, i, true)
    });
    patterns.push(c);
  }
  patterns.push(pColor);
  for (let i = 1; i <= darkColorCount; i += 1) {
    const c = new FastColor2({
      h: getHue(hsv, i),
      s: getSaturation(hsv, i),
      v: getValue(hsv, i)
    });
    patterns.push(c);
  }
  if (opts.theme === "dark") {
    return darkColorMap.map(({
      index,
      amount
    }) => new FastColor2(opts.backgroundColor || "#141414").mix(patterns[index], amount).toHexString());
  }
  return patterns.map((c) => c.toHexString());
}

// internal/schema/theme/source/third_party/colors/presets.js
var presetPrimaryColors = {
  "red": "#F5222D",
  "volcano": "#FA541C",
  "orange": "#FA8C16",
  "gold": "#FAAD14",
  "yellow": "#FADB14",
  "lime": "#A0D911",
  "green": "#52C41A",
  "cyan": "#13C2C2",
  "blue": "#1677FF",
  "geekblue": "#2F54EB",
  "purple": "#722ED1",
  "magenta": "#EB2F96",
  "grey": "#666666"
};
var red = ["#fff1f0", "#ffccc7", "#ffa39e", "#ff7875", "#ff4d4f", "#f5222d", "#cf1322", "#a8071a", "#820014", "#5c0011"];
red.primary = red[5];
var volcano = ["#fff2e8", "#ffd8bf", "#ffbb96", "#ff9c6e", "#ff7a45", "#fa541c", "#d4380d", "#ad2102", "#871400", "#610b00"];
volcano.primary = volcano[5];
var orange = ["#fff7e6", "#ffe7ba", "#ffd591", "#ffc069", "#ffa940", "#fa8c16", "#d46b08", "#ad4e00", "#873800", "#612500"];
orange.primary = orange[5];
var gold = ["#fffbe6", "#fff1b8", "#ffe58f", "#ffd666", "#ffc53d", "#faad14", "#d48806", "#ad6800", "#874d00", "#613400"];
gold.primary = gold[5];
var yellow = ["#feffe6", "#ffffb8", "#fffb8f", "#fff566", "#ffec3d", "#fadb14", "#d4b106", "#ad8b00", "#876800", "#614700"];
yellow.primary = yellow[5];
var lime = ["#fcffe6", "#f4ffb8", "#eaff8f", "#d3f261", "#bae637", "#a0d911", "#7cb305", "#5b8c00", "#3f6600", "#254000"];
lime.primary = lime[5];
var green = ["#f6ffed", "#d9f7be", "#b7eb8f", "#95de64", "#73d13d", "#52c41a", "#389e0d", "#237804", "#135200", "#092b00"];
green.primary = green[5];
var cyan = ["#e6fffb", "#b5f5ec", "#87e8de", "#5cdbd3", "#36cfc9", "#13c2c2", "#08979c", "#006d75", "#00474f", "#002329"];
cyan.primary = cyan[5];
var blue = ["#e6f4ff", "#bae0ff", "#91caff", "#69b1ff", "#4096ff", "#1677ff", "#0958d9", "#003eb3", "#002c8c", "#001d66"];
blue.primary = blue[5];
var geekblue = ["#f0f5ff", "#d6e4ff", "#adc6ff", "#85a5ff", "#597ef7", "#2f54eb", "#1d39c4", "#10239e", "#061178", "#030852"];
geekblue.primary = geekblue[5];
var purple = ["#f9f0ff", "#efdbff", "#d3adf7", "#b37feb", "#9254de", "#722ed1", "#531dab", "#391085", "#22075e", "#120338"];
purple.primary = purple[5];
var magenta = ["#fff0f6", "#ffd6e7", "#ffadd2", "#ff85c0", "#f759ab", "#eb2f96", "#c41d7f", "#9e1068", "#780650", "#520339"];
magenta.primary = magenta[5];
var grey = ["#a6a6a6", "#999999", "#8c8c8c", "#808080", "#737373", "#666666", "#404040", "#1a1a1a", "#000000", "#000000"];
grey.primary = grey[5];
var presetPalettes = {
  red,
  volcano,
  orange,
  gold,
  yellow,
  lime,
  green,
  cyan,
  blue,
  geekblue,
  purple,
  magenta,
  grey
};
var redDark = ["#2a1215", "#431418", "#58181c", "#791a1f", "#a61d24", "#d32029", "#e84749", "#f37370", "#f89f9a", "#fac8c3"];
redDark.primary = redDark[5];
var volcanoDark = ["#2b1611", "#441d12", "#592716", "#7c3118", "#aa3e19", "#d84a1b", "#e87040", "#f3956a", "#f8b692", "#fad4bc"];
volcanoDark.primary = volcanoDark[5];
var orangeDark = ["#2b1d11", "#442a11", "#593815", "#7c4a15", "#aa6215", "#d87a16", "#e89a3c", "#f3b765", "#f8cf8d", "#fae3b7"];
orangeDark.primary = orangeDark[5];
var goldDark = ["#2b2111", "#443111", "#594214", "#7c5914", "#aa7714", "#d89614", "#e8b339", "#f3cc62", "#f8df8b", "#faedb5"];
goldDark.primary = goldDark[5];
var yellowDark = ["#2b2611", "#443b11", "#595014", "#7c6e14", "#aa9514", "#d8bd14", "#e8d639", "#f3ea62", "#f8f48b", "#fafab5"];
yellowDark.primary = yellowDark[5];
var limeDark = ["#1f2611", "#2e3c10", "#3e4f13", "#536d13", "#6f9412", "#8bbb11", "#a9d134", "#c9e75d", "#e4f88b", "#f0fab5"];
limeDark.primary = limeDark[5];
var greenDark = ["#162312", "#1d3712", "#274916", "#306317", "#3c8618", "#49aa19", "#6abe39", "#8fd460", "#b2e58b", "#d5f2bb"];
greenDark.primary = greenDark[5];
var cyanDark = ["#112123", "#113536", "#144848", "#146262", "#138585", "#13a8a8", "#33bcb7", "#58d1c9", "#84e2d8", "#b2f1e8"];
cyanDark.primary = cyanDark[5];
var blueDark = ["#111a2c", "#112545", "#15325b", "#15417e", "#1554ad", "#1668dc", "#3c89e8", "#65a9f3", "#8dc5f8", "#b7dcfa"];
blueDark.primary = blueDark[5];
var geekblueDark = ["#131629", "#161d40", "#1c2755", "#203175", "#263ea0", "#2b4acb", "#5273e0", "#7f9ef3", "#a8c1f8", "#d2e0fa"];
geekblueDark.primary = geekblueDark[5];
var purpleDark = ["#1a1325", "#24163a", "#301c4d", "#3e2069", "#51258f", "#642ab5", "#854eca", "#ab7ae0", "#cda8f0", "#ebd7fa"];
purpleDark.primary = purpleDark[5];
var magentaDark = ["#291321", "#40162f", "#551c3b", "#75204f", "#a02669", "#cb2b83", "#e0529c", "#f37fb7", "#f8a8cc", "#fad2e3"];
magentaDark.primary = magentaDark[5];
var greyDark = ["#151515", "#1f1f1f", "#2d2d2d", "#393939", "#494949", "#5a5a5a", "#6a6a6a", "#7b7b7b", "#888888", "#969696"];
greyDark.primary = greyDark[5];

// internal/schema/theme/source/themes/seed.ts
var defaultPresetColors = {
  blue: "#1677FF",
  purple: "#722ED1",
  cyan: "#13C2C2",
  green: "#52C41A",
  magenta: "#EB2F96",
  /**
   * @deprecated Use magenta instead
   */
  pink: "#EB2F96",
  red: "#F5222D",
  orange: "#FA8C16",
  yellow: "#FADB14",
  volcano: "#FA541C",
  geekblue: "#2F54EB",
  gold: "#FAAD14",
  lime: "#A0D911"
};
var seedToken = {
  // preset color palettes
  ...defaultPresetColors,
  // Color
  colorPrimary: "#1677ff",
  colorSuccess: "#52c41a",
  colorWarning: "#faad14",
  colorError: "#ff4d4f",
  colorInfo: "#1677ff",
  colorLink: "",
  colorTextBase: "",
  colorBgBase: "",
  // Font
  fontFamily: `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial,
'Noto Sans', sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol',
'Noto Color Emoji'`,
  fontFamilyCode: `'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, Courier, monospace`,
  fontSize: 14,
  // Line
  lineWidth: 1,
  lineType: "solid",
  // Motion
  motionUnit: 0.1,
  motionBase: 0,
  motionEaseOutCirc: "cubic-bezier(0.08, 0.82, 0.17, 1)",
  motionEaseInOutCirc: "cubic-bezier(0.78, 0.14, 0.15, 0.86)",
  motionEaseOut: "cubic-bezier(0.215, 0.61, 0.355, 1)",
  motionEaseInOut: "cubic-bezier(0.645, 0.045, 0.355, 1)",
  motionEaseOutBack: "cubic-bezier(0.12, 0.4, 0.29, 1.46)",
  motionEaseInBack: "cubic-bezier(0.71, -0.46, 0.88, 0.6)",
  motionEaseInQuint: "cubic-bezier(0.755, 0.05, 0.855, 0.06)",
  motionEaseOutQuint: "cubic-bezier(0.23, 1, 0.32, 1)",
  // Radius
  borderRadius: 6,
  // Size
  sizeUnit: 4,
  sizeStep: 4,
  sizePopupArrow: 16,
  // Control Base
  controlHeight: 32,
  // zIndex
  zIndexBase: 0,
  zIndexPopupBase: 1e3,
  // Image
  opacityImage: 1,
  // Wireframe
  wireframe: false,
  // Focus Outline
  focusOutline: true,
  // Motion
  motion: true
};
var seed_default = seedToken;

// internal/schema/theme/source/interface/presetColors.ts
var PresetColors = [
  "blue",
  "purple",
  "cyan",
  "green",
  "magenta",
  "pink",
  "red",
  "orange",
  "yellow",
  "volcano",
  "geekblue",
  "lime",
  "gold"
];

// internal/schema/theme/source/themes/shared/genColorMapToken.ts
function primaryMap(primaryColors) {
  return {
    colorPrimaryBg: primaryColors[1],
    colorPrimaryBgHover: primaryColors[2],
    colorPrimaryBorder: primaryColors[3],
    colorPrimaryBorderHover: primaryColors[4],
    colorPrimaryHover: primaryColors[5],
    colorPrimary: primaryColors[6],
    colorPrimaryActive: primaryColors[7],
    colorPrimaryTextHover: primaryColors[8],
    colorPrimaryText: primaryColors[9],
    colorPrimaryTextActive: primaryColors[10]
  };
}
function genColorMapToken(seed, { generateColorPalettes: generateColorPalettes3, generateNeutralColorPalettes: generateNeutralColorPalettes3 }) {
  const {
    colorSuccess: colorSuccessBase,
    colorWarning: colorWarningBase,
    colorError: colorErrorBase,
    colorInfo: colorInfoBase,
    colorPrimary: colorPrimaryBase,
    colorBgBase,
    colorTextBase
  } = seed;
  const primaryColors = generateColorPalettes3(colorPrimaryBase);
  const successColors = generateColorPalettes3(colorSuccessBase);
  const warningColors = generateColorPalettes3(colorWarningBase);
  const errorColors = generateColorPalettes3(colorErrorBase);
  const infoColors = generateColorPalettes3(colorInfoBase);
  const neutralColors = generateNeutralColorPalettes3(colorBgBase, colorTextBase);
  const colorLink = seed.colorLink || seed.colorInfo;
  const linkColors = generateColorPalettes3(colorLink);
  const colorErrorBgFilledHover = new FastColor2(errorColors[1]).mix(new FastColor2(errorColors[3]), 50).toHexString();
  const presetColorTokens = {};
  PresetColors.forEach((colorKey) => {
    const colorBase = seed[colorKey];
    if (colorBase) {
      const colorPalette = generateColorPalettes3(colorBase);
      presetColorTokens[`${colorKey}Hover`] = colorPalette[5];
      presetColorTokens[`${colorKey}Active`] = colorPalette[7];
    }
  });
  return {
    ...neutralColors,
    ...primaryMap(primaryColors),
    colorSuccessBg: successColors[1],
    colorSuccessBgHover: successColors[2],
    colorSuccessBorder: successColors[3],
    colorSuccessBorderHover: successColors[4],
    colorSuccessHover: successColors[4],
    colorSuccess: successColors[6],
    colorSuccessActive: successColors[7],
    colorSuccessTextHover: successColors[8],
    colorSuccessText: successColors[9],
    colorSuccessTextActive: successColors[10],
    colorErrorBg: errorColors[1],
    colorErrorBgHover: errorColors[2],
    colorErrorBgFilledHover,
    colorErrorBgActive: errorColors[3],
    colorErrorBorder: errorColors[3],
    colorErrorBorderHover: errorColors[4],
    colorErrorHover: errorColors[5],
    colorError: errorColors[6],
    colorErrorActive: errorColors[7],
    colorErrorTextHover: errorColors[8],
    colorErrorText: errorColors[9],
    colorErrorTextActive: errorColors[10],
    colorWarningBg: warningColors[1],
    colorWarningBgHover: warningColors[2],
    colorWarningBorder: warningColors[3],
    colorWarningBorderHover: warningColors[4],
    colorWarningHover: warningColors[4],
    colorWarning: warningColors[6],
    colorWarningActive: warningColors[7],
    colorWarningTextHover: warningColors[8],
    colorWarningText: warningColors[9],
    colorWarningTextActive: warningColors[10],
    colorInfoBg: infoColors[1],
    colorInfoBgHover: infoColors[2],
    colorInfoBorder: infoColors[3],
    colorInfoBorderHover: infoColors[4],
    colorInfoHover: infoColors[4],
    colorInfo: infoColors[6],
    colorInfoActive: infoColors[7],
    colorInfoTextHover: infoColors[8],
    colorInfoText: infoColors[9],
    colorInfoTextActive: infoColors[10],
    colorLinkHover: linkColors[4],
    colorLink: linkColors[6],
    colorLinkActive: linkColors[7],
    ...presetColorTokens,
    colorBgMask: new FastColor2("#000").setA(0.45).toRgbString(),
    colorWhite: "#fff"
  };
}

// internal/schema/theme/source/themes/shared/genRadius.ts
var genRadius = (radiusBase) => {
  let radiusLG = radiusBase;
  let radiusSM = radiusBase;
  let radiusXS = radiusBase;
  let radiusOuter = radiusBase;
  if (radiusBase < 6 && radiusBase >= 5) {
    radiusLG = radiusBase + 1;
  } else if (radiusBase < 16 && radiusBase >= 6) {
    radiusLG = radiusBase + 2;
  } else if (radiusBase >= 16) {
    radiusLG = 16;
  }
  if (radiusBase < 7 && radiusBase >= 5) {
    radiusSM = 4;
  } else if (radiusBase < 8 && radiusBase >= 7) {
    radiusSM = 5;
  } else if (radiusBase < 14 && radiusBase >= 8) {
    radiusSM = 6;
  } else if (radiusBase < 16 && radiusBase >= 14) {
    radiusSM = 7;
  } else if (radiusBase >= 16) {
    radiusSM = 8;
  }
  if (radiusBase < 6 && radiusBase >= 2) {
    radiusXS = 1;
  } else if (radiusBase >= 6) {
    radiusXS = 2;
  }
  if (radiusBase > 4 && radiusBase < 8) {
    radiusOuter = 4;
  } else if (radiusBase >= 8) {
    radiusOuter = 6;
  }
  return {
    borderRadius: radiusBase,
    borderRadiusXS: radiusXS,
    borderRadiusSM: radiusSM,
    borderRadiusLG: radiusLG,
    borderRadiusOuter: radiusOuter
  };
};
var genRadius_default = genRadius;

// internal/schema/theme/source/themes/shared/genCommonMapToken.ts
function genCommonMapToken(token) {
  const { motionUnit, motionBase, borderRadius, lineWidth } = token;
  return {
    // motion
    motionDurationFast: `${(motionBase + motionUnit).toFixed(1)}s`,
    motionDurationMid: `${(motionBase + motionUnit * 2).toFixed(1)}s`,
    motionDurationSlow: `${(motionBase + motionUnit * 3).toFixed(1)}s`,
    // line
    lineWidthBold: lineWidth + 1,
    // radius
    ...genRadius_default(borderRadius)
  };
}

// internal/schema/theme/source/themes/shared/genControlHeight.ts
var genControlHeight = (token) => {
  const { controlHeight } = token;
  return {
    controlHeightSM: controlHeight * 0.75,
    controlHeightXS: controlHeight * 0.5,
    controlHeightLG: controlHeight * 1.25
  };
};
var genControlHeight_default = genControlHeight;

// internal/schema/theme/source/themes/shared/genFontSizes.ts
function getLineHeight(fontSize) {
  return (fontSize + 8) / fontSize;
}
function getFontSizes(base) {
  const fontSizes = Array.from({ length: 10 }).map((_, index) => {
    const i = index - 1;
    const baseSize = base * Math.E ** (i / 5);
    const intSize = index > 1 ? Math.floor(baseSize) : Math.ceil(baseSize);
    return Math.floor(intSize / 2) * 2;
  });
  fontSizes[1] = base;
  return fontSizes.map((size2) => ({
    size: size2,
    lineHeight: getLineHeight(size2)
  }));
}

// internal/schema/theme/source/themes/shared/genFontMapToken.ts
var genFontMapToken = (fontSize) => {
  const fontSizePairs = getFontSizes(fontSize);
  const fontSizes = fontSizePairs.map((pair) => pair.size);
  const lineHeights = fontSizePairs.map((pair) => pair.lineHeight);
  const fontSizeMD = fontSizes[1];
  const fontSizeSM = fontSizes[0];
  const fontSizeLG = fontSizes[2];
  const lineHeight = lineHeights[1];
  const lineHeightSM = lineHeights[0];
  const lineHeightLG = lineHeights[2];
  return {
    fontSizeSM,
    fontSize: fontSizeMD,
    fontSizeLG,
    fontSizeXL: fontSizes[3],
    fontSizeHeading1: fontSizes[6],
    fontSizeHeading2: fontSizes[5],
    fontSizeHeading3: fontSizes[4],
    fontSizeHeading4: fontSizes[3],
    fontSizeHeading5: fontSizes[2],
    lineHeight,
    lineHeightLG,
    lineHeightSM,
    fontHeight: Math.round(lineHeight * fontSizeMD),
    fontHeightLG: Math.round(lineHeightLG * fontSizeLG),
    fontHeightSM: Math.round(lineHeightSM * fontSizeSM),
    lineHeightHeading1: lineHeights[6],
    lineHeightHeading2: lineHeights[5],
    lineHeightHeading3: lineHeights[4],
    lineHeightHeading4: lineHeights[3],
    lineHeightHeading5: lineHeights[2]
  };
};
var genFontMapToken_default = genFontMapToken;

// internal/schema/theme/source/themes/shared/genSizeMapToken.ts
function genSizeMapToken(token) {
  const { sizeUnit, sizeStep } = token;
  return {
    sizeXXL: sizeUnit * (sizeStep + 8),
    // 48
    sizeXL: sizeUnit * (sizeStep + 4),
    // 32
    sizeLG: sizeUnit * (sizeStep + 2),
    // 24
    sizeMD: sizeUnit * (sizeStep + 1),
    // 20
    sizeMS: sizeUnit * sizeStep,
    // 16
    size: sizeUnit * sizeStep,
    // 16
    sizeSM: sizeUnit * (sizeStep - 1),
    // 12
    sizeXS: sizeUnit * (sizeStep - 2),
    // 8
    sizeXXS: sizeUnit * (sizeStep - 3)
    // 4
  };
}

// internal/schema/theme/source/themes/default/colorAlgorithm.ts
var getAlphaColor = (baseColor, alpha) => new FastColor2(baseColor).setA(alpha).toRgbString();
var getSolidColor = (baseColor, brightness) => {
  const instance = new FastColor2(baseColor);
  return instance.darken(brightness).toHexString();
};

// internal/schema/theme/source/themes/default/colors.ts
var generateColorPalettes = (baseColor) => {
  const colors = generate(baseColor);
  return {
    1: colors[0],
    2: colors[1],
    3: colors[2],
    4: colors[3],
    5: colors[4],
    6: colors[5],
    7: colors[6],
    8: colors[4],
    9: colors[5],
    10: colors[6]
  };
};
var generateNeutralColorPalettes = (bgBaseColor, textBaseColor, shadowColor) => {
  const colorBgBase = bgBaseColor || "#fff";
  const colorTextBase = textBaseColor || "#000";
  const colorShadow = shadowColor || "#000";
  return {
    colorBgBase,
    colorTextBase,
    colorShadow,
    colorText: getAlphaColor(colorTextBase, 0.88),
    colorTextSecondary: getAlphaColor(colorTextBase, 0.65),
    colorTextTertiary: getAlphaColor(colorTextBase, 0.45),
    colorTextQuaternary: getAlphaColor(colorTextBase, 0.25),
    colorFill: getAlphaColor(colorTextBase, 0.15),
    colorFillSecondary: getAlphaColor(colorTextBase, 0.06),
    colorFillTertiary: getAlphaColor(colorTextBase, 0.04),
    colorFillQuaternary: getAlphaColor(colorTextBase, 0.02),
    colorBgSolid: getAlphaColor(colorTextBase, 1),
    colorBgSolidHover: getAlphaColor(colorTextBase, 0.75),
    colorBgSolidActive: getAlphaColor(colorTextBase, 0.95),
    colorBgLayout: getSolidColor(colorBgBase, 4),
    colorBgContainer: getSolidColor(colorBgBase, 0),
    colorBgElevated: getSolidColor(colorBgBase, 0),
    colorBgSpotlight: getAlphaColor(colorTextBase, 0.85),
    colorBgBlur: "transparent",
    colorBorder: getSolidColor(colorBgBase, 15),
    colorBorderDisabled: getSolidColor(colorBgBase, 15),
    colorBorderSecondary: getSolidColor(colorBgBase, 6)
  };
};

// internal/schema/theme/source/themes/default/index.ts
function derivative(token) {
  presetPrimaryColors.pink = presetPrimaryColors.magenta;
  presetPalettes.pink = presetPalettes.magenta;
  const colorPalettes = Object.keys(defaultPresetColors).map((colorKey) => {
    const colors = token[colorKey] === presetPrimaryColors[colorKey] ? presetPalettes[colorKey] : generate(token[colorKey]);
    return Array.from({ length: 10 }, () => 1).reduce((prev, _, i) => {
      prev[`${colorKey}-${i + 1}`] = colors[i];
      prev[`${colorKey}${i + 1}`] = colors[i];
      return prev;
    }, {});
  }).reduce((prev, cur) => {
    prev = { ...prev, ...cur };
    return prev;
  }, {});
  return {
    ...token,
    ...colorPalettes,
    // Colors
    ...genColorMapToken(token, {
      generateColorPalettes,
      generateNeutralColorPalettes
    }),
    // Font
    ...genFontMapToken_default(token.fontSize),
    // Size
    ...genSizeMapToken(token),
    // Height
    ...genControlHeight_default(token),
    // Others
    ...genCommonMapToken(token)
  };
}

// internal/schema/theme/source/themes/dark/colorAlgorithm.ts
var getAlphaColor2 = (baseColor, alpha) => new FastColor2(baseColor).setA(alpha).toRgbString();
var getSolidColor2 = (baseColor, brightness) => {
  const instance = new FastColor2(baseColor);
  return instance.lighten(brightness).toHexString();
};

// internal/schema/theme/source/themes/dark/colors.ts
var generateColorPalettes2 = (baseColor) => {
  const colors = generate(baseColor, { theme: "dark" });
  return {
    1: colors[0],
    2: colors[1],
    3: colors[2],
    4: colors[3],
    5: colors[6],
    6: colors[5],
    7: colors[4],
    8: colors[6],
    9: colors[5],
    10: colors[4]
  };
};
var generateNeutralColorPalettes2 = (bgBaseColor, textBaseColor, shadowColor) => {
  const colorBgBase = bgBaseColor || "#000";
  const colorTextBase = textBaseColor || "#fff";
  const colorShadow = shadowColor || "rgba(255, 255, 255, 0.2)";
  return {
    colorBgBase,
    colorTextBase,
    colorShadow,
    colorText: getAlphaColor2(colorTextBase, 0.85),
    colorTextSecondary: getAlphaColor2(colorTextBase, 0.65),
    colorTextTertiary: getAlphaColor2(colorTextBase, 0.45),
    colorTextQuaternary: getAlphaColor2(colorTextBase, 0.25),
    colorFill: getAlphaColor2(colorTextBase, 0.18),
    colorFillSecondary: getAlphaColor2(colorTextBase, 0.12),
    colorFillTertiary: getAlphaColor2(colorTextBase, 0.08),
    colorFillQuaternary: getAlphaColor2(colorTextBase, 0.04),
    colorBgSolid: getAlphaColor2(colorTextBase, 0.95),
    colorBgSolidHover: getAlphaColor2(colorTextBase, 1),
    colorBgSolidActive: getAlphaColor2(colorTextBase, 0.9),
    colorBgElevated: getSolidColor2(colorBgBase, 12),
    colorBgContainer: getSolidColor2(colorBgBase, 8),
    colorBgLayout: getSolidColor2(colorBgBase, 0),
    colorBgSpotlight: getSolidColor2(colorBgBase, 26),
    colorBgBlur: getAlphaColor2(colorTextBase, 0.04),
    colorBorder: getSolidColor2(colorBgBase, 26),
    colorBorderDisabled: getSolidColor2(colorBgBase, 26),
    colorBorderSecondary: getSolidColor2(colorBgBase, 19)
  };
};

// internal/schema/theme/source/themes/dark/index.ts
var derivative2 = (token, mapToken) => {
  const colorPalettes = Object.keys(defaultPresetColors).map((colorKey) => {
    const colors = generate(token[colorKey], { theme: "dark" });
    return Array.from({ length: 10 }, () => 1).reduce((prev, _, i) => {
      prev[`${colorKey}-${i + 1}`] = colors[i];
      prev[`${colorKey}${i + 1}`] = colors[i];
      return prev;
    }, {});
  }).reduce((prev, cur) => {
    prev = { ...prev, ...cur };
    return prev;
  }, {});
  const mergedMapToken = mapToken ?? derivative(token);
  const colorMapToken = genColorMapToken(token, {
    generateColorPalettes: generateColorPalettes2,
    generateNeutralColorPalettes: generateNeutralColorPalettes2
  });
  const presetColorHoverActiveTokens = PresetColors.reduce(
    (prev, colorKey) => {
      const colorBase = token[colorKey];
      if (colorBase) {
        const colorPalette = generateColorPalettes2(colorBase);
        prev[`${colorKey}Hover`] = colorPalette[7];
        prev[`${colorKey}Active`] = colorPalette[5];
      }
      return prev;
    },
    {}
  );
  return {
    ...mergedMapToken,
    // Dark tokens
    ...colorPalettes,
    // Colors
    ...colorMapToken,
    ...presetColorHoverActiveTokens,
    // Customize selected item background color
    // https://github.com/ant-design/ant-design/issues/30524#issuecomment-871961867
    ...darkPrimaryBackground(colorMapToken)
  };
};
function darkPrimaryBackground(colorMapToken) {
  return {
    colorPrimaryBg: colorMapToken.colorPrimaryBorder,
    colorPrimaryBgHover: colorMapToken.colorPrimaryBorderHover
  };
}
var dark_default = derivative2;

// internal/schema/theme/source/themes/compact/genCompactSizeMapToken.ts
function genSizeMapToken2(token) {
  const { sizeUnit, sizeStep } = token;
  const compactSizeStep = sizeStep - 2;
  return {
    sizeXXL: sizeUnit * (compactSizeStep + 10),
    sizeXL: sizeUnit * (compactSizeStep + 6),
    sizeLG: sizeUnit * (compactSizeStep + 2),
    sizeMD: sizeUnit * (compactSizeStep + 2),
    sizeMS: sizeUnit * (compactSizeStep + 1),
    size: sizeUnit * compactSizeStep,
    sizeSM: sizeUnit * compactSizeStep,
    sizeXS: sizeUnit * (compactSizeStep - 1),
    sizeXXS: sizeUnit * (compactSizeStep - 1)
  };
}

// internal/schema/theme/source/themes/compact/index.ts
var derivative3 = (token, mapToken) => {
  const mergedMapToken = mapToken ?? derivative(token);
  const fontSize = mergedMapToken.fontSizeSM;
  const controlHeight = mergedMapToken.controlHeight - 4;
  return {
    ...mergedMapToken,
    ...genSizeMapToken2(mapToken ?? token),
    // font
    ...genFontMapToken_default(fontSize),
    // controlHeight
    controlHeight,
    ...genControlHeight_default({ ...mergedMapToken, controlHeight })
  };
};
var compact_default = derivative3;

// internal/schema/theme/source/util/getAlphaColor.ts
function isStableColor(color) {
  return color >= 0 && color <= 255;
}
function getAlphaColor3(frontColor, backgroundColor) {
  const { r: fR, g: fG, b: fB, a: originAlpha } = new FastColor2(frontColor).toRgb();
  if (originAlpha < 1) {
    return frontColor;
  }
  const { r: bR, g: bG, b: bB } = new FastColor2(backgroundColor).toRgb();
  for (let fA = 0.01; fA <= 1; fA += 0.01) {
    const r = Math.round((fR - bR * (1 - fA)) / fA);
    const g = Math.round((fG - bG * (1 - fA)) / fA);
    const b = Math.round((fB - bB * (1 - fA)) / fA);
    if (isStableColor(r) && isStableColor(g) && isStableColor(b)) {
      return new FastColor2({ r, g, b, a: Math.round(fA * 100) / 100 }).toRgbString();
    }
  }
  return new FastColor2({ r: fR, g: fG, b: fB, a: 1 }).toRgbString();
}
var getAlphaColor_default = getAlphaColor3;

// internal/schema/theme/source/util/alias.ts
function primaryAliases(mergedToken) {
  return {
    controlItemBgActive: mergedToken.colorPrimaryBg,
    controlItemBgActiveHover: mergedToken.colorPrimaryBgHover,
    controlItemBgActiveDisabled: mergedToken.colorFill,
    controlTmpOutline: mergedToken.colorFillQuaternary,
    controlOutline: getAlphaColor_default(mergedToken.colorPrimaryBg, mergedToken.colorBgContainer)
  };
}
function formatToken(derivativeToken) {
  const { override, ...restToken } = derivativeToken;
  const overrideTokens = { ...override };
  Object.keys(seed_default).forEach((token) => {
    delete overrideTokens[token];
  });
  const mergedToken = {
    ...restToken,
    ...overrideTokens
  };
  const shadowBaseColor = new FastColor2(mergedToken.colorShadow);
  const shadowBaseAlpha = shadowBaseColor.a;
  const getShadowColor = (alpha) => shadowBaseColor.clone().setA(shadowBaseAlpha * alpha).toRgbString();
  const screenXS = 480;
  const screenSM = 576;
  const screenMD = 768;
  const screenLG = 992;
  const screenXL = 1200;
  const screenXXL = 1600;
  const screenXXXL = 1920;
  if (mergedToken.motion === false) {
    const fastDuration = "0s";
    mergedToken.motionDurationFast = fastDuration;
    mergedToken.motionDurationMid = fastDuration;
    mergedToken.motionDurationSlow = fastDuration;
  }
  const aliasToken = {
    ...mergedToken,
    // ============== Background ============== //
    colorFillContent: mergedToken.colorFillSecondary,
    colorFillContentHover: mergedToken.colorFill,
    colorFillAlter: mergedToken.colorFillQuaternary,
    colorBgContainerDisabled: mergedToken.colorFillTertiary,
    // ============== Split ============== //
    colorBorderBg: mergedToken.colorBgContainer,
    colorSplit: getAlphaColor_default(mergedToken.colorBorderSecondary, mergedToken.colorBgContainer),
    // ============== Text ============== //
    colorTextPlaceholder: mergedToken.colorTextQuaternary,
    colorTextDisabled: mergedToken.colorTextQuaternary,
    colorTextHeading: mergedToken.colorText,
    colorTextLabel: mergedToken.colorTextSecondary,
    colorTextDescription: mergedToken.colorTextTertiary,
    colorTextLightSolid: mergedToken.colorWhite,
    colorHighlight: mergedToken.colorError,
    colorBgTextHover: mergedToken.colorFillSecondary,
    colorBgTextActive: mergedToken.colorFill,
    colorIcon: mergedToken.colorTextTertiary,
    colorIconHover: mergedToken.colorText,
    colorErrorOutline: getAlphaColor_default(mergedToken.colorErrorBg, mergedToken.colorBgContainer),
    colorWarningOutline: getAlphaColor_default(mergedToken.colorWarningBg, mergedToken.colorBgContainer),
    colorErrorAffix: mergedToken.colorError,
    colorWarningAffix: mergedToken.colorWarning,
    // Font
    fontHeight: Math.round(mergedToken.fontSize * mergedToken.lineHeight),
    fontHeightSM: Math.round(mergedToken.fontSizeSM * mergedToken.lineHeightSM),
    fontHeightLG: Math.round(mergedToken.fontSizeLG * mergedToken.lineHeightLG),
    fontSizeIcon: mergedToken.fontSizeSM,
    // Line
    lineWidthFocus: mergedToken.focusOutline === false ? 0 : mergedToken.lineWidth * 3,
    // Control
    lineWidth: mergedToken.lineWidth,
    controlOutlineWidth: mergedToken.lineWidth * 2,
    // Checkbox size and expand icon size
    controlInteractiveSize: mergedToken.controlHeight / 2,
    controlItemBgHover: mergedToken.colorFillTertiary,
    ...primaryAliases(mergedToken),
    lineType: mergedToken.lineType,
    borderRadius: mergedToken.borderRadius,
    borderRadiusXS: mergedToken.borderRadiusXS,
    borderRadiusSM: mergedToken.borderRadiusSM,
    borderRadiusLG: mergedToken.borderRadiusLG,
    fontWeightStrong: 600,
    opacityLoading: 0.65,
    linkDecoration: "none",
    linkHoverDecoration: "none",
    linkFocusDecoration: "none",
    controlPaddingHorizontal: 12,
    controlPaddingHorizontalSM: 8,
    paddingXXS: mergedToken.sizeXXS,
    paddingXS: mergedToken.sizeXS,
    paddingSM: mergedToken.sizeSM,
    padding: mergedToken.size,
    paddingMD: mergedToken.sizeMD,
    paddingLG: mergedToken.sizeLG,
    paddingXL: mergedToken.sizeXL,
    paddingContentHorizontalLG: mergedToken.sizeLG,
    paddingContentVerticalLG: mergedToken.sizeMS,
    paddingContentHorizontal: mergedToken.sizeMS,
    paddingContentVertical: mergedToken.sizeSM,
    paddingContentHorizontalSM: mergedToken.size,
    paddingContentVerticalSM: mergedToken.sizeXS,
    marginXXS: mergedToken.sizeXXS,
    marginXS: mergedToken.sizeXS,
    marginSM: mergedToken.sizeSM,
    margin: mergedToken.size,
    marginMD: mergedToken.sizeMD,
    marginLG: mergedToken.sizeLG,
    marginXL: mergedToken.sizeXL,
    marginXXL: mergedToken.sizeXXL,
    boxShadow: `
      0 6px 16px 0 ${getShadowColor(0.08)},
      0 3px 6px -4px ${getShadowColor(0.12)},
      0 9px 28px 8px ${getShadowColor(0.05)}
    `,
    boxShadowSecondary: `
      0 6px 16px 0 ${getShadowColor(0.08)},
      0 3px 6px -4px ${getShadowColor(0.12)},
      0 9px 28px 8px ${getShadowColor(0.05)}
    `,
    boxShadowTertiary: `
      0 1px 2px 0 ${getShadowColor(0.05)},
      0 1px 6px -1px ${getShadowColor(0.03)},
      0 2px 4px 0 ${getShadowColor(0.03)}
    `,
    screenXS,
    screenXSMin: screenXS,
    screenXSMax: screenSM - 1,
    screenSM,
    screenSMMin: screenSM,
    screenSMMax: screenMD - 1,
    screenMD,
    screenMDMin: screenMD,
    screenMDMax: screenLG - 1,
    screenLG,
    screenLGMin: screenLG,
    screenLGMax: screenXL - 1,
    screenXL,
    screenXLMin: screenXL,
    screenXLMax: screenXXL - 1,
    screenXXL,
    screenXXLMin: screenXXL,
    screenXXLMax: screenXXXL - 1,
    screenXXXL,
    screenXXXLMin: screenXXXL,
    boxShadowPopoverArrow: `2px 2px 5px ${getShadowColor(0.05)}`,
    dropShadowPopover: `drop-shadow(0 6px 16px ${getShadowColor(0.08)}) drop-shadow(0 3px 6px ${getShadowColor(0.12)}) drop-shadow(0 9px 28px ${getShadowColor(0.05)})`,
    boxShadowCard: `
      0 1px 2px -2px ${getShadowColor(0.16)},
      0 3px 6px 0 ${getShadowColor(0.12)},
      0 5px 12px 4px ${getShadowColor(0.09)}
    `,
    boxShadowDrawerRight: `
      -6px 0 16px 0 ${getShadowColor(0.08)},
      -3px 0 6px -4px ${getShadowColor(0.12)},
      -9px 0 28px 8px ${getShadowColor(0.05)}
    `,
    boxShadowDrawerLeft: `
      6px 0 16px 0 ${getShadowColor(0.08)},
      3px 0 6px -4px ${getShadowColor(0.12)},
      9px 0 28px 8px ${getShadowColor(0.05)}
    `,
    boxShadowDrawerUp: `
      0 6px 16px 0 ${getShadowColor(0.08)},
      0 3px 6px -4px ${getShadowColor(0.12)},
      0 9px 28px 8px ${getShadowColor(0.05)}
    `,
    boxShadowDrawerDown: `
      0 -6px 16px 0 ${getShadowColor(0.08)},
      0 -3px 6px -4px ${getShadowColor(0.12)},
      0 -9px 28px 8px ${getShadowColor(0.05)}
    `,
    boxShadowTabsOverflowLeft: `inset 10px 0 8px -8px ${getShadowColor(0.08)}`,
    boxShadowTabsOverflowRight: `inset -10px 0 8px -8px ${getShadowColor(0.08)}`,
    boxShadowTabsOverflowTop: `inset 0 10px 8px -8px ${getShadowColor(0.08)}`,
    boxShadowTabsOverflowBottom: `inset 0 -10px 8px -8px ${getShadowColor(0.08)}`,
    // Override AliasToken
    ...overrideTokens
  };
  return aliasToken;
}

// internal/schema/theme/source/primitives/go.ts
function run(name) {
  throw new Error(`theme: ${name} requires the configured theme endpoint`);
}

// internal/schema/theme/source/core.ts
function compute(override, algorithms) {
  const token = { ...seed_default, ...override };
  return derive(token, override, algorithms);
}
function builtin(name, token, previous) {
  const implementations = { default: derivative, dark: dark_default, compact: compact_default };
  return implementations[name](token, previous);
}
function derive(token, override, algorithms, component = "") {
  let result;
  algorithms.forEach((name) => {
    if (name === "default" || name === "dark" || name === "compact") result = builtin(name, token, result);
    else result = run(name, token, result, component);
  });
  return formatToken({ ...result, override });
}

// internal/schema/theme/source/empty-colors.ts
function solid(color, background) {
  if (color.startsWith("var(") || background.startsWith("var(")) return color;
  return new FastColor2(color).onBackground(background).toHexString();
}
function emptyColors(token) {
  return {
    panel: solid(token.colorFillTertiary, token.colorBgContainer),
    border: solid(token.colorTextQuaternary, token.colorBgContainer),
    detail: solid(token.colorFill, token.colorBgContainer),
    shadow: solid(token.colorFillSecondary, token.colorBgContainer),
    icon: token.colorBgContainer,
    simpleBorder: solid(token.colorFill, token.colorBgContainer),
    simpleShadow: solid(token.colorFillTertiary, token.colorBgContainer),
    simpleContent: solid(token.colorFillQuaternary, token.colorBgContainer)
  };
}

// internal/schema/theme/source/components/upload.ts
var prepareComponentToken = (token) => ({
  actionsColor: token.colorIcon,
  pictureCardSize: token.controlHeightLG * 2.55
});

// internal/schema/theme/source/components/tree.ts
var initComponentToken = (token) => {
  const titleHeight = token.controlHeightSM;
  return {
    titleHeight,
    switcherSize: titleHeight,
    indentSize: titleHeight,
    nodeHoverBg: token.controlItemBgHover,
    nodeHoverColor: token.colorText,
    nodeSelectedBg: token.controlItemBgActive,
    nodeSelectedColor: token.colorText
  };
};
var prepareComponentToken2 = (token) => ({
  ...initComponentToken(token),
  directoryNodeSelectedColor: token.colorTextLightSolid,
  directoryNodeSelectedBg: token.colorPrimary
});

// internal/schema/theme/source/components/treeselect.ts
var prepareComponentToken3 = initComponentToken;

// internal/schema/theme/source/components/cascader.ts
var prepareComponentToken4 = (token) => {
  const itemPaddingVertical = Math.round(
    (token.controlHeight - token.fontSize * token.lineHeight) / 2
  );
  return {
    controlWidth: 184,
    controlItemWidth: 111,
    dropdownHeight: 180,
    optionSelectedBg: token.controlItemBgActive,
    optionSelectedFontWeight: token.fontWeightStrong,
    optionPadding: `${itemPaddingVertical}px ${token.paddingSM}px`,
    menuPadding: token.paddingXXS,
    optionSelectedColor: token.colorText
  };
};

// internal/schema/theme/source/components/listy.ts
var prepareComponentToken5 = (token) => ({
  itemPaddingBlock: token.paddingSM,
  itemPaddingInline: token.padding
});

// internal/schema/theme/source/components/colorpicker.ts
var prepareComponentToken6 = () => ({});

// internal/schema/theme/source/components/table.ts
var prepareComponentToken7 = (token) => {
  const {
    colorFillAlter,
    colorBgContainer,
    colorTextHeading,
    colorFillSecondary,
    colorFillContent,
    controlItemBgActive,
    controlItemBgActiveHover,
    padding,
    paddingSM,
    paddingXS,
    colorBorderSecondary,
    borderRadiusLG,
    controlHeight,
    colorTextPlaceholder,
    fontSize,
    fontSizeSM,
    lineHeight,
    lineWidth,
    colorIcon,
    colorIconHover,
    opacityLoading,
    controlInteractiveSize
  } = token;
  const colorFillSecondarySolid = new FastColor2(colorFillSecondary).onBackground(colorBgContainer).toHexString();
  const colorFillContentSolid = new FastColor2(colorFillContent).onBackground(colorBgContainer).toHexString();
  const colorFillAlterSolid = new FastColor2(colorFillAlter).onBackground(colorBgContainer).toHexString();
  const baseColorAction = new FastColor2(colorIcon);
  const baseColorActionHover = new FastColor2(colorIconHover);
  const expandIconHalfInner = controlInteractiveSize / 2 - lineWidth;
  const expandIconSize = expandIconHalfInner * 2 + lineWidth * 3;
  return {
    headerBg: colorFillAlterSolid,
    headerColor: colorTextHeading,
    headerSortActiveBg: colorFillSecondarySolid,
    headerSortHoverBg: colorFillContentSolid,
    bodySortBg: colorFillAlterSolid,
    rowHoverBg: colorFillAlterSolid,
    rowSelectedBg: controlItemBgActive,
    rowSelectedHoverBg: controlItemBgActiveHover,
    rowExpandedBg: colorFillAlter,
    cellPaddingBlock: padding,
    cellPaddingInline: padding,
    cellPaddingBlockMD: paddingSM,
    cellPaddingInlineMD: paddingXS,
    cellPaddingBlockSM: paddingXS,
    cellPaddingInlineSM: paddingXS,
    borderColor: colorBorderSecondary,
    headerBorderRadius: borderRadiusLG,
    footerBg: colorFillAlterSolid,
    footerColor: colorTextHeading,
    cellFontSize: fontSize,
    cellFontSizeMD: fontSize,
    cellFontSizeSM: fontSize,
    headerSplitColor: colorBorderSecondary,
    fixedHeaderSortActiveBg: colorFillSecondarySolid,
    headerFilterHoverBg: colorFillContent,
    filterDropdownMenuBg: colorBgContainer,
    filterDropdownBg: colorBgContainer,
    expandIconBg: colorBgContainer,
    selectionColumnWidth: controlHeight,
    stickyScrollBarBg: colorTextPlaceholder,
    stickyScrollBarBorderRadius: 100,
    expandIconMarginTop: (fontSize * lineHeight - lineWidth * 3) / 2 - Math.ceil((fontSizeSM * 1.4 - lineWidth * 3) / 2),
    headerIconColor: baseColorAction.clone().setA(baseColorAction.a * opacityLoading).toRgbString(),
    headerIconHoverColor: baseColorActionHover.clone().setA(baseColorActionHover.a * opacityLoading).toRgbString(),
    expandIconHalfInner,
    expandIconSize,
    expandIconScale: controlInteractiveSize / expandIconSize
  };
};

// internal/schema/theme/source/components/input.ts
var initComponentToken2 = (token) => {
  const {
    controlHeight,
    fontSize,
    lineHeight,
    lineWidth,
    lineWidthFocus,
    controlHeightSM,
    controlHeightLG,
    fontSizeLG,
    lineHeightLG,
    paddingSM,
    controlPaddingHorizontalSM,
    controlPaddingHorizontal,
    colorFillAlter,
    colorPrimaryHover,
    colorPrimary,
    controlOutlineWidth,
    controlOutline,
    colorErrorOutline,
    colorWarningOutline,
    colorBgContainer,
    inputFontSize,
    inputFontSizeLG,
    inputFontSizeSM
  } = token;
  const mergedFontSize = inputFontSize || fontSize;
  const mergedFontSizeSM = inputFontSizeSM || mergedFontSize;
  const mergedFontSizeLG = inputFontSizeLG || fontSizeLG;
  const paddingBlock = Math.round((controlHeight - mergedFontSize * lineHeight) / 2 * 10) / 10 - lineWidth;
  const paddingBlockSM = Math.round((controlHeightSM - mergedFontSizeSM * lineHeight) / 2 * 10) / 10 - lineWidth;
  const paddingBlockLG = Math.ceil((controlHeightLG - mergedFontSizeLG * lineHeightLG) / 2 * 10) / 10 - lineWidth;
  const componentToken = {
    lineWidthFocus: lineWidthFocus === 0 ? 0 : lineWidth,
    paddingBlock: Math.max(paddingBlock, 0),
    paddingBlockSM: Math.max(paddingBlockSM, 0),
    paddingBlockLG: Math.max(paddingBlockLG, 0),
    paddingInline: paddingSM - lineWidth,
    paddingInlineSM: controlPaddingHorizontalSM - lineWidth,
    paddingInlineLG: controlPaddingHorizontal - lineWidth,
    addonBg: colorFillAlter,
    activeBorderColor: colorPrimary,
    hoverBorderColor: colorPrimaryHover,
    activeShadow: `0 0 0 ${controlOutlineWidth}px ${controlOutline}`,
    errorActiveShadow: `0 0 0 ${controlOutlineWidth}px ${colorErrorOutline}`,
    warningActiveShadow: `0 0 0 ${controlOutlineWidth}px ${colorWarningOutline}`,
    hoverBg: colorBgContainer,
    activeBg: colorBgContainer,
    inputFontSize: mergedFontSize,
    inputFontSizeLG: mergedFontSizeLG,
    inputFontSizeSM: mergedFontSizeSM
  };
  return componentToken;
};

// internal/schema/theme/source/components/picker-panel.ts
function initPanelComponentToken(token) {
  const {
    colorBgContainerDisabled,
    controlHeight,
    controlHeightSM,
    controlHeightLG,
    paddingXXS,
    lineWidth
  } = token;
  const dblPaddingXXS = paddingXXS * 2;
  const dblLineWidth = lineWidth * 2;
  return {
    INTERNAL_FIXED_ITEM_MARGIN: Math.floor(paddingXXS / 2),
    cellHoverBg: token.controlItemBgHover,
    cellActiveWithRangeBg: token.controlItemBgActive,
    cellHoverWithRangeBg: new FastColor2(token.colorPrimary).lighten(35).toHexString(),
    cellRangeBorderColor: new FastColor2(token.colorPrimary).lighten(20).toHexString(),
    cellBgDisabled: colorBgContainerDisabled,
    timeColumnWidth: controlHeightLG * 1.4,
    timeColumnHeight: 28 * 8,
    timeCellHeight: 28,
    cellWidth: controlHeightSM * 1.5,
    cellHeight: controlHeightSM,
    textHeight: controlHeightLG,
    withoutTimeCellHeight: controlHeightLG * 1.65,
    multipleItemBg: token.colorFillSecondary,
    multipleItemBorderColor: "transparent",
    multipleItemHeight: Math.min(controlHeight - dblPaddingXXS, controlHeight - dblLineWidth),
    multipleItemHeightSM: Math.min(controlHeightSM - dblPaddingXXS, controlHeightSM - dblLineWidth),
    multipleItemHeightLG: Math.min(controlHeightLG - dblPaddingXXS, controlHeightLG - dblLineWidth),
    multipleSelectorBgDisabled: colorBgContainerDisabled,
    multipleItemColorDisabled: token.colorTextDisabled,
    multipleItemBorderColorDisabled: "transparent"
  };
}

// internal/schema/theme/source/components/tooltip.ts
function prepareArrowToken(token) {
  const radius = token.borderRadiusOuter;
  const unit3 = token.sizePopupArrow / 2;
  const sqrt2 = Math.sqrt(2);
  const inv = 1 / sqrt2;
  const bx = radius / sqrt2;
  const by = unit3 - radius * (1 - inv);
  const cx = unit3 - token.borderRadiusXS * inv;
  const cy = radius * (sqrt2 - 1) + token.borderRadiusXS * inv;
  const dx = 2 * unit3 - cx;
  const ex = 2 * unit3 - bx;
  const polygonOffset = radius * (sqrt2 - 1);
  return {
    arrowShadowWidth: unit3 * sqrt2 + radius * (sqrt2 - 2),
    arrowPath: `path('M 0 ${unit3} A ${radius} ${radius} 0 0 0 ${bx} ${by} L ${cx} ${cy} A ${token.borderRadiusXS} ${token.borderRadiusXS} 0 0 1 ${dx} ${cy} L ${ex} ${by} A ${radius} ${radius} 0 0 0 ${2 * unit3} ${unit3} Z')`,
    arrowPolygon: `polygon(${polygonOffset}px 100%, 50% ${polygonOffset}px, ${2 * unit3 - polygonOffset}px 100%, ${polygonOffset}px 100%)`
  };
}
function prepareComponentToken8(token) {
  return {
    zIndexPopup: token.zIndexPopupBase + 70,
    maxWidth: 250,
    arrowOffsetHorizontal: token.borderRadius > 12 ? token.borderRadius + 2 : 12,
    arrowOffsetVertical: 8,
    ...prepareArrowToken({ ...token, borderRadiusOuter: Math.min(token.borderRadiusOuter, 4) })
  };
}
function tooltipContrast(color) {
  const rgb = new FastColor2(color).toRgb();
  return { color: (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255 < 0.5 ? "#FFF" : "#000" };
}

// internal/schema/theme/source/components/datepicker.ts
var prepareComponentToken9 = (token) => ({
  ...initComponentToken2(token),
  ...initPanelComponentToken(token),
  ...prepareArrowToken(token),
  presetsWidth: 120,
  presetsMaxWidth: 200,
  zIndexPopup: token.zIndexPopupBase + 50
});

// internal/schema/theme/source/components/calendar.ts
var prepareComponentToken10 = (token) => ({
  fullBg: token.colorBgContainer,
  fullPanelBg: token.colorBgContainer,
  itemActiveBg: token.controlItemBgActive,
  yearControlWidth: 80,
  monthControlWidth: 70,
  miniContentHeight: 256,
  ...initPanelComponentToken(token)
});

// internal/schema/theme/source/components/mentions.ts
var prepareComponentToken11 = (token) => ({
  ...initComponentToken2(token),
  dropdownHeight: 250,
  controlItemWidth: 100,
  zIndexPopup: token.zIndexPopupBase + 50,
  itemPaddingVertical: (token.controlHeight - token.fontHeight) / 2
});

// internal/schema/theme/source/components/carousel.ts
var prepareComponentToken12 = (token) => {
  const dotActiveWidth = 24;
  return {
    arrowSize: 16,
    arrowOffset: token.marginXS,
    dotWidth: 16,
    dotHeight: 3,
    dotGap: token.marginXXS,
    dotOffset: 12,
    dotWidthActive: dotActiveWidth,
    dotActiveWidth
  };
};

// internal/schema/theme/source/components/tour.ts
var prepareComponentToken13 = (token) => ({
  zIndexPopup: token.zIndexPopupBase + 70,
  closeBtnSize: token.fontSize * token.lineHeight,
  primaryPrevBtnBg: new FastColor2(token.colorTextLightSolid).setA(0.15).toRgbString(),
  primaryNextBtnHoverBg: new FastColor2(token.colorBgTextHover).onBackground(token.colorWhite).toRgbString(),
  arrowOffsetHorizontal: token.borderRadiusLG > 12 ? token.borderRadiusLG + 2 : 12,
  arrowOffsetVertical: 8,
  ...prepareArrowToken(token)
});

// internal/schema/theme/source/components/transfer.ts
var prepareComponentToken14 = (token) => {
  const { fontSize, lineHeight, controlHeight, controlHeightLG, lineWidth } = token;
  const fontHeight = Math.round(fontSize * lineHeight);
  return {
    listWidth: 180,
    listHeight: 200,
    listWidthLG: 250,
    headerHeight: controlHeightLG,
    itemHeight: controlHeight,
    itemPaddingBlock: (controlHeight - fontHeight) / 2,
    transferHeaderVerticalPadding: Math.ceil((controlHeightLG - lineWidth - fontHeight) / 2)
  };
};

// internal/schema/theme/source/components/notification.ts
var prepareComponentToken15 = (token) => ({
  zIndexPopup: token.zIndexPopupBase + 1050,
  width: 384,
  progressBg: `linear-gradient(90deg, ${token.colorPrimaryBorderHover}, ${token.colorPrimary})`
  // The four undefined native defaults are declared by optionalDefaults metadata.
});

// internal/schema/theme/source/components/image.ts
var prepareComponentToken16 = (token) => ({
  zIndexPopup: token.zIndexPopupBase + 80,
  previewOperationColor: new FastColor2(token.colorTextLightSolid).setA(0.65).toRgbString(),
  previewOperationHoverColor: new FastColor2(token.colorTextLightSolid).setA(0.85).toRgbString(),
  previewOperationColorDisabled: new FastColor2(token.colorTextLightSolid).setA(0.25).toRgbString(),
  previewOperationSize: token.fontSizeIcon * 1.5,
  progressAnimationDuration: "3s"
});

// internal/schema/theme/source/components/typography.ts
var prepareComponentToken17 = () => ({
  titleMarginTop: "1.2em",
  titleMarginBottom: "0.5em"
});

// internal/schema/theme/source/components/masonry.ts
var prepareComponentToken18 = () => ({});

// internal/schema/theme/source/components/primitives.ts
var isBright = (value, bgColorToken) => {
  const { r, g, b, a } = value.toRgb();
  const hsv = new FastColor2(value.toRgbString()).onBackground(bgColorToken).toHsv();
  if (a <= 0.5) {
    return hsv.v > 0.5;
  }
  return r * 0.299 + g * 0.587 + b * 0.114 > 192;
};
function unit(num) {
  if (typeof num === "number") return `${num}px`;
  return num;
}

// internal/schema/theme/source/components/list.ts
var prepareComponentToken19 = (token) => ({
  contentWidth: 220,
  itemPadding: `${unit(token.paddingContentVertical)} 0`,
  itemPaddingSM: `${unit(token.paddingContentVerticalSM)} ${unit(token.paddingContentHorizontal)}`,
  itemPaddingLG: `${unit(token.paddingContentVerticalLG)} ${unit(token.paddingContentHorizontalLG)}`,
  headerBg: "transparent",
  footerBg: "transparent",
  emptyTextPadding: token.padding,
  metaMarginBottom: token.padding,
  avatarMarginRight: token.padding,
  titleMarginBottom: token.paddingSM,
  descriptionFontSize: token.fontSize
});

// internal/schema/theme/source/components/slider.ts
var prepareComponentToken20 = (token) => {
  const increaseHandleWidth = 1;
  const controlSize = token.controlHeightLG / 4;
  const controlSizeHover = token.controlHeightSM / 2;
  const handleLineWidth = token.lineWidth + increaseHandleWidth;
  const handleLineWidthHover = token.lineWidth + increaseHandleWidth * 1.5;
  const handleActiveColor = token.colorPrimary;
  const handleActiveOutlineColor = new FastColor2(handleActiveColor).setA(0.2).toRgbString();
  return {
    controlSize,
    railSize: 4,
    handleSize: controlSize,
    handleSizeHover: controlSizeHover,
    dotSize: 8,
    handleLineWidth,
    handleLineWidthHover,
    railBg: token.colorFillTertiary,
    railHoverBg: token.colorFillSecondary,
    trackBg: token.colorPrimaryBorder,
    trackHoverBg: token.colorPrimaryBorderHover,
    handleColor: token.colorPrimaryBorder,
    handleActiveColor,
    handleActiveOutlineColor,
    handleColorDisabled: new FastColor2(token.colorTextDisabled).onBackground(token.colorBgContainer).toHexString(),
    dotBorderColor: token.colorBorderSecondary,
    dotActiveBorderColor: token.colorPrimaryBorder,
    trackBgDisabled: token.colorBgContainerDisabled
  };
};

// internal/schema/theme/source/components/inputnumber.ts
var prepareComponentToken21 = (token) => {
  const handleVisible = token.handleVisible ?? "auto";
  const handleWidth = token.controlHeightSM - token.lineWidth * 2;
  return {
    ...initComponentToken2(token),
    controlWidth: 90,
    handleWidth,
    handleFontSize: token.fontSize / 2,
    handleVisible,
    handleActiveBg: token.colorFillAlter,
    handleBg: token.colorBgContainer,
    filledHandleBg: new FastColor2(token.colorFillSecondary).onBackground(token.colorBgContainer).toHexString(),
    handleHoverColor: token.colorPrimary,
    handleBorderColor: token.colorBorder,
    handleOpacity: handleVisible === true ? 1 : 0,
    handleVisibleWidth: handleVisible === true ? handleWidth : 0
  };
};

// internal/schema/theme/source/components/modal.ts
var prepareComponentToken22 = (token) => ({
  footerBg: "transparent",
  headerBg: "transparent",
  titleLineHeight: token.lineHeightHeading5,
  titleFontSize: token.fontSizeHeading5,
  contentBg: token.colorBgElevated,
  titleColor: token.colorTextHeading,
  // Native internal defaults remain in the component token program.
  contentPadding: token.wireframe ? 0 : `${unit(token.paddingMD)} ${unit(token.paddingContentHorizontalLG)}`,
  headerPadding: token.wireframe ? `${unit(token.padding)} ${unit(token.paddingLG)}` : 0,
  headerBorderBottom: token.wireframe ? `${unit(token.lineWidth)} ${token.lineType} ${token.colorSplit}` : "none",
  headerMarginBottom: token.wireframe ? 0 : token.marginXS,
  bodyPadding: token.wireframe ? token.paddingLG : 0,
  footerPadding: token.wireframe ? `${unit(token.paddingXS)} ${unit(token.padding)}` : 0,
  footerBorderTop: token.wireframe ? `${unit(token.lineWidth)} ${token.lineType} ${token.colorSplit}` : "none",
  footerBorderRadius: token.wireframe ? `0 0 ${unit(token.borderRadiusLG)} ${unit(token.borderRadiusLG)}` : 0,
  footerMarginTop: token.wireframe ? 0 : token.marginSM,
  confirmBodyPadding: token.wireframe ? `${unit(token.padding * 2)} ${unit(token.padding * 2)} ${unit(token.paddingLG)}` : 0,
  confirmIconMarginInlineEnd: token.wireframe ? token.margin : token.marginSM,
  confirmBtnsMarginTop: token.wireframe ? token.marginLG : token.marginSM,
  mask: true
});

// internal/schema/theme/source/components/pagination.ts
var prepareComponentToken23 = (token) => ({
  itemBg: token.colorBgContainer,
  itemSize: token.controlHeight,
  itemSizeSM: token.controlHeightSM,
  itemSizeLG: token.controlHeightLG,
  itemActiveBg: token.colorBgContainer,
  itemActiveColor: token.colorPrimary,
  itemActiveColorHover: token.colorPrimaryHover,
  itemLinkBg: token.colorBgContainer,
  itemActiveColorDisabled: token.colorTextDisabled,
  itemActiveBgDisabled: token.controlItemBgActiveDisabled,
  itemInputBg: token.colorBgContainer,
  miniOptionsSizeChangerTop: 0,
  ...initComponentToken2(token)
});

// internal/schema/theme/source/components/drawer.ts
var prepareComponentToken24 = (token) => ({
  zIndexPopup: token.zIndexPopupBase,
  footerPaddingBlock: token.paddingXS,
  footerPaddingInline: token.padding,
  draggerSize: 4
});

// internal/schema/theme/source/components/splitter.ts
var prepareComponentToken25 = (token) => {
  const splitBarSize = token.splitBarSize || 2;
  const splitTriggerSize = token.splitTriggerSize || 6;
  const resizeSpinnerSize = token.resizeSpinnerSize || 20;
  const splitBarDraggableSize = token.splitBarDraggableSize ?? resizeSpinnerSize;
  return { splitBarSize, splitTriggerSize, splitBarDraggableSize, resizeSpinnerSize };
};

// internal/schema/theme/source/components/popconfirm.ts
var prepareComponentToken26 = (token) => ({
  zIndexPopup: token.zIndexPopupBase + 60
});

// internal/schema/theme/source/components/breadcrumb.ts
var prepareComponentToken27 = (token) => ({
  itemColor: token.colorTextDescription,
  lastItemColor: token.colorText,
  iconFontSize: token.fontSize,
  linkColor: token.colorTextDescription,
  linkHoverColor: token.colorText,
  separatorColor: token.colorTextDescription,
  separatorMargin: token.marginXS
});

// internal/schema/theme/source/components/dropdown.ts
var prepareComponentToken28 = (token) => ({
  zIndexPopup: token.zIndexPopupBase + 50,
  paddingBlock: (token.controlHeight - token.fontSize * token.lineHeight) / 2,
  arrowOffsetHorizontal: token.borderRadiusLG > 12 ? token.borderRadiusLG + 2 : 12,
  arrowOffsetVertical: 8,
  ...prepareArrowToken(token)
});

// internal/schema/theme/source/components/backtop.ts
var prepareComponentToken29 = (token) => ({
  zIndexPopup: token.zIndexBase + 10
});

// internal/schema/theme/source/components/menu.ts
var prepareComponentToken30 = (token) => {
  const {
    colorPrimary,
    colorError,
    colorTextDisabled,
    colorErrorBg,
    colorText,
    colorTextDescription,
    colorBgContainer,
    colorFillAlter,
    colorFillContent,
    lineWidth,
    lineWidthBold,
    controlItemBgActive,
    colorBgTextHover,
    controlHeightLG,
    lineHeight,
    colorBgElevated,
    marginXXS,
    padding,
    fontSize,
    controlHeightSM,
    fontSizeLG,
    colorTextLightSolid,
    colorErrorHover
  } = token;
  const activeBarWidth = token.activeBarWidth ?? 0;
  const activeBarBorderWidth = token.activeBarBorderWidth ?? lineWidth;
  const itemMarginInline = token.itemMarginInline ?? token.marginXXS;
  const colorTextDark = new FastColor2(colorTextLightSolid).setA(0.65).toRgbString();
  return {
    dropdownWidth: 160,
    zIndexPopup: token.zIndexPopupBase + 50,
    radiusItem: token.borderRadiusLG,
    itemBorderRadius: token.borderRadiusLG,
    radiusSubMenuItem: token.borderRadiusSM,
    subMenuItemBorderRadius: token.borderRadiusSM,
    colorItemText: colorText,
    itemColor: colorText,
    colorItemTextHover: colorText,
    itemHoverColor: colorText,
    colorItemTextHoverHorizontal: colorPrimary,
    horizontalItemHoverColor: colorPrimary,
    colorGroupTitle: colorTextDescription,
    groupTitleColor: colorTextDescription,
    colorItemTextSelected: colorPrimary,
    itemSelectedColor: colorPrimary,
    subMenuItemSelectedColor: colorPrimary,
    colorItemTextSelectedHorizontal: colorPrimary,
    horizontalItemSelectedColor: colorPrimary,
    colorItemBg: colorBgContainer,
    itemBg: colorBgContainer,
    colorItemBgHover: colorBgTextHover,
    itemHoverBg: colorBgTextHover,
    colorItemBgActive: colorFillContent,
    itemActiveBg: controlItemBgActive,
    colorSubItemBg: colorFillAlter,
    subMenuItemBg: colorFillAlter,
    colorItemBgSelected: controlItemBgActive,
    itemSelectedBg: controlItemBgActive,
    colorItemBgSelectedHorizontal: "transparent",
    horizontalItemSelectedBg: "transparent",
    colorActiveBarWidth: 0,
    activeBarWidth,
    colorActiveBarHeight: lineWidthBold,
    activeBarHeight: lineWidthBold,
    colorActiveBarBorderSize: lineWidth,
    activeBarBorderWidth,
    // Disabled
    colorItemTextDisabled: colorTextDisabled,
    itemDisabledColor: colorTextDisabled,
    // Danger
    colorDangerItemText: colorError,
    dangerItemColor: colorError,
    colorDangerItemTextHover: colorError,
    dangerItemHoverColor: colorError,
    colorDangerItemTextSelected: colorError,
    dangerItemSelectedColor: colorError,
    colorDangerItemBgActive: colorErrorBg,
    dangerItemActiveBg: colorErrorBg,
    colorDangerItemBgSelected: colorErrorBg,
    dangerItemSelectedBg: colorErrorBg,
    itemMarginInline,
    horizontalItemBorderRadius: 0,
    horizontalItemHoverBg: "transparent",
    itemHeight: controlHeightLG,
    groupTitleLineHeight: lineHeight,
    collapsedWidth: controlHeightLG * 2,
    popupBg: colorBgElevated,
    itemMarginBlock: marginXXS,
    itemPaddingInline: padding,
    horizontalLineHeight: `${controlHeightLG * 1.15}px`,
    iconSize: fontSize,
    iconMarginInlineEnd: controlHeightSM - fontSize,
    collapsedIconSize: fontSizeLG,
    groupTitleFontSize: fontSize,
    // Disabled
    darkItemDisabledColor: new FastColor2(colorTextLightSolid).setA(0.25).toRgbString(),
    // Dark
    darkItemColor: colorTextDark,
    darkDangerItemColor: colorError,
    darkItemBg: "#001529",
    darkPopupBg: "#001529",
    darkSubMenuItemBg: "#000c17",
    darkItemSelectedColor: colorTextLightSolid,
    darkItemSelectedBg: colorPrimary,
    darkDangerItemSelectedBg: colorError,
    darkItemHoverBg: "transparent",
    darkGroupTitleColor: colorTextDark,
    darkItemHoverColor: colorTextLightSolid,
    darkDangerItemHoverColor: colorErrorHover,
    darkDangerItemSelectedColor: colorTextLightSolid,
    darkDangerItemActiveBg: colorError,
    // internal
    itemWidth: activeBarWidth ? `calc(100% + ${activeBarBorderWidth}px)` : `calc(100% - ${itemMarginInline * 2}px)`
  };
};

// internal/schema/theme/source/components/rate.ts
var prepareComponentToken31 = (token) => ({
  lineWidthFocus: token.lineWidthFocus === 0 ? 0 : token.lineWidth,
  starColor: token.yellow6,
  starSize: token.controlHeight * 0.625,
  starSizeSM: token.controlHeightSM * 0.625,
  starSizeLG: token.controlHeightLG * 0.625,
  starHoverScale: "scale(1.1)",
  starBg: token.colorFillContent
});

// internal/schema/theme/source/components/anchor.ts
var prepareComponentToken32 = (token) => ({
  linkPaddingBlock: token.paddingXXS,
  linkPaddingInlineStart: token.padding
});

// internal/schema/theme/source/components/qrcode.ts
var prepareComponentToken33 = (token) => ({ QRCodeCoverBackgroundColor: new FastColor2(token.colorBgContainer).setA(0.96).toRgbString() });

// internal/schema/theme/source/components/collapse.ts
var unit2 = (value) => typeof value === "number" ? `${value}px` : value;
var prepareComponentToken34 = (token) => ({
  headerPadding: `${unit2(token.paddingSM)} ${unit2(token.padding)}`,
  headerPaddingSM: `${unit2(token.paddingXS)} ${unit2(token.paddingSM)} ${unit2(token.paddingXS)} ${unit2(token.paddingXS)}`,
  headerPaddingLG: `${unit2(token.padding)} ${unit2(token.paddingLG)} ${unit2(token.padding)} ${unit2(token.padding)}`,
  headerBg: token.colorFillAlter,
  contentPadding: `${unit2(token.padding)} ${unit2(16)}`,
  contentPaddingSM: token.paddingSM,
  contentPaddingLG: token.paddingLG,
  contentBg: token.colorBgContainer,
  borderlessContentPadding: `${unit2(token.paddingXXS)} ${unit2(16)} ${unit2(token.padding)}`,
  borderlessContentBg: "transparent"
});

// internal/schema/theme/source/components/statistic.ts
var prepareComponentToken35 = (token) => ({
  titleFontSize: token.fontSize,
  contentFontSize: token.fontSizeHeading3
});

// internal/schema/theme/source/components/timeline.ts
var prepareComponentToken36 = (token) => ({
  tailColor: token.colorSplit,
  tailWidth: token.lineWidthBold,
  dotBorderWidth: token.lineWidthBold,
  // dotBg and dotSize have no native defaults; metadata declares override kinds.
  itemPaddingBottom: token.padding * 1.25
});

// internal/schema/theme/source/components/select.ts
var prepareComponentToken37 = (token) => {
  const {
    fontSize,
    lineHeight,
    lineWidth,
    lineWidthFocus,
    controlHeight,
    controlHeightSM,
    controlHeightLG,
    paddingXXS,
    controlPaddingHorizontal,
    zIndexPopupBase,
    colorText,
    fontWeightStrong,
    controlItemBgActive,
    controlItemBgHover,
    colorBgContainer,
    colorFillSecondary,
    colorBgContainerDisabled,
    colorTextDisabled,
    colorPrimaryHover,
    colorPrimary,
    controlOutline
  } = token;
  const dblPaddingXXS = paddingXXS * 2;
  const dblLineWidth = lineWidth * 2;
  const multipleItemHeight = Math.min(controlHeight - dblPaddingXXS, controlHeight - dblLineWidth);
  const multipleItemHeightSM = Math.min(
    controlHeightSM - dblPaddingXXS,
    controlHeightSM - dblLineWidth
  );
  const multipleItemHeightLG = Math.min(
    controlHeightLG - dblPaddingXXS,
    controlHeightLG - dblLineWidth
  );
  const INTERNAL_FIXED_ITEM_MARGIN = Math.floor(paddingXXS / 2);
  const componentToken = {
    lineWidthFocus: lineWidthFocus === 0 ? 0 : lineWidth,
    INTERNAL_FIXED_ITEM_MARGIN,
    zIndexPopup: zIndexPopupBase + 50,
    optionSelectedColor: colorText,
    optionSelectedFontWeight: fontWeightStrong,
    optionSelectedBg: controlItemBgActive,
    optionActiveBg: controlItemBgHover,
    optionPadding: `${(controlHeight - fontSize * lineHeight) / 2}px ${controlPaddingHorizontal}px`,
    optionFontSize: fontSize,
    optionLineHeight: lineHeight,
    optionHeight: controlHeight,
    selectorBg: colorBgContainer,
    clearBg: colorBgContainer,
    singleItemHeightLG: controlHeightLG,
    multipleItemBg: colorFillSecondary,
    multipleItemBorderColor: "transparent",
    multipleItemHeight,
    multipleItemHeightSM,
    multipleItemHeightLG,
    multipleSelectorBgDisabled: colorBgContainerDisabled,
    multipleItemColorDisabled: colorTextDisabled,
    multipleItemBorderColorDisabled: "transparent",
    showArrowPaddingInlineEnd: Math.ceil(token.fontSize * 1.25),
    hoverBorderColor: colorPrimaryHover,
    activeBorderColor: colorPrimary,
    activeOutlineColor: controlOutline,
    selectAffixPadding: paddingXXS
  };
  return componentToken;
};

// internal/schema/theme/source/components/affix.ts
var prepareComponentToken38 = (token) => ({ zIndexPopup: token.zIndexBase + 10 });

// internal/schema/theme/source/components/tabs.ts
var prepareComponentToken39 = (token) => {
  const cardHeight = token.cardHeight || token.controlHeightLG;
  const cardHeightSM = token.cardHeightSM || token.controlHeight;
  const cardHeightLG = token.cardHeightLG || token.controlHeightLG + 8;
  return {
    zIndexPopup: token.zIndexPopupBase + 50,
    cardBg: token.colorFillAlter,
    cardHeight,
    cardHeightSM,
    cardHeightLG,
    cardPadding: `${(cardHeight - token.fontHeight) / 2 - token.lineWidth}px ${token.padding}px`,
    cardPaddingSM: `${(cardHeightSM - token.fontHeight) / 2 - token.lineWidth}px ${token.paddingXS}px`,
    cardPaddingLG: `${(cardHeightLG - token.fontHeightLG) / 2 - token.lineWidth}px ${token.padding}px`,
    titleFontSize: token.fontSize,
    titleFontSizeLG: token.fontSizeLG,
    titleFontSizeSM: token.fontSize,
    inkBarColor: token.colorPrimary,
    horizontalMargin: `0 0 ${token.margin}px 0`,
    horizontalItemGutter: 32,
    horizontalItemMargin: "",
    horizontalItemMarginRTL: "",
    horizontalItemPadding: `${token.paddingSM}px 0`,
    horizontalItemPaddingSM: `${token.paddingXS}px 0`,
    horizontalItemPaddingLG: `${token.padding}px 0`,
    verticalItemPadding: `${token.paddingXS}px ${token.paddingLG}px`,
    verticalItemMargin: `${token.margin}px 0 0 0`,
    itemColor: token.colorText,
    itemSelectedColor: token.colorPrimary,
    itemHoverColor: token.colorPrimaryHover,
    itemActiveColor: token.colorPrimaryActive,
    cardGutter: token.marginXXS / 2
  };
};

// internal/schema/theme/source/components/card.ts
var prepareComponentToken40 = (token) => ({
  headerBg: "transparent",
  headerFontSize: token.fontSizeLG,
  headerFontSizeSM: token.fontSize,
  headerHeight: token.fontSizeLG * token.lineHeightLG + token.padding * 2,
  headerHeightSM: token.fontSize * token.lineHeight + token.paddingXS * 2,
  actionsBg: token.colorBgContainer,
  actionsLiMargin: `${token.paddingSM}px 0`,
  tabsMarginBottom: -token.padding - token.lineWidth,
  extraColor: token.colorText,
  bodyPaddingSM: 12,
  headerPaddingSM: 12,
  bodyPadding: token.bodyPadding ?? token.paddingLG,
  headerPadding: token.headerPadding ?? token.paddingLG
});

// internal/schema/theme/source/components/avatar.ts
var prepareComponentToken41 = (token) => ({
  containerSize: token.controlHeight,
  containerSizeLG: token.controlHeightLG,
  containerSizeSM: token.controlHeightSM,
  textFontSize: token.fontSize,
  textFontSizeLG: token.fontSize,
  textFontSizeSM: token.fontSize,
  iconFontSize: Math.round((token.fontSizeLG + token.fontSizeXL) / 2),
  iconFontSizeLG: token.fontSizeHeading3,
  iconFontSizeSM: token.fontSize,
  groupSpace: token.marginXXS,
  groupOverlapping: -token.marginXS,
  groupBorderColor: token.colorBorderBg
});
function avatarSizeStyle(p) {
  let size2 = p.size;
  const styles = {};
  if (size2 && size2.kind === "number") {
    styles.width = `${size2.number}px`;
    styles.height = `${size2.number}px`;
    styles["font-size"] = `${p.hasIcon ? size2.number / 2 : 18}px`;
  } else if (size2 && size2.kind === "responsive") {
    let selected;
    let chosen = false;
    ["xxxl", "xxl", "xl", "lg", "md", "sm", "xs"].forEach((point) => {
      if (!chosen && p.screens[point] && (size2.values ?? {})[point] !== void 0) {
        chosen = true;
        selected = (size2.values ?? {})[point];
      }
    });
    if (selected) {
      styles.width = `${selected}px`;
      styles.height = `${selected}px`;
      styles["font-size"] = `${p.hasIcon || p.hasChildren ? selected / 2 : 18}px`;
    }
  }
  return { styles };
}

// internal/schema/theme/source/components/popover.ts
function prepareComponentToken42(token) {
  const arrow = prepareComponentToken8(token);
  const paddingBlock = (token.controlHeight - token.fontHeight) / 2;
  return {
    titleMinWidth: 177,
    zIndexPopup: token.zIndexPopupBase + 30,
    arrowShadowWidth: arrow.arrowShadowWidth,
    arrowPath: arrow.arrowPath,
    arrowPolygon: arrow.arrowPolygon,
    arrowOffsetHorizontal: token.borderRadiusLG > 12 ? token.borderRadiusLG + 2 : 12,
    arrowOffsetVertical: 8,
    innerPadding: token.wireframe ? 0 : 12,
    titleMarginBottom: token.wireframe ? 0 : token.marginXS,
    titlePadding: token.wireframe ? `${paddingBlock}px ${token.padding}px ${paddingBlock - token.lineWidth}px` : 0,
    titleBorderBottom: token.wireframe ? `${token.lineWidth}px ${token.lineType} ${token.colorSplit}` : "none",
    innerContentPadding: token.wireframe ? `${token.paddingSM}px ${token.padding}px` : 0
  };
}

// internal/schema/theme/source/components/progress.ts
function prepareComponentToken43(token) {
  return {
    circleTextColor: token.colorText,
    defaultColor: token.colorInfo,
    remainingColor: token.colorFillSecondary,
    lineBorderRadius: 100,
    circleTextFontSize: "1em",
    circleIconFontSize: `${token.fontSize / token.fontSizeSM}em`
  };
}
function progressBright(color) {
  const rgb = new FastColor2(color).toRgb();
  return { bright: (rgb.r * 299 + rgb.g * 587 + rgb.b * 114) / 1e3 >= 128 };
}
function valid(percent) {
  if (!percent || percent < 0) return 0;
  return Math.min(percent, 100);
}
function dimension(value) {
  return typeof value === "string" ? value : `${value}px`;
}
function numericWidth(value) {
  return typeof value === "string" ? Number(value) : value;
}
function size(p, shape) {
  let width = -1;
  let height = -1;
  if (shape === "circle") {
    if (p.sizeKind === "undefined") return [p.legacyWidth, p.legacyWidth];
    if (p.sizeKind === "preset") return p.sizePreset === "small" ? [60, 60] : [120, 120];
    if (p.sizeKind === "number") return [p.sizeWidth, p.sizeWidth];
    if (p.sizeKind === "pair") {
      width = p.hasSizeHeight ? p.sizeHeight : 120;
      if (p.hasSizeWidth) width = p.sizeWidthIsString ? p.sizeWidthText : p.sizeWidth;
      return [width, width];
    }
    return [width, height];
  }
  if (p.sizeKind === "undefined" || p.sizeKind === "preset") {
    if (shape === "step") {
      width = p.sizePreset === "small" ? 2 : 14;
      height = p.hasStrokeWidth ? p.strokeWidth : 8;
    } else height = p.strokeWidth || (p.sizePreset === "small" ? 6 : 8);
  } else if (p.sizeKind === "number") {
    width = p.sizeWidth;
    height = p.sizeWidth;
  } else {
    width = shape === "step" ? 14 : -1;
    if (p.hasSizeWidth) width = p.sizeWidthIsString ? p.sizeWidthText : p.sizeWidth;
    height = p.hasSizeHeight ? p.sizeHeight : 8;
  }
  if (shape === "step") width = numericWidth(width) * p.stepsCount;
  return [width, height];
}
function gradient(p, circle, scale) {
  const rows = [];
  for (let i = 0; i < p.stops.length; i += 1) {
    const stop = p.stops[i];
    if (circle || stop.valid) rows.push(stop);
  }
  if (!circle) {
    for (let i = 1; i < rows.length; i += 1) {
      for (let j = i; j > 0 && rows[j].position < rows[j - 1].position; j -= 1) {
        const previous = rows[j - 1];
        rows[j - 1] = rows[j];
        rows[j] = previous;
      }
    }
  }
  let stops = "";
  for (let i = 0; i < rows.length; i += 1) {
    const stop = rows[i];
    let position = stop.position;
    if (circle) position = Math.floor(position * scale);
    if (i) stops += ", ";
    stops += `${stop.color} ${stop.valid ? position : "NaN"}%`;
  }
  return stops;
}
function circleStyle(perimeter, drawable, offset, percent, rotate, gap, position, color, cap, width, space) {
  const positions = { bottom: 0, top: 180, left: 90, right: -90 };
  const degrees = offset / 100 * 360 * ((360 - gap) / 360);
  let dashoffset = (100 - percent) / 100 * drawable;
  if (cap === "round" && percent !== 100) {
    dashoffset += width / 2;
    if (dashoffset >= drawable) dashoffset = drawable - 0.01;
  }
  const style = {
    "stroke-dasharray": `${drawable}px ${perimeter}`,
    "stroke-dashoffset": `${dashoffset + space}px`,
    transform: `rotate(${rotate + degrees + (gap === 0 ? 0 : positions[position])}deg)`,
    "transform-origin": "50px 50px",
    transition: "stroke-dashoffset .3s ease 0s, stroke-dasharray .3s ease 0s, stroke .3s, stroke-width .06s ease .3s, opacity .3s ease 0s",
    "fill-opacity": "0"
  };
  if (color) style.stroke = color;
  return style;
}
function progressLayout(p) {
  const percent = valid(p.percent);
  const success = valid(p.successPercent);
  const remainder = valid(percent - success);
  const statusPercent = parseInt((p.hasSuccess ? p.successPercent : p.percent) + "", 10);
  const status = p.status || (statusPercent >= 100 ? "success" : "normal");
  const steps = p.stepsKind === "object" || p.stepsKind === "number" && !!p.stepsCount;
  const line = p.type === "line";
  const pureLine = line && !steps;
  const styles = {};
  const paths = [];
  const suffixes = [`status-${status}`];
  if (p.type !== "line") suffixes.push("circle");
  if (p.type === "circle") {
    const topSize = p.sizeKind === "undefined" ? 120 : size(p, "circle")[0];
    if (numericWidth(topSize) <= 20) suffixes.push("inline-circle");
  }
  if (pureLine) {
    suffixes.push("line");
    suffixes.push(`line-align-${p.infoAlign}`);
    suffixes.push(`line-position-${p.infoPosition}`);
  }
  if (steps) suffixes.push("steps");
  if (p.showInfo) suffixes.push("show-info");
  if (p.sizePreset === "small") suffixes.push("small");
  if (p.rtl) suffixes.push("rtl");
  const infoClasses = [];
  if (line && p.bright && p.infoPosition === "inner") infoClasses.push("indicator-bright");
  if (pureLine) {
    infoClasses.push(`indicator-${p.infoAlign}`);
    infoClasses.push(`indicator-${p.infoPosition}`);
  }
  let icon = "";
  if (p.infoPosition !== "inner" && !p.customFormat) {
    if (status === "success") icon = line ? "check-circle" : "check";
    if (status === "exception") icon = line ? "close-circle" : "close";
  }
  let tooltip = false;
  let bodyClass = "";
  let circleGradient = false;
  let conic = "";
  let linear = "";
  let radius = 0;
  let strokeWidth = 0;
  let cap = p.linecap;
  if (line && !steps) {
    const dimensions = size(p, "line");
    styles.body = { width: typeof dimensions[0] === "string" || dimensions[0] > 0 ? dimension(dimensions[0]) : "100%" };
    if (p.infoAlign === "center" && p.infoPosition === "outer") bodyClass = "body-layout-bottom";
    styles.rail = { height: dimension(dimensions[1]) };
    styles.track0 = { width: `${percent}%`, height: dimension(dimensions[1]) };
    if (p.railColor) styles.rail["background-color"] = p.railColor;
    if (p.linecap === "square" || p.linecap === "butt") {
      styles.rail["border-radius"] = "0";
      styles.track0["border-radius"] = "0";
    }
    let color = p.color;
    if (p.colorKind === "gradient") {
      const direction = p.hasGradientDirection ? p.gradientDirection : p.rtl ? "to left" : "to right";
      let content = `${p.gradientFrom}, ${p.gradientTo}`;
      if (p.stops.length) content = gradient(p, false, 1);
      color = `linear-gradient(${direction}, ${content})`;
    }
    if (color) {
      styles.track0.background = color;
      styles.track0["--progress-line-stroke-color"] = color;
    }
    if (p.hasSuccess) {
      styles.track1 = { width: `${success}%`, height: dimension(dimensions[1]) };
      if (p.linecap === "square" || p.linecap === "butt") styles.track1["border-radius"] = "0";
      if (p.successColor) styles.track1["background-color"] = p.successColor;
    }
  } else if (line) {
    const dimensions = size(p, "step");
    let current = Math.round(p.stepsCount * p.percent / 100);
    if (p.rounding === "floor") current = Math.floor(p.stepsCount * p.percent / 100);
    if (p.rounding === "ceil") current = Math.ceil(p.stepsCount * p.percent / 100);
    if (p.rounding === "custom") current = p.customRounded;
    for (let i = 0; i < Math.floor(p.stepsCount); i += 1) {
      const color = p.colorKind === "list" ? p.colors[i] : p.color;
      const style = { width: dimension(dimensions[0] / p.stepsCount), height: dimension(dimensions[1]) };
      const active = i <= current - 1;
      const background = active ? color : p.railColor;
      if (background) style["background-color"] = background;
      paths.push({ kind: "step", active, style });
    }
  } else {
    const dimensions = size(p, "circle");
    const width = dimensions[0];
    const numeric = numericWidth(width);
    tooltip = numeric <= 20;
    styles.body = { width: dimension(width), height: dimension(dimensions[1]), "font-size": dimension(numeric * 0.15 + 6) };
    strokeWidth = p.hasStrokeWidth ? p.strokeWidth : Math.max(3 / numeric * 100, 6);
    radius = 50 - strokeWidth / 2;
    const perimeter = Math.PI * 2 * radius;
    const gap = p.hasGap ? p.gapDegree : p.type === "dashboard" ? 75 : 0;
    let position = p.gapPlacement || "bottom";
    if (position === "start") position = p.rtl ? "right" : "left";
    if (position === "end") position = p.rtl ? "left" : "right";
    const rotate = gap > 0 ? 90 + gap / 2 : -90;
    const drawable = perimeter * ((360 - gap) / 360);
    circleGradient = p.colorKind === "gradient";
    if (circleGradient) {
      cap = "butt";
      const from = gap ? `${180 + gap / 2}deg` : "0deg";
      conic = `conic-gradient(from ${from}, ${gradient(p, true, (360 - gap) / 360)})`;
      linear = `linear-gradient(to ${gap ? "bottom" : "top"}, ${gradient(p, true, 1)})`;
    }
    if (!p.stepsCount) styles.rail = circleStyle(perimeter, drawable, 0, 100, rotate, gap, position, p.railColor, cap, strokeWidth, 0);
    if (steps && p.stepsCount) {
      const current = Math.round(p.stepsCount * remainder / 100);
      const part = 100 / p.stepsCount;
      let offset = 0;
      for (let i = 0; i < p.stepsCount; i += 1) {
        const active = i <= current - 1;
        const color = active ? p.color : p.railColor;
        const style = circleStyle(perimeter, drawable, offset, part, rotate, gap, position, color, "butt", strokeWidth, p.stepsGap);
        const dash = (100 - part) / 100 * drawable + p.stepsGap;
        offset += (drawable - dash + p.stepsGap) * 100 / drawable;
        paths.push({ kind: "circle-step", active, gradient: active && circleGradient, opacity: 1, style });
      }
    } else {
      const main = circleStyle(perimeter, drawable, steps ? 0 : success, remainder, rotate, gap, position, p.color, cap, strokeWidth, 0);
      paths.push({ kind: "circle-main", gradient: circleGradient, opacity: remainder === 0 ? 0 : 1, style: main });
      if (!steps) {
        const successful = circleStyle(perimeter, drawable, 0, success, rotate, gap, position, p.successColor || "#52c41a", cap, strokeWidth, 0);
        paths.push({ kind: "circle-success", opacity: success === 0 ? 0 : 1, style: successful });
      }
    }
  }
  return { percent, success, aria: percent, status, suffixes, infoClasses, icon, tooltip, bodyClass, circleGradient, conic, linear, radius: radius + "", strokeWidth: strokeWidth + "", cap, styles, paths };
}

// internal/schema/theme/source/deprecated-tokens.ts
var deprecatedTokens = {
  Carousel: [["dotWidthActive", "dotActiveWidth"]],
  Menu: [
    ["colorGroupTitle", "groupTitleColor"],
    ["radiusItem", "itemBorderRadius"],
    ["radiusSubMenuItem", "subMenuItemBorderRadius"],
    ["colorItemText", "itemColor"],
    ["colorItemTextHover", "itemHoverColor"],
    ["colorItemTextHoverHorizontal", "horizontalItemHoverColor"],
    ["colorItemTextSelected", "itemSelectedColor"],
    ["colorItemTextSelectedHorizontal", "horizontalItemSelectedColor"],
    ["colorItemTextDisabled", "itemDisabledColor"],
    ["colorDangerItemText", "dangerItemColor"],
    ["colorDangerItemTextHover", "dangerItemHoverColor"],
    ["colorDangerItemTextSelected", "dangerItemSelectedColor"],
    ["colorDangerItemBgActive", "dangerItemActiveBg"],
    ["colorDangerItemBgSelected", "dangerItemSelectedBg"],
    ["colorItemBg", "itemBg"],
    ["colorItemBgHover", "itemHoverBg"],
    ["colorSubItemBg", "subMenuItemBg"],
    ["colorItemBgActive", "itemActiveBg"],
    ["colorItemBgSelectedHorizontal", "horizontalItemSelectedBg"],
    ["colorActiveBarWidth", "activeBarWidth"],
    ["colorActiveBarHeight", "activeBarHeight"],
    ["colorActiveBarBorderSize", "activeBarBorderWidth"],
    ["colorItemBgSelected", "itemSelectedBg"]
  ],
  Popover: [["width", "titleMinWidth"], ["minWidth", "titleMinWidth"]],
  Layout: [["colorBgBody", "bodyBg"], ["colorBgHeader", "headerBg"], ["colorBgTrigger", "triggerBg"]],
  Skeleton: [["color", "gradientFromColor"], ["colorGradientEnd", "gradientToColor"]]
};
function tokenWarning(component, old, next) {
  return `Component Token \`${old}\` of ${component} is deprecated. Please use \`${next}\` instead.`;
}
function tokenWarningCatalog() {
  const result = {};
  Object.keys(deprecatedTokens).forEach((name) => {
    result[name] = [];
    deprecatedTokens[name].forEach((pair) => result[name].push(tokenWarning(name, pair[0], pair[1])));
  });
  return result;
}
function applyDeprecatedTokens(component, values) {
  const token = { ...values };
  const warnings = [];
  (deprecatedTokens[component] ?? []).forEach((pair) => {
    const old = pair[0];
    const next = pair[1];
    if (token[old] != null) warnings.push(tokenWarning(component, old, next));
    if (token[old] != null || token[next] != null) token[next] = token[next] ?? token[old];
  });
  return { token, warnings };
}

// internal/schema/theme/source/components/button.ts
var prepareComponentToken44 = (token) => {
  const contentFontSize = token.contentFontSize ?? token.fontSize;
  const contentFontSizeSM = token.contentFontSizeSM ?? token.fontSize;
  const contentFontSizeLG = token.contentFontSizeLG ?? token.fontSizeLG;
  const contentLineHeight = token.contentLineHeight ?? getLineHeight(contentFontSize);
  const contentLineHeightSM = token.contentLineHeightSM ?? getLineHeight(contentFontSizeSM);
  const contentLineHeightLG = token.contentLineHeightLG ?? getLineHeight(contentFontSizeLG);
  const solidTextColor = isBright(new FastColor2(token.colorBgSolid), "#fff") ? "#000" : "#fff";
  const shadowColorTokens = PresetColors.reduce(
    (prev, colorKey) => ({
      ...prev,
      [`${colorKey}ShadowColor`]: `0 ${unit(token.controlOutlineWidth)} 0 ${getAlphaColor_default(token[`${colorKey}1`], token.colorBgContainer)}`
    }),
    {}
  );
  const defaultBgDisabled = token.colorBgContainerDisabled;
  const dashedBgDisabled = token.colorBgContainerDisabled;
  return {
    ...shadowColorTokens,
    fontWeight: 400,
    iconGap: token.marginXS,
    defaultShadow: `0 ${token.controlOutlineWidth}px 0 ${token.controlTmpOutline}`,
    primaryShadow: `0 ${token.controlOutlineWidth}px 0 ${token.controlOutline}`,
    dangerShadow: `0 ${token.controlOutlineWidth}px 0 ${token.colorErrorOutline}`,
    primaryColor: token.colorTextLightSolid,
    dangerColor: token.colorTextLightSolid,
    borderColorDisabled: token.colorBorderDisabled,
    defaultGhostColor: token.colorBgContainer,
    ghostBg: "transparent",
    defaultGhostBorderColor: token.colorBgContainer,
    paddingInline: token.paddingContentHorizontal - token.lineWidth,
    paddingInlineLG: token.paddingContentHorizontal - token.lineWidth,
    paddingInlineSM: 8 - token.lineWidth,
    onlyIconSize: "inherit",
    onlyIconSizeSM: "inherit",
    onlyIconSizeLG: "inherit",
    groupBorderColor: token.colorPrimaryHover,
    linkHoverBg: "transparent",
    textTextColor: token.colorText,
    textTextHoverColor: token.colorText,
    textTextActiveColor: token.colorText,
    textHoverBg: token.colorFillTertiary,
    defaultColor: token.colorText,
    defaultBg: token.colorBgContainer,
    defaultBorderColor: token.colorBorder,
    defaultBorderColorDisabled: token.colorBorder,
    defaultHoverBg: token.colorBgContainer,
    defaultHoverColor: token.colorPrimaryHover,
    defaultHoverBorderColor: token.colorPrimaryHover,
    defaultActiveBg: token.colorBgContainer,
    defaultActiveColor: token.colorPrimaryActive,
    defaultActiveBorderColor: token.colorPrimaryActive,
    solidTextColor,
    contentFontSize,
    contentFontSizeSM,
    contentFontSizeLG,
    contentLineHeight,
    contentLineHeightSM,
    contentLineHeightLG,
    paddingBlock: Math.max(
      (token.controlHeight - contentFontSize * contentLineHeight) / 2 - token.lineWidth,
      0
    ),
    paddingBlockSM: Math.max(
      (token.controlHeightSM - contentFontSizeSM * contentLineHeightSM) / 2 - token.lineWidth,
      0
    ),
    paddingBlockLG: Math.max(
      (token.controlHeightLG - contentFontSizeLG * contentLineHeightLG) / 2 - token.lineWidth,
      0
    ),
    defaultBgDisabled,
    dashedBgDisabled
  };
};

// internal/schema/theme/source/components/form.ts
var prepareComponentToken45 = (token) => ({
  labelRequiredMarkColor: token.colorError,
  labelColor: token.colorTextHeading,
  labelFontSize: token.fontSize,
  labelHeight: token.controlHeight,
  verticalLabelHeight: token.labelHeight ?? "auto",
  labelColonMarginInlineStart: token.marginXXS / 2,
  labelColonMarginInlineEnd: token.marginXS,
  itemMarginBottom: token.marginLG,
  verticalLabelPadding: `0 0 ${token.paddingXS}px`,
  verticalLabelMargin: 0,
  inlineItemMarginBottom: 0
});

// internal/schema/theme/source/components/switch.ts
var prepareComponentToken46 = (token) => {
  const height = token.fontSize * token.lineHeight;
  const heightSM = token.controlHeight / 2;
  const padding = 2;
  const handleSize = height - padding * 2;
  const handleSizeSM = heightSM - padding * 2;
  return {
    trackHeight: height,
    trackHeightSM: heightSM,
    trackMinWidth: handleSize * 2 + padding * 4,
    trackMinWidthSM: handleSizeSM * 2 + padding * 2,
    trackPadding: padding,
    handleBg: token.colorWhite,
    handleSize,
    handleSizeSM,
    handleShadow: `0 2px 4px 0 ${new FastColor2("#00230b").setA(0.2).toRgbString()}`,
    innerMinMargin: handleSize / 2,
    innerMaxMargin: handleSize + padding + padding * 2,
    innerMinMarginSM: handleSizeSM / 2,
    innerMaxMarginSM: handleSizeSM + padding + padding * 2
  };
};

// internal/schema/theme/source/components/message.ts
var CONTAINER_OFFSET = 100;
var CONTAINER_OFFSET_MAX_COUNT = 10;
var CONTAINER_MAX_OFFSET = CONTAINER_OFFSET * CONTAINER_OFFSET_MAX_COUNT;
var prepareComponentToken47 = (token) => ({
  zIndexPopup: token.zIndexPopupBase + CONTAINER_MAX_OFFSET + 10,
  contentBg: token.colorBgElevated,
  contentPadding: `${(token.controlHeightLG - token.fontSize * token.lineHeight) / 2}px ${token.paddingSM}px`
});

// internal/schema/theme/source/components/skeleton.ts
var prepareComponentToken48 = (token) => ({
  color: token.colorFillContent,
  colorGradientEnd: token.colorFill,
  gradientFromColor: token.colorFillContent,
  gradientToColor: token.colorFill,
  titleHeight: token.controlHeight / 2,
  blockRadius: token.borderRadiusSM,
  paragraphMarginTop: token.marginLG + token.marginXXS,
  paragraphLiHeight: token.controlHeight / 2
});

// internal/schema/theme/source/components/layout.ts
var prepareComponentToken49 = (token) => ({
  colorBgHeader: "#001529",
  colorBgBody: token.colorBgLayout,
  colorBgTrigger: "#002140",
  bodyBg: token.colorBgLayout,
  headerBg: "#001529",
  headerHeight: token.controlHeight * 2,
  headerPadding: `0 ${token.controlHeightLG * 1.25}px`,
  headerColor: token.colorText,
  footerPadding: `${token.controlHeightSM}px ${token.controlHeightLG * 1.25}px`,
  footerBg: token.colorBgLayout,
  siderBg: "#001529",
  triggerHeight: token.controlHeightLG + token.marginXXS * 2,
  triggerBg: "#002140",
  triggerColor: token.colorTextLightSolid,
  zeroTriggerWidth: token.controlHeightLG,
  zeroTriggerHeight: token.controlHeightLG,
  lightSiderBg: token.colorBgContainer,
  lightTriggerBg: token.colorBgContainer,
  lightTriggerColor: token.colorText
});

// internal/schema/theme/source/components/divider.ts
var prepareComponentToken50 = (token) => ({
  textPaddingInline: "1em",
  orientationMargin: 0.05,
  verticalMarginInline: token.marginXS
});

// internal/schema/theme/source/components/tag.ts
var prepareComponentToken51 = (token) => {
  const color = new FastColor2(token.colorBgSolid);
  const rgb = color.toRgb();
  const bright = rgb.a <= 0.5 ? color.onBackground("#fff").toHsv().v > 0.5 : rgb.r * 0.299 + rgb.g * 0.587 + rgb.b * 0.114 > 192;
  return { defaultBg: new FastColor2(token.colorFillTertiary).onBackground(token.colorBgContainer).toHexString(), defaultColor: token.colorText, solidTextColor: bright ? "#000" : "#fff" };
};
function tagColorStyle(color, variant) {
  if (!color) return {};
  if (variant === "solid") return { "background-color": color };
  const hsl = new FastColor2(color).toHsl();
  hsl.l = 0.95;
  return { "background-color": new FastColor2(hsl).toHexString(), color, ...variant === "outlined" ? { "border-color": color } : {} };
}

// internal/schema/theme/source/components/alert.ts
var prepareComponentToken52 = (token) => ({
  containerBorderRadius: token.borderRadiusLG,
  withDescriptionIconSize: token.fontSizeHeading3,
  defaultPadding: `${token.paddingContentVerticalSM}px 12px`,
  withDescriptionPadding: `${token.paddingMD}px ${token.paddingContentHorizontalLG}px`
});

// internal/schema/theme/source/components/result.ts
var prepareComponentToken53 = (token) => ({
  titleFontSize: token.fontSizeHeading3,
  subtitleFontSize: token.fontSize,
  iconFontSize: typeof token.fontSizeHeading3 === "number" ? token.fontSizeHeading3 * 3 : `calc(${token.fontSizeHeading3} * 3)`,
  extraMargin: `${token.paddingLG}px 0 0 0`
});

// internal/schema/theme/source/components/steps.ts
var prepareComponentToken54 = (token) => ({
  titleLineHeight: token.controlHeight,
  customIconSize: token.controlHeight,
  customIconTop: 0,
  customIconFontSize: token.controlHeightSM,
  iconSize: token.controlHeight,
  iconTop: -0.5,
  iconFontSize: token.fontSize,
  iconSizeSM: token.fontSizeHeading3,
  dotSize: token.controlHeight / 4,
  dotCurrentSize: token.controlHeightLG / 4,
  navArrowColor: token.colorTextDisabled,
  navContentMaxWidth: "unset",
  // Its absent default and numeric override are declared in component metadata.
  waitIconColor: token.wireframe ? token.colorTextDisabled : token.colorTextLabel,
  waitIconBgColor: token.wireframe ? token.colorBgContainer : token.colorFillContent,
  waitIconBorderColor: token.wireframe ? token.colorTextDisabled : "transparent",
  finishIconBgColor: token.wireframe ? token.colorBgContainer : token.controlItemBgActive,
  finishIconBorderColor: token.wireframe ? token.colorPrimary : token.controlItemBgActive
});

// internal/schema/theme/source/components/segmented.ts
var prepareComponentToken55 = (token) => ({
  trackPadding: token.lineWidthBold,
  trackBg: token.colorBgLayout,
  itemColor: token.colorTextLabel,
  itemHoverColor: token.colorText,
  itemHoverBg: token.colorFillSecondary,
  itemSelectedBg: token.colorBgElevated,
  itemActiveBg: token.colorFill,
  itemSelectedColor: token.colorText
});

// internal/schema/theme/source/components/descriptions.ts
var prepareComponentToken56 = (token) => ({
  labelBg: token.colorFillAlter,
  labelColor: token.colorTextTertiary,
  titleColor: token.colorText,
  titleMarginBottom: token.fontSizeSM * token.lineHeightSM,
  itemPaddingBottom: token.padding,
  itemPaddingEnd: token.padding,
  colonMarginRight: token.marginXS,
  colonMarginLeft: token.marginXXS / 2,
  contentColor: token.colorText,
  extraColor: token.colorText
});

// internal/schema/theme/source/components/radio.ts
var prepareComponentToken57 = (token) => {
  const {
    wireframe,
    padding,
    marginXS,
    lineWidth,
    fontSizeLG,
    colorText,
    colorBgContainer,
    colorTextDisabled,
    controlItemBgActiveDisabled,
    colorTextLightSolid,
    colorPrimary,
    colorPrimaryHover,
    colorPrimaryActive,
    colorWhite
  } = token;
  const dotPadding = 4;
  const radioSize = fontSizeLG;
  const radioDotSize = wireframe ? radioSize - dotPadding * 2 : radioSize - (dotPadding + lineWidth) * 2;
  return {
    // Radio
    radioSize,
    dotSize: radioDotSize,
    dotColorDisabled: colorTextDisabled,
    // Radio buttons
    buttonSolidCheckedColor: colorTextLightSolid,
    buttonSolidCheckedBg: colorPrimary,
    buttonSolidCheckedHoverBg: colorPrimaryHover,
    buttonSolidCheckedActiveBg: colorPrimaryActive,
    buttonBg: colorBgContainer,
    buttonCheckedBg: colorBgContainer,
    buttonColor: colorText,
    buttonCheckedBgDisabled: controlItemBgActiveDisabled,
    buttonCheckedColorDisabled: colorTextDisabled,
    buttonPaddingInline: padding - lineWidth,
    wrapperMarginInlineEnd: marginXS,
    // internal
    radioColor: wireframe ? colorPrimary : colorWhite,
    radioBgColor: wireframe ? colorBgContainer : colorPrimary
  };
};

// internal/schema/theme/source/components/spin.ts
var prepareComponentToken58 = (token) => ({
  contentHeight: 400,
  dotSize: token.controlHeightLG / 2,
  dotSizeSM: token.controlHeightLG * 0.35,
  dotSizeLG: token.controlHeight
});

// internal/schema/theme/source/components/badge.ts
var prepareComponentToken59 = (token) => ({
  indicatorZIndex: "auto",
  indicatorHeight: Math.round(token.fontSize * token.lineHeight) - 2 * token.lineWidth,
  indicatorHeightSM: token.fontSize,
  dotSize: token.fontSizeSM / 2,
  textFontSize: token.fontSizeSM,
  textFontSizeSM: token.fontSizeSM,
  textFontWeight: "normal",
  statusSize: token.fontSizeSM / 2,
  paddingInline: token.paddingXS
});

// internal/schema/theme/source/scope.ts
var componentDefaults = {
  Upload: prepareComponentToken,
  App: () => ({}),
  TreeSelect: prepareComponentToken3,
  Cascader: prepareComponentToken4,
  ColorPicker: prepareComponentToken6,
  Table: prepareComponentToken7,
  DatePicker: prepareComponentToken9,
  Calendar: prepareComponentToken10,
  Tour: prepareComponentToken13,
  Carousel: prepareComponentToken12,
  Mentions: prepareComponentToken11,
  Transfer: prepareComponentToken14,
  Notification: prepareComponentToken15,
  Image: prepareComponentToken16,
  Typography: prepareComponentToken17,
  Listy: prepareComponentToken5,
  Masonry: prepareComponentToken18,
  List: prepareComponentToken19,
  Tree: prepareComponentToken2,
  Slider: prepareComponentToken20,
  Select: prepareComponentToken37,
  Affix: prepareComponentToken38,
  Button: prepareComponentToken44,
  Input: initComponentToken2,
  InputNumber: prepareComponentToken21,
  Checkbox: () => ({}),
  Message: prepareComponentToken47,
  Form: prepareComponentToken45,
  Switch: prepareComponentToken46,
  Divider: prepareComponentToken50,
  Flex: () => ({}),
  Empty: () => ({}),
  Space: () => ({}),
  Addon: () => ({}),
  Skeleton: prepareComponentToken48,
  Grid: () => ({}),
  Layout: prepareComponentToken49,
  Tag: prepareComponentToken51,
  Alert: prepareComponentToken52,
  Result: prepareComponentToken53,
  Descriptions: prepareComponentToken56,
  Segmented: prepareComponentToken55,
  Pagination: prepareComponentToken23,
  Modal: prepareComponentToken22,
  Drawer: prepareComponentToken24,
  Splitter: prepareComponentToken25,
  Steps: prepareComponentToken54,
  Timeline: prepareComponentToken36,
  Statistic: prepareComponentToken35,
  QRCode: prepareComponentToken33,
  FloatButton: () => ({}),
  BorderBeam: () => ({}),
  Collapse: prepareComponentToken34,
  Anchor: prepareComponentToken32,
  Rate: prepareComponentToken31,
  Popconfirm: prepareComponentToken26,
  Breadcrumb: prepareComponentToken27,
  Dropdown: prepareComponentToken28,
  BackTop: prepareComponentToken29,
  Menu: prepareComponentToken30,
  Radio: prepareComponentToken57,
  Spin: prepareComponentToken58,
  Badge: prepareComponentToken59,
  Tooltip: prepareComponentToken8,
  Progress: prepareComponentToken43,
  Popover: prepareComponentToken42,
  Avatar: prepareComponentToken41,
  Card: prepareComponentToken40,
  Tabs: prepareComponentToken39
};
function merge(parent, local) {
  const styleParent = parent ?? {};
  const base = local.inherit === false ? {} : parent ?? {};
  const components = { ...base.components };
  Object.keys(local.components ?? {}).forEach((name) => {
    const previous = components[name] ?? {};
    const next = local.components[name];
    components[name] = { ...previous, ...next, token: { ...previous.token, ...next.token } };
  });
  return {
    algorithm: local.algorithm ?? base.algorithm ?? ["default"],
    token: { ...base.token, ...local.token },
    components,
    ...styleParent.cssVar || local.cssVar ? { cssVar: { ...styleParent.cssVar, ...local.cssVar } } : {},
    ...local.hashed !== void 0 || styleParent.hashed !== void 0 ? { hashed: local.hashed ?? styleParent.hashed } : {},
    ...local.zeroRuntime !== void 0 || styleParent.zeroRuntime !== void 0 ? { zeroRuntime: local.zeroRuntime ?? styleParent.zeroRuntime } : {}
  };
}
function resolveComponent(name, token, effective) {
  const settings = effective.components[name] ?? {};
  let custom = settings.token ?? {};
  const algorithm = settings.algorithm;
  if (algorithm && algorithm.mode !== "off") {
    const names = algorithm.mode === "inherit" ? effective.algorithm : algorithm.names;
    custom = derive({ ...token, ...custom }, custom, names, name);
  }
  const defaults = componentDefaults[name]({ ...token, ...custom });
  const compatibility = applyDeprecatedTokens(name, custom);
  custom = compatibility.token;
  const component = { ...defaults, ...custom };
  Object.keys(component).forEach((key) => {
    if (component[key] === token[key]) delete component[key];
  });
  return { token: { ...defaults, ...component }, warnings: compatibility.warnings };
}
function resolve(parent, local) {
  const effective = merge(parent, local);
  const token = compute(effective.token, effective.algorithm);
  const components = {};
  const tokenWarnings = {};
  Object.keys(componentDefaults).forEach((name) => {
    const result = resolveComponent(name, token, effective);
    components[name] = result.token;
    if (result.warnings.length) tokenWarnings[name] = result.warnings;
  });
  return {
    effective,
    token,
    components,
    ...Object.keys(tokenWarnings).length ? { tokenWarnings } : {}
  };
}
export {
  applyDeprecatedTokens,
  avatarSizeStyle,
  builtin,
  componentDefaults,
  compute,
  generateColorPalettes2 as darkPalettes,
  darkPrimaryBackground,
  derive,
  emptyColors,
  genRadius_default as genRadius,
  generateColorPalettes,
  merge,
  primaryAliases,
  primaryMap,
  progressBright,
  progressLayout,
  resolve,
  resolveComponent,
  seed_default as seed,
  tagColorStyle,
  tokenWarningCatalog,
  tooltipContrast
};
