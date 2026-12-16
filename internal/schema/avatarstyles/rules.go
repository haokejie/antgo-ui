// Package avatarstyles owns the shared structural templates for avatar.
package avatarstyles

import (
	_ "embed"
	"github.com/haokejie/antgo-ui/internal/ownedstyles"
)

//go:embed rules.json
var data []byte

var Sheet = ownedstyles.New("avatar", "avatar", "avatar", data, "component")
