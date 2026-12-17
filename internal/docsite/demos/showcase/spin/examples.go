package spindemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/alert"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/components/spin"
	"github.com/haokejie/antgo-ui/components/statistic"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"time"
)

// Demo: basic
func Basic() templ.Component {
	return spin.New(spin.Props{})
}

// Demo: size
func Size() templ.Component {
	return flex.New(
		flex.Props{Align: "center", Gap: "medium"},
		spin.New(spin.Props{Size: "small"}),
		spin.New(spin.Props{}),
		spin.New(spin.Props{Size: "large"}),
	)
}

func loading(id string, delay int) templ.Component {
	active := state.New(id, false)
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		spin.New(
			spin.Props{Delay: delay, Bind: state.Bind(active)},
			alert.New(alert.Props{
				Type:        "info",
				Title:       content.Text("Alert message title"),
				Description: content.Text("Further details about the context of this alert."),
			}),
		),
		flex.New(
			flex.Props{Align: "center", Gap: "small"},
			antgo.Text("Loading state"),
			switcher.New(switcher.Props{Bind: state.Bind(active)}),
		),
	)
}

// Demo: nested
func Nested() templ.Component {
	return loading("spin-loading", 0)
}

// Demo: delayAndDebounce
func DelayAndDebounce() templ.Component {
	return loading("spin-delayed", 500)
}

// Demo: tip
func Tip() templ.Component {
	var items []templ.Component
	for _, size := range []spin.Size{"small", "default", "large"} {
		items = append(
			items,
			spin.New(
				spin.Props{Description: content.Text("Loading"), Size: size},
				element.New(
					"div",
					element.Props{Style: semantic.Style{"padding": "50px", "background": "rgba(0,0,0,.05)", "border-radius": "4px"}},
				),
			),
		)
	}
	return flex.New(flex.Props{Wrap: true, Gap: "medium"}, items...)
}

// Demo: custom-indicator
func CustomIndicator() templ.Component {
	var items []templ.Component
	for _, size := range []int{14, 20, 32, 48} {
		items = append(
			items,
			spin.New(spin.Props{
				Indicator:      content.Text("◴"),
				IndicatorStyle: semantic.Style{"font-size": fmt.Sprintf("%dpx", size)},
				Class:          "showcase-spin-indicator",
			}),
		)
	}
	return flex.New(flex.Props{Align: "center", Gap: "medium"}, items...)
}

// Demo: percent
func Percent(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "spin-percent"
	render := func(auto bool) templ.Component {
		percent := state.New("spin-value", 45.0)
		var items []templ.Component
		for _, size := range []spin.Size{"small", "default", "large"} {
			p := spin.Props{Size: size, AutoPercent: auto}
			if !auto {
				p.BindPercent = state.Bind(percent)
			}
			items = append(items, spin.New(p))
		}
		if !auto {
			items = append(items, slider.New(slider.Props[float64]{Bind: state.Bind(percent), Style: semantic.Style{"width": "120px"}}))
		}
		return flex.New(flex.Props{Wrap: true, Align: "center", Gap: "medium"}, items...)
	}
	toggle, err := update(mux, app, id, id, func(e switcher.Change) templ.Component { return render(e.Checked) })
	if err != nil {
		return nil, err
	}
	return flex.New(
		flex.Props{Gap: "medium", Align: "center"},
		switcher.New(switcher.Props{CheckedChildren: antgo.Text("Auto"), UncheckedChildren: antgo.Text("Auto"), OnChange: toggle}),
		antgo.Region(id, render(false)),
	), nil
}

// Demo: style-class
func StyleClass() templ.Component {
	return flex.New(
		flex.Props{Gap: "medium", Align: "center"},
		spin.New(spin.Props{Styles: semantic.Styles{"root": {"padding": "8px"}, "indicator": {"color": "#00d4ff"}}}),
		spin.New(spin.Props{
			Size: "large",
			ResolveSemantic: func(info semantic.Info) semantic.Slots {
				return semantic.Slots{Styles: semantic.Styles{"indicator": {"color": "#722ed1"}}}
			},
		}),
	)
}

// Demo: fullscreen
func Fullscreen(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return timed(
		mux,
		app,
		"spin-fullscreen",
		2700*time.Millisecond,
		func(active bool, click event.Binding[button.Click]) templ.Component {
			return antgo.Group(
				button.New(button.Props{OnClick: click}, antgo.Text("Show fullscreen")),
				spin.New(spin.Props{Spinning: option.Some(active), AutoPercent: true, Fullscreen: true}),
			)
		},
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
