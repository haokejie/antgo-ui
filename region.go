package antgo

import (
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/render"
)

// Region declares a named boundary that a typed event response can replace.
// Stable ID/Key values preserve permitted component state across replacements.
func Region(id string, children ...templ.Component) templ.Component {
	return render.Region(id, children...)
}
