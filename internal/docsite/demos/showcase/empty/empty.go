package emptydemo

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/cascader"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/empty"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/components/table"
	"github.com/haokejie/antgo-ui/components/transfer"
	"github.com/haokejie/antgo-ui/components/treeselect"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"
)

// Demo: basic
func Basic() templ.Component {
	return empty.New(empty.Props{})
}

// Demo: simple
func Simple() templ.Component {
	return empty.New(empty.Props{Image: empty.PresentedImageSimple()})
}

func create() templ.Component {
	return button.New(button.Props{Type: button.Primary}, antgo.Text("Create Now"))
}

// Demo: customize
func Customize() templ.Component {
	description := antgo.Group(
		antgo.Text("Customize "),
		element.New("a", element.Props{Attrs: templ.Attributes{"href": "#api"}}, antgo.Text("Description")),
	)
	return empty.New(
		empty.Props{
			Image:       content.Text("/static/empty-illustration.svg"),
			Styles:      semantic.Styles{"image": {"height": "60px"}},
			Description: content.View(description),
		},
		create(),
	)
}

// Demo: config-provider
func ConfigProvider(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type record struct {
		Name string `json:"name"`
		Age  int    `json:"age"`
	}
	const id = "empty-provider-preview"
	render := func(e switcher.Change) templ.Component {
		p := config.Props{}
		if e.Checked {
			p.RenderEmpty = map[string]content.Node{"*": content.Text("☺ Data Not Found")}
		}
		width := semantic.Style{"width": "200px", "max-width": "100%"}
		return config.Provider(
			p,
			stack(
				antgo.Text("Select"),
				selectbox.New(selectbox.Props[*string]{Style: width}),
				antgo.Text("TreeSelect"),
				treeselect.New(treeselect.Props[*string]{Style: width}),
				antgo.Text("Cascader"),
				cascader.New(cascader.Props[string]{Style: width, ShowSearch: true}),
				antgo.Text("Transfer"),
				transfer.New(transfer.Props[string]{}),
				antgo.Text("Table"),
				table.New(table.Props[record]{Columns: []table.Column[record]{{Title: content.Text("Name"), DataIndex: "name"}, {Title: content.Text("Age"), DataIndex: "age"}}}),
			),
		)
	}
	change, err := update(mux, app, id, render)
	if err != nil {
		return nil, err
	}
	return antgo.Group(
		switcher.New(switcher.Props{
			DefaultChecked:    option.Some(true),
			OnChange:          change,
			CheckedChildren:   antgo.Text("customize"),
			UncheckedChildren: antgo.Text("default"),
		}),
		divider.New(divider.Props{}),
		antgo.Region(id, render(switcher.Change{Checked: true})),
	), nil
}

// Demo: style-class
func StyleClass() templ.Component {
	p := empty.Props{
		Image:       empty.PresentedImageSimple(),
		Description: content.Text("Object styles"),
		Styles: semantic.Styles{
			"root":        {"border": "1px dashed #ccc", "padding": "16px", "background-color": "#f5f5f5", "border-radius": "8px"},
			"image":       {"filter": "grayscale(100%)"},
			"description": {"color": "#1890ff", "font-weight": "700"},
			"footer":      {"margin-top": "16px"},
		},
	}
	first := empty.New(p, create())
	p.Description = content.Text("Function styles")
	p.ResolveSemantic = func(info semantic.Info) semantic.Slots {
		if info.Props.(empty.Props).Description.Renderable() {
			return semantic.Slots{Styles: semantic.Styles{
				"root":  {"background-color": "#e6f7ff", "border": "1px solid #91d5ff"},
				"image": {"filter": "hue-rotate(180deg)"},
			}}
		}
		return semantic.Slots{}
	}
	return stack(first, empty.New(p, create()))
}

// Demo: description
func Description() templ.Component {
	return empty.New(empty.Props{Description: content.Bool(false)})
}

func update[T any](mux *http.ServeMux, app *antgo.App, id string, render func(T) templ.Component) (event.Binding[T], error) {
	change, err := event.NewEndpoint[T](
		"/actions/showcase/"+id,
		func(_ context.Context, e T) (event.Result, error) {
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(e))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return change.Binding(), nil
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 16}, items...)
}
