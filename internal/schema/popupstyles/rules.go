// Package popupstyles holds shared visibility, measurement, colors and arrow rules for anchored popup families.
package popupstyles

import (
	_ "embed"
	"encoding/json"
	"strings"
)

//go:embed rules.json
var source []byte
var rules = func() string {
	var v map[string]string
	if e := json.Unmarshal(source, &v); e != nil {
		panic(e)
	}
	return v["parts"]
}()

func Common(domain string) string { return strings.ReplaceAll(rules, "__DOMAIN__", domain) }
