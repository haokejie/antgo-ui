// Package popupstyles holds common rounded-arrow CSS for anchored popup families.
package popupstyles

import (
	_ "embed"
	"encoding/json"
	"strings"
)

//go:embed arrow.json
var source []byte
var arrow = func() string {
	var v map[string]string
	if e := json.Unmarshal(source, &v); e != nil {
		panic(e)
	}
	return v["parts"]
}()

func Arrow(domain string) string { return strings.ReplaceAll(arrow, "__DOMAIN__", domain) }
