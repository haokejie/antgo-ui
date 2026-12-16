// Package splitterstyles owns the pinned Splitter structural stylesheet.
package splitterstyles

import (
	_ "embed"
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/structuralstyles"
)

//go:embed rules.json
var source []byte

var rules = func() string {
	var value struct{ Component string }
	if err := json.Unmarshal(source, &value); err != nil {
		panic(err)
	}
	return value.Component
}()

func ID(prefix, hash, variablePrefix, rootPrefix string) string {
	return structuralstyles.ID("splitter", prefix, hash, variablePrefix, rootPrefix)
}

func CSS(prefix, hash, variablePrefix, rootPrefix string) string {
	return structuralstyles.CSS(rules, prefix, hash, variablePrefix, rootPrefix)
}
