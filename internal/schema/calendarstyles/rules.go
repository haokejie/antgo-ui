// Package calendarstyles owns the pinned Calendar and shared PickerPanel structure.
package calendarstyles

import (
	_ "embed"
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/schema/screenstyles"
	"github.com/haokejie/antgo-ui/internal/schema/sharedlinkstyles"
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

func Register(register screenstyles.RegisterStyle, prefix, hash, variablePrefix, rootPrefix, iconPrefix, scope string, token map[string]any) error {
	return screenstyles.Register(register, "calendar", rules, sharedlinkstyles.CSS(hash, variablePrefix), prefix, hash, variablePrefix, rootPrefix, iconPrefix, scope, token)
}
