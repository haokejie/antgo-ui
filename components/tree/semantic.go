package tree

import (
	"context"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

var parts = []string{"root", "item", "itemIcon", "itemTitle", "itemSwitcher"}

func semanticStates[K any](ctx context.Context, p Props[K], defaults *semantic.Config, disabled bool) ([]protocol.SemanticState, error) {
	result := []protocol.SemanticState{}
	for _, name := range []string{"normal", "disabled"} {
		raw, err := cloneProps(p)
		if err != nil {
			return nil, err
		}
		off := disabled || name == "disabled"
		raw.Disabled = option.Some(off)
		inherited, local := semantic.Slots{}, semantic.Slots{}
		if defaults.Resolve.IsSet() {
			inherited, err = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: raw})
			if err != nil {
				return nil, err
			}
		}
		if p.ResolveSemantic != nil {
			raw, err = cloneProps(p)
			if err != nil {
				return nil, err
			}
			raw.Disabled = option.Some(off)
			local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: raw}))
		}
		base := semantic.Slots{ClassNames: defaults.ClassNames, Styles: defaults.Styles}
		own := semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}
		for _, v := range []semantic.Slots{base, inherited, own, local} {
			if err = semanticstyles.ValidateSlots(v, parts...); err != nil {
				return nil, err
			}
		}
		styles := []protocol.SemanticStyle{}
		for _, part := range parts {
			layers := []semantic.Style{base.Styles[part], inherited.Styles[part]}
			if part == "root" {
				layers = append(layers, p.RootStyle)
			}
			layers = append(layers, own.Styles[part], local.Styles[part])
			styles = append(styles, semanticstyles.OrderedStyle(part, layers...))
		}
		result = append(result, protocol.SemanticState{Key: name, ClassNames: semanticstyles.MergeClasses(base.ClassNames, inherited.ClassNames, own.ClassNames, local.ClassNames), Styles: styles})
	}
	return result, nil
}
