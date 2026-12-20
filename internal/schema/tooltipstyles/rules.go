// Package tooltipstyles owns the pinned Tooltip structural rules in both runtimes.
package tooltipstyles

import (
	"crypto/sha256"
	_ "embed"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/schema/popupstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"strings"
)

//go:embed rules.json
var data []byte
var rules = func() map[string]string {
	var v map[string]string
	if err := json.Unmarshal(data, &v); err != nil {
		panic(err)
	}
	return v
}()

func ID(prefix, ant string) string {
	return fmt.Sprintf("antgo-tooltip-style-%x", sha256.Sum256([]byte(prefix+"\x00"+ant)))
}
func CSS(prefix, ant string) string {
	return strings.NewReplacer("__PREFIX__", semanticstyles.Quote(prefix), "__ANT__", semanticstyles.Quote(ant)).Replace(rules["parts"] + popupstyles.Common("tooltip"))
}
