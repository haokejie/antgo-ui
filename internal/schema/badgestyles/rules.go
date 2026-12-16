// Package badgestyles owns the shared structural templates for badge.
package badgestyles

import (
	_ "embed"
	"github.com/haokejie/antgo-ui/internal/ownedstyles"
)

//go:embed rules.json
var data []byte

var Sheet = ownedstyles.New("badge", "badge", "badge", data, "component")
var RibbonSheet = ownedstyles.New("badge-ribbon", "ribbon", "badge", data, "ribbon")
