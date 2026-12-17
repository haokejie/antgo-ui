package buttondemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"net/http"
)

func IconPlacement(mux *http.ServeMux, app *antgo.App, search templ.Component) (templ.Component, error) {
	return preview(mux, app, "placement", "end", []string{"start", "end"},
		func(value string) templ.Component {
			return Icon(search, button.IconPlacement(value))
		})
}
