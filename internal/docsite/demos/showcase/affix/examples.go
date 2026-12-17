package affixdemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/affix"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"
	"strconv"
)

// Demo: basic
func Basic(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	var examples []templ.Component
	for _, edge := range []string{"top", "bottom"} {
		id := "affix-" + edge
		clicks := map[int]event.Binding[button.Click]{}
		show := func(offset int) templ.Component {
			p := affix.Props{ID: id + "-pin"}
			if edge == "top" {
				p.OffsetTop = option.Some(float64(offset))
			} else {
				p.OffsetBottom = option.Some(float64(offset))
			}
			return affix.New(p, button.New(button.Props{ID: id + "-button", Type: button.Primary, OnClick: clicks[offset]}, antgo.Text("Affix "+edge)))
		}
		for offset := 100; offset <= 200; offset += 10 {
			click, err := update(
				mux,
				app,
				id+"-"+strconv.Itoa(offset),
				id,
				func(button.Click) templ.Component {
					next := offset + 10
					if next > 200 {
						next = 100
					}
					return show(next)
				},
			)
			if err != nil {
				return nil, err
			}
			clicks[offset] = click
		}
		examples = append(examples, antgo.Region(id, show(100)))
	}
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "large", Align: "start"}, examples...), nil
}

// Demo: on-change
func OnChange(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	change, err := update(
		mux,
		app,
		"affix-change",
		"affix-status",
		func(e affix.Change) templ.Component { return antgo.Text(fmt.Sprintf("affixed = %t", e.Affixed)) },
	)
	if err != nil {
		return nil, err
	}
	return antgo.Group(
		affix.New(
			affix.Props{OffsetTop: option.Some(120.0), OnChange: change},
			button.New(button.Props{}, antgo.Text("120px to affix top")),
		),
		antgo.Region("affix-status", antgo.Text("affixed = false")),
	), nil
}

// Demo: target
func Target() templ.Component {
	const id = "affix-container"
	return element.New(
		"div",
		element.Props{
			ID: id,
			Style: semantic.Style{
				"width":            "100%",
				"height":           "100px",
				"overflow":         "auto",
				"box-shadow":       "0 0 0 1px #1677ff",
				"scrollbar-width":  "thin",
				"scrollbar-gutter": "stable",
			},
		},
		element.New(
			"div",
			element.Props{Style: semantic.Style{"height": "1000px"}},
			affix.New(
				affix.Props{Target: container.Element(id)},
				button.New(button.Props{Type: button.Primary}, antgo.Text("Fixed at the top of container")),
			),
		),
	)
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
