package buttondemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/option"
)

// Demo: block
func Block() templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "small"},
		button.New(button.Props{Type: button.Primary, Block: true}, antgo.Text("Primary")),
		button.New(button.Props{Block: true}, antgo.Text("Default")),
		button.New(button.Props{Type: button.Dashed, Block: true}, antgo.Text("Dashed")),
		button.New(button.Props{Block: true, Disabled: option.Some(true)}, antgo.Text("disabled")),
		button.New(button.Props{Type: button.Text, Block: true}, antgo.Text("text")),
		button.New(button.Props{Type: button.Link, Block: true}, antgo.Text("Link")),
	)
}
