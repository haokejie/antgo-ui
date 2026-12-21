package buttondemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
)

// Demo: custom-disabled-bg
func CustomDisabledBG() templ.Component {
	colors := theme.Token{
		"defaultBgDisabled": "rgba(0,0,0,0.1)",
		"dashedBgDisabled":  "rgba(0,0,0,0.4)",
	}
	scope := theme.Config{Components: map[string]theme.Component{"Button": {Token: colors}}}
	disabled := option.Some(true)
	return config.Provider(config.Props{Theme: &scope},
		flex.New(flex.Props{Gap: "small", Wrap: true},
			button.New(button.Props{Type: button.Primary, Disabled: disabled}, antgo.Text("Primary Button")),
			button.New(button.Props{Disabled: disabled}, antgo.Text("Default Button")),
			button.New(button.Props{Type: button.Dashed, Disabled: disabled}, antgo.Text("Dashed Button")),
		),
	)
}
