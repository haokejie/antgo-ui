package floatbutton

import (
	"github.com/haokejie/antgo-ui/components/badge"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"slices"
)

func cloneProps(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Style = maps.Clone(p.Style)
	if p.Badge != nil {
		b := *p.Badge
		b.Attrs = maps.Clone(b.Attrs)
		b.Events = slices.Clone(b.Events)
		b.ClassNames = maps.Clone(b.ClassNames)
		b.Styles = semantic.Clone(semantic.Slots{Styles: b.Styles}).Styles
		b.Style = maps.Clone(b.Style)
		b.CountAttrs = maps.Clone(b.CountAttrs)
		b.CountStyle = maps.Clone(b.CountStyle)
		if b.Offset != nil {
			offset := *b.Offset
			b.Offset = &offset
		}
		p.Badge = &b
	}
	switch tip := p.Tooltip.(type) {
	case tooltip.Props:
		p.Tooltip = cloneTooltip(tip)
	case *tooltip.Props:
		if tip != nil {
			copy := cloneTooltip(*tip)
			p.Tooltip = &copy
		}
	}
	return p
}

func cloneTooltip(p tooltip.Props) tooltip.Props {
	p.TriggerAttrs = maps.Clone(p.TriggerAttrs)
	p.Trigger = slices.Clone(p.Trigger)
	p.Events = slices.Clone(p.Events)
	p.TriggerStyle = maps.Clone(p.TriggerStyle)
	p.Style = maps.Clone(p.Style)
	p.OverlayStyle = maps.Clone(p.OverlayStyle)
	p.OverlayInnerStyle = maps.Clone(p.OverlayInnerStyle)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	if p.Overflow != nil {
		v := *p.Overflow
		p.Overflow = &v
	}
	cloneAlign := func(a tooltip.Align) tooltip.Align {
		a.Points = slices.Clone(a.Points)
		a.Offset = slices.Clone(a.Offset)
		a.TargetOffset = slices.Clone(a.TargetOffset)
		if a.Overflow != nil {
			v := *a.Overflow
			a.Overflow = &v
		}
		return a
	}
	p.Align = cloneAlign(p.Align)
	if p.BuiltinPlacements != nil {
		m := make(map[tooltip.Placement]tooltip.Align, len(p.BuiltinPlacements))
		for k, a := range p.BuiltinPlacements {
			m[k] = cloneAlign(a)
		}
		p.BuiltinPlacements = m
	}
	return p
}

func cloneGroup(p GroupProps) GroupProps { p.Props = cloneProps(p.Props); return p }

func sanitizedBadge(p badge.Props) badge.Props {
	p.Title, p.Body, p.Text = content.Node{}, content.Node{}, content.Node{}
	p.Status = option.Value[badge.Status]{}
	p.HasChildren = option.Some(false)
	return p
}
