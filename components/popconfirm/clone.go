package popconfirm

import (
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"slices"
)

func cloneButton(p *button.Props) *button.Props {
	if p == nil {
		return nil
	}
	v := *p
	v.Attrs = maps.Clone(p.Attrs)
	v.Style = maps.Clone(p.Style)
	v.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	v.Events = slices.Clone(p.Events)
	return &v
}

func clone(p Props) Props {
	p.TriggerAttrs = maps.Clone(p.TriggerAttrs)
	p.Trigger = slices.Clone(p.Trigger)
	p.Events = slices.Clone(p.Events)
	p.TriggerStyle = maps.Clone(p.TriggerStyle)
	p.Style = maps.Clone(p.Style)
	p.OverlayStyle = maps.Clone(p.OverlayStyle)
	p.OverlayInnerStyle = maps.Clone(p.OverlayInnerStyle)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.OkButtonProps = cloneButton(p.OkButtonProps)
	p.CancelButtonProps = cloneButton(p.CancelButtonProps)
	if p.OkButtonLoading != nil {
		v := *p.OkButtonLoading
		p.OkButtonLoading = &v
	}
	copyAlign := func(a Align) Align {
		a.Points = slices.Clone(a.Points)
		a.Offset = slices.Clone(a.Offset)
		a.TargetOffset = slices.Clone(a.TargetOffset)
		if a.Overflow != nil {
			v := *a.Overflow
			a.Overflow = &v
		}
		return a
	}
	p.Align = copyAlign(p.Align)
	if p.Overflow != nil {
		v := *p.Overflow
		p.Overflow = &v
	}
	if p.BuiltinPlacements != nil {
		v := map[Placement]Align{}
		for key, a := range p.BuiltinPlacements {
			v[key] = copyAlign(a)
		}
		p.BuiltinPlacements = v
	}
	return p
}

func loadingOverride(p Props) bool {
	return p.OkButtonLoading != nil || p.OkButtonProps != nil && (p.OkButtonProps.Loading.Active || p.OkButtonProps.Loading.Delay != 0 || p.OkButtonProps.Loading.Icon != nil)
}
