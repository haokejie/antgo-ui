// Package colorpicker provides source-backed single and gradient color editing.
package colorpicker

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/colorengine"
	"github.com/haokejie/antgo-ui/value"
)

// Color is immutable and uses the existing atomic value codec. Its zero value
// is undefined; null and a cleared color snapshot are distinct values.
type Color struct{ wire value.Value }

func (Color) AntGoDataSchema() (json.RawMessage, error) {
	return json.RawMessage(`{"kind":"value"}`), nil
}
func Undefined() Color { return Color{} }
func Null() Color {
	var wire value.Value
	_ = json.Unmarshal([]byte(`{"kind":"null"}`), &wire)
	return Color{wire: wire}
}
func (c Color) IsUndefined() bool            { return c.wire.IsUndefined() }
func (c Color) IsNull() bool                 { return c.wire.IsNull() }
func (c Color) MarshalJSON() ([]byte, error) { return c.wire.MarshalJSON() }
func (c *Color) UnmarshalJSON(raw []byte) error {
	if c == nil {
		return fmt.Errorf("colorpicker: cannot decode into nil Color")
	}
	var wire value.Value
	if err := json.Unmarshal(raw, &wire); err != nil {
		return err
	}
	if !wire.IsUndefined() && !wire.IsNull() {
		var snapshot json.RawMessage
		if err := colorengine.Call(context.Background(), "decodeColor", wire, &snapshot); err != nil {
			return err
		}
	}
	c.wire = wire
	return nil
}
func construct(input any) (Color, error) {
	var c Color
	err := colorengine.Call(context.Background(), "constructEncoded", input, &c.wire)
	return c, err
}

// Parse follows the pinned color parser, including its treatment of empty and
// invalid CSS strings; it does not replace the original result with another color.
func Parse(text string) (Color, error) { return construct(text) }
func channels(input map[string]any, alpha []float64) (Color, error) {
	if len(alpha) > 1 {
		return Color{}, fmt.Errorf("colorpicker: expected at most one alpha channel")
	}
	if len(alpha) == 1 {
		input["a"] = alpha[0]
	}
	return construct(input)
}

// FromRGB accepts source RGB channels and an optional alpha in the 0..1 domain.
func FromRGB(r, g, b float64, alpha ...float64) (Color, error) {
	return channels(map[string]any{"r": r, "g": g, "b": b}, alpha)
}

// FromHSB uses saturation and brightness in the 0..1 domain.
func FromHSB(h, s, b float64, alpha ...float64) (Color, error) {
	return channels(map[string]any{"h": h, "s": s, "b": b}, alpha)
}
func FromHSL(h, s, l float64, alpha ...float64) (Color, error) {
	return channels(map[string]any{"h": h, "s": s, "l": l}, alpha)
}

type Stop struct {
	Color   Color
	Percent float64
}

func Gradient(stops []Stop) (Color, error) {
	input := make([]map[string]any, len(stops))
	for i, stop := range stops {
		if stop.Color.IsUndefined() || stop.Color.IsNull() {
			return Color{}, fmt.Errorf("colorpicker: stop %d requires a color snapshot", i)
		}
		input[i] = map[string]any{"color": stop.Color.wire, "percent": stop.Percent}
	}
	var c Color
	err := colorengine.Call(context.Background(), "gradientEncoded", input, &c.wire)
	return c, err
}

type RGB struct {
	R float64 `json:"r"`
	G float64 `json:"g"`
	B float64 `json:"b"`
	A float64 `json:"a"`
}
type HSB struct {
	H float64 `json:"h"`
	S float64 `json:"s"`
	B float64 `json:"b"`
	A float64 `json:"a"`
}
type HSL struct {
	H float64 `json:"h"`
	S float64 `json:"s"`
	L float64 `json:"l"`
	A float64 `json:"a"`
}
type description struct {
	Cleared      bool    `json:"cleared"`
	IsGradient   bool    `json:"isGradient"`
	HSB          HSB     `json:"hsb"`
	RGB          RGB     `json:"rgb"`
	HSL          HSL     `json:"hsl"`
	Hex          string  `json:"hex"`
	HexString    string  `json:"hexString"`
	RGBString    string  `json:"rgbString"`
	HSBString    string  `json:"hsbString"`
	CSS          string  `json:"css"`
	AlphaPercent float64 `json:"alphaPercent"`
	Colors       []struct {
		Color   value.Value `json:"color"`
		Percent float64     `json:"percent"`
	} `json:"colors"`
}

func (c Color) describe() (description, error) {
	var d description
	if c.IsUndefined() || c.IsNull() {
		return d, fmt.Errorf("colorpicker: value has no color snapshot")
	}
	err := colorengine.Call(context.Background(), "describeEncoded", c.wire, &d)
	return d, err
}
func (c Color) ToCSS() (string, error)         { d, e := c.describe(); return d.CSS, e }
func (c Color) ToHex() (string, error)         { d, e := c.describe(); return d.Hex, e }
func (c Color) ToHexString() (string, error)   { d, e := c.describe(); return d.HexString, e }
func (c Color) ToRGB() (RGB, error)            { d, e := c.describe(); return d.RGB, e }
func (c Color) ToRGBString() (string, error)   { d, e := c.describe(); return d.RGBString, e }
func (c Color) ToHSB() (HSB, error)            { d, e := c.describe(); return d.HSB, e }
func (c Color) ToHSBString() (string, error)   { d, e := c.describe(); return d.HSBString, e }
func (c Color) ToHSL() (HSL, error)            { d, e := c.describe(); return d.HSL, e }
func (c Color) IsCleared() (bool, error)       { d, e := c.describe(); return d.Cleared, e }
func (c Color) IsGradient() (bool, error)      { d, e := c.describe(); return d.IsGradient, e }
func (c Color) AlphaPercent() (float64, error) { d, e := c.describe(); return d.AlphaPercent, e }
func (c Color) Stops() ([]Stop, error) {
	d, err := c.describe()
	if err != nil {
		return nil, err
	}
	stops := make([]Stop, len(d.Colors))
	for i, item := range d.Colors {
		stops[i] = Stop{Color: Color{wire: item.Color}, Percent: item.Percent}
	}
	return stops, nil
}
