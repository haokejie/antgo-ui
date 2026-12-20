// Package selectstyles expands the pinned Select structural rules for SSR.
package selectstyles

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

func ID(prefix, hash, variablePrefix, rootPrefix, iconPrefix string) string {
	return structuralstyles.IDWithIcon("selectbox", prefix, hash, variablePrefix, rootPrefix, iconPrefix)
}
func CSS(prefix, hash, variablePrefix, rootPrefix, iconPrefix string) string {
	return structuralstyles.CSSWithIcon(rules, prefix, hash, variablePrefix, rootPrefix, iconPrefix)
}
