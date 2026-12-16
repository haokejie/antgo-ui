package menu

import (
	"fmt"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"math"
	"slices"
)

func iconFunction(raw any) bool {
	switch raw.(type) {
	case IconFunc, func(IconInfo) content.Node:
		return true
	default:
		return false
	}
}

func icon(raw any, info IconInfo) (content.Node, error) {
	switch value := raw.(type) {
	case nil:
		return content.Node{}, nil
	case content.Node:
		return value, value.Validate()
	case IconFunc:
		if value == nil {
			return content.Node{}, fmt.Errorf("menu: nil IconFunc")
		}
		result := value(info)
		return result, result.Validate()
	case func(IconInfo) content.Node:
		return icon(IconFunc(value), info)
	default:
		return content.Node{}, fmt.Errorf("menu: icon requires content.Node or IconFunc")
	}
}
func validate(p Props, items []preparedItem) error {
	if p.Mode != Vertical && p.Mode != Horizontal && p.Mode != Inline {
		return fmt.Errorf("menu: invalid Mode")
	}
	if p.Theme != Light && p.Theme != Dark {
		return fmt.Errorf("menu: invalid Theme")
	}
	if p.TriggerSubMenuAction != Hover && p.TriggerSubMenuAction != Click {
		return fmt.Errorf("menu: invalid TriggerSubMenuAction")
	}
	if p.InlineCollapsed.IsNull() || p.InlineIndent.IsNull() || p.TabIndex.IsNull() || p.Selectable.IsNull() || p.SubMenuOpenDelay.IsNull() || p.SubMenuCloseDelay.IsNull() {
		return fmt.Errorf("menu: null numeric/boolean declaration")
	}
	for _, number := range []float64{p.InlineIndent.Or(24), p.SubMenuOpenDelay.Or(.1), p.SubMenuCloseDelay.Or(.1), float64(p.TabIndex.Or(0))} {
		if math.IsNaN(number) || math.IsInf(number, 0) || math.Abs(number) > 9007199254740991 {
			return fmt.Errorf("menu: unsafe numeric declaration")
		}
	}
	if err := render.Attributes(p.Attrs, "id", "class", "style", "role", "tabindex", "tabIndex"); err != nil {
		return err
	}
	if err := p.OverflowedIndicator.Validate(); err != nil {
		return err
	}
	for _, item := range items {
		if err := render.Attributes(item.Item.Attrs, "class", "style", "role", "tabindex", "tabIndex", "title"); err != nil {
			return err
		}
		if item.Item.Theme != "" && item.Item.Theme != Light && item.Item.Theme != Dark {
			return fmt.Errorf("menu: invalid item Theme")
		}
		if item.Item.PopupOffset != nil && len(item.Item.PopupOffset) != 0 && len(item.Item.PopupOffset) != 2 {
			return fmt.Errorf("menu: PopupOffset requires two coordinates or an explicit empty array")
		}
		for _, coordinate := range item.Item.PopupOffset {
			if math.IsNaN(coordinate) || math.IsInf(coordinate, 0) || math.Abs(coordinate) > 9007199254740991 {
				return fmt.Errorf("menu: invalid PopupOffset")
			}
		}
	}
	switch p.Tooltip.(type) {
	case nil, bool, tooltip.Props:
	default:
		return fmt.Errorf("menu: Tooltip accepts false or tooltip.Props")
	}
	if value, ok := p.Tooltip.(bool); ok && value {
		return fmt.Errorf("menu: Tooltip accepts false or tooltip.Props")
	}
	return nil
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
	p.Align.Points = slices.Clone(p.Align.Points)
	p.Align.Offset = slices.Clone(p.Align.Offset)
	p.Align.TargetOffset = slices.Clone(p.Align.TargetOffset)
	if p.Align.Overflow != nil {
		copy := *p.Align.Overflow
		p.Align.Overflow = &copy
	}
	if p.Overflow != nil {
		copy := *p.Overflow
		p.Overflow = &copy
	}
	if p.BuiltinPlacements != nil {
		values := map[tooltip.Placement]tooltip.Align{}
		for name, align := range p.BuiltinPlacements {
			align.Points = slices.Clone(align.Points)
			align.Offset = slices.Clone(align.Offset)
			align.TargetOffset = slices.Clone(align.TargetOffset)
			if align.Overflow != nil {
				copy := *align.Overflow
				align.Overflow = &copy
			}
			values[name] = align
		}
		p.BuiltinPlacements = values
	}
	return p
}

func validateIcon(raw any) error {
	switch value := raw.(type) {
	case nil:
		return nil
	case content.Node:
		return value.Validate()
	case IconFunc:
		if value == nil {
			return fmt.Errorf("menu: nil IconFunc")
		}
		return nil
	case func(IconInfo) content.Node:
		return validateIcon(IconFunc(value))
	default:
		return fmt.Errorf("menu: icon requires content.Node or IconFunc")
	}
}
