// Package modalstyles owns the pinned Modal and separate confirm substyle.
package modalstyles

import (
	_ "embed"
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/schema/screenstyles"
	"github.com/haokejie/antgo-ui/internal/schema/sharedlinkstyles"
	"github.com/haokejie/antgo-ui/internal/structuralstyles"
)

//go:embed rules.json
var source []byte
var rules = func() struct{ Component, Confirm string } {
	var value struct{ Component, Confirm string }
	if err := json.Unmarshal(source, &value); err != nil {
		panic(err)
	}
	return value
}()

func Register(register screenstyles.RegisterStyle, prefix, hash, variablePrefix, rootPrefix, iconPrefix, scope string, token map[string]any) error {
	return screenstyles.Register(register, "modal", rules.Component, sharedlinkstyles.CSS(hash, variablePrefix), prefix, hash, variablePrefix, rootPrefix, iconPrefix, scope, token)
}

// Confirm is a native order -1000 substyle. Register it before Modal, whose
// structural style has order -999; ordinary Modal does not register Confirm.
func ConfirmID(prefix, hash, variablePrefix, rootPrefix string) string {
	return ConfirmIDWithIcon(prefix, hash, variablePrefix, rootPrefix, "anticon")
}
func ConfirmIDWithIcon(prefix, hash, variablePrefix, rootPrefix, iconPrefix string) string {
	return structuralstyles.IDWithIcon("modal-confirm", prefix, hash, variablePrefix, rootPrefix, iconPrefix)
}
func ConfirmCSS(prefix, hash, variablePrefix, rootPrefix string) string {
	return ConfirmCSSWithIcon(prefix, hash, variablePrefix, rootPrefix, "anticon")
}
func ConfirmCSSWithIcon(prefix, hash, variablePrefix, rootPrefix, iconPrefix string) string {
	return structuralstyles.CSSWithIcon(rules.Confirm, prefix, hash, variablePrefix, rootPrefix, iconPrefix)
}
