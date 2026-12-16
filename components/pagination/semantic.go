package pagination

import (
	"context"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
)

var parts = []string{"root", "item"}

func semanticState(ctx context.Context, p Props, defaults *semantic.Config) (protocol.SemanticState, error) {
	provider, local := semantic.Slots{}, semantic.Slots{}
	if defaults.Resolve.IsSet() {
		v, err := semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: clone(p)})
		if err != nil {
			return protocol.SemanticState{}, err
		}
		provider = v
	}
	if p.ResolveSemantic != nil {
		local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: clone(p)}))
	}
	base := semantic.Slots{ClassNames: defaults.ClassNames, Styles: defaults.Styles}
	own := semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}
	for _, slots := range []semantic.Slots{base, provider, own, local} {
		if err := semanticstyles.ValidateSlots(slots, parts...); err != nil {
			return protocol.SemanticState{}, err
		}
	}
	return protocol.SemanticState{Key: "static", ClassNames: semanticstyles.MergeClasses(base.ClassNames, provider.ClassNames, own.ClassNames, local.ClassNames), Styles: []protocol.SemanticStyle{semanticstyles.OrderedStyle("root", base.Styles["root"], provider.Styles["root"], defaults.Style, own.Styles["root"], local.Styles["root"], p.Style), semanticstyles.OrderedStyle("item", base.Styles["item"], provider.Styles["item"], own.Styles["item"], local.Styles["item"])}}, nil
}
