package buttondemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/icons"
)

// Demo: linear-gradient
func LinearGradient() templ.Component {
	logo := icons.AntDesignOutlined()
	return config.Provider(config.Props{Button: &config.ButtonConfig{Class: "demo-button-gradient"}},
		space.New(space.Props{Wrap: true},
			button.New(button.Props{Type: button.Primary, Class: "demo-button-gradient-primary", Size: button.Large, Icon: logo}, antgo.Text("Gradient Button")),
			button.New(button.Props{Size: button.Large}, antgo.Text("Button")),
		),
	)
}
