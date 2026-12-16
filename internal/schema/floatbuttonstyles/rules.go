// Package floatbuttonstyles owns the pinned FloatButton family stylesheet.
package floatbuttonstyles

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

func ID(prefix, hash, variablePrefix, rootPrefix, iconPrefix string) string {
	return structuralstyles.IDWithIcon("floatbutton", prefix, hash, variablePrefix, rootPrefix, iconPrefix)
}
func CSS(prefix, hash, variablePrefix, rootPrefix, iconPrefix string) string {
	return structuralstyles.CSSWithIcon(rules, prefix, hash, variablePrefix, rootPrefix, iconPrefix)
}
