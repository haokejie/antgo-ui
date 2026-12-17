package skeletondemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/segmented"
	"github.com/haokejie/antgo-ui/components/skeleton"
	"github.com/haokejie/antgo-ui/components/statistic"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"
	"time"
)

// Demo: basic
func Basic() templ.Component {
	return skeleton.New(skeleton.Props{})
}

// Demo: complex
func Complex() templ.Component {
	return skeleton.New(skeleton.Props{Avatar: true, Paragraph: skeleton.ParagraphConfig{Rows: option.Some(4)}})
}

// Demo: active
func Active() templ.Component {
	return skeleton.New(skeleton.Props{Active: true})
}

// Demo: element
func Element(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type options struct {
		Active bool   `json:"active"`
		Block  bool   `json:"block"`
		Size   string `json:"size"`
		Shape  string `json:"shape"`
		Avatar string `json:"avatar"`
	}
	const id = "skeleton-element"
	initial := options{Active: false, Block: false, Size: "medium", Shape: "default", Avatar: "circle"}
	preview := func(v options) templ.Component {
		p := skeleton.ElementProps{Active: v.Active, Block: v.Block, Size: v.Size}
		return flex.New(
			flex.Props{Wrap: true, Gap: "medium", Align: "center"},
			skeleton.Button(skeleton.ElementProps{Active: v.Active, Block: v.Block, Size: v.Size, Shape: v.Shape}),
			skeleton.Avatar(skeleton.ElementProps{Active: v.Active, Size: v.Size, Shape: v.Avatar}),
			skeleton.Input(p),
			skeleton.Image(skeleton.ElementProps{Active: v.Active}),
			skeleton.Node(skeleton.ElementProps{Active: v.Active}, antgo.Text("▥")),
		)
	}
	change, err := event.NewEndpoint[form.ValuesChange](
		"/actions/showcase/"+id,
		func(_ context.Context, e form.ValuesChange) (event.Result, error) {
			var values options
			if err := e.AllValues.Decode(&values); err != nil {
				return event.Result{}, err
			}
			return event.Result{Fragments: []event.Fragment{event.Replace(id, preview(values))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return antgo.Group(
		form.New(
			form.Props[options]{
				Layout:         "vertical",
				Ref:            form.NewRef(id+"-controls", option.Some(initial)),
				OnValuesChange: change.Binding(),
			},
			form.Item(form.ItemProps{Name: form.Path("active"), Label: "Active"}, switcher.New(switcher.Props{})),
			form.Item(form.ItemProps{Name: form.Path("block"), Label: "Block"}, switcher.New(switcher.Props{})),
			form.Item(
				form.ItemProps{Name: form.Path("size"), Label: "Size"},
				segmented.New(segmented.Props[string]{
					Style: semantic.Style{"max-width": "100%", "overflow-x": "auto"},
					Options: []segmented.Option[string]{
						{Value: "large", Label: content.Text("large")},
						{Value: "medium", Label: content.Text("medium")},
						{Value: "small", Label: content.Text("small")},
					},
				}),
			),
			form.Item(
				form.ItemProps{Name: form.Path("shape"), Label: "Button Shape"},
				segmented.New(segmented.Props[string]{
					Style: semantic.Style{"max-width": "100%", "overflow-x": "auto"},
					Options: []segmented.Option[string]{
						{Value: "circle", Label: content.Text("circle")},
						{Value: "square", Label: content.Text("square")},
						{Value: "round", Label: content.Text("round")},
						{Value: "default", Label: content.Text("default")},
					},
				}),
			),
			form.Item(
				form.ItemProps{Name: form.Path("avatar"), Label: "Avatar Shape"},
				segmented.New(segmented.Props[string]{
					Style:   semantic.Style{"max-width": "100%", "overflow-x": "auto"},
					Options: []segmented.Option[string]{{Value: "circle", Label: content.Text("circle")}, {Value: "square", Label: content.Text("square")}},
				}),
			),
		),
		antgo.Region(id, preview(initial)),
	), nil
}

// Demo: children
func Children(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return timed(
		mux,
		app,
		"skeleton-load",
		3*time.Second,
		func(loading bool, click event.Binding[button.Click]) templ.Component {
			return flex.New(
				flex.Props{Orientation: flex.Vertical, Gap: 16, Align: "start"},
				skeleton.New(
					skeleton.Props{Loading: option.Some(loading)},
					element.New("h4", element.Props{}, antgo.Text("Ant Design, a design language")),
					element.New(
						"p",
						element.Props{},
						antgo.Text("We supply a series of design principles, practical patterns and high quality design resources (Sketch and Axure), to help people create their product prototypes beautifully and efficiently."),
					),
				),
				button.New(button.Props{OnClick: click, Disabled: option.Some(loading)}, antgo.Text("Show Skeleton")),
			)
		},
	)
}

// Demo: list
func List(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "skeleton-list"
	show := func(loading bool) templ.Component {
		var rows []templ.Component
		for i := range 3 {
			rows = append(
				rows,
				skeleton.New(
					skeleton.Props{Avatar: true, Active: true, Loading: option.Some(loading)},
					card.New(
						card.Props{
							Title: content.Text(fmt.Sprintf("ant design part %d", i+1)),
							Extra: content.Text("☆ 156   ♡ 156   ✉ 2"),
						},
						antgo.Text("Ant Design, a design language for background applications, is refined by Ant UED Team."),
						element.New(
							"p",
							element.Props{},
							antgo.Text("We supply a series of design principles, practical patterns and high quality design resources to help people create their product prototypes beautifully and efficiently."),
						),
					),
				),
			)
		}
		return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium"}, rows...)
	}
	toggle, err := update(mux, app, id, id, func(e switcher.Change) templ.Component { return show(e.Checked) })
	if err != nil {
		return nil, err
	}
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		flex.New(
			flex.Props{Gap: "small"},
			antgo.Text("Loading"),
			switcher.New(switcher.Props{DefaultChecked: option.Some(true), OnChange: toggle}),
		),
		antgo.Region(id, show(true)),
	), nil
}

// Demo: style-class
func StyleClass() templ.Component {
	return flex.New(
		flex.Props{Gap: "medium"},
		skeleton.New(skeleton.Props{
			Avatar:    true,
			Paragraph: false,
			Styles:    semantic.Styles{"avatar": {"border": "1px solid #aaa"}, "title": {"border": "1px solid #aaa"}},
		}),
		skeleton.New(skeleton.Props{
			Active: true,
			ResolveSemantic: func(info semantic.Info) semantic.Slots {
				if info.Props.(skeleton.Props).Active {
					return semantic.Slots{Styles: semantic.Styles{
						"root":  {"border": "1px solid rgba(229,243,254,.3)"},
						"title": {"background-color": "rgba(229,243,254,.5)", "height": "20px", "border-radius": "20px"},
					}}
				}
				return semantic.Slots{}
			},
		}),
	)
}

func timed(mux *http.ServeMux, app *antgo.App, id string, duration time.Duration, render func(bool, event.Binding[button.Click]) templ.Component) (templ.Component, error) {
	var start event.Binding[button.Click]
	done, err := update(mux, app, id+"-done", id, func(struct{}) templ.Component { return render(false, start) })
	if err != nil {
		return nil, err
	}
	start, err = update(
		mux,
		app,
		id,
		id,
		func(button.Click) templ.Component {
			timer := statistic.Timer(statistic.TimerProps{
				Props:    statistic.Props{Value: time.Now().Add(duration).UnixMilli(), Style: semantic.Style{"display": "none"}},
				Type:     statistic.CountDown,
				OnFinish: done,
			})
			return antgo.Group(render(true, start), timer)
		},
	)
	if err != nil {
		return nil, err
	}
	return antgo.Region(id, render(false, start)), nil
}

func update[E any](mux *http.ServeMux, app *antgo.App, path, id string, render func(E) templ.Component) (event.Binding[E], error) {
	endpoint, err := event.NewEndpoint[E](
		"/actions/showcase/"+path,
		func(_ context.Context, e E) (event.Result, error) {
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(e))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return event.Binding[E]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}
