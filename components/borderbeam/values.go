package borderbeam

import (
	"fmt"
	"math"
	"math/big"
	"reflect"
	"strings"

	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/semantic"
)

type ColorStop struct {
	Color   string
	Percent float64
}

type Gradient []ColorStop

func mappedPercent(percent float64) string {
	if math.IsNaN(percent) {
		return "NaN"
	}
	value := math.Min(math.Max(percent, 0), 100) / 100 * 70
	// JavaScript toFixed(2) rounds the exact binary value, with ties upward.
	ratio := new(big.Rat).SetFloat64(value)
	ratio.Mul(ratio, big.NewRat(100, 1))
	quotient, remainder := new(big.Int), new(big.Int)
	quotient.QuoRem(ratio.Num(), ratio.Denom(), remainder)
	if remainder.Lsh(remainder, 1).Cmp(ratio.Denom()) >= 0 {
		quotient.Add(quotient, big.NewInt(1))
	}
	return themeengine.NumberString(float64(quotient.Int64()) / 100)
}

func beamGradient(color any) (string, bool, error) {
	var stops Gradient
	switch value := color.(type) {
	case nil:
		return "", false, nil
	case string:
		stops = Gradient{{Color: value}}
	case Gradient:
		stops = append(Gradient{}, value...)
	case []ColorStop:
		stops = append(Gradient{}, value...)
	default:
		return "", false, fmt.Errorf("borderbeam: Color must be a string or Gradient")
	}
	if len(stops) == 0 {
		return "", false, nil
	}
	if last := stops[len(stops)-1]; last.Percent != 100 {
		stops = append(stops, ColorStop{Color: last.Color, Percent: 100})
	}
	text := make([]string, len(stops))
	for i, stop := range stops {
		text[i] = stop.Color + " " + mappedPercent(stop.Percent) + "%"
	}
	return "linear-gradient(to left, " + strings.Join(text, ", ") + ", transparent)", true, nil
}

func insetValue(value any) (*string, error) {
	css, present, err := semanticstyles.Scalar(value, "px")
	if err != nil || !present {
		return nil, err
	}
	if reflect.TypeOf(value).Kind() == reflect.String {
		css = "calc(-1 * " + css + ")"
	} else {
		css = "-" + css
	}
	return &css, nil
}

func beamCount(value float64) (int, error) {
	if math.IsNaN(value) || math.IsInf(value, 0) || value < 1 {
		return 1, nil
	}
	value = math.Floor(value)
	if value > 9007199254740991 || value >= float64(int(^uint(0)>>1)) {
		return 0, fmt.Errorf("borderbeam: Count exceeds a representable array length")
	}
	return int(value), nil
}

// An explicit empty gradient restores the theme, even if the group has a color.
func applyItem(variables semantic.Style, prefix string, item Item) (*string, error) {
	if item.Color != nil {
		gradient, ok, err := beamGradient(item.Color)
		if err != nil {
			return nil, err
		}
		if ok {
			variables[prefix+"beam-gradient"] = gradient
		} else {
			delete(variables, prefix+"beam-gradient")
		}
	}
	width, present, err := semanticstyles.Scalar(item.LineWidth, "px")
	if err != nil {
		return nil, err
	}
	if present {
		variables[prefix+"line-width"] = width
	}
	size, present, err := semanticstyles.Scalar(item.Size, "px")
	if err != nil {
		return nil, err
	}
	if present {
		variables[prefix+"size"] = size
	}
	inset, err := insetValue(item.Outset)
	if err != nil {
		return nil, err
	}
	if inset != nil {
		variables[prefix+"inset-offset"] = *inset
	}
	return inset, nil
}
