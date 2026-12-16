package tag

import (
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/icons"
)

func closeGlyph() templ.Component {
	return icons.Glyph("close", templ.Attributes{"data-icon": "close"})
}
