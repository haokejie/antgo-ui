// Package alertstyles owns the shared structural templates for alert.
package alertstyles

import (
	_ "embed"
	"github.com/haokejie/antgo-ui/internal/ownedstyles"
)

//go:embed rules.json
var data []byte

var Sheet = ownedstyles.New("alert", "alert", "alert", data, "component")
