package backtopstyles

import (
	_ "embed"
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/schema/screenstyles"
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
	return screenstyles.Register(register, "backtop", rules, "", prefix, hash, variablePrefix, rootPrefix, iconPrefix, scope, token)
}
