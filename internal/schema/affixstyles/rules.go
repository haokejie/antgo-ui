// Package affixstyles owns the trusted Affix structural template.
package affixstyles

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

func ID(prefix, hash, variablePrefix string) string {
	return structuralstyles.ID("affix", prefix, hash, variablePrefix)
}
func CSS(prefix, hash, variablePrefix string) string {
	return structuralstyles.CSS(rules, prefix, hash, variablePrefix)
}
