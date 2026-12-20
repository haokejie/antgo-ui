// Package resultstyles owns the pinned Result descendant selectors in both runtimes.
package resultstyles

import (
	_ "embed"
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/structuralstyles"
)

//go:embed rules.json
var source []byte

var component = func() string {
	var rules struct{ Component string }
	if err := json.Unmarshal(source, &rules); err != nil {
		panic(err)
	}
	return rules.Component
}()

// Register keys the shared hook by selector, hash, variable namespace and icon prefix.
func Register(scope *render.Scope, prefix, hash, variables, icon string) error {
	id := structuralstyles.IDWithIcon("result", prefix, hash, variables, "", icon)
	return scope.RequireSharedStyle(id, func() string { return structuralstyles.CSSWithIcon(component, prefix, hash, variables, "", icon) })
}
