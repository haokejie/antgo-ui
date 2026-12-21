package buttondemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

// Demo: disabled
func Disabled() templ.Component {
	var rows []templ.Component
	for _, item := range []struct {
		name  string
		props button.Props
	}{
		{"Primary", button.Props{Type: button.Primary}},
		{"Default", button.Props{}},
		{"Dashed", button.Props{Type: button.Dashed}},
		{"Text", button.Props{Type: button.Text}},
		{"Link", button.Props{Type: button.Link}},
		{"Href Primary", button.Props{Type: button.Primary, Href: "https://ant.design/index-cn"}},
		{"Danger Default", button.Props{Danger: true}},
		{"Danger Text", button.Props{Type: button.Text, Danger: true}},
		{"Danger Link", button.Props{Type: button.Link, Danger: true}},
		{"Ghost", button.Props{Ghost: true}},
	} {
		p := item.props
		normal := button.New(p, antgo.Text(item.name))
		p.Disabled = option.Some(true)
		row := flex.Props{Gap: "small", Wrap: true}
		if p.Ghost {
			row.Style = semantic.Style{"padding": "16px", "background": "rgb(190, 200, 200)"}
		}
		rows = append(rows, flex.New(row, normal, button.New(p, antgo.Text(item.name+"(disabled)"))))
	}
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "small", Align: "flex-start"}, rows...)
}
