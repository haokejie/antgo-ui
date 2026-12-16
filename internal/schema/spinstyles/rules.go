// Package spinstyles owns the shared structural templates for spin.
package spinstyles

import (
	_ "embed"
	"github.com/haokejie/antgo-ui/internal/ownedstyles"
)

//go:embed rules.json
var data []byte

var Sheet = ownedstyles.New("spin", "spin", "spin", data, "component")
