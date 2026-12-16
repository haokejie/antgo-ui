// Package descriptionsstyles owns the pinned Descriptions structural stylesheet.
package descriptionsstyles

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

func ID(prefix, hash, variablePrefix string) string {
	return structuralstyles.ID("descriptions", prefix, hash, variablePrefix)
}

func CSS(prefix, hash, variablePrefix string) string {
	return structuralstyles.CSS(rules, prefix, hash, variablePrefix)
}
