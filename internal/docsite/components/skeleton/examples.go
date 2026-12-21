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
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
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
			skeleton.Node(skeleton.ElementProps{Active: v.Active}, icons.DotChartOutlined()),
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
func Children() templ.Component {
	const id = "skeleton-load"
	loading := state.New(id+"-busy", false)
	body := func() templ.Component {
		return antgo.Group(
			element.New("h4", element.Props{Style: semantic.Style{"margin-bottom": "16px"}}, antgo.Text("Ant Design, a design language")),
			element.New("p", element.Props{}, antgo.Text("We supply a series of design principles, practical patterns and high quality design resources (Sketch and Axure), to help people create their product prototypes beautifully and efficiently.")),
		)
	}
	start := event.Do[button.Click](state.Set(loading, true), event.After(3*time.Second, state.Set(loading, false)))
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 16},
		antgo.ShowWhen(state.Not(loading), body()),
		antgo.ShowWhen(state.Truth(loading), skeleton.New(skeleton.Props{})),
		button.New(button.Props{Style: semantic.Style{"align-self": "flex-start"}, OnClick: start, DisabledWhen: state.Truth(loading)}, antgo.Text("Show Skeleton")))
}

// Demo: list
func List() templ.Component {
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
							Extra: content.View(antgo.Group(icons.StarOutlined(), antgo.Text(" 156 "), icons.LikeOutlined(), antgo.Text(" 156 "), icons.MessageOutlined(), antgo.Text(" 2"))),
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
	loading := state.New(id, true)
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		flex.New(flex.Props{Gap: "small"}, antgo.Text("Loading"), switcher.New(switcher.Props{Bind: state.Bind(loading)})),
		antgo.ShowWhen(state.Truth(loading), show(true)), antgo.ShowWhen(state.Not(loading), show(false)))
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
