// Package popupalign validates the shared popup placement declaration.
package popupalign

import (
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"math"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

type Overflow struct {
	AdjustX, AdjustY any
	ShiftX, ShiftY   any
}
type Align struct {
	Points                  []string
	Offset, TargetOffset    []any
	Overflow                *Overflow
	DynamicInset, AutoArrow option.Value[bool]
	HTMLRegion              string
}

func Clone(a Align) Align {
	if a.Overflow != nil {
		v := *a.Overflow
		a.Overflow = &v
	}
	a.Points = slices.Clone(a.Points)
	a.Offset = slices.Clone(a.Offset)
	a.TargetOffset = slices.Clone(a.TargetOffset)
	return a
}
func Encode(component string, a Align) (protocol.TooltipAlign, error) {
	v := protocol.TooltipAlign{Points: slices.Clone(a.Points), HtmlRegion: stringPtr(a.HTMLRegion)}
	if a.HTMLRegion != "" && !slices.Contains([]string{"visible", "scroll", "visibleFirst"}, a.HTMLRegion) {
		return v, fmt.Errorf("%s: invalid htmlRegion", component)
	}
	if a.Points != nil && (len(a.Points) != 2 || !validPoint(a.Points[0]) || !validPoint(a.Points[1])) {
		return v, fmt.Errorf("%s: invalid points", component)
	}
	for _, p := range []struct {
		src []any
		dst *[]json.RawMessage
	}{{a.Offset, &v.Offset}, {a.TargetOffset, &v.TargetOffset}} {
		if p.src != nil && len(p.src) != 2 {
			return v, fmt.Errorf("%s: offset needs two coordinates", component)
		}
		for _, x := range p.src {
			switch n := x.(type) {
			case string:
				match := numericPrefix.FindString(strings.TrimSpace(n))
				v, e := strconv.ParseFloat(match, 64)
				if e != nil || math.IsInf(v, 0) || math.IsNaN(v) {
					return protocol.TooltipAlign{}, fmt.Errorf("%s: invalid offset string", component)
				}
			case int:
			case float64:
				if math.IsNaN(n) || math.IsInf(n, 0) {
					return v, fmt.Errorf("%s: invalid offset", component)
				}
			default:
				return v, fmt.Errorf("%s: offset scalar required", component)
			}
			b, e := json.Marshal(x)
			if e != nil {
				return v, e
			}
			*p.dst = append(*p.dst, b)
		}
	}
	for _, p := range []struct {
		src option.Value[bool]
		dst **bool
	}{{a.DynamicInset, &v.DynamicInset}, {a.AutoArrow, &v.AutoArrow}} {
		if p.src.IsNull() {
			return v, fmt.Errorf("%s: null alignment flag", component)
		}
		if x, ok := p.src.Get(); ok {
			*p.dst = &x
		}
	}
	if a.Overflow != nil {
		yes := true
		v.ResetOverflow = &yes
		for _, p := range []struct {
			src any
			dst *json.RawMessage
		}{{a.Overflow.AdjustX, &v.AdjustX}, {a.Overflow.AdjustY, &v.AdjustY}, {a.Overflow.ShiftX, &v.ShiftX}, {a.Overflow.ShiftY, &v.ShiftY}} {
			if p.src != nil {
				switch x := p.src.(type) {
				case bool:
				case int:
				case float64:
					if math.IsNaN(x) || math.IsInf(x, 0) {
						return v, fmt.Errorf("%s: invalid shift", component)
					}
				default:
					return v, fmt.Errorf("%s: shift must be boolean or finite number", component)
				}
				b, e := json.Marshal(p.src)
				if e != nil {
					return v, e
				}
				*p.dst = b
			}
		}
	}

	return v, nil
}
func validPoint(s string) bool {
	return len(s) == 2 && strings.ContainsRune("tbc", rune(s[0])) && strings.ContainsRune("lrc", rune(s[1]))
}

func stringPtr(v string) *string {
	if v == "" {
		return nil
	}
	return &v
}

var numericPrefix = regexp.MustCompile(`^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?`)
