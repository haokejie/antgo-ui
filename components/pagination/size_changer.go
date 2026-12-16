package pagination

import (
	"context"
	"encoding/json"
	"fmt"
	"slices"
	"strconv"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/event"
)

// Components replaces the native pagination controls individually.
type Components struct {
	SizeChanger func(SizeChangerInfo) templ.Component
}

// SizeChangerInfo describes the size at render time. Forward Attributes to a
// native input or select for two-way updates. Other components can dispatch
// OnChange and use ValueText to display the current size.
type SizeChangerInfo struct {
	Value            float64
	Disabled         bool
	Class, AriaLabel string
	Options          []float64
	Attributes       templ.Attributes
	owner            string
}

func sizeChangerInfo(id, prefix, label string, disabled bool, value float64, options []float64) SizeChangerInfo {
	class := prefix + "-options-size-changer"
	return SizeChangerInfo{owner: id, Value: value, Disabled: disabled, Class: class, AriaLabel: label, Options: slices.Clone(options),
		Attributes: templ.Attributes{"class": class, "aria-label": label, "disabled": disabled, "value": strconv.FormatFloat(value, 'g', -1, 64), "data-antgo-pagination-size-input": id}}
}

// ValueText follows the actual value, including a bound model or Table parent.
func (s SizeChangerInfo) ValueText() templ.Component {
	return pageSizeText(s.owner, strconv.FormatFloat(s.Value, 'g', -1, 64))
}

func (s SizeChangerInfo) OnChange(value float64) event.Action {
	return resizeAction{s.owner, value}
}

type resizeAction struct {
	owner string
	size  float64
}

func (a resizeAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.owner == "" || !finite(a.size) || a.size <= 0 {
		return nil, fmt.Errorf("pagination: size changer requires an owner and a positive finite page size")
	}
	return event.NewCommand("pagination.resize", a.owner, a.size).JSON(ctx)
}
