package buttondemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
)

// Demo: basic
func Basic() templ.Component {
	return flex.New(flex.Props{Gap: "small", Wrap: true},
		button.New(button.Props{Type: button.Primary},
			antgo.Text("Primary Button")),
		button.New(button.Props{}, antgo.Text("Default Button")),
		button.New(button.Props{Type: button.Dashed},
			antgo.Text("Dashed Button")),
		button.New(button.Props{Type: button.Text},
			antgo.Text("Text Button")),
		button.New(button.Props{Type: button.Link},
			antgo.Text("Link Button")),
	)
}
