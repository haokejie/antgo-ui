package tag

import (
	"context"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
)

// Provider Tag shares a union of parts; each consumer selects its native parts.
func resolveSemantic(ctx context.Context, id string, defaults semantic.Config, props func() any, classes semantic.ClassNames, styles semantic.Styles, style semantic.Style, resolver semantic.Resolver, base semantic.Style, parts ...string) (protocol.SemanticState, error) {
	provider, local := semantic.Slots{}, semantic.Slots{}
	var err error
	if defaults.Resolve.IsSet() {
		provider, err = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: props()})
		if err != nil {
			return protocol.SemanticState{}, err
		}
	}
	if resolver != nil {
		local = semantic.Clone(resolver(semantic.Info{Props: props()}))
	}
	for _, s := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider} {
		if err = semanticstyles.ValidateSlots(s, "root", "icon", "content", "close", "item"); err != nil {
			return protocol.SemanticState{}, err
		}
	}
	for _, s := range []semantic.Slots{{ClassNames: classes, Styles: styles}, local} {
		if err = semanticstyles.ValidateSlots(s, parts...); err != nil {
			return protocol.SemanticState{}, err
		}
	}
	result := semantic.Styles{}
	allClasses := semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, classes, local.ClassNames)
	selectedClasses := semantic.ClassNames{}
	for _, part := range parts {
		result[part] = semanticstyles.MergeStyle(defaults.Styles[part], provider.Styles[part], styles[part], local.Styles[part])
		selectedClasses[part] = allClasses[part]
	}
	result["root"] = semanticstyles.MergeStyle(base, defaults.Styles["root"], provider.Styles["root"], defaults.Style, styles["root"], local.Styles["root"], style)
	state := protocol.SemanticState{Key: "static", ClassNames: selectedClasses, Styles: semanticstyles.EncodeStyles(result)}
	return state, nil
}

func registerSemantic(ctx context.Context, id string, state protocol.SemanticState, parts ...string) error {
	selected := state
	selected.Styles = nil
	selected.ClassNames = map[string]string{}
	for _, part := range parts {
		if value, ok := state.ClassNames[part]; ok {
			selected.ClassNames[part] = value
		}
	}
	for _, style := range state.Styles {
		for _, part := range parts {
			if style.Part == part {
				selected.Styles = append(selected.Styles, style)
			}
		}
	}
	if err := semanticstyles.Validate([]protocol.SemanticState{selected}, parts...); err != nil {
		return err
	}
	css, err := semanticstyles.OwnedCSS(id, []protocol.SemanticState{selected})
	if err != nil {
		return err
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return err
	}
	return scope.RegisterStyle(semanticstyles.ID(id), id, css)
}
