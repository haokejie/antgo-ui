package slider

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
)

var parts = []string{"root", "tracks", "track", "rail", "handle"}

func semanticStates[T any](ctx context.Context, p Props[T], defaults *semantic.Config, disabled any, vertical bool) ([]protocol.SemanticState, error) {
	result := []protocol.SemanticState{}
	for _, key := range []string{"normal", "disabled"} {
		raw := clone(p)
		raw.Disabled = disabled
		raw.Vertical = optionBool(vertical)
		if key == "disabled" {
			raw.Disabled = true
		}
		inherited, local := semantic.Slots{}, semantic.Slots{}
		if defaults.Resolve.IsSet() {
			v, err := semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: clone(raw)})
			if err != nil {
				return nil, err
			}
			inherited = v
		}
		if p.ResolveSemantic != nil {
			local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: clone(raw)}))
		}
		base := semantic.Slots{ClassNames: defaults.ClassNames, Styles: defaults.Styles}
		own := semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}
		for _, slots := range []semantic.Slots{base, inherited, own, local} {
			if err := semanticstyles.ValidateSlots(slots, parts...); err != nil {
				return nil, err
			}
		}
		styles := []protocol.SemanticStyle{}
		for _, part := range parts {
			layers := []semantic.Style{base.Styles[part], inherited.Styles[part]}
			if part == "root" {
				layers = append(layers, defaults.Style)
			}
			layers = append(layers, own.Styles[part], local.Styles[part])
			if part == "root" {
				layers = append(layers, p.Style)
			}
			s := semanticstyles.OrderedStyle(part, layers...)
			if part != "tracks" || base.Styles[part] != nil || inherited.Styles[part] != nil || own.Styles[part] != nil || local.Styles[part] != nil {
				styles = append(styles, s)
			}
		}
		result = append(result, protocol.SemanticState{Key: key, ClassNames: semanticstyles.MergeClasses(base.ClassNames, inherited.ClassNames, own.ClassNames, local.ClassNames), Styles: styles})
	}
	if len(result) != 2 {
		return nil, fmt.Errorf("slider: missing semantic states")
	}
	return result, nil
}
