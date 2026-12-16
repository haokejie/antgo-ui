// Package mentionsstyles owns the pinned Mentions root and rc-menu structural styles.
package mentionsstyles

import (
	_ "embed"
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/schema/sharedlinkstyles"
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
	return IDWithIcon(prefix, hash, variablePrefix, rootPrefix, "anticon")
}

func IDWithIcon(prefix, hash, variablePrefix, rootPrefix, iconPrefix string) string {
	return structuralstyles.IDWithIcon("mentions", prefix, hash, variablePrefix, rootPrefix, iconPrefix)
}

func CSS(prefix, hash, variablePrefix, rootPrefix string) string {
	return CSSWithIcon(prefix, hash, variablePrefix, rootPrefix, "anticon")
}

func CSSWithIcon(prefix, hash, variablePrefix, rootPrefix, iconPrefix string) string {
	return sharedlinkstyles.CSS(hash, variablePrefix) + structuralstyles.CSSWithIcon(rules, prefix, hash, variablePrefix, rootPrefix, iconPrefix)
}
