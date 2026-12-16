// Package timelinestyles owns the pinned Timeline structural stylesheet.
package timelinestyles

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
	return structuralstyles.ID("timeline", prefix, hash, variablePrefix, rootPrefix)
}

func CSS(prefix, hash, variablePrefix, rootPrefix string) string {
	return structuralstyles.CSS(rules, prefix, hash, variablePrefix, rootPrefix)
}
