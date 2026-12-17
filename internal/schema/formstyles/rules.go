// Package formstyles 保存固定 Form/Item 的原结构样式。
package formstyles

import (
	_ "embed"
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/schema/screenstyles"
	"github.com/haokejie/antgo-ui/internal/schema/sharedlinkstyles"
)

//go:embed rules.json
var source []byte

var rules = func() struct{ Component string } {
	var value struct{ Component string }
	if err := json.Unmarshal(source, &value); err != nil {
		panic(err)
	}
	return value
}()

func Register(register screenstyles.RegisterStyle, prefix, hash, variablePrefix, rootPrefix, iconPrefix, scope string, token map[string]any) error {
	return screenstyles.Register(register, "form", rules.Component, sharedlinkstyles.CSS(hash, variablePrefix), prefix, hash, variablePrefix, rootPrefix, iconPrefix, scope, token)
}
