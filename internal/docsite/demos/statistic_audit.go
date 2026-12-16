package demos

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/statistic"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/value"
	"net/http"
	"time"
)

func statisticAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, path string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T](path, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func StatisticAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	provider := config.Props{ID: "statistic-audit-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "statistic-audit"}}, Statistic: &semantic.Config{ClassNames: semantic.ClassNames{"value": "provider-value"}, Styles: semantic.Styles{"title": {"color": "rgb(13, 92, 62)"}}}}
	values := element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-direction": "column", "gap": "24px", "width": "720px", "max-width": "100%"}}, antgo.Group(
		statistic.New(statistic.Props{ID: "statistic-values-number", Attrs: templ.Attributes{"data-testid": "statistic-values-number"}, Value: -112893.12345, Precision: option.Some(2.0), Title: content.Number(0), Prefix: content.Number(0), Suffix: content.Number(0), ValueStyle: semantic.Style{"color": "red"}, Styles: semantic.Styles{"content": {"color": "rgb(114, 46, 209)"}}}),
		statistic.New(statistic.Props{ID: "statistic-values-group", Attrs: templ.Attributes{"data-testid": "statistic-values-group"}, Value: "0001234.500", Title: content.Text("Grouped"), GroupSeparator: option.Some("__"), DecimalSeparator: option.Some(":"), Prefix: content.Text("¥"), Suffix: content.Text(" items")}),
		statistic.New(statistic.Props{ID: "statistic-values-loading", Attrs: templ.Attributes{"data-testid": "statistic-values-loading"}, Value: 128, Title: content.Text("Loading"), Loading: true}),
		statistic.New(statistic.Props{ID: "statistic-values-custom", Attrs: templ.Attributes{"data-testid": "statistic-values-custom"}, Value: 42, Title: content.Text("Custom"), Formatter: statistic.Formatter(func(v any) content.Node { return content.Text(fmt.Sprintf("formatted %v", v)) }), ValueRender: func(origin content.Node) content.Node {
			return content.View(element.HTML("b")(templ.Attributes{"class": "custom-value"}, contents.Render(origin, nil)))
		}}),
	))
	timers := []templ.Component{}
	base := time.Date(2026, time.November, 6, 8, 40, 0, 0, time.UTC)
	for _, kind := range []string{"down", "up", "undefined", "invalid"} {
		p := statistic.TimerProps{Props: statistic.Props{ID: "statistic-timers-" + kind}, Type: statistic.CountDown, Format: option.Some("HH:mm:ss:SSS")}
		p.Attrs = templ.Attributes{"data-testid": "statistic-timers-" + kind}
		switch kind {
		case "down":
			p.Value = base.Add(64 * time.Millisecond)
		case "up":
			p.Type = statistic.CountUp
			p.Value = base.Add(-90061 * time.Millisecond)
		case "invalid":
			p.Value = "invalid"
		}
		if kind == "undefined" || kind == "invalid" {
			binding, err := statisticAuditEndpoint[value.Value](mux, app, "/events/statistic/timers/"+kind+"/change")
			if err != nil {
				return nil, err
			}
			p.OnChangeValue = binding
		} else {
			binding, err := statisticAuditEndpoint[float64](mux, app, "/events/statistic/timers/"+kind+"/change")
			if err != nil {
				return nil, err
			}
			p.OnChange = binding
		}
		finish, err := statisticAuditEndpoint[struct{}](mux, app, "/events/statistic/timers/"+kind+"/finish")
		if err != nil {
			return nil, err
		}
		p.OnFinish = finish
		timers = append(timers, statistic.Timer(p))
	}
	region := "statistic-timers-region"
	remove, err := event.NewEndpoint[button.Click]("/actions/statistic/timers/remove", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace(region, antgo.Text("Timers removed"))}}, nil
	}, event.WithRegions(region))
	if err != nil {
		return nil, err
	}
	mux.Handle(remove.Path(), app.EventHandler(remove))
	timerBody := antgo.Group(antgo.Region(region, timers...), button.New(button.Props{ID: "statistic-timers-remove", OnClick: remove.Binding()}, antgo.Text("Remove timers")))
	return []Scenario{
		{ID: "statistic-values-demo", Title: "Values", Description: "Number, slots, loading and semantics", Content: config.Provider(provider, values), Wide: true},
		{ID: "statistic-timers-demo", Title: "Timers", Description: "Clock, callbacks and cleanup", Content: config.Provider(provider, timerBody), Wide: true},
	}, nil
}
