package configuration

import (
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"slices"
)

// PopoverConfig is a whole-object Provider override. Tooltip defaults remain
// independent, except the global popup container/direction/prefix configuration.
type PopoverConfig struct {
	semantic.Config
	Arrow, PointAtCenter             option.Value[bool]
	Trigger                          []string
	MouseEnterDelay, MouseLeaveDelay option.Value[float64]
}

func EncodePopover(p *PopoverConfig) (*protocol.PopoverDefaults, error) {
	if p == nil {
		return nil, nil
	}
	v, e := encodePopupDefaults(p.Config, p.Arrow, p.PointAtCenter, option.Value[bool]{}, p.Trigger, p.MouseEnterDelay, p.MouseLeaveDelay, "popover", "root", "container", "arrow", "title", "content")
	if e != nil {
		return nil, e
	}
	return &protocol.PopoverDefaults{Semantic: v.Semantic, Arrow: v.Arrow, PointAtCenter: v.PointAtCenter, Trigger: v.Trigger, EnterDelay: v.EnterDelay, LeaveDelay: v.LeaveDelay}, nil
}
func validatePopover(p *protocol.PopoverDefaults) error {
	if p == nil {
		return nil
	}
	return validatePopupDefaults(&protocol.TooltipDefaults{Semantic: p.Semantic, Trigger: p.Trigger}, "popover", "root", "container", "arrow", "title", "content")
}
func DecodePopover(p *protocol.PopoverDefaults) *PopoverConfig {
	if p == nil {
		return nil
	}
	v := &PopoverConfig{Config: *semanticstyles.Decode(&p.Semantic), Trigger: slices.Clone(p.Trigger)}
	if p.Arrow != nil {
		v.Arrow = option.Some(*p.Arrow)
	}
	if p.PointAtCenter != nil {
		v.PointAtCenter = option.Some(*p.PointAtCenter)
	}
	if p.EnterDelay != nil {
		v.MouseEnterDelay = option.Some(*p.EnterDelay)
	}
	if p.LeaveDelay != nil {
		v.MouseLeaveDelay = option.Some(*p.LeaveDelay)
	}
	return v
}
