package demos

import (
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/tour"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"net/http"

	"github.com/a-h/templ"
)

func tourAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T]("/events/tour/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func tourAuditStep(title, target string) tour.Step {
	return tour.Step{Target: tour.Target{ID: target}, Title: content.Text(title), Description: content.Text("Description " + title), Style: semantic.Style{"width": "320px", "max-width": "calc(100vw - 32px)"}}
}

func TourAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	var scenes []Scenario
	columnStyle := semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "16px", "width": "100%", "min-width": "0"}
	for _, profile := range []string{"basic", "geometry", "content", "region", "shared"} {
		id := "tr-" + profile
		opened := state.New(id+"-opened", false)
		p := tour.Props{ID: id, Key: key.String(id), Class: id + "-root", DefaultOpen: option.Some(false), BindOpen: state.Bind(opened)}
		var err error
		p.OnChange, err = tourAuditEndpoint[tour.Change](mux, app, profile, id+"/change")
		if err != nil {
			return nil, err
		}
		p.OnClose, err = tourAuditEndpoint[tour.Close](mux, app, profile, id+"/close")
		if err != nil {
			return nil, err
		}
		p.OnFinish, err = tourAuditEndpoint[tour.Finish](mux, app, profile, id+"/finish")
		if err != nil {
			return nil, err
		}
		provider := config.Props{ID: id + "-provider", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "tour-audit"}}}
		children := []templ.Component{button.New(button.Props{ID: id + "-open", OnClick: event.Do[button.Click](state.Set(opened, true))}, antgo.Text("Open"))}
		target := func(suffix, label string, clicked event.Binding[button.Click]) templ.Component {
			return button.New(button.Props{ID: id + "-" + suffix, OnClick: clicked}, antgo.Text(label))
		}
		switch profile {
		case "basic":
			children = append(children, target("first", "Target A", event.Binding[button.Click]{}), target("second", "Target B", event.Binding[button.Click]{}), input.New(input.Props{ID: "tr-basic-edit", DefaultValue: option.Some("Editable"), Attrs: templ.Attributes{"aria-label": "Editable control"}, Style: semantic.Style{"width": "180px"}}))
			p.Steps = []tour.Step{tourAuditStep("First", "tr-basic-first"), tourAuditStep("Second", "tr-basic-second"), tourAuditStep("Center", "")}
			children = append(children, tour.New(p))
		case "geometry":
			value := state.New("tr-geometry-value", "Not clicked")
			clicked := event.Do[button.Click](state.Set(value, "Clicked"))
			children = append(children, target("first", "Target A", clicked), element.New("div", element.Props{Style: semantic.Style{"height": "70px"}}, antgo.Text("Gap")), target("second", "Target B", clicked), input.New(input.Props{ID: "tr-geometry-value", Bind: state.Bind(value), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "Target activation"}, Style: semantic.Style{"width": "180px"}}))
			p.Gap, p.Mask, p.Arrow, p.Placement = tour.GapOptions{Offset: [2]float64{8, 4}, Radius: option.Some(0.0)}, tour.MaskOptions{Color: "rgba(20,30,40,0.45)"}, tour.ArrowOptions{PointAtCenter: true}, "bottomLeft"
			p.Steps = []tour.Step{tourAuditStep("First", "tr-geometry-first"), tourAuditStep("Second", "tr-geometry-second"), tourAuditStep("Center", "")}
			p.Steps[1].Placement = "rightTop"
			children = append(children, tour.New(p))
		case "content":
			changed, err := tourAuditEndpoint[input.Change](mux, app, profile, id+"/input")
			if err != nil {
				return nil, err
			}
			current := state.New("tr-content-current", 0)
			p.BindCurrent, p.Type, p.CloseIcon = state.Bind(current), tour.Primary, content.Text("Close")
			p.Mask = false
			p.Style = semantic.Style{"opacity": "0.8"}
			p.ClassNames = semantic.ClassNames{"root": "local-root", "title": "local-title", "description": "local-description"}
			p.Styles = semantic.Styles{"root": {"letter-spacing": "0.3px"}, "section": {"border": "2px solid rgb(60, 90, 120)"}, "title": {"color": "rgb(240, 245, 250)"}, "mask": {"opacity": "0.7"}}
			p.Steps = []tour.Step{tourAuditStep("Content title", "tr-content-first"), tourAuditStep("Second", "tr-content-first")}
			p.Steps[0].Title = content.View(element.New("strong", element.Props{}, antgo.Text("Content title")))
			p.Steps[0].Cover = content.View(element.New("div", element.Props{Attrs: templ.Attributes{"data-tour-cover": "true"}, Style: semantic.Style{"height": "56px", "background": "#e6f4ff", "display": "flex", "align-items": "center", "justify-content": "center"}}, antgo.Text("Go cover")))
			p.Steps[0].Description = content.View(input.New(input.Props{Key: key.String("tour-content-draft"), DefaultValue: option.Some("Draft seed"), Attrs: templ.Attributes{"data-tour-draft": "true", "aria-label": "Tour draft"}, Style: semantic.Style{"width": "180px"}, OnChange: changed}))
			p.Steps[1].Type, p.Steps[1].ClassNames, p.Steps[1].Styles = tour.Default, semantic.ClassNames{"title": "step-title"}, semantic.Styles{"description": {"letter-spacing": "0.4px"}}
			provider.Direction = config.RTL
			provider.Tour = &config.TourConfig{Config: semantic.Config{Class: "provider-tour", Style: semantic.Style{"outline-color": "rgb(30, 60, 90)", "outline-width": "2px"}, ClassNames: semantic.ClassNames{"root": "provider-root", "section": "provider-section", "title": "provider-title"}, Styles: semantic.Styles{"section": {"border-radius": "10px"}, "mask": {"outline-style": "solid", "outline-width": "1px"}}}, CloseIcon: content.Text("Dismiss")}
			children = append(children, button.New(button.Props{ID: "tr-content-set-current", OnClick: event.Do[button.Click](state.Set(current, 1))}, antgo.Text("Set current 1")), target("first", "Target A", event.Binding[button.Click]{}), tour.New(p))
		case "shared":
			changed, err := tourAuditEndpoint[input.Change](mux, app, profile, id+"/input")
			if err != nil {
				return nil, err
			}
			p.Mask = false
			field := input.New(input.Props{ID: id + "-draft", DefaultValue: option.Some("Seed"), Attrs: templ.Attributes{"aria-label": "Shared draft"}, OnChange: changed})
			description := tour.Shared(element.HTML("section")(templ.Attributes{"id": id + "-section"}, field))
			p.Steps = []tour.Step{tourAuditStep("First", id+"-first"), tourAuditStep("Second", id+"-second"), tourAuditStep("Last", "")}
			p.Steps[0].Description, p.Steps[1].Description = description, description
			children = append(children, target("first", "Target A", event.Binding[button.Click]{}), target("second", "Target B", event.Binding[button.Click]{}), tour.New(p))
		case "region":
			p.Mask = false
			changed, err := tourAuditEndpoint[input.Change](mux, app, profile, id+"/input")
			if err != nil {
				return nil, err
			}
			body := func(revision string) templ.Component {
				actualID, label := "tr-region-first", "Target A"
				if revision != "0" {
					actualID, label = "tr-region-replacement", "Replacement target"
				}
				next := p
				next.Steps = []tour.Step{tourAuditStep("Region", actualID)}
				next.Steps[0].Description = content.View(input.New(input.Props{Key: key.String("tour-region-draft"), DefaultValue: option.Some("Region seed"), Attrs: templ.Attributes{"data-tour-draft": "true", "aria-label": "Region draft"}, Style: semantic.Style{"width": "180px"}, OnChange: changed}))
				return element.New("div", element.Props{ID: "tr-region-content", Style: columnStyle}, element.New("span", element.Props{ID: "tr-region-revision"}, antgo.Text(revision)), button.New(button.Props{ID: actualID}, antgo.Text(label)), tour.New(next))
			}
			refresh, err := event.NewEndpoint[button.Click]("/actions/tour/region/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("tr-region-scope", body("1"))}}, nil
			}, event.WithRegions("tr-region-scope"))
			if err != nil {
				return nil, err
			}
			remove, err := event.NewEndpoint[button.Click]("/actions/tour/region/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("tr-region-scope", element.New("div", element.Props{ID: "tr-region-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions("tr-region-scope"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			mux.Handle(remove.Path(), app.EventHandler(remove))
			children = append(children, button.New(button.Props{ID: "tr-region-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh")), button.New(button.Props{ID: "tr-region-remove", OnClick: remove.Binding()}, antgo.Text("Remove")), antgo.Region("tr-region-scope", body("0")))
		}
		hostStyle := semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "16px", "width": "480px", "max-width": "100%", "min-width": "0"}
		scenes = append(scenes, Scenario{ID: "tour-" + profile + "-demo", Title: profile, Description: "Native Tour " + profile + " audit", Wide: true, Content: config.Provider(provider, element.New("div", element.Props{ID: "tour-audit-host", Style: hostStyle}, children...))})
	}
	return scenes, nil
}
