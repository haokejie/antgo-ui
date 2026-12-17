package demos

import (
	"context"
	"io"
	"net/http"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/borderbeam"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
)

func borderAuditHost(name, tag string, border string) templ.Component {
	style := semantic.Style{"position": "relative", "width": "260px", "height": "100px", "border-style": "solid", "border-width": border, "border-color": "#ddd", "border-radius": "12px", "margin-bottom": "20px"}
	if name == "static" {
		delete(style, "position")
	}
	return element.New(tag, element.Props{ID: "border-host-" + name, Style: style}, antgo.Text(name))
}

func borderAuditValues() templ.Component {
	nodes := []templ.Component{}
	for _, name := range []string{"default", "custom", "zero", "static", "items", "none"} {
		p := borderbeam.Props{ID: "border-beam-" + name}
		if name == "custom" {
			p.Count = option.Some(3.9)
			p.Duration = option.Some(9.0)
			p.Color = borderbeam.Gradient{{Color: "#1677ff", Percent: 0}, {Color: "#36cfc9", Percent: 55}, {Color: "#95de64", Percent: 100}}
			p.LineWidth, p.Size, p.Outset = "0.25rem", "5em", "calc(2px + 1px)"
			p.Class, p.Style = "beam-local", semantic.Style{"opacity": "0.8", "padding-left": "7px"}
		}
		if name == "zero" {
			p.Count, p.Duration = option.Some(0.0), option.Some(-1.0)
			p.Color, p.LineWidth, p.Size, p.Outset = "#36cfc9", 0, 24, 0
		}
		if name == "items" {
			p.Color, p.LineWidth, p.Size = "#ff4d4f", 2, 32
			p.Items = []borderbeam.Item{
				{},
				{Color: borderbeam.Gradient{{Color: "#1677ff", Percent: 0}, {Color: "#95de64", Percent: 80}}, LineWidth: "0.25rem", Size: 72, Outset: "0.5em"},
				{Color: borderbeam.Gradient{}, LineWidth: 0, Outset: 0},
			}
		}
		if name == "none" {
			p.Items = []borderbeam.Item{}
		}
		nodes = append(nodes, borderbeam.New(p, borderAuditHost(name, "section", "1px 2px 3px 4px")))
	}
	nodes = append(nodes,
		borderbeam.New(borderbeam.Props{ID: "border-beam-card"}, card.New(card.Props{ID: "border-host-card", Title: content.Text("Real Card"), Style: semantic.Style{"width": "260px"}}, input.New(input.Props{ID: "border-draft", DefaultValue: option.Some("Go content")}))),
		borderbeam.New(borderbeam.Props{ID: "border-beam-text"}, antgo.Text("plain text")),
		borderbeam.New(borderbeam.Props{ID: "border-beam-multi"}, borderAuditHost("multi-a", "div", "1px"), borderAuditHost("multi-b", "div", "1px")),
		borderbeam.New(borderbeam.Props{ID: "border-beam-svg"}, templ.ComponentFunc(func(_ context.Context, out io.Writer) error {
			_, err := io.WriteString(out, `<svg id="border-host-svg" width="20" height="20"></svg>`)
			return err
		})),
	)
	return antgo.Group(nodes...)
}

func borderAuditRegion(version string) templ.Component {
	p := borderbeam.Props{ID: "border-region-beam"}
	tag, width := "section", "2px"
	if version == "update" {
		p.Count, p.Duration, width = option.Some(2.0), option.Some(9.0), "4px"
	}
	if version == "recolor" {
		p.Items = []borderbeam.Item{{Color: "#1677ff"}, {Color: "#95de64", Outset: 1}}
		p.Duration, width = option.Some(9.0), "4px"
	}
	if version == "prefix" {
		p.PrefixCls = "accent-beam"
		p.Count, p.Duration = option.Some(2.0), option.Some(3.0)
	}
	if version == "retarget" {
		p.Count, tag, width = option.Some(3.0), "article", "6px"
	}
	return borderbeam.New(p, borderAuditHost("region", tag, width))
}

func BorderBeamAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	region := "border-beam-region"
	actions := []templ.Component{}
	for _, version := range []string{"update", "recolor", "retarget", "remove", "prefix"} {
		endpoint, err := event.NewEndpoint[button.Click]("/actions/borderbeam/"+version, func(context.Context, button.Click) (event.Result, error) {
			body := borderAuditRegion(version)
			if version == "remove" {
				body = antgo.Text("removed")
			}
			return event.Result{Fragments: []event.Fragment{event.Replace(region, body)}}, nil
		}, event.WithRegions(region))
		if err != nil {
			return nil, err
		}
		mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		actions = append(actions, button.New(button.Props{ID: "border-" + version, OnClick: endpoint.Binding()}, antgo.Text(version)))
	}
	provider := config.Props{ID: "border-audit-scope", BorderBeam: &semantic.Config{Class: "beam-provider", Style: semantic.Style{"opacity": "0.6", "padding": "2px"}}, Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "border-audit"}, Components: map[string]theme.Component{"BorderBeam": {Token: theme.Token{"lineWidth": 3, "colorPrimary": "#722ed1", "colorPrimaryHover": "#9254de"}}}}}
	return []Scenario{
		{ID: "borderbeam-values-demo", Title: "Values", Description: "Native hosts, Provider colors, sizes and multiple beams", Content: config.Provider(provider, borderAuditValues()), Wide: true},
		{ID: "borderbeam-region-demo", Title: "Region", Description: "Animation, stable host and replaced host cleanup", Content: config.Provider(provider, antgo.Group(antgo.Region(region, borderAuditRegion("initial")), antgo.Group(actions...))), Wide: true},
	}, nil
}
