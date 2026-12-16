package semanticstyles

import (
	"github.com/haokejie/antgo-ui/internal/protocol"
)

// Search shares the serializer, while its presentation owner coexists with
// Compact's layout owner. Input remains the sole value and lifecycle controller.
func SearchCSS(owner string, states []protocol.SemanticState) (string, error) {
	selected := make([]protocol.SemanticState, 0, len(states))
	for _, state := range states {
		next := protocol.SemanticState{Key: state.Key}
		for _, style := range state.Styles {
			if style.Part == "root" {
				next.Styles = append(next.Styles, style)
			}
		}
		selected = append(selected, next)
	}
	return css(owner, selected, false, true, 3, "search")
}
