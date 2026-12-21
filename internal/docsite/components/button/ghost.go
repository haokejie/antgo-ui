package buttondemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/semantic"
)

// Demo: ghost
func Ghost() templ.Component {
	return flex.New(flex.Props{Gap: "small", Wrap: true, Style: semantic.Style{"padding": "16px", "background": "rgb(190, 200, 200)"}},
		button.New(button.Props{Type: button.Primary, Ghost: true}, antgo.Text("Primary")),
		button.New(button.Props{Ghost: true}, antgo.Text("Default")),
		button.New(button.Props{Type: button.Dashed, Ghost: true}, antgo.Text("Dashed")),
		button.New(button.Props{Type: button.Primary, Ghost: true, Danger: true}, antgo.Text("Danger")))
}
