// Package tabsstyles shares the pinned class-sensitive structural sheet.
package tabsstyles

import (
	"crypto/sha256"
	_ "embed"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"strings"
)

//go:embed rules.json
var data []byte

func ID(prefix, ant, icon string) string {
	return fmt.Sprintf("antgo-tabs-style-%x", sha256.Sum256([]byte(prefix+"\x00"+ant+"\x00"+icon)))
}
func CSS(prefix, ant, icon string) string {
	var r map[string]string
	if e := json.Unmarshal(data, &r); e != nil {
		panic(e)
	}
	return strings.NewReplacer("__PREFIX__", semanticstyles.Quote(prefix), "__ANT__", semanticstyles.Quote(ant), "__ICON__", semanticstyles.Quote(icon)).Replace(r["parts"])
}
