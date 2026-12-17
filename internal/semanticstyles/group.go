package semanticstyles

import (
	"context"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/semantic"
)

// ResolveChoiceGroup splits the group's own root and the parts inherited by each Checkbox or Radio.
func ResolveChoiceGroup(ctx context.Context, local semantic.Slots, style semantic.Style, resolve semantic.Resolver, info func() semantic.Info) (protocol.SemanticState, *protocol.SemanticState, error) {
	state, err := ResolveState(ctx, "static", semantic.Config{}, local, style, resolve, info, "root", "item", "itemIcon", "itemLabel")
	if err != nil {
		return protocol.SemanticState{}, nil, err
	}
	root := protocol.SemanticState{Key: "static", ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{}}
	member := protocol.SemanticState{Key: "static", ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{}}
	parts := map[string]string{"item": "root", "itemIcon": "icon", "itemLabel": "label"}
	for name, class := range state.ClassNames {
		if name == "root" {
			root.ClassNames["root"] = class
		} else {
			member.ClassNames[parts[name]] = class
		}
	}
	for _, style := range state.Styles {
		if style.Part == "root" {
			root.Styles = append(root.Styles, style)
		} else {
			style.Part = parts[style.Part]
			member.Styles = append(member.Styles, style)
		}
	}
	if len(member.Styles) == 0 && len(member.ClassNames) == 0 {
		return root, nil, nil
	}
	return root, &member, nil
}

// ChoiceItemState applies the group layer after Provider defaults and before local declarations.
func ChoiceItemState(key string, defaults semantic.Config, provider semantic.Slots, group *protocol.SemanticState, local, resolved semantic.Slots, style semantic.Style) (protocol.SemanticState, error) {
	for _, s := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, local, resolved} {
		if err := ValidateSlots(s, "root", "icon", "label"); err != nil {
			return protocol.SemanticState{}, err
		}
	}
	var inherited protocol.SemanticState
	if group != nil {
		inherited = *group
	}
	state := protocol.SemanticState{Key: key, ClassNames: MergeClasses(defaults.ClassNames, provider.ClassNames, inherited.ClassNames, local.ClassNames, resolved.ClassNames), Styles: []protocol.SemanticStyle{}}
	for _, part := range []string{"root", "icon", "label"} {
		var base, ordinary semantic.Style
		if part == "root" {
			base = defaults.Style
			ordinary = style
		}
		var item protocol.SemanticStyle
		for _, s := range inherited.Styles {
			if s.Part == part {
				item = s
				break
			}
		}
		merged := MergeOrderedStyles(part, OrderedStyle(part, defaults.Styles[part], provider.Styles[part], base), item, OrderedStyle(part, local.Styles[part], resolved.Styles[part], ordinary))
		if len(merged.Properties) > 0 {
			state.Styles = append(state.Styles, merged)
		}
	}
	return state, Validate([]protocol.SemanticState{state}, "root", "icon", "label")
}
