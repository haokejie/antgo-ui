package buttondemo

import (
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/button"
)

// Demo: icon-placement
func IconPlacement() templ.Component {
	return preview("placement", "end", []string{"start", "end"},
		func(value string) templ.Component {
			return icon(button.IconPlacement(value))
		})
}
