package demos

import (
	"context"
	"net/http"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/splitter"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

func splitterAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T]("/events/splitter/"+profile+"/"+name, func(context.Context, T) (event.Result, error) {
		return event.Result{}, nil
	})
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func splitterAuditInput(id, initial string) content.Node {
	return content.View(input.New(input.Props{ID: id, Key: key.String(id), DefaultValue: option.Some(initial), Style: semantic.Style{"width": "140px"}}))
}

func SplitterAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	result := []Scenario{}
	for _, profile := range []string{"basic", "lazy", "collapse", "model", "motion"} {
		start, err := splitterAuditEndpoint[[]float64](mux, app, profile, "start")
		if err != nil {
			return nil, err
		}
		resize, err := splitterAuditEndpoint[[]float64](mux, app, profile, "resize")
		if err != nil {
			return nil, err
		}
		end, err := splitterAuditEndpoint[[]float64](mux, app, profile, "end")
		if err != nil {
			return nil, err
		}
		collapse, err := splitterAuditEndpoint[splitter.Collapse](mux, app, profile, "collapse")
		if err != nil {
			return nil, err
		}
		double, err := splitterAuditEndpoint[int](mux, app, profile, "double")
		if err != nil {
			return nil, err
		}
		p := splitter.Props{ID: "splitter-audit", Key: key.String("splitter"), OnResizeStart: start, OnResize: resize, OnResizeEnd: end, OnCollapse: collapse, OnDraggerDoubleClick: double, Style: semantic.Style{"width": "640px", "height": "240px"}, ClassNames: semantic.ClassNames{"root": "splitter-local-root", "dragger.default": "splitter-local-dragger", "dragger.active": "splitter-local-active"}, Styles: semantic.Styles{"panel": {"padding": "12px"}, "dragger.default": {"background-color": "rgb(230, 232, 235)"}, "dragger.active": {"background-color": "rgb(120, 160, 220)"}}}
		provider := config.Props{ID: "splitter-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "splitter-audit"}}, Splitter: &semantic.Config{Class: "splitter-provider", Style: semantic.Style{"letter-spacing": "0.2px"}, ClassNames: semantic.ClassNames{"panel": "splitter-provider-panel"}, Styles: semantic.Styles{"panel": {"background-color": "rgb(248, 249, 250)"}}}}
		var body templ.Component
		switch profile {
		case "basic":
			provider.Direction = config.RTL
			p.Items = []splitter.PanelProps{{DefaultSize: "25%", Min: 80, Max: "50%", Content: content.Text("First")}, {DefaultSize: "50%", Min: 120, Max: "65%", Content: content.Text("Second")}, {Min: 64, Content: content.Text("Third")}}
			body = splitter.New(p)
		case "lazy":
			p.Orientation, p.Lazy = splitter.Vertical, true
			p.Style["height"] = "360px"
			p.DraggerIcon = content.View(element.New("span", element.Props{ID: "splitter-dragger-icon"}, antgo.Text("⋯")))
			p.Items = []splitter.PanelProps{{DefaultSize: 120, Min: 80, Max: 200, Content: content.Text("Top")}, {Min: 120, Content: content.Text("Bottom")}}
			body = splitter.New(p)
		case "collapse":
			p.Collapsible = &splitter.CollapseConfig{Motion: true}
			p.Items = []splitter.PanelProps{{DefaultSize: "40%", Collapsible: splitter.PanelCollapse{End: option.Some(true), ShowCollapsibleIcon: true}, Content: splitterAuditInput("splitter-kept", "kept")}, {Collapsible: splitter.PanelCollapse{Start: option.Some(true), ShowCollapsibleIcon: true}, DestroyOnHidden: option.Some(true), Content: splitterAuditInput("splitter-destroyed", "destroyed")}}
			body = splitter.New(p)
		case "model", "motion":
			path := "/actions/splitter/refresh"
			if profile == "motion" {
				path = "/actions/splitter/motion/refresh"
				p.Collapsible = &splitter.CollapseConfig{Motion: true}
			}
			model := state.New("splitter-sizes", []float64{200, 440})
			p.Bind = state.Bind(model)
			p.Items = []splitter.PanelProps{{Min: 80, Content: splitterAuditInput("splitter-draft", "draft")}, {Min: 120, Content: content.Text("Original")}}
			makeSplitter := func(updated bool) templ.Component {
				q := p
				q.Items = append([]splitter.PanelProps{}, p.Items...)
				if updated {
					q.Style = semantic.Style{"width": "640px", "height": "260px"}
					q.Items[1].Content = content.Text("Updated")
				}
				return splitter.New(q)
			}
			refresh, err := event.NewEndpoint[button.Click](path, func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("splitter-audit-region", makeSplitter(true))}}, nil
			}, event.WithRegions("splitter-audit-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			body = antgo.Group(antgo.Region("splitter-audit-region", makeSplitter(false)), button.New(button.Props{ID: "splitter-reset", OnClick: event.Do[button.Click](state.Set(model, []float64{180, 460}))}, antgo.Text("Set sizes")), button.New(button.Props{ID: "splitter-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh")))
		}
		host := element.New("div", element.Props{ID: "splitter-audit-host", Style: semantic.Style{"width": "640px"}}, body)
		result = append(result, Scenario{ID: "splitter-" + profile + "-demo", Title: profile, Description: "Native Splitter " + profile + " audit", Content: config.Provider(provider, host), Wide: true})
	}
	return result, nil
}
