// Package progressstyles owns the shared structural templates for progress.
package progressstyles

import (
	_ "embed"
	"github.com/haokejie/antgo-ui/internal/ownedstyles"
)

//go:embed rules.json
var data []byte

var Sheet = ownedstyles.New("progress", "progress", "progress", data, "component")
