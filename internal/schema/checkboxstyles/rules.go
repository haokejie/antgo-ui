// Package checkboxstyles owns the shared structural templates for checkbox.
package checkboxstyles

import (
	_ "embed"
	"github.com/haokejie/antgo-ui/internal/ownedstyles"
)

//go:embed rules.json
var data []byte

var Sheet = ownedstyles.New("checkbox", "checkbox", "checkbox", data, "component")
