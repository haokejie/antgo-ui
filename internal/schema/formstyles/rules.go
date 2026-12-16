// Package formstyles 保存固定 Form/Item 的原结构样式。
package formstyles

import (
	_ "embed"
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/schema/screenstyles"
	"github.com/haokejie/antgo-ui/internal/schema/sharedlinkstyles"
	"github.com/haokejie/antgo-ui/internal/structuralstyles"
)

//go:embed rules.json
var source []byte

var rules = func() struct{ Component, Fallback string } {
	var value struct{ Component, Fallback string }
	if err := json.Unmarshal(source, &value); err != nil {
		panic(err)
	}
	return value
}()

func Register(register screenstyles.RegisterStyle, prefix, hash, variablePrefix, rootPrefix, iconPrefix, scope string, token map[string]any) error {
	return screenstyles.Register(register, "form", rules.Component, sharedlinkstyles.CSS(hash, variablePrefix), prefix, hash, variablePrefix, rootPrefix, iconPrefix, scope, token)
}

func FallbackIDWithIcon(prefix, hash, variablePrefix, rootPrefix, iconPrefix string) string {
	return structuralstyles.IDWithIcon("form-fallback", prefix, hash, variablePrefix, rootPrefix, iconPrefix)
}

// FallbackCSSWithIcon 在真实 Grid 样式之后注册，保持上游 -998 子块顺序。
func FallbackCSSWithIcon(prefix, hash, variablePrefix, rootPrefix, iconPrefix string) string {
	return structuralstyles.CSSWithIcon(rules.Fallback, prefix, hash, variablePrefix, rootPrefix, iconPrefix)
}
