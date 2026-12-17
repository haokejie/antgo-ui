package carouseldemo

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/carousel"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"
	"slices"
	"strconv"
	"strings"
)

func slides(p carousel.Props) templ.Component {
	for i := 1; i <= 4; i++ {
		heading := element.New(
			"h3",
			element.Props{Style: semantic.Style{
				"margin":      "0",
				"height":      "160px",
				"color":       "#fff",
				"line-height": "160px",
				"text-align":  "center",
				"background":  "#364d79",
			}},
			antgo.Text(strconv.Itoa(i)),
		)
		p.Slides = append(p.Slides, carousel.Slide{Key: key.String(strconv.Itoa(i)), Content: heading})
	}
	return carousel.New(p)
}

// Demo: basic
func Basic() templ.Component {
	return slides(carousel.Props{})
}

// Demo: placement
func Placement(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return selectPreview(
		mux,
		app,
		"carousel-position",
		[]string{"Top", "Bottom", "Start", "End"},
		func(label string) templ.Component {
			return slides(carousel.Props{DotPlacement: carousel.DotPlacement(strings.ToLower(label))})
		},
	)
}

// Demo: autoplay
func Autoplay() templ.Component {
	return slides(carousel.Props{Autoplay: true})
}

// Demo: fade
func Fade() templ.Component {
	return slides(carousel.Props{Effect: carousel.Fade})
}

// Demo: arrows
func Arrows() templ.Component {
	return stack(
		slides(carousel.Props{Arrows: true, Infinite: option.Some(false)}),
		slides(carousel.Props{Arrows: true, DotPlacement: carousel.Start, Infinite: option.Some(false)}),
	)
}

// Demo: dot-duration
func DotDuration() templ.Component {
	return slides(carousel.Props{Autoplay: carousel.AutoplayOptions{DotDuration: true}, AutoplaySpeed: option.Some(5000.0)})
}

func selectPreview(mux *http.ServeMux, app *antgo.App, id string, labels []string, render func(string) templ.Component) (templ.Component, error) {
	var options []radio.GroupOption[string]
	for _, label := range labels {
		options = append(options, radio.GroupOption[string]{Value: label, Label: antgo.Text(label)})
	}
	change, err := event.NewEndpoint[radio.GroupChange[string]](
		"/actions/showcase/"+id,
		func(_ context.Context, e radio.GroupChange[string]) (event.Result, error) {
			if e.Value == nil || !slices.Contains(labels, *e.Value) {
				return event.Result{}, errors.New("invalid option")
			}
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(*e.Value))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return stack(
		radio.Group(radio.GroupProps[string]{
			OptionType:   radio.ButtonOption,
			DefaultValue: option.Some(&labels[0]),
			Options:      options,
			OnChange:     change.Binding(),
		}),
		antgo.Region(id, render(labels[0])),
	), nil
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 16}, items...)
}
