// Package compactstyles owns structural rules for Button inside Space.Compact.
package compactstyles

import (
	_ "embed"
	"github.com/haokejie/antgo-ui/internal/ownedstyles"
)

//go:embed rules.json
var data []byte

var Sheet = ownedstyles.New("compact", "btn", "button", data, "button")
