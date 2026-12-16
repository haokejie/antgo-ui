package semanticstyles

import (
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

// MenuCSS shares declarations between the Menu root and its owned popup portals.
// Ordinary root styles stay on the real Menu root; named parts can be the scope
// node itself (a popup) or a descendant (an item, title or icon).
func MenuCSS(owner string, states []protocol.SemanticState, weight int) (string, error) {
	if weight < 1 || weight > 16 {
		return "", fmt.Errorf("semantic: invalid owner weight")
	}
	return css(owner, states, false, true, weight, "menu")
}

func menuSelector(root, owner, part string) string {
	if part == "root" {
		return root + `[data-antgo-component="menu"]`
	}
	named := `[data-antgo-menu-part="` + Quote(part) + `"][data-antgo-menu-part-owner="` + Quote(owner) + `"]`
	return root + named + "," + root + " " + named
}
