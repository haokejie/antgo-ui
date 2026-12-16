package alert

import (
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/icons"
)

func statusIcon(t Type) templ.Component {
	switch t {
	case Success:
		return icons.Builtin("check-circle", nil)
	case Warning:
		return icons.Builtin("exclamation-circle", nil)
	case Error:
		return icons.Builtin("close-circle", nil)
	default:
		return icons.Builtin("info-circle", nil)
	}
}
func closeGlyph() templ.Component { return icons.Builtin("close", nil) }
