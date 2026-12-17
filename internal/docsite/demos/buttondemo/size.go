package buttondemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"net/http"
	"strings"
)

func Size(mux *http.ServeMux, app *antgo.App, icon templ.Component) (templ.Component, error) {
	return preview(mux, app, "size", "Large", []string{"Large", "Medium", "Small"},
		func(label string) templ.Component {
			size := button.Size(strings.ToLower(label))
			item := func(kind button.Type, text string) templ.Component {
				return button.New(button.Props{Type: kind, Size: size}, antgo.Text(text))
			}
			download := func(shape button.Shape, showLabel bool) templ.Component {
				p := button.Props{Type: button.Primary, Size: size, Shape: shape, Icon: icon,
					Attrs: templ.Attributes{"aria-label": "Download"}}
				if showLabel {
					return button.New(p, antgo.Text("Download"))
				}
				return button.New(p)
			}
			row := flex.Props{Gap: "small", Wrap: true}
			return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "small", Align: "flex-start"},
				flex.New(row, item(button.Primary, "Primary"), item(button.Default, "Default"), item(button.Dashed, "Dashed")),
				item(button.Link, "Link"),
				flex.New(row, download(button.DefaultShape, false), download(button.Circle, false),
					download(button.Round, false), download(button.Round, true), download(button.DefaultShape, true)),
			)
		})
}
