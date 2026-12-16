package treeselect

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

func semanticStates[T any](ctx context.Context, p Props[T], defaults *configuration.TreeSelectConfig, disabled, conditional bool, variant config.Variant, status string) ([]protocol.SemanticState, map[string]semantic.Style, error) {
	base := semantic.Config{}
	if defaults != nil {
		base = defaults.Config
		base.Class = ""
		base.Style = nil
	}
	normalize := func(slots semantic.Slots) (semantic.Slots, error) {
		out, e := semanticstyles.PopupClassSlots(slots, "treeselect")
		if e != nil {
			return out, e
		}
		delete(out.Styles, "popup")
		return out, semanticstyles.ValidateSlots(out, configuration.TreeSelectSemanticParts()...)
	}
	a, e := normalize(semantic.Slots{ClassNames: base.ClassNames, Styles: base.Styles})
	if e != nil {
		return nil, nil, e
	}
	b, e := normalize(semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles})
	if e != nil {
		return nil, nil, e
	}
	variants := []config.Variant{variant}
	if p.Variant == "" && p.Bordered.Or(true) {
		variants = []config.Variant{config.Outlined, config.Borderless, config.Filled, config.Underlined}
	}
	states := []protocol.SemanticState{}
	popups := map[string]semantic.Style{}
	ds := []bool{disabled}
	if !disabled && conditional {
		ds = []bool{false, true}
	}
	statuses := []string{status}
	if p.Status == "" && control.CurrentStatus(ctx) != nil {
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
						return nil, nil, e
					}
				}
				if p.ResolveSemantic != nil {
					local = p.ResolveSemantic(semantic.Info{Props: info})
				}
				provider, e = normalize(provider)
				if e != nil {
					return nil, nil, e
				}
				local, e = normalize(local)
				if e != nil {
					return nil, nil, e
				}
				styles := []protocol.SemanticStyle{}
				rootSemantic := semantic.Style{}
				popupSemantic := semantic.Style{}
				for _, part := range configuration.TreeSelectSemanticParts() {
					layers := []semantic.Style{a.Styles[part], provider.Styles[part]}
					if part == "root" {
						layers = append(layers, base.Style)
					}
					layers = append(layers, b.Styles[part], local.Styles[part])
					if part == "root" {
						rootSemantic = semanticstyles.MergeStyle(layers...)
						layers = append(layers, p.Style)
					}
					if strings.HasPrefix(part, "popup.") {
						layers = []semantic.Style{semanticstyles.PopupPart(part, a.Styles, provider.Styles, b.Styles, local.Styles)}
					}

					if part == "popup.root" {
						popupSemantic = semanticstyles.MergeStyle(layers...)
					}
					styles = append(styles, semanticstyles.OrderedStyle(part, layers...))
				}
				key := fmt.Sprintf("%t:%s:%s", off, v, s)
				popups[key] = semanticstyles.MergeStyle(rootSemantic, popupSemantic)
				states = append(states, protocol.SemanticState{Key: fmt.Sprintf("%t:%s:%s", off, v, s), ClassNames: semanticstyles.MergeClasses(a.ClassNames, provider.ClassNames, b.ClassNames, local.ClassNames), Styles: styles})
			}
		}
	}
	return states, popups, semanticstyles.Validate(states, configuration.TreeSelectSemanticParts()...)
}
