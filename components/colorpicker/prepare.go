package colorpicker

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"slices"
)

var parts = configuration.ColorPickerSemanticParts()

func clone(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Style = maps.Clone(p.Style)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Presets = slices.Clone(p.Presets)
	for i := range p.Presets {
		p.Presets[i].Colors = slices.Clone(p.Presets[i].Colors)
	}
	if modes, ok := p.Mode.([]Mode); ok {
		p.Mode = slices.Clone(modes)
	}
	return p
}
func colorOption(v option.Value[Color]) option.Value[Color] {
	if v.IsNull() {
		return option.Some(Null())
	}
	return v
}
func encoded(c Color) (protocol.ComputedValue, error) {
	raw, e := json.Marshal(c)
	if e != nil {
		return protocol.ComputedValue{}, e
	}
	return protocol.Decode[protocol.ComputedValue]("ComputedValue", raw)
}
func computed(raw any) (protocol.ComputedValue, error) {
	if raw == nil {
		return protocol.ComputedValue{Kind: "undefined"}, nil
	}
	data, e := json.Marshal(raw)
	if e != nil {
		return protocol.ComputedValue{}, e
	}
	return protocol.ComputedValue{Kind: "string", Scalar: data}, nil
}
func modes(raw any) ([]string, error) {
	var out []string
	switch value := raw.(type) {
	case nil:
		out = []string{}
	case Mode:
		out = []string{string(value)}
	case string:
		out = []string{value}
	case []Mode:
		for _, v := range value {
			out = append(out, string(v))
		}
	case []string:
		out = slices.Clone(value)
	default:
		return nil, fmt.Errorf("colorpicker: Mode requires Mode or []Mode")
	}
	if out == nil {
		out = []string{}
	}
	for _, v := range out {
		if v != "single" && v != "gradient" {
			return nil, fmt.Errorf("colorpicker: invalid mode %q", v)
		}
	}
	return out, nil
}
func semanticStates(ctx context.Context, p Props, d *semantic.Config) ([]protocol.SemanticState, bool, error) {
	out := []protocol.SemanticState{}
	legacy := false
	for _, disabled := range []bool{false, true} {
		raw := clone(p)
		raw.Disabled = option.Some(disabled)
		provider, local := semantic.Slots{}, semantic.Slots{}
		if d.Resolve.IsSet() {
			v, e := semanticstyles.Registry(ctx).Resolve(d.Resolve, semantic.Info{Props: raw})
			if e != nil {
				return nil, false, e
			}
			provider = v
		}
		if p.ResolveSemantic != nil {
			local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: raw}))
		}
		base := semantic.Slots{ClassNames: d.ClassNames, Styles: d.Styles}
		own := semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}
		layers := []*semantic.Slots{&base, &provider, &own, &local}
		for _, layer := range layers {
			mapped, e := semanticstyles.ColorPickerSlots(*layer)
			if e != nil {
				return nil, false, e
			}
			if _, ok := mapped.Styles["popupOverlayInner"]; ok {
				legacy = true
			}
			if e = semanticstyles.ValidateSlots(mapped, append(parts, "popupOverlayInner")...); e != nil {
				return nil, false, e
			}
			*layer = mapped
		}
		styles := []protocol.SemanticStyle{}
		for _, part := range parts {
			if part == "popup.root" || part == "popup.container" {
				style := semanticstyles.PopupPart(part, base.Styles, provider.Styles, own.Styles, local.Styles)
				// Ant merges legacy fields individually, then overlays the last
				// nested popup.container object on top of those declarations.
				var values []semantic.Style
				if part == "popup.container" {
					for _, layer := range layers {
						values = append(values, layer.Styles["popupOverlayInner"])
					}
				}
				styles = append(styles, semanticstyles.OrderedStyle(part, append(values, style)...))
				continue
			}
			values := []semantic.Style{base.Styles[part], provider.Styles[part]}
			if part == "root" {
				values = append(values, d.Style)
			}
			values = append(values, own.Styles[part], local.Styles[part])
			if part == "root" {
				values = append(values, p.Style)
			}
			styles = append(styles, semanticstyles.OrderedStyle(part, values...))
		}
		name := "normal"
		if disabled {
			name = "disabled"
		}
		out = append(out, protocol.SemanticState{Key: name, ClassNames: semanticstyles.MergeClasses(base.ClassNames, provider.ClassNames, own.ClassNames, local.ClassNames), Styles: styles})
	}
	return out, legacy, semanticstyles.Validate(out, parts...)
}
func bindings(ctx context.Context, p Props, wire map[string]any) error {
	change, e := control.Event(ctx, p.OnChange)
	if e != nil {
		return e
	}
	complete, e := control.Event(ctx, p.OnChangeComplete)
	if e != nil {
		return e
	}
	clear, e := control.Event(ctx, p.OnClear)
	if e != nil {
		return e
	}
	open, e := control.Event(ctx, p.OnOpenChange)
	if e != nil {
		return e
	}
	format, e := control.Event(ctx, p.OnFormatChange)
	if e != nil {
		return e
	}
	for name, v := range map[string]*protocol.Binding{"onChange": change, "onChangeComplete": complete, "onClear": clear, "onOpenChange": open, "onFormatChange": format} {
		if v != nil {
			wire[name] = v
		}
	}
	return nil
}
func stylePart(state protocol.SemanticState, part string) semantic.Style {
	for _, style := range state.Styles {
		if style.Part == part {
			return maps.Clone(style.Properties)
		}
	}
	return nil
}
