// Package treeselectstyles owns the pinned TreeSelect hook and shared Tree keyframe.
// The selector separately consumes Select's existing structural hook.
package treeselectstyles

import (
	_ "embed"
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/schema/sharedlinkstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/structuralstyles"
	"strings"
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

func ID(prefix, treePrefix, hash, variablePrefix, rootPrefix string) string {
	return IDWithIcon(prefix, treePrefix, hash, variablePrefix, rootPrefix, "anticon")
}

func IDWithIcon(prefix, treePrefix, hash, variablePrefix, rootPrefix, iconPrefix string) string {
	return structuralstyles.IDWithIcon("treeselect", prefix+"\x00"+treePrefix, hash, variablePrefix, rootPrefix, iconPrefix)
}

func CSS(prefix, treePrefix, hash, variablePrefix, rootPrefix string) string {
	return CSSWithIcon(prefix, treePrefix, hash, variablePrefix, rootPrefix, "anticon")
}

func CSSWithIcon(prefix, treePrefix, hash, variablePrefix, rootPrefix, iconPrefix string) string {
	text := strings.ReplaceAll(rules, "__TREE_PREFIX__", semanticstyles.Quote(treePrefix))
	return sharedlinkstyles.CSS(hash, variablePrefix) + structuralstyles.CSSWithIcon(text, prefix, hash, variablePrefix, rootPrefix, iconPrefix)
}
