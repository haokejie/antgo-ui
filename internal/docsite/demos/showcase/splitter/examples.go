package splitterdemo

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/segmented"
	"github.com/haokejie/antgo-ui/components/splitter"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/components/typography"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"net/http"
	"slices"
	"strconv"
)

func panel(text string) content.Node {
	return content.View(flex.New(
		flex.Props{Align: "center", Justify: "center", Style: semantic.Style{"height": "100%"}},
		typography.Title(
			typography.TitleProps{Level: option.Some(5.0), BlockProps: typography.BlockProps{Type: "secondary"}},
			antgo.Text(text),
		),
	))
}

func split(p splitter.Props) templ.Component {
	height := "200px"
	if p.Orientation == "vertical" {
		height = "300px"
	}
	p.Style = semantic.Style{"height": height, "box-shadow": "0 0 10px rgba(0,0,0,.1)"}
	return splitter.New(p)
}

// Demo: size
func Size() templ.Component {
	return split(splitter.Props{Items: []splitter.PanelProps{{Content: panel("First"), DefaultSize: "40%", Min: "20%", Max: "70%"}, {Content: panel("Second")}}})
}

// Demo: vertical
func Vertical() templ.Component {
	return split(splitter.Props{
		Orientation: "vertical",
		Items:       []splitter.PanelProps{{Content: panel("First")}, {Content: panel("Second")}},
	})
}

// Demo: multiple
func Multiple() templ.Component {
	return split(splitter.Props{Items: []splitter.PanelProps{
		{Content: panel("Panel 1"), Collapsible: true},
		{Content: panel("Panel 2"), Collapsible: splitter.PanelCollapse{Start: option.Some(true)}},
		{Content: panel("Panel 3")},
	}})
}

// Demo: group
func Group() templ.Component {
	nested := splitter.New(splitter.Props{
		Orientation: "vertical",
		Items:       []splitter.PanelProps{{Content: panel("Top")}, {Content: panel("Bottom")}},
	})
	return splitter.New(splitter.Props{
		Style: semantic.Style{"height": "300px", "box-shadow": "0 0 10px rgba(0,0,0,.1)"},
		Items: []splitter.PanelProps{{Content: panel("Left"), Collapsible: true}, {Content: content.View(nested)}},
	})
}

// Demo: lazy
func Lazy() templ.Component {
	example := func(orientation splitter.Orientation, min string) templ.Component {
		return split(splitter.Props{
			Lazy:        true,
			Orientation: orientation,
			Items:       []splitter.PanelProps{{DefaultSize: "40%", Min: min, Max: "70%", Content: panel("First")}, {Content: panel("Second")}},
		})
	}
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		example("horizontal", "20%"),
		example("vertical", "30%"),
	)
}

// Demo: customize
func Customize() templ.Component {
	return config.Provider(
		config.Props{Theme: &theme.Config{Components: map[string]theme.Component{"Splitter": {Token: theme.Token{"splitBarSize": 1, "splitTriggerSize": 16}}}}},
		split(splitter.Props{
			DraggerIcon: content.Text("↔"),
			Collapsible: &splitter.CollapseConfig{Icon: &splitter.CollapseIcons{Start: content.Text("◂"), End: content.Text("▸")}},
			Items: []splitter.PanelProps{
				{Content: panel("Panel 1"), DefaultSize: "40%", Min: "20%", Max: "70%", Collapsible: true},
				{Content: panel("Panel 2"), Collapsible: true},
				{Content: panel("Panel 3"), Resizable: option.Some(false)},
			},
		}),
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	items := []splitter.PanelProps{{Content: panel("First")}, {Content: panel("Second")}}
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "large"},
		split(splitter.Props{
			Items: items,
			Styles: semantic.Styles{
				"root":            {"background-color": "#fffbe6"},
				"dragger.default": {"background-color": "rgba(194,223,252,.4)"},
			},
		}),
		split(splitter.Props{
			Items: items,
			ResolveSemantic: func(info semantic.Info) semantic.Slots {
				return semantic.Slots{Styles: semantic.Styles{"root": {"background-color": "#e6f4ff"}}}
			},
		}),
	)
}

// Demo: control
func Control(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "splitter-control"
	example := func(enabled bool) templ.Component {
		return split(splitter.Props{
			Key: key.String(strconv.FormatBool(enabled)),
			Items: []splitter.PanelProps{
				{DefaultSize: "50%", Resizable: option.Some(enabled), Content: panel("First")},
				{Content: panel("Second")},
			},
		})
	}
	toggle, err := update(mux, app, id+"-toggle", id, func(e switcher.Change) templ.Component { return example(e.Checked) })
	if err != nil {
		return nil, err
	}
	reset, err := update(mux, app, id+"-reset", id, func(button.Click) templ.Component { return example(true) })
	if err != nil {
		return nil, err
	}
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		antgo.Region(id, example(true)),
		flex.New(
			flex.Props{Justify: "space-between"},
			switcher.New(switcher.Props{
				DefaultChecked:    option.Some(true),
				OnChange:          toggle,
				CheckedChildren:   antgo.Text("Enabled"),
				UncheckedChildren: antgo.Text("Disabled"),
			}),
			button.New(button.Props{OnClick: reset}, antgo.Text("Reset")),
		),
	), nil
}

// Demo: reset
func Reset(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "splitter-reset"
	var reset event.Binding[int]
	show := func() templ.Component {
		return split(splitter.Props{
			OnDraggerDoubleClick: reset,
			Items: []splitter.PanelProps{
				{DefaultSize: "30%", Content: panel("Panel 1")},
				{DefaultSize: "40%", Content: panel("Panel 2")},
				{DefaultSize: "30%", Content: panel("Panel 3")},
			},
		})
	}
	var err error
	reset, err = update(mux, app, id, id, func(int) templ.Component { return show() })
	if err != nil {
		return nil, err
	}
	return antgo.Region(id, show()), nil
}

// Demo: collapsible
func Collapsible(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "splitter-motion"
	show := func(motion bool) templ.Component {
		p := splitter.Props{
			Collapsible: &splitter.CollapseConfig{Motion: motion},
			Items:       []splitter.PanelProps{{Content: panel("First"), Min: "20%", Collapsible: true}, {Content: panel("Second"), Collapsible: true}},
		}
		first := split(p)
		p.Orientation = "vertical"
		return flex.New(flex.Props{Gap: "middle", Orientation: flex.Vertical}, first, split(p))
	}
	toggle, err := update(mux, app, id, id, func(e switcher.Change) templ.Component { return show(e.Checked) })
	if err != nil {
		return nil, err
	}
	return antgo.Group(
		switcher.New(switcher.Props{
			DefaultChecked:    option.Some(true),
			CheckedChildren:   antgo.Text("motion"),
			UncheckedChildren: antgo.Text("motion"),
			OnChange:          toggle,
		}),
		antgo.Region(id, show(true)),
	), nil
}

// Demo: collapsibleIcon
func CollapsibleIcon(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return choose(
		mux,
		app,
		"splitter-icons",
		[]string{"true", "false", "auto"},
		func(value string) templ.Component {
			var mode any = value
			if value != "auto" {
				mode = value == "true"
			}
			collapse := splitter.PanelCollapse{Start: option.Some(true), End: option.Some(true), ShowCollapsibleIcon: mode}
			return split(splitter.Props{Items: []splitter.PanelProps{
				{Content: panel("First"), Min: "20%", Collapsible: collapse},
				{Content: panel("Second"), Collapsible: collapse},
				{Content: panel("Third"), Collapsible: collapse},
			}})
		},
	)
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
