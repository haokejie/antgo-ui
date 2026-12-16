package element

import (
	"maps"
	"slices"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/render"
)

// Fragment groups phrasing content for slots such as Badge.RenderCount and
// Spin.RenderIndicator. The receiving component can forward attributes and
// manage the nodes as a unit. A display:contents span owns the children without
// adding a layout box. Use a normal element for interactive or focusable roots.
func Fragment(children ...templ.Component) Renderer {
	body := render.Group(slices.Clone(children)...)
	return func(attrs templ.Attributes, slot templ.Component) templ.Component {
		forwarded := maps.Clone(attrs)
		if forwarded == nil {
			forwarded = templ.Attributes{}
		}
		forwarded["data-antgo-render-fragment"] = "true"
		return HTML("span")(forwarded, render.Group(body, slot))
	}
}
