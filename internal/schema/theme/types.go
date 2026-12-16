// Package themetypes supplies public token unions that cannot be inferred from defaults.
// Source: Ant Design 6.6.7 components/theme/interface/maps/font.ts.
package themetypes

import (
	_ "embed"
	"encoding/json"
	"slices"
)

//go:embed token-types.json
var data []byte
var kinds = func() map[string][]string {
	var v map[string][]string
	if err := json.Unmarshal(data, &v); err != nil {
		panic(err)
	}
	return v
}()

// Kinds returns a private copy of the declared public scalar union, if any.
func Kinds(name string) []string { return slices.Clone(kinds[name]) }

//go:embed components.json
var componentData []byte
var aliases = func() map[string]struct {
	Aliases map[string][]string `json:"aliases"`
} { var v map[string]struct {
	Aliases map[string][]string `json:"aliases"`
}; if err := json.Unmarshal(componentData, &v); err != nil {
	panic(err)
}; return v }()

// AliasKinds describes input-only compatibility tokens without requiring them
// in resolved defaults. It shares the component metadata used by the browser.
func AliasKinds(component, name string) []string {
	if component == "*" {
		var out []string
		for _, v := range aliases {
			out = append(out, v.Aliases[name]...)
		}
		return out
	}
	return slices.Clone(aliases[component].Aliases[name])
}
