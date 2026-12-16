// Package switcherstyles owns the shared structural templates for switcher.
package switcherstyles

import (
	_ "embed"
	"github.com/haokejie/antgo-ui/internal/ownedstyles"
)

//go:embed rules.json
var data []byte

var Sheet = ownedstyles.New("switcher", "switch", "switcher", data, "component")
