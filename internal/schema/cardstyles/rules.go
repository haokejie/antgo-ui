// Package cardstyles owns the shared structural templates for card.
package cardstyles

import (
	_ "embed"
	"github.com/haokejie/antgo-ui/internal/ownedstyles"
)

//go:embed rules.json
var data []byte

var Sheet = ownedstyles.New("card", "card", "card", data, "component")
