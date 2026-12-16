package notification

import (
	"context"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
)

func holderSemantic(ctx context.Context, p HolderProps, defaults *config.NotificationConfig) (protocol.SemanticState, error) {
	provider, local := semantic.Slots{}, semantic.Slots{}
	if defaults.Resolve.IsSet() {
		v, err := semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: cloneHolder(p)})
		if err != nil {
			return protocol.SemanticState{}, err
		}
		provider = v
	}
	if p.ResolveSemantic != nil {
		local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: cloneHolder(p)}))
	}
	base := semantic.Slots{ClassNames: defaults.ClassNames, Styles: defaults.Styles}
	own := semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}
	for _, v := range []semantic.Slots{base, provider, own, local} {
		if err := semanticstyles.ValidateSlots(v, publicParts...); err != nil {
			return protocol.SemanticState{}, err
		}
	}
	styles := []protocol.SemanticStyle{}
	for _, part := range publicParts {
		layers := []semantic.Style{base.Styles[part], provider.Styles[part]}
		if part == "root" {
			layers = append(layers, defaults.Style)
		}
		layers = append(layers, own.Styles[part], local.Styles[part])
		styles = append(styles, semanticstyles.OrderedStyle(part, layers...))
	}
	return protocol.SemanticState{Key: "holder", ClassNames: semanticstyles.MergeClasses(base.ClassNames, provider.ClassNames, own.ClassNames, local.ClassNames), Styles: styles}, nil
}
func argsSemantic(p Args) (protocol.SemanticState, error) {
	local := semantic.Slots{}
	if p.ResolveSemantic != nil {
		local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: cloneArgs(p)}))
	}
	own := semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}
	for _, v := range []semantic.Slots{own, local} {
		if err := semanticstyles.ValidateSlots(v, publicParts...); err != nil {
			return protocol.SemanticState{}, err
		}
	}
	styles := []protocol.SemanticStyle{}
	for _, part := range publicParts {
		layers := []semantic.Style{own.Styles[part], local.Styles[part]}
		if part == "root" {
			layers = append(layers, p.Style)
		}
		styles = append(styles, semanticstyles.OrderedStyle(part, layers...))
	}
	return protocol.SemanticState{Key: "notice", ClassNames: semanticstyles.MergeClasses(own.ClassNames, local.ClassNames), Styles: styles}, nil
}
