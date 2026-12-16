// Package sharedlinkstyles owns the native global Shared anchor reset.
package sharedlinkstyles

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

// CSS retains both native self-anchor and ancestor-hash scopes. It is shared
// registration content, independent of any component's local prefix.
func CSS(hash, variablePrefix string) string {
	return structuralstyles.CSS(rules, "", hash, variablePrefix)
}
