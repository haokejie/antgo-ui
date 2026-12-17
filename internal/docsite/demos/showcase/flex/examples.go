package flexdemo

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/image"
	"github.com/haokejie/antgo-ui/components/segmented"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/components/typography"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"
	"slices"
)

// Demo: basic
func Basic(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return choose(
		mux,
		app,
		"flex-basic",
		[]string{"horizontal", "vertical"},
		func(value string) templ.Component {
			var blocks []templ.Component
			for i := range 4 {
				color := []string{"#1677ffbf", "#1677ff"}[i%2]
				blocks = append(
					blocks,
					element.New("div", element.Props{Style: semantic.Style{"width": "25%", "height": "54px", "background-color": color}}),
				)
			}
			return flex.New(flex.Props{Orientation: flex.Orientation(value)}, blocks...)
		},
	)
}

// Demo: align
func Align(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type options struct {
		Justify string `json:"justify"`
		Align   string `json:"align"`
	}
	const id = "flex-align"
	initial := options{Justify: "flex-start", Align: "flex-start"}
	preview := func(v options) templ.Component {
		var buttons []templ.Component
		for range 4 {
			buttons = append(buttons, button.New(button.Props{Type: button.Primary}, antgo.Text("Primary")))
		}
		return flex.New(flex.Props{
			Justify: v.Justify,
			Align:   v.Align,
			Style: semantic.Style{
				"width":         "100%",
				"height":        "120px",
				"border-radius": "6px",
				"border":        "1px solid #40a9ff",
				"overflow-x":    "auto",
			},
		}, buttons...)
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
			form.Item(
				form.ItemProps{Name: form.Path("justify"), Label: "Select justify"},
				segmented.New(segmented.Props[string]{
					Style: semantic.Style{"max-width": "100%", "overflow-x": "auto"},
					Options: []segmented.Option[string]{
						{Value: "flex-start", Label: content.Text("flex-start")},
						{Value: "center", Label: content.Text("center")},
						{Value: "flex-end", Label: content.Text("flex-end")},
						{Value: "space-between", Label: content.Text("space-between")},
						{Value: "space-around", Label: content.Text("space-around")},
						{Value: "space-evenly", Label: content.Text("space-evenly")},
					},
				}),
			),
			form.Item(
				form.ItemProps{Name: form.Path("align"), Label: "Select align"},
				segmented.New(segmented.Props[string]{
					Style: semantic.Style{"max-width": "100%", "overflow-x": "auto"},
					Options: []segmented.Option[string]{
						{Value: "flex-start", Label: content.Text("flex-start")},
						{Value: "center", Label: content.Text("center")},
						{Value: "flex-end", Label: content.Text("flex-end")},
					},
				}),
			),
		),
		antgo.Region(id, preview(initial)),
	), nil
}

// Demo: gap
func Gap(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type options struct {
		Size string  `json:"size"`
		Gap  float64 `json:"gap"`
	}
	const id = "flex-gap"
	initial := options{Size: "small", Gap: 0}
	preview := func(v options) templ.Component {
		var gap any = v.Size
		if v.Size == "customize" {
			gap = v.Gap
		}
		return flex.New(
			flex.Props{Gap: gap, Wrap: true},
			button.New(button.Props{Type: button.Primary}, antgo.Text("Primary")),
			button.New(button.Props{}, antgo.Text("Default")),
			button.New(button.Props{Type: button.Dashed}, antgo.Text("Dashed")),
			button.New(button.Props{Type: button.Link}, antgo.Text("Link")),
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
			form.Item(
				form.ItemProps{Name: form.Path("size"), Label: ""},
				segmented.New(segmented.Props[string]{
					Style: semantic.Style{"max-width": "100%", "overflow-x": "auto"},
					Options: []segmented.Option[string]{
						{Value: "small", Label: content.Text("small")},
						{Value: "medium", Label: content.Text("medium")},
						{Value: "large", Label: content.Text("large")},
						{Value: "customize", Label: content.Text("customize")},
					},
				}),
			),
			form.Item(form.ItemProps{Name: form.Path("gap"), Label: "customize"}, slider.New(slider.Props[float64]{})),
		),
		antgo.Region(id, preview(initial)),
	), nil
}

func choose(mux *http.ServeMux, app *antgo.App, id string, choices []string, render func(string) templ.Component) (templ.Component, error) {
	var options []segmented.Option[string]
	for _, label := range choices {
		options = append(options, segmented.Option[string]{Label: content.Text(label), Value: label})
	}
	change, err := event.NewEndpoint[string](
		"/actions/showcase/"+id,
		func(_ context.Context, value string) (event.Result, error) {
			if !slices.Contains(choices, value) {
				return event.Result{}, errors.New("unknown option")
			}
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(value))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		segmented.New(segmented.Props[string]{
			Options:  options,
			OnChange: change.Binding(),
			Style:    semantic.Style{"max-width": "100%", "overflow-x": "auto"},
		}),
		antgo.Region(id, render(choices[0])),
	), nil
}

// Demo: wrap
func Wrap() templ.Component {
	var items []templ.Component
	for range 24 {
		items = append(items, button.New(button.Props{Type: button.Primary}, antgo.Text("Button")))
	}
	return flex.New(flex.Props{Wrap: true, Gap: "small"}, items...)
}

// Demo: combination
func Combination() templ.Component {
	return card.New(
		card.Props{
			Hoverable: true,
			Style:     semantic.Style{"width": "620px", "max-width": "100%"},
			Styles:    semantic.Styles{"body": {"padding": "0", "overflow": "hidden"}},
		},
		flex.New(
			flex.Props{Justify: "space-between", Wrap: true},
			image.New(image.Props{
				Src:       "/static/home/mark.webp",
				Alt:       option.Some("avatar"),
				Width:     273,
				Draggable: option.Some(false),
				Preview:   false,
			}),
			flex.New(
				flex.Props{
					Orientation: flex.Vertical,
					Align:       "flex-end",
					Justify:     "space-between",
					Style:       semantic.Style{"padding": "32px", "flex": "1 1 240px"},
				},
				typography.Title(
					typography.TitleProps{Level: option.Some(3.0)},
					antgo.Text("“antd is an enterprise-class UI design language and React UI library.”"),
				),
				button.New(button.Props{Type: button.Primary, Href: "https://ant.design", Target: "_blank"}, antgo.Text("Get Started")),
			),
		),
	)
}
