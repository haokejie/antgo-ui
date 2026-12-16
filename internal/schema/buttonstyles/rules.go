// Package buttonstyles owns the shared structural templates for button.
package buttonstyles

import (
	_ "embed"
	"github.com/haokejie/antgo-ui/internal/ownedstyles"
)

//go:embed rules.json
var data []byte

var Sheet = ownedstyles.New("button", "btn", "button", data, "component")
