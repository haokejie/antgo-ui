package buttondemo

import (
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/button"
)

func IconPlacement(search templ.Component) templ.Component {
	return preview("placement", "end", []string{"start", "end"},
		func(value string) templ.Component {
			return Icon(search, button.IconPlacement(value))
		})
}
