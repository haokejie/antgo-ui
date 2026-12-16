// Package borderbeamstyles owns the pinned BorderBeam structural stylesheet.
package borderbeamstyles

import (
	_ "embed"
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/structuralstyles"
)

//go:embed rules.json
var source []byte

var rules = func() string {
	var v struct{ Component string }
	if err := json.Unmarshal(source, &v); err != nil {
		panic(err)
	}
	return v.Component
}()

func ID(prefix, hash, variablePrefix, rootPrefix string) string {
	return structuralstyles.ID("borderbeam", prefix, hash, variablePrefix, rootPrefix)
}

func CSS(prefix, hash, variablePrefix, rootPrefix string) string {
	return structuralstyles.CSS(rules, prefix, hash, variablePrefix, rootPrefix)
}
