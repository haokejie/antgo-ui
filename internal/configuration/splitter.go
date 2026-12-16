package configuration

import (
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
	"strings"
)

// EncodeSplitter maps the native dragger string shorthand to its default slot.
func EncodeSplitter(config *semantic.Config) *protocol.SemanticDefaults {
	result := semanticstyles.Encode(config)
	if result == nil {
		return nil
	}
	if name, exists := result.ClassNames["dragger"]; exists {
		result.ClassNames["dragger.default"] = strings.TrimSpace(name + " " + result.ClassNames["dragger.default"])
		delete(result.ClassNames, "dragger")
	}
	return result
}
