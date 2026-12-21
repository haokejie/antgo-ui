package buttondemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/semantic"
)

// Demo: style-class
func StyleClass() templ.Component {
	classes := button.Semantic{Root: "demo-button-semantic-root", Content: "demo-button-semantic-label"}
	styles := semantic.Styles{"root": {"box-shadow": "0 1px 2px 0 rgba(0,0,0,0.05)"}}
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(button.Props).Type != button.Primary {
			return semantic.Slots{}
		}
		return semantic.Slots{Styles: semantic.Styles{
			"root": {"background-color": "#171717"}, "content": {"color": "#fff"},
		}}
	}
	return flex.New(flex.Props{Gap: "small", Wrap: true},
		button.New(button.Props{Type: button.Default, ClassNames: classes, Styles: styles}, antgo.Text("Object")),
		button.New(button.Props{Type: button.Primary, ClassNames: classes, ResolveSemantic: resolve}, antgo.Text("Function")),
	)
}
