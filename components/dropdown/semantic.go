package dropdown

import (
	"context"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
)

type menuSemantic struct {
	Classes semantic.ClassNames
	Styles  []protocol.SemanticStyle
}

func semantics(ctx context.Context, p Props, defaults *semantic.Config) (protocol.SemanticState, menuSemantic, error) {
	inherited, local := semantic.Slots{}, semantic.Slots{}
	var err error
	if defaults.Resolve.IsSet() {
		inherited, err = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: cloneProps(p)})
		if err != nil {
			return protocol.SemanticState{}, menuSemantic{}, err
		}
	}
	if p.ResolveSemantic != nil {
		local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: cloneProps(p)}))
	}
	for _, slots := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, inherited, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
		if err = semanticstyles.ValidateSlots(slots, parts...); err != nil {
			return protocol.SemanticState{}, menuSemantic{}, err
		}
	}
	classes := semanticstyles.MergeClasses(defaults.ClassNames, inherited.ClassNames, p.ClassNames, local.ClassNames)
	state := protocol.SemanticState{Key: "static", ClassNames: semantic.ClassNames{"root": classes["root"]}, Styles: []protocol.SemanticStyle{}}
	menuSlots := menuSemantic{Classes: semantic.ClassNames{}, Styles: []protocol.SemanticStyle{}}
	for _, part := range parts {
		layers := []semantic.Style{defaults.Styles[part], inherited.Styles[part]}
		if part == "root" {
			layers = append(layers, defaults.Style)
		}
		layers = append(layers, p.Styles[part], local.Styles[part])
		if part == "root" {
			layers = append(layers, p.OverlayStyle)
		}
		style := semanticstyles.OrderedStyle(part, layers...)
		if part == "root" {
			state.Styles = append(state.Styles, style)
		} else if part == "menu" {
			menuSlots.Classes["root"] = classes[part]
			style.Part = "root"
			menuSlots.Styles = append(menuSlots.Styles, style)
		} else {
			menuSlots.Classes[part] = classes[part]
			menuSlots.Classes["subMenu."+part] = classes[part]
			menuSlots.Styles = append(menuSlots.Styles, style)
			style.Part = "subMenu." + part
			menuSlots.Styles = append(menuSlots.Styles, style)
		}
	}
	return state, menuSlots, nil
}
