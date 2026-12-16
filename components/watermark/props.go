package watermark

import (
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/render"
	"maps"
	"math"
	"reflect"
	"slices"
	"unicode/utf8"
)

func finite(n float64) bool {
	return !math.IsNaN(n) && !math.IsInf(n, 0) && math.Abs(n) <= 9007199254740991
}
func textValue(value string) error {
	if !utf8.ValidString(value) {
		return fmt.Errorf("watermark: text must be valid UTF-8")
	}
	return nil
}
func scalar(value any) (json.RawMessage, error) {
	if value == nil {
		return nil, nil
	}
	data := reflect.ValueOf(value)
	if data.Kind() == reflect.String {
		if err := textValue(data.String()); err != nil {
			return nil, err
		}
		return json.Marshal(data.String())
	}
	var n float64
	switch data.Kind() {
	case reflect.Float32, reflect.Float64:
		n = data.Float()
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		n = float64(data.Int())
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		n = float64(data.Uint())
	default:
		return nil, fmt.Errorf("watermark: font scalar requires number or string")
	}
	if !finite(n) {
		return nil, fmt.Errorf("watermark: font scalar requires a finite safe number")
	}
	return json.Marshal(n)
}

func encodeFont(font Font) (wireFont, error) {
	result := wireFont{}
	var err error
	result.Color, err = encodePaint(font.Color)
	if err != nil {
		return result, err
	}
	result.FontSize, err = scalar(font.FontSize)
	if err != nil {
		return result, err
	}
	result.FontWeight, err = scalar(font.FontWeight)
	if err != nil {
		return result, err
	}
	if font.FontWeight != nil && reflect.TypeOf(font.FontWeight).Kind() == reflect.String {
		weight := reflect.ValueOf(font.FontWeight).String()
		if !slices.Contains([]string{"normal", "lighter", "bold", "bolder"}, weight) {
			return result, fmt.Errorf("watermark: invalid FontWeight")
		}
	}
	if font.FontStyle != "" {
		if !slices.Contains([]string{"none", "normal", "italic", "oblique"}, font.FontStyle) {
			return result, fmt.Errorf("watermark: invalid FontStyle")
		}
		value := font.FontStyle
		result.FontStyle = &value
	}
	if font.FontFamily.IsNull() {
		return result, fmt.Errorf("watermark: FontFamily cannot be null")
	}
	if family, ok := font.FontFamily.Get(); ok {
		if err := textValue(family); err != nil {
			return result, err
		}
		result.FontFamily = &family
	}
	if font.TextAlign != "" {
		if !slices.Contains([]string{"left", "right", "center", "start", "end"}, font.TextAlign) {
			return result, fmt.Errorf("watermark: invalid TextAlign")
		}
		value := font.TextAlign
		result.TextAlign = &value
	}
	return result, nil
}

func encodeContent(raw any) ([]wireText, error) {
	items := []any{}
	switch value := raw.(type) {
	case nil:
	case string, Text:
		items = append(items, value)
	case []string:
		for _, line := range value {
			items = append(items, line)
		}
	case []Text:
		for _, line := range value {
			items = append(items, line)
		}
	case []any:
		items = value
	default:
		return nil, fmt.Errorf("watermark: Content requires string, Text, or a list of these")
	}
	result := make([]wireText, 0, len(items))
	for _, item := range items {
		line := Text{}
		switch value := item.(type) {
		case string:
			line.Text = value
		case Text:
			line = value
		default:
			return nil, fmt.Errorf("watermark: invalid content line")
		}
		if err := textValue(line.Text); err != nil {
			return nil, err
		}
		font, err := encodeFont(line.Font)
		if err != nil {
			return nil, err
		}
		result = append(result, wireText{Text: line.Text, Font: font})
	}
	return result, nil
}

func validate(p Props) error {
	if err := render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
		return err
	}
	if p.Width.IsNull() || p.Height.IsNull() || p.Rotate.IsNull() || p.ZIndex.IsNull() || p.Inherit.IsNull() {
		return fmt.Errorf("watermark: numeric and boolean declarations cannot be null")
	}
	for _, n := range []float64{p.Width.Or(0), p.Height.Or(0), p.Rotate.Or(-22), p.ZIndex.Or(0)} {
		if !finite(n) {
			return fmt.Errorf("watermark: dimensions must be finite safe numbers")
		}
	}
	for _, pair := range [][]float64{p.Gap, p.Offset} {
		if len(pair) > 2 {
			return fmt.Errorf("watermark: Gap and Offset have at most two entries")
		}
		for _, n := range pair {
			if !finite(n) {
				return fmt.Errorf("watermark: Gap and Offset require finite safe numbers")
			}
		}
	}
	if p.Image != "" {
		if _, err := contents.ImageURLProfile(p.Image, true); err != nil {
			return err
		}
	}
	return nil
}

func cloneMatrix(matrix *Matrix) *Matrix {
	if matrix == nil {
		return nil
	}
	copy := *matrix
	return &copy
}
func clonePaint(raw any) any {
	switch p := raw.(type) {
	case LinearGradient:
		p.Stops = slices.Clone(p.Stops)
		p.Transform = cloneMatrix(p.Transform)
		return p
	case RadialGradient:
		p.Stops = slices.Clone(p.Stops)
		p.Transform = cloneMatrix(p.Transform)
		return p
	case ConicGradient:
		p.Stops = slices.Clone(p.Stops)
		p.Transform = cloneMatrix(p.Transform)
		return p
	case Pattern:
		p.Transform = cloneMatrix(p.Transform)
		return p
	case *LinearGradient:
		if p != nil {
			copy := clonePaint(*p).(LinearGradient)
			return &copy
		}
	case *RadialGradient:
		if p != nil {
			copy := clonePaint(*p).(RadialGradient)
			return &copy
		}
	case *ConicGradient:
		if p != nil {
			copy := clonePaint(*p).(ConicGradient)
			return &copy
		}
	case *Pattern:
		if p != nil {
			copy := clonePaint(*p).(Pattern)
			return &copy
		}
	}
	return raw
}
func cloneFont(font Font) Font { font.Color = clonePaint(font.Color); return font }
func cloneContent(raw any) any {
	switch value := raw.(type) {
	case Text:
		value.Font = cloneFont(value.Font)
		return value
	case []string:
		return slices.Clone(value)
	case []Text:
		result := slices.Clone(value)
		for i := range result {
			result[i].Font = cloneFont(result[i].Font)
		}
		return result
	case []any:
		result := slices.Clone(value)
		for i, item := range result {
			if line, ok := item.(Text); ok {
				line.Font = cloneFont(line.Font)
				result[i] = line
			}
		}
		return result
	}
	return raw
}
func cloneProps(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.Style = maps.Clone(p.Style)
	p.Content = cloneContent(p.Content)
	p.Font = cloneFont(p.Font)
	p.Gap = slices.Clone(p.Gap)
	p.Offset = slices.Clone(p.Offset)
	return p
}
