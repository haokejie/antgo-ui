package buttondemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
)

// Demo: danger
func Danger() templ.Component {
	return flex.New(flex.Props{Gap: "small", Wrap: true},
		button.New(button.Props{Type: button.Primary, Danger: true}, antgo.Text("Primary")),
		button.New(button.Props{Danger: true}, antgo.Text("Default")),
		button.New(button.Props{Type: button.Dashed, Danger: true}, antgo.Text("Dashed")),
		button.New(button.Props{Type: button.Text, Danger: true}, antgo.Text("Text")),
		button.New(button.Props{Type: button.Link, Danger: true}, antgo.Text("Link")),
	)
}
