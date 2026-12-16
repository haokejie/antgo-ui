// Package tagstyles owns the shared structural templates for tag.
package tagstyles

import (
	_ "embed"
	"github.com/haokejie/antgo-ui/internal/ownedstyles"
)

//go:embed rules.json
var data []byte

var Sheet = ownedstyles.New("tag", "tag", "tag", data, "component")
