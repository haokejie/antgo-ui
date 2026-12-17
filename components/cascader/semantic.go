package cascader

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"strings"
)

func semanticStates[K, T any](ctx context.Context, p props[K, T], defaults *configuration.CascaderConfig, disabled, conditional bool, variant config.Variant, status string) ([]protocol.SemanticState, error) {
	base := semantic.Config{}
	if defaults != nil {
		base = defaults.Config
	}
	normalize := func(slots semantic.Slots) (semantic.Slots, error) {
		out, e := semanticstyles.PopupClassSlots(slots, "cascader")
		if e != nil {
			return out, e
		}
		delete(out.Styles, "popup")
		return out, semanticstyles.ValidateSlots(out, configuration.CascaderSemanticParts()...)
	}
	a, e := normalize(semantic.Slots{ClassNames: base.ClassNames, Styles: base.Styles})
	if e != nil {
		return nil, e
	}
	b, e := normalize(semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles})
	if e != nil {
		return nil, e
	}
	variants := []config.Variant{variant}
	if p.Variant == "" && p.Bordered.Or(true) {
		variants = []config.Variant{config.Outlined, config.Borderless, config.Filled, config.Underlined}
	}
	states := []protocol.SemanticState{}
	ds := []bool{disabled}
	if !disabled && conditional {
		ds = []bool{false, true}
	}
	statuses := []string{status}
	if p.Status == "" && !p.HasStatus && control.CurrentStatus(ctx) != nil {
		statuses = []string{"", "success", "warning", "error", "validating"}
	}
	for _, off := range ds {
		for _, v := range variants {
			for _, s := range statuses {
				info := p
				info.Disabled = option.Some(off)
				info.Variant = v
				info.Status = s
				provider, local := semantic.Slots{}, semantic.Slots{}
				if base.Resolve.IsSet() {
					provider, e = semanticstyles.Registry(ctx).Resolve(base.Resolve, semantic.Info{Props: info})
					if e != nil {
						return nil, e
					}
				}
				if p.ResolveSemantic != nil {
					local = p.ResolveSemantic(semantic.Info{Props: info})
				}
				provider, e = normalize(provider)
				if e != nil {
					return nil, e
				}
				local, e = normalize(local)
				if e != nil {
					return nil, e
				}
				styles := []protocol.SemanticStyle{}
				for _, part := range configuration.CascaderSemanticParts() {
					layers := []semantic.Style{a.Styles[part], provider.Styles[part]}
					if part == "root" {
						layers = append(layers, base.Style)
					}
					layers = append(layers, b.Styles[part], local.Styles[part])
					if part == "root" {
						layers = append(layers, p.Style)
					}
					if strings.HasPrefix(part, "popup.") {
						layers = []semantic.Style{semanticstyles.PopupPart(part, a.Styles, provider.Styles, b.Styles, local.Styles)}
					}
					if part == "popup.root" {
						layers = append(layers, p.PopupStyle, p.DropdownStyle)
					}
					if part == "popup.listItem" {
						layers = append([]semantic.Style{p.PopupMenuColumnStyle}, layers...)
					}
					styles = append(styles, semanticstyles.OrderedStyle(part, layers...))
				}
				states = append(states, protocol.SemanticState{Key: fmt.Sprintf("%t:%s:%s", off, v, s), ClassNames: semanticstyles.MergeClasses(a.ClassNames, provider.ClassNames, b.ClassNames, local.ClassNames), Styles: styles})
			}
		}
	}
	return states, semanticstyles.Validate(states, configuration.CascaderSemanticParts()...)
}
