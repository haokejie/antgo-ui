package backtopdemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/backtop"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

// Demo: basic
func Basic() templ.Component {
	const id = "back-top-scroll"
	return element.New(
		"div",
		element.Props{Style: semantic.Style{"position": "relative"}},
		element.New(
			"div",
			element.Props{ID: id, Style: semantic.Style{"height": "280px", "overflow": "auto"}},
			element.New(
				"div",
				element.Props{Style: semantic.Style{"height": "900px", "padding": "16px", "background": "linear-gradient(transparent, #1677ff30)"}},
				antgo.Text("Scroll down to see the bottom-right."),
			),
		),
		backtop.New(backtop.Props{
			Target:           container.Element(id),
			VisibilityHeight: option.Some(0.0),
			Style:            semantic.Style{"position": "absolute", "inset": "auto 24px 24px auto"},
		}),
	)
}
