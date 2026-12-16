package rate

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"math"
	"slices"
)

func character(raw any) (content.Node, CharacterFunc, error) {
	switch value := raw.(type) {
	case nil:
		return defaultCharacter(), nil, nil
	case content.Node:
		if !value.IsSet() {
			return defaultCharacter(), nil, nil
		}
		return value, nil, value.Validate()
	case CharacterFunc:
		if value == nil {
			return content.Node{}, nil, fmt.Errorf("rate: nil character function")
		}
		return content.Node{}, value, nil
	case func(CharacterInfo) content.Node:
		if value == nil {
			return content.Node{}, nil, fmt.Errorf("rate: nil character function")
		}
		return content.Node{}, CharacterFunc(value), nil
	default:
		return content.Node{}, nil, fmt.Errorf("rate: Character requires content.Node or CharacterFunc")
	}
}
func validate(p Props) error {
	if p.Count.IsNull() || p.TabIndex.IsNull() || p.AllowClear.IsNull() || p.Keyboard.IsNull() {
		return fmt.Errorf("rate: Count, TabIndex, AllowClear and Keyboard cannot be null")
	}
	count := p.Count.Or(5)
	if count < 0 || uint64(count) > math.MaxUint32 {
		return fmt.Errorf("rate: Count must be a valid JavaScript array length")
	}
	for _, n := range []float64{p.Value.Or(0), p.DefaultValue.Or(0)} {
		if math.IsNaN(n) || math.IsInf(n, 0) || math.Abs(n) > 9007199254740991 {
			return fmt.Errorf("rate: Value requires a finite safe number")
		}
	}
	if err := render.Attributes(p.Attrs, "id", "class", "style", "tabindex", "tabIndex", "autofocus", "autoFocus"); err != nil {
		return err
	}
	for _, tip := range p.Tooltips {
		if _, err := tooltipProps(tip); err != nil {
			return err
		}
	}
	return nil
}
func tooltipProps(raw any) (tooltip.Props, error) {
	switch value := raw.(type) {
	case nil:
		return tooltip.Props{}, nil
	case string:
		return tooltip.Props{Title: content.Text(value)}, nil
	case tooltip.Props:
		if value.RenderTrigger != nil || value.TriggerID != "" || len(value.TriggerAttrs) > 0 || value.TriggerClass != "" || len(value.TriggerStyle) > 0 {
			return tooltip.Props{}, fmt.Errorf("rate: Tooltip trigger is owned by the star")
		}
		return cloneTooltip(value), nil
	default:
		return tooltip.Props{}, fmt.Errorf("rate: Tooltips entries require string, tooltip.Props or nil")
	}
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
	cloneAlign := func(align tooltip.Align) tooltip.Align {
		align.Points = slices.Clone(align.Points)
		align.Offset = slices.Clone(align.Offset)
		align.TargetOffset = slices.Clone(align.TargetOffset)
		if align.Overflow != nil {
			copy := *align.Overflow
			align.Overflow = &copy
		}
		return align
	}
	p.Align = cloneAlign(p.Align)
	if p.Overflow != nil {
		copy := *p.Overflow
		p.Overflow = &copy
	}
	if p.BuiltinPlacements != nil {
		values := map[tooltip.Placement]tooltip.Align{}
		for name, align := range p.BuiltinPlacements {
			values[name] = cloneAlign(align)
		}
		p.BuiltinPlacements = values
	}
	return p
}
func cloneProps(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.Style = maps.Clone(p.Style)
	if p.Tooltips != nil {
		tips := slices.Clone(p.Tooltips)
		for i, value := range tips {
			if tip, ok := value.(tooltip.Props); ok {
				tips[i] = cloneTooltip(tip)
			}
		}
		p.Tooltips = tips
	}
	return p
}
func bindingValue(ctx context.Context, binding protocol.ValueBinding) (protocol.Codec, protocol.ComputedValue, error) {
	scope, err := render.FromContext(ctx)
	if err != nil {
		return protocol.Codec{}, protocol.ComputedValue{}, err
	}
	model, err := scope.Model(binding.Model)
	if err != nil {
		return protocol.Codec{}, protocol.ComputedValue{}, err
	}
	data, err := codec.Data(model.Codec, model.Initial)
	if err != nil {
		return protocol.Codec{}, protocol.ComputedValue{}, err
	}
	parts := make([]any, len(binding.Path))
	for i, part := range binding.Path {
		if err = json.Unmarshal(part, &parts[i]); err != nil {
			return protocol.Codec{}, protocol.ComputedValue{}, err
		}
	}
	shape, value, present, err := codec.At(model.Codec, data, parts)
	if err != nil {
		return shape, protocol.ComputedValue{}, err
	}
	if shape.Kind != "number" {
		return shape, protocol.ComputedValue{}, fmt.Errorf("rate: binding requires a number source")
	}
	if !present {
		return shape, protocol.ComputedValue{Kind: "undefined"}, nil
	}
	if value == nil {
		return shape, protocol.ComputedValue{Kind: "null"}, nil
	}
	n, ok := value.(float64)
	if !ok {
		return shape, protocol.ComputedValue{}, fmt.Errorf("rate: binding requires a numeric value")
	}
	result := numberValue(n)
	return shape, result, computed.Validate(result, 0)
}
