package configuration

import (
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"slices"
)

// PopconfirmConfig is a whole-object Provider override. Tooltip defaults remain
// independent, except the global popup container/direction/prefix configuration.
type PopconfirmConfig struct {
	semantic.Config
	Arrow, PointAtCenter             option.Value[bool]
	Trigger                          []string
	MouseEnterDelay, MouseLeaveDelay option.Value[float64]
}

func EncodePopconfirm(p *PopconfirmConfig) (*protocol.PopconfirmDefaults, error) {
	if p == nil {
		return nil, nil
	}
	v, e := encodePopupDefaults(p.Config, p.Arrow, p.PointAtCenter, option.Value[bool]{}, p.Trigger, p.MouseEnterDelay, p.MouseLeaveDelay, "popconfirm", "root", "container", "arrow", "title", "content", "icon")
	if e != nil {
		return nil, e
	}
	result := &protocol.PopconfirmDefaults{Semantic: v.Semantic, Arrow: v.Arrow, PointAtCenter: v.PointAtCenter, EnterDelay: v.EnterDelay, LeaveDelay: v.LeaveDelay}
	if p.Trigger != nil {
		result.Trigger = &v.Trigger
	}
	return result, nil
}
func validatePopconfirm(p *protocol.PopconfirmDefaults) error {
	if p == nil {
		return nil
	}
	var triggers []string
	if p.Trigger != nil {
		triggers = *p.Trigger
	}
	return validatePopupDefaults(&protocol.TooltipDefaults{Semantic: p.Semantic, Trigger: triggers}, "popconfirm", "root", "container", "arrow", "title", "content", "icon")
}
func DecodePopconfirm(p *protocol.PopconfirmDefaults) *PopconfirmConfig {
	if p == nil {
		return nil
	}
	v := &PopconfirmConfig{Config: *semanticstyles.Decode(&p.Semantic)}
	if p.Trigger != nil {
		v.Trigger = slices.Clone(*p.Trigger)
	}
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
