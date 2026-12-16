package watermark

import (
	"fmt"
	"github.com/haokejie/antgo-ui/internal/contents"
	"slices"
)

func encodePaint(raw any) (*wirePaint, error) {
	if raw == nil {
		return nil, nil
	}
	var result wirePaint
	var stops []ColorStop
	var transform *Matrix
	switch paint := raw.(type) {
	case string:
		if err := textValue(paint); err != nil {
			return nil, err
		}
		result.Kind = "string"
		result.Value = &paint
		return &result, nil
	case *LinearGradient:
		if paint == nil {
			return nil, fmt.Errorf("watermark: nil gradient")
		}
		return encodePaint(*paint)
	case *RadialGradient:
		if paint == nil {
			return nil, fmt.Errorf("watermark: nil gradient")
		}
		return encodePaint(*paint)
	case *ConicGradient:
		if paint == nil {
			return nil, fmt.Errorf("watermark: nil gradient")
		}
		return encodePaint(*paint)
	case *Pattern:
		if paint == nil {
			return nil, fmt.Errorf("watermark: nil pattern")
		}
		return encodePaint(*paint)
	case LinearGradient:
		result.Kind = "linear"
		result.Geometry = []float64{paint.X0, paint.Y0, paint.X1, paint.Y1}
		stops, transform = paint.Stops, paint.Transform
	case RadialGradient:
		if paint.R0 < 0 || paint.R1 < 0 {
			return nil, fmt.Errorf("watermark: radial radius cannot be negative")
		}
		result.Kind = "radial"
		result.Geometry = []float64{paint.X0, paint.Y0, paint.R0, paint.X1, paint.Y1, paint.R1}
		stops, transform = paint.Stops, paint.Transform
	case ConicGradient:
		result.Kind = "conic"
		result.Geometry = []float64{paint.StartAngle, paint.X, paint.Y}
		stops, transform = paint.Stops, paint.Transform
	case Pattern:
		if (paint.Image == "") == (paint.ElementID == "") {
			return nil, fmt.Errorf("watermark: Pattern requires exactly one image URL or element ID")
		}
		if !slices.Contains([]string{"", "repeat", "repeat-x", "repeat-y", "no-repeat"}, paint.Repetition) {
			return nil, fmt.Errorf("watermark: invalid pattern repetition")
		}
		result.Kind = "pattern"
		if paint.Image != "" {
			if _, err := contents.ImageURLProfile(paint.Image, true); err != nil {
				return nil, err
			}
			result.SourceURL = &paint.Image
		} else {
			if err := textValue(paint.ElementID); err != nil {
				return nil, err
			}
			result.SourceElement = &paint.ElementID
		}
		result.Repetition = &paint.Repetition
		transform = paint.Transform
	default:
		return nil, fmt.Errorf("watermark: Color requires string or a native paint definition")
	}
	for _, n := range result.Geometry {
		if !finite(n) {
			return nil, fmt.Errorf("watermark: invalid paint geometry")
		}
	}
	if transform != nil {
		result.Transform = append([]float64{}, transform[:]...)
		for _, n := range result.Transform {
			if !finite(n) {
				return nil, fmt.Errorf("watermark: invalid paint transform")
			}
		}
	}
	if result.Kind != "pattern" {
		copy := append([]ColorStop{}, stops...)
		for _, stop := range copy {
			if !finite(stop.Offset) || stop.Offset < 0 || stop.Offset > 1 {
				return nil, fmt.Errorf("watermark: gradient stop is outside 0..1")
			}
			if err := textValue(stop.Color); err != nil {
				return nil, err
			}
		}
		result.Stops = &copy
	}
	return &result, nil
}
