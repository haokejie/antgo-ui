package borderbeamdemo

import (
	"context"
	"errors"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/borderbeam"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/segmented"
	"github.com/haokejie/antgo-ui/components/tag"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"
	"slices"
)

// Demo: basic
func Basic() templ.Component {
	return borderbeam.New(
		borderbeam.Props{},
		card.New(
			card.Props{Title: content.Text("Workspace overview"), Style: semantic.Style{"width": "360px", "max-width": "100%"}},
			antgo.Text("Review task status, deployment health, and recent automation activity in one panel."),
		),
	)
}

// Demo: hover
func Hover() templ.Component {
	return borderbeam.New(
		borderbeam.Props{},
		card.New(
			card.Props{
				Class: "showcase-beam-hover",
				Title: content.Text("Hover over the card"),
				Style: semantic.Style{"width": "360px", "max-width": "100%"},
			},
			antgo.Text("The border beam appears when the pointer moves over this card."),
		),
	)
}

// Demo: count
func Count() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		borderbeam.New(
			borderbeam.Props{Count: option.Some(3.0)},
			card.New(
				card.Props{Title: content.Text("Multiple beams")},
				antgo.Text("Set count to distribute multiple beams evenly around the container border."),
			),
		),
		borderbeam.New(
			borderbeam.Props{Items: []borderbeam.Item{{Color: "#1677ff", Size: 48}, {Color: "#52c41a", Size: 72}}},
			card.New(
				card.Props{Title: content.Text("Configured beams")},
				antgo.Text("Use items to customize the color and size of each beam."),
			),
		),
	)
}

// Demo: custom-container
func CustomContainer() templ.Component {
	return borderbeam.New(
		borderbeam.Props{},
		element.New(
			"div",
			element.Props{Style: semantic.Style{
				"position":      "relative",
				"width":         "420px",
				"max-width":     "100%",
				"border":        "1px solid #f0f0f0",
				"border-radius": "8px",
				"min-height":    "160px",
				"padding":       "24px",
			}},
			antgo.Text("Review task status, deployment health, and recent automation activity in one custom container."),
		),
	)
}

// Demo: line-width
func LineWidth() templ.Component {
	return borderbeam.New(
		borderbeam.Props{LineWidth: 2},
		card.New(
			card.Props{
				Title: content.Text("Custom line width"),
				Style: semantic.Style{"width": "360px", "max-width": "100%", "border-width": "2px"},
			},
			antgo.Text("Set lineWidth to match the border width of this container."),
		),
	)
}

// Demo: duration
func Duration() templ.Component {
	var cards []templ.Component
	for _, item := range []struct {
		name        string
		seconds     float64
		description string
	}{
		{"Fast", 3, "A quick loop for temporary highlights and active modules."},
		{"Default", 6, "The original pacing for most emphasized containers."},
		{"Slow", 12, "A calmer loop for persistent panels and ambient surfaces."},
	} {
		cards = append(
			cards,
			borderbeam.New(
				borderbeam.Props{Duration: option.Some(item.seconds)},
				card.New(
					card.Props{
						Title: content.Text(item.name),
						Extra: content.Text(fmt.Sprintf("%gs", item.seconds)),
						Style: semantic.Style{"width": "220px"},
					},
					antgo.Text(item.description),
				),
			),
		)
	}
	return flex.New(flex.Props{Wrap: true, Gap: 16}, cards...)
}

// Demo: size
func Size() templ.Component {
	var cards []templ.Component
	for _, item := range []struct {
		name        string
		size        int
		description string
	}{
		{"Default", 100, "Uses the default 100px visible beam segment."},
		{"Compact", 56, "Keeps the highlight shorter for dense card groups."},
		{"Extended", 160, "Creates a longer highlight for wider feature panels."},
	} {
		height, col := "112px", "auto"
		if item.size == 160 {
			height, col = "192px", "1 / -1"
		}
		cards = append(
			cards,
			borderbeam.New(
				borderbeam.Props{Size: item.size},
				card.New(
					card.Props{
						Title:  content.Text(item.name),
						Extra:  content.Text(fmt.Sprintf("%dpx", item.size)),
						Style:  semantic.Style{"grid-column": col},
						Styles: semantic.Styles{"body": {"min-height": height, "display": "flex", "align-items": "center"}},
					},
					antgo.Text(item.description),
				),
			),
		)
	}
	return element.New("div", element.Props{Style: semantic.Style{
		"display":               "grid",
		"grid-template-columns": "repeat(2, minmax(0, 1fr))",
		"gap":                   "32px",
		"max-width":             "960px",
	}}, cards...)
}

// Demo: customized-color
func CustomizedColor(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	presets := map[string]struct {
		usage, description string
		color              borderbeam.Gradient
	}{
		"Ocean": {
			"Dashboard",
			"A calm blue-green accent that works well for data views and cloud tooling.",
			borderbeam.Gradient{{Color: "#1677ff", Percent: 0}, {Color: "#36cfc9", Percent: 52}, {Color: "#95de64", Percent: 100}},
		},
		"Sunset": {
			"Upgrade",
			"A warm highlight for upgrade prompts, featured cards, and marketing blocks.",
			borderbeam.Gradient{{Color: "#ff7a45", Percent: 0}, {Color: "#ff4d4f", Percent: 49}, {Color: "#ff85c0", Percent: 100}},
		},
		"Aurora": {
			"AI",
			"A vivid cool-toned beam suited for AI assistants, copilots, and automation panels.",
			borderbeam.Gradient{{Color: "#7c3aed", Percent: 0}, {Color: "#06b6d4", Percent: 57}, {Color: "#67e8f9", Percent: 100}},
		},
		"Forest": {
			"Recommendation",
			"A bright natural palette that feels good on recommendation and growth-oriented cards.",
			borderbeam.Gradient{{Color: "#22c55e", Percent: 0}, {Color: "#a3e635", Percent: 54}, {Color: "#facc15", Percent: 100}},
		},
		"Ember": {
			"Alert",
			"A high-energy warm gradient for important alerts, launch cards, and hot paths.",
			borderbeam.Gradient{{Color: "#fa541c", Percent: 0}, {Color: "#ff7875", Percent: 46}, {Color: "#ffd666", Percent: 100}},
		},
		"Nebula": {
			"Labs",
			"A cool purple-pink mix that fits experimental modules and product lab surfaces.",
			borderbeam.Gradient{{Color: "#2f54eb", Percent: 0}, {Color: "#722ed1", Percent: 44}, {Color: "#ff85c0", Percent: 100}},
		},
	}
	return choose(
		mux,
		app,
		"border-beam-color",
		[]string{"Ocean", "Sunset", "Aurora", "Forest", "Ember", "Nebula"},
		func(value string) templ.Component {
			item := presets[value]
			var stops []templ.Component
			for _, stop := range item.color {
				stops = append(
					stops,
					tag.New(tag.Props{Color: option.Some(stop.Color)}, antgo.Text(fmt.Sprintf("%s · %v%%", stop.Color, stop.Percent))),
				)
			}
			return borderbeam.New(
				borderbeam.Props{Color: item.color},
				card.New(
					card.Props{Title: content.Text(value), Extra: content.Text(item.usage)},
					flex.New(
						flex.Props{Orientation: flex.Vertical, Gap: 16},
						antgo.Text(item.description),
						flex.New(flex.Props{Wrap: true, Gap: 8}, stops...),
						antgo.Text("Stop positions use the public 0-100 input range."),
					),
				),
			)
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
