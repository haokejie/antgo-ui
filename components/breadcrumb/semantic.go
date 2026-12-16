package breadcrumb

import (
	"context"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
)

var parts = []string{"root", "item", "separator"}

func semantics(ctx context.Context, p Props, defaults *semantic.Config) (protocol.SemanticState, error) {
	provider, local := semantic.Slots{}, semantic.Slots{}
	var err error
	if defaults.Resolve.IsSet() {
		copy, e := snapshot(p)
		if e != nil {
			return protocol.SemanticState{}, e
		}
		provider, err = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: copy})
		if err != nil {
			return protocol.SemanticState{}, err
		}
	}
	if p.ResolveSemantic != nil {
		copy, e := snapshot(p)
		if e != nil {
			return protocol.SemanticState{}, e
		}
		local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: copy}))
	}
	for _, slots := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
		if err = semanticstyles.ValidateSlots(slots, parts...); err != nil {
			return protocol.SemanticState{}, err
		}
	}
	state := protocol.SemanticState{Key: "static", ClassNames: semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames), Styles: []protocol.SemanticStyle{}}
	for _, part := range parts {
		layers := []semantic.Style{defaults.Styles[part], provider.Styles[part]}
		if part == "root" {
			layers = append(layers, defaults.Style)
		}
		layers = append(layers, p.Styles[part], local.Styles[part])
		if part == "root" {
			layers = append(layers, p.Style)
		}
		state.Styles = append(state.Styles, semanticstyles.OrderedStyle(part, layers...))
	}
	return state, semanticstyles.Validate([]protocol.SemanticState{state}, parts...)
}
