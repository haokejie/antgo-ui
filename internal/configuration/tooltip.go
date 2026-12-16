package configuration

import (
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"math"
	"slices"
)

// TooltipConfig is an immutable Provider object. A non-nil empty object clears inherited defaults.
type TooltipConfig struct {
	semantic.Config
	Arrow, PointAtCenter, Unique     option.Value[bool]
	Trigger                          []string
	MouseEnterDelay, MouseLeaveDelay option.Value[float64]
}

func EncodeTooltip(p *TooltipConfig) (*protocol.TooltipDefaults, error) {
	if p == nil {
		return nil, nil
	}
	return encodePopupDefaults(p.Config, p.Arrow, p.PointAtCenter, p.Unique, p.Trigger, p.MouseEnterDelay, p.MouseLeaveDelay, "tooltip", "root", "container", "arrow")
}
func encodePopupDefaults(config semantic.Config, arrow, point, unique option.Value[bool], triggers []string, enter, leave option.Value[float64], component string, parts ...string) (*protocol.TooltipDefaults, error) {
	v := &protocol.TooltipDefaults{Semantic: *semanticstyles.Encode(&config), Trigger: slices.Clone(triggers)}
	for _, o := range []struct {
		value option.Value[bool]
		dst   **bool
	}{{arrow, &v.Arrow}, {point, &v.PointAtCenter}, {unique, &v.Unique}} {

		if x, ok := o.value.Get(); ok {
			*o.dst = &x
		}
	}
	for _, o := range []struct {
		value option.Value[float64]
		dst   **float64
	}{{enter, &v.EnterDelay}, {leave, &v.LeaveDelay}} {

		if x, ok := o.value.Get(); ok {
			if math.IsNaN(x) || math.IsInf(x, 0) || math.Abs(x) > 9007199254740991 {
				return nil, fmt.Errorf("%s: unsafe delay", component)
			}
			*o.dst = &x
		}
	}
	return v, validatePopupDefaults(v, component, parts...)
}

func validateTooltip(p *protocol.TooltipDefaults) error {
	return validatePopupDefaults(p, "tooltip", "root", "container", "arrow")
}
func validatePopupDefaults(p *protocol.TooltipDefaults, component string, parts ...string) error {
	if p == nil {
		return nil
	}
	if err := semanticstyles.ValidateDefaults(&p.Semantic, parts...); err != nil {
		return err
	}
	for _, name := range p.Trigger {
		if !slices.Contains([]string{"hover", "focus", "click", "contextMenu", "touch"}, name) {
			return fmt.Errorf("%s: invalid trigger", component)
		}
	}
	return nil
}

func DecodeTooltip(p *protocol.TooltipDefaults) *TooltipConfig {
	if p == nil {
		return nil
	}
	v := &TooltipConfig{Config: *semanticstyles.Decode(&p.Semantic), Trigger: slices.Clone(p.Trigger)}
	for _, o := range []struct {
		src *bool
		dst *option.Value[bool]
	}{{p.Arrow, &v.Arrow}, {p.PointAtCenter, &v.PointAtCenter}, {p.Unique, &v.Unique}} {
		if o.src != nil {
			*o.dst = option.Some(*o.src)
		}
	}
	if p.EnterDelay != nil {
		v.MouseEnterDelay = option.Some(*p.EnterDelay)
	}
	if p.LeaveDelay != nil {
		v.MouseLeaveDelay = option.Some(*p.LeaveDelay)
	}
	return v
}
