package menustyles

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

// ID identifies the native Menu stylesheet with the default icon prefix.
func ID(prefix, hash, variablePrefix, rootPrefix string) string {
	return IDWithIcon(prefix, hash, variablePrefix, rootPrefix, "anticon")
}

func IDWithIcon(prefix, hash, variablePrefix, rootPrefix, iconPrefix string) string {
	return structuralstyles.IDWithIcon("menu", prefix, hash, variablePrefix, rootPrefix, iconPrefix)
}

// CSS expands the native Menu stylesheet with the default icon prefix.
func CSS(prefix, hash, variablePrefix, rootPrefix string) string {
	return CSSWithIcon(prefix, hash, variablePrefix, rootPrefix, "anticon")
}

func CSSWithIcon(prefix, hash, variablePrefix, rootPrefix, iconPrefix string) string {
	return structuralstyles.CSSWithIcon(rules, prefix, hash, variablePrefix, rootPrefix, iconPrefix)
}
