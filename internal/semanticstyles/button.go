package semanticstyles

import (
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/semantic"
)

// ButtonPart is the common merge authority for standalone Button and Search's
// finite nested Button declarations. Empty values clear the inherited property.
func ButtonPart(part string, defaults *semantic.Config, local, ordinary semantic.Style) protocol.SemanticStyle {
	return ButtonResolvedPart(part, defaults, nil, local, nil, ordinary)
}

// ButtonResolvedPart keeps all Button defaults and callbacks in one declaration authority.
func ButtonResolvedPart(part string, defaults *semantic.Config, provider, local, callback, ordinary semantic.Style) protocol.SemanticStyle {
	layers := []semantic.Style{}
	if defaults != nil {
		layers = append(layers, defaults.Styles[part])
	}
	layers = append(layers, provider)
	if defaults != nil && part == "root" {
		layers = append(layers, defaults.Style)
	}
	layers = append(layers, local, callback)
	if part == "root" {
		layers = append(layers, ordinary)
	}
	return OrderedStyle(part, layers...)
}

func ButtonCSS(owner string, states []protocol.SemanticState) (string, error) {
	return css(owner, states, false, true, 6, "button")
}
