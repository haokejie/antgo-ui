package semanticstyles

import (
	"context"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/semantic"
)

// ResolveState merges ordinary and semantic styles in provider, instance order.
// Each callback receives an independent view of the public props.
func ResolveState(ctx context.Context, key string, defaults semantic.Config, local semantic.Slots, style semantic.Style, resolve semantic.Resolver, makeInfo func() semantic.Info, parts ...string) (protocol.SemanticState, error) {
	var inherited, instance semantic.Slots
	if defaults.Resolve.IsSet() {
		var err error
		inherited, err = Registry(ctx).Resolve(defaults.Resolve, makeInfo())
		if err != nil {
			return protocol.SemanticState{}, err
		}
	}
	if resolve != nil {
		instance = semantic.Clone(resolve(makeInfo()))
	}
	layers := []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, inherited, local, instance}
	for _, slots := range layers {
		if err := ValidateSlots(slots, parts...); err != nil {
			return protocol.SemanticState{}, err
		}
	}
	out := protocol.SemanticState{Key: key, ClassNames: MergeClasses(defaults.ClassNames, inherited.ClassNames, local.ClassNames, instance.ClassNames), Styles: []protocol.SemanticStyle{}}
	for _, part := range parts {
		var ordinaryDefault, ordinaryLocal semantic.Style
		if part == "root" {
			ordinaryDefault, ordinaryLocal = defaults.Style, style
		}
		declarations := OrderedStyle(part, defaults.Styles[part], inherited.Styles[part], ordinaryDefault, local.Styles[part], instance.Styles[part], ordinaryLocal)
		if len(declarations.Properties) > 0 {
			out.Styles = append(out.Styles, declarations)
		}
	}
	if err := Validate([]protocol.SemanticState{out}, parts...); err != nil {
		return protocol.SemanticState{}, err
	}
	return out, nil
}
