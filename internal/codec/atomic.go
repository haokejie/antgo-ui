package codec

import (
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/schema/exact"
)

func atomic(c protocol.Codec) bool {
	return c.Kind == "date" || exact.IsKind(c.Kind)
}

func hasAtom(c protocol.Codec) bool {
	if atomic(c) {
		return true
	}
	if c.Items != nil && hasAtom(*c.Items) || c.Additional != nil && hasAtom(*c.Additional) {
		return true
	}
	for _, child := range c.Properties {
		if hasAtom(child) {
			return true
		}
	}
	return false
}
