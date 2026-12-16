package demos

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/badge"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/floatbutton"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"net/http"
)

func floatAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, path string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T](path, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func floatAuditGroupItems(prefix string) []templ.Component {
	return []templ.Component{floatbutton.New(floatbutton.Props{ID: prefix + "-a", Icon: content.Text("A")}), floatbutton.New(floatbutton.Props{ID: prefix + "-b", Icon: content.Text("B")})}
}

func FloatButtonAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	provider := config.Props{ID: "float-audit-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "float-audit"}}}
	click, err := floatAuditEndpoint[floatbutton.Click](mux, app, "/events/floatbutton/buttons/click")
	if err != nil {
		return nil, err
	}
	buttonProvider := provider
	buttonProvider.Button = &config.ButtonConfig{Class: "provider-button", Style: semantic.Style{"letter-spacing": "1px"}, ClassNames: semantic.ClassNames{"root": "forbidden-button-semantic"}, Styles: semantic.Styles{"root": {"background-color": "rgb(255, 0, 0)"}}}
	buttons := element.New("div", element.Props{Style: semantic.Style{"display": "flex", "gap": "24px", "align-items": "center"}}, antgo.Group(
		floatbutton.New(floatbutton.Props{ID: "float-basic", Class: "ant-float-btn-pure", Tooltip: content.Number(0), Badge: &badge.Props{Count: content.Number(9)}, OnClick: click}),
		floatbutton.New(floatbutton.Props{ID: "float-square", Class: "ant-float-btn-pure", Shape: floatbutton.Square, Type: floatbutton.Primary, Content: content.Text("Help")}),
		floatbutton.New(floatbutton.Props{ID: "float-zero", Class: "ant-float-btn-pure", Shape: floatbutton.Square, Content: content.Number(0), Icon: content.Bool(false)}),
		floatbutton.New(floatbutton.Props{ID: "float-disabled", Class: "ant-float-btn-pure", Shape: floatbutton.Square, Content: content.Text("Link"), Href: "/getting-started", Target: "_blank", Disabled: option.Some(true)}),
	))
	groups := []templ.Component{}
	bound := state.New("float-group-open", false)
	for _, name := range []string{"click", "bind", "hover"} {
		id := "float-group-" + name
		p := floatbutton.GroupProps{Props: floatbutton.Props{ID: id, Style: semantic.Style{"position": "relative", "inset": "auto", "margin-top": "160px", "margin-left": "160px"}}, Trigger: floatbutton.ClickTrigger}
		change, err := floatAuditEndpoint[bool](mux, app, "/events/floatbutton/groups/"+name+"/open")
		if err != nil {
			return nil, err
		}
		p.OnOpenChange = change
		onClick, err := floatAuditEndpoint[floatbutton.Click](mux, app, "/events/floatbutton/groups/"+name+"/click")
		if err != nil {
			return nil, err
		}
		p.OnClick = onClick
		if name == "bind" {
			p.Shape = floatbutton.Square
			p.Type = floatbutton.Primary
			p.Content = content.Text("Menu")
			p.Icon = content.Bool(false)
			p.Placement = floatbutton.Right
			p.Bind = state.Bind(bound)
			domClick, err := floatAuditEndpoint[event.DOMEvent](mux, app, "/events/floatbutton/groups/bind/domClick")
			if err != nil {
				return nil, err
			}
			p.Events = event.DOMEvents{{Type: event.DOMType("click"), Binding: domClick}}
		}
		if name == "hover" {
			p.Trigger = floatbutton.HoverTrigger
			p.Placement = floatbutton.Left
			p.Disabled = option.Some(false)
		}
		component := floatbutton.Group(p, floatAuditGroupItems(id)...)
		if name == "hover" {
			component = config.Provider(config.Props{ID: "float-hover-scope", ComponentDisabled: option.Some(true)}, component)
		}
		groups = append(groups, component)
	}
	groups = append(groups, checkbox.New(checkbox.Props{ID: "float-group-external", Bind: state.Bind(bound)}, antgo.Text("External open")), element.HTML("button")(templ.Attributes{"id": "float-outside", "type": "button"}, antgo.Text("Outside")))
	backClick, err := floatAuditEndpoint[floatbutton.Click](mux, app, "/events/floatbutton/backtop/click")
	if err != nil {
		return nil, err
	}
	backTop := func(version string) templ.Component {
		target, height := "float-scroll", 120.0
		if version == "threshold" {
			height = 600
		}
		if version == "target" {
			target, height = "float-scroll-second", 80
		}
		return floatbutton.BackTop(floatbutton.BackTopProps{Props: floatbutton.Props{ID: "float-back", Class: "ant-float-btn-pure", OnClick: backClick}, Target: container.Element(target), VisibilityHeight: option.Some(height), Duration: option.Some(80.0), ShowProgress: true})
	}
	backActions := []templ.Component{}
	for _, version := range []string{"threshold", "target"} {
		endpoint, err := event.NewEndpoint[button.Click]("/actions/floatbutton/backtop/"+version, func(context.Context, button.Click) (event.Result, error) {
			return event.Result{Fragments: []event.Fragment{event.Replace("float-back-region", backTop(version))}}, nil
		}, event.WithRegions("float-back-region"))
		if err != nil {
			return nil, err
		}
		mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		backActions = append(backActions, button.New(button.Props{ID: "float-back-" + version, OnClick: endpoint.Binding()}, antgo.Text(version)))
	}
	back := antgo.Group(
		element.New("div", element.Props{ID: "float-scroll", Style: semantic.Style{"width": "240px", "max-width": "100%", "height": "160px", "overflow": "auto"}}, element.New("div", element.Props{ID: "float-scroll-content", Style: semantic.Style{"height": "1000px"}}, antgo.Text("Scrollable content"))),
		element.New("div", element.Props{ID: "float-scroll-second", Style: semantic.Style{"width": "240px", "max-width": "100%", "height": "160px", "overflow": "auto"}}, element.New("div", element.Props{ID: "float-scroll-second-content", Style: semantic.Style{"height": "1800px"}}, antgo.Text("Second scroll target"))),
		antgo.Region("float-back-region", backTop("initial")), antgo.Group(backActions...),
	)
	dim := *provider.Theme
	dim.Algorithm = []theme.Algorithm{theme.DarkAlgorithm, theme.CompactAlgorithm}
	dim.Token = theme.Token{"colorPrimary": "#722ed1", "colorBgElevated": "#211c30"}
	toggles := antgo.Group(
		button.New(button.Props{ID: "float-dark", OnClick: event.Do[button.Click](config.SetTheme(provider.ID, dim))}, antgo.Text("Dark compact")),
		button.New(button.Props{ID: "float-default", OnClick: event.Do[button.Click](config.SetTheme(provider.ID, *provider.Theme))}, antgo.Text("Default")),
	)
	return []Scenario{
		{ID: "floatbutton-buttons-demo", Title: "Buttons", Description: "Native Button, Tooltip, badge and zero content", Content: config.Provider(buttonProvider, buttons), Wide: true},
		{ID: "floatbutton-groups-demo", Title: "Groups", Description: "Native menu controls and ownership", Content: config.Provider(provider, antgo.Group(groups...), toggles), Wide: true},
		{ID: "floatbutton-backtop-demo", Title: "BackTop", Description: "Element scroll target, progress and fade", Content: config.Provider(provider, back, toggles), Wide: true},
	}, nil
}
