// Package spacestyles owns the shared structural templates for space.
package spacestyles

import (
	_ "embed"
	"github.com/haokejie/antgo-ui/internal/ownedstyles"
)

//go:embed rules.json
var data []byte

var Sheet = ownedstyles.New("space", "space", "space", data, "component")
