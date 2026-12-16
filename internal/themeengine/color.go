package themeengine

// FastColor 3.0.1 primitive adapter. Higher-level palette/theme rules are generated
// from the same sources as the browser. See THIRD_PARTY_NOTICES.md for the MIT license.
import (
	"encoding/json"
	"fmt"
	"math"
	"math/big"
	"regexp"
	"strconv"
	"strings"
)

type color struct {
	r, g, b, a          float64
	h, hsls, hsvs, l, v *float64
}

func ptr(v float64) *float64 { return &v }

// Keep the rounding primitive separate: inlining permits a caller's multiply
// to fuse with v-floor below, bypassing JS's required intermediate rounding.
//
//go:noinline
func jsRound(v float64) float64 {
	floor := math.Floor(v)
	if v-floor < 0.5 {
		return floor
	}
	return floor + 1
}
func clamp(v, max float64) float64 { return math.Max(0, math.Min(max, v)) }

var colorNames = func() map[string]string {
	var out map[string]string
	if err := json.Unmarshal([]byte(colorNamesJSON), &out); err != nil {
		panic(err)
	}
	return out
}()
var hexPattern = regexp.MustCompile(colorHexPattern)
var functionalPattern = regexp.MustCompile(colorFunctionalPattern)
var colorNumber = regexp.MustCompile(`\d*\.?\d+%?`)

func newColor(input any) *color {
	c := &color{a: 1}
	switch x := input.(type) {
	case nil:
		return c
	case *color:
		copy := *x
		return &copy
	case string:
		s := strings.TrimSpace(x)
		if hexPattern.MatchString(s) {
			c.fromHex(s)
			return c
		}
		for _, format := range []string{"rgb", "hsl", "hsv", "hsb"} {
			if functionalPattern.MatchString(s) && strings.HasPrefix(s, format) {
				c.fromString(s, format)
				return c
			}
		}
		if encoded, ok := colorNames[strings.ToLower(s)]; ok {
			v, err := strconv.ParseUint(encoded, 36, 64)
			if err != nil {
				panic(err)
			}
			c.fromHex(fmt.Sprintf("%06x", v))
			return c
		}
		panic("unsupported color " + s)
	case object:
		if a, ok := x["a"].(float64); ok {
			c.a = a
		}
		if _, ok := x["r"]; ok {
			c.r = clamp(number(x["r"]), 255)
			c.g = clamp(number(x["g"]), 255)
			c.b = clamp(number(x["b"]), 255)
			c.a = clamp(c.a, 1)
		} else if _, ok := x["l"]; ok {
			c.fromHSL(number(x["h"]), number(x["s"]), number(x["l"]))
		} else if _, ok := x["v"]; ok {
			c.fromHSV(number(x["h"]), number(x["s"]), number(x["v"]))
		} else {
			panic("unsupported color object")
		}
		return c
	default:
		panic(fmt.Sprintf("unsupported color input %T", input))
	}
}
func (c *color) fromHex(s string) {
	s = strings.TrimPrefix(s, "#")
	read := func(part string) float64 {
		v, err := strconv.ParseUint(part, 16, 64)
		if err != nil {
			panic("invalid hex color")
		}
		return float64(v)
	}
	if len(s) == 3 || len(s) == 4 {
		c.r = read(strings.Repeat(s[0:1], 2))
		c.g = read(strings.Repeat(s[1:2], 2))
		c.b = read(strings.Repeat(s[2:3], 2))
		if len(s) == 4 {
			c.a = read(strings.Repeat(s[3:4], 2)) / 255
		}
		return
	}
	if len(s) != 6 && len(s) != 8 {
		panic("invalid hex color length")
	}
	c.r = read(s[0:2])
	c.g = read(s[2:4])
	c.b = read(s[4:6])
	if len(s) == 8 {
		c.a = read(s[6:8]) / 255
	}
}
func (c *color) fromString(s, format string) {
	start := strings.IndexByte(s, '(')
	end := strings.IndexByte(s, ')')
	if start < 0 || end < start {
		panic("invalid functional color")
	}
	parts := colorNumber.FindAllString(s[start+1:end], -1)
	values := []float64{0, 0, 0, 1}
	for i, part := range parts {
		if i >= 4 {
			break
		}
		v, err := strconv.ParseFloat(strings.TrimSuffix(part, "%"), 64)
		if err != nil {
			panic(err)
		}
		if i == 3 {
			if strings.HasSuffix(part, "%") {
				v /= 100
			}
		} else if format == "rgb" {
			if strings.HasSuffix(part, "%") {
				v = jsRound(v / 100 * 255)
			}
		} else if i > 0 {
			v /= 100
		}
		values[i] = v
	}
	c.a = values[3]
	switch format {
	case "rgb":
		c.r = values[0]
		c.g = values[1]
		c.b = values[2]
	case "hsl":
		c.fromHSL(values[0], values[1], values[2])
	default:
		c.fromHSV(values[0], values[1], values[2])
	}
}
func (c *color) hue() float64 {
	if c.h != nil {
		return *c.h
	}
	max := math.Max(c.r, math.Max(c.g, c.b))
	min := math.Min(c.r, math.Min(c.g, c.b))
	delta := max - min
	h := 0.0
	if delta != 0 {
		switch max {
		case c.r:
			h = (c.g - c.b) / delta
			if c.g < c.b {
				h += 6
			}
		case c.g:
			h = (c.b-c.r)/delta + 2
		default:
			h = (c.r-c.g)/delta + 4
		}
		h = jsRound(60 * h)
	}
	c.h = ptr(h)
	return h
}
func (c *color) saturation() float64 {
	if c.hsvs != nil {
		return *c.hsvs
	}
	max := math.Max(c.r, math.Max(c.g, c.b))
	min := math.Min(c.r, math.Min(c.g, c.b))
	v := 0.0
	if max != min {
		v = (max - min) / max
	}
	c.hsvs = ptr(v)
	return v
}

// FastColor 3.0.1 getHSLSaturation, kept distinct from HSV saturation.
func (c *color) hslSaturation() float64 {
	if c.hsls == nil {
		delta := math.Max(c.r, math.Max(c.g, c.b)) - math.Min(c.r, math.Min(c.g, c.b))
		v := 0.0
		if delta != 0 {
			v = delta / 255 / (1 - math.Abs(2*c.lightness()-1))
		}
		c.hsls = ptr(v)
	}
	return *c.hsls
}
func (c *color) lightness() float64 {
	if c.l == nil {
		c.l = ptr((math.Max(c.r, math.Max(c.g, c.b)) + math.Min(c.r, math.Min(c.g, c.b))) / 510)
	}
	return *c.l
}
func (c *color) value() float64 {
	if c.v == nil {
		c.v = ptr(math.Max(c.r, math.Max(c.g, c.b)) / 255)
	}
	return *c.v
}
func (c *color) fromHSV(raw, s, v float64) {
	h := math.Mod(math.Mod(raw, 360)+360, 360)
	c.h = ptr(h)
	c.hsvs = ptr(s)
	c.v = ptr(v)
	vv := jsRound(v * 255)
	c.r = vv
	c.g = vv
	c.b = vv
	if s <= 0 {
		return
	}
	hh := h / 60
	i := math.Floor(hh)
	ff := hh - i
	p := jsRound(v * (1 - s) * 255)
	// Explicit conversions prohibit Go's permitted fused multiply/add. JS rounds
	// each operation; the difference changes HSV channels at half integers.
	q := jsRound(v * float64(1-float64(s*ff)) * 255)
	t := jsRound(v * float64(1-float64(s*float64(1-ff))) * 255)
	switch i {
	case 0:
		c.g = t
		c.b = p
	case 1:
		c.r = q
		c.b = p
	case 2:
		c.r = p
		c.b = t
	case 3:
		c.r = p
		c.g = q
	case 4:
		c.r = t
		c.g = p
	default:
		c.g = p
		c.b = q
	}
}
func (c *color) fromHSL(raw, s, l float64) {
	h := math.Mod(math.Mod(raw, 360)+360, 360)
	c.h = ptr(h)
	c.hsls = ptr(s)
	c.l = ptr(l)
	if s <= 0 {
		c.r = jsRound(l * 255)
		c.g = c.r
		c.b = c.r
		return
	}
	huePrime := h / 60
	chroma := (1 - math.Abs(2*l-1)) * s
	second := chroma * (1 - math.Abs(math.Mod(huePrime, 2)-1))
	r, g, b := 0.0, 0.0, 0.0
	switch {
	case huePrime < 1:
		r = chroma
		g = second
	case huePrime < 2:
		r = second
		g = chroma
	case huePrime < 3:
		g = chroma
		b = second
	case huePrime < 4:
		g = second
		b = chroma
	case huePrime < 5:
		r = second
		b = chroma
	default:
		r = chroma
		b = second
	}
	modification := l - chroma/2
	c.r = jsRound((r + modification) * 255)
	c.g = jsRound((g + modification) * 255)
	c.b = jsRound((b + modification) * 255)
}
func (c *color) hex() string {
	hex := func(v float64) string {
		whole := math.Floor(v)
		s := strconv.FormatInt(int64(whole), 16)
		fraction := v - whole
		if fraction != 0 {
			s += "."
			for i := 0; i < 13 && fraction != 0; i++ {
				fraction *= 16
				digit := math.Floor(fraction)
				s += strconv.FormatInt(int64(digit), 16)
				fraction -= digit
			}
		}
		if len(s) != 2 {
			s = "0" + s
		}
		return s
	}
	out := "#" + hex(c.r) + hex(c.g) + hex(c.b)
	if c.a >= 0 && c.a < 1 {
		out += hex(jsRound(c.a * 255))
	}
	return out
}
func (c *color) rgb() string {
	values := str(c.r) + "," + str(c.g) + "," + str(c.b)
	if c.a != 1 {
		return "rgba(" + values + "," + str(c.a) + ")"
	}
	return "rgb(" + values + ")"
}
func (c *color) property(k string) any {
	if k == "a" {
		return c.a
	}
	return native(func(args []any) any {
		switch k {
		case "clone":
			return newColor(c)
		case "setA":
			copy := newColor(c)
			copy.a = clamp(number(args[0]), 1)
			return copy
		case "toHexString":
			return c.hex()
		case "toRgbString":
			return c.rgb()
		case "toRgb":
			return object{"r": c.r, "g": c.g, "b": c.b, "a": c.a}
		case "toHsl":
			return object{"h": c.hue(), "s": c.hslSaturation(), "l": c.lightness(), "a": c.a}
		case "toHsv":
			return object{"h": c.hue(), "s": c.saturation(), "v": c.value(), "a": c.a}
		case "darken", "lighten":
			amount := number(args[0]) / 100
			if k == "darken" {
				amount = -amount
			}
			return newColor(object{"h": c.hue(), "s": c.saturation(), "l": clamp(c.lightness()+amount, 1), "a": c.a})
		case "mix":
			other := newColor(args[0])
			p := number(args[1]) / 100
			mix := func(a, b float64) float64 { return float64(float64(b-a)*p) + a }
			return newColor(object{"r": jsRound(mix(c.r, other.r)), "g": jsRound(mix(c.g, other.g)), "b": jsRound(mix(c.b, other.b)), "a": jsRound(mix(c.a, other.a)*100) / 100})
		case "onBackground":
			bg := newColor(args[0])
			remaining := float64(1 - c.a)
			alpha := c.a + float64(bg.a*remaining)
			channel := func(front, back float64) float64 {
				// FastColor constructs NaN RGB channels as zero when both alphas are zero.
				if alpha == 0 {
					return 0
				}
				numerator := float64(front*c.a) + float64(float64(back*bg.a)*remaining)
				return jsRound(numerator / alpha)
			}
			return newColor(object{"r": channel(c.r, bg.r), "g": channel(c.g, bg.g), "b": channel(c.b, bg.b), "a": alpha})
		default:
			panic("unsupported color primitive " + k)
		}
	})
}

// JS toFixed uses the exact binary value and rounds decimal ties upward.
func jsFixed(v float64, digits int) string {
	if digits < 0 || digits > 20 || math.IsNaN(v) || math.IsInf(v, 0) {
		panic("invalid fixed-point value")
	}
	negative := v < 0
	value := new(big.Rat).SetFloat64(math.Abs(v))
	scale := new(big.Int).Exp(big.NewInt(10), big.NewInt(int64(digits)), nil)
	value.Mul(value, new(big.Rat).SetInt(scale))
	quotient, remainder := new(big.Int), new(big.Int)
	quotient.QuoRem(value.Num(), value.Denom(), remainder)
	if new(big.Int).Lsh(remainder, 1).Cmp(value.Denom()) >= 0 {
		quotient.Add(quotient, big.NewInt(1))
	}
	out := quotient.String()
	for len(out) <= digits {
		out = "0" + out
	}
	if digits > 0 {
		out = out[:len(out)-digits] + "." + out[len(out)-digits:]
	}
	if negative {
		out = "-" + out
	}
	return out
}
