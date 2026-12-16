package demos

import (
	"context"
	"net/http"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/backtop"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/floatbutton"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
)

func backTopAuditClick(mux *http.ServeMux, app *antgo.App, profile string) (event.Binding[backtop.Click], error) {
	endpoint, err := event.NewEndpoint[backtop.Click]("/events/backtop/"+profile+"/click", func(context.Context, backtop.Click) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[backtop.Click]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func backTopAuditContainer(click event.Binding[backtop.Click], changed bool) templ.Component {
	target, threshold, version := "backtop-scroll-a", 120.0, "initial"
	if changed {
		target, threshold, version = "backtop-scroll-b", 80, "target"
	}
	child := backtop.Child(element.HTML("div"), backtop.ChildProps{
		Class: "backtop-custom-child",
		Attrs: templ.Attributes{"id": "backtop-real-child", "data-proof": "single-child"},
		Style: semantic.Style{"display": "flex", "align-items": "center", "gap": "8px", "width": "160px", "height": "40px", "background-color": "rgb(240, 240, 240)"},
		Content: content.View(antgo.Group(
			input.New(input.Props{ID: "backtop-child-input", Key: key.String("draft"), DefaultValue: option.Some("child draft"), Style: semantic.Style{"width": "100px"}}),
			element.New("span", element.Props{ID: "backtop-up-label"}, antgo.Text("Up")),
		)),
	})
	return backtop.New(backtop.Props{ID: "backtop-container", Key: key.String("container"), Target: container.Element(target), VisibilityHeight: option.Some(threshold), Duration: option.Some(80.0), Child: child, OnClick: click, Attrs: templ.Attributes{"data-version": version}, Style: semantic.Style{"position": "relative", "inset": "auto", "width": "160px"}})
}

func backTopAuditScroll(id string) templ.Component {
	return element.New("div", element.Props{ID: id, Style: semantic.Style{"width": "260px", "height": "160px", "overflow": "auto"}}, element.New("div", element.Props{Style: semantic.Style{"height": "1000px"}}, antgo.Text("Scrollable content")))
}

// BackTopAudit 使用真实滚动目标、稳定子内容和 Region 操作对照旧版 BackTop。
func BackTopAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	result := []Scenario{}
	for _, profile := range []string{"window", "container", "content", "breakpoints", "frame"} {
		click, err := backTopAuditClick(mux, app, profile)
		if err != nil {
			return nil, err
		}
		var body templ.Component
		switch profile {
		case "frame":
			target := container.FrameDocument("backtop-frame")
			body = antgo.Group(
				backtopFrame(),
				backtop.New(backtop.Props{ID: "frame-legacy", Target: target, VisibilityHeight: option.Some(100.0), Duration: option.Some(0.0), Style: semantic.Style{"inset-inline-end": "114px"}}),
				floatbutton.BackTop(floatbutton.BackTopProps{Props: floatbutton.Props{ID: "frame-modern"}, Target: target, VisibilityHeight: option.Some(100.0), Duration: option.Some(0.0), ShowProgress: true}),
			)
		case "breakpoints":
			local := theme.Config{Token: theme.Token{"screenMD": 850, "screenXS": 535}}
			pin := func(id string) templ.Component {
				return backtop.New(backtop.Props{
					ID: id, VisibilityHeight: option.Some(0.0),
					Style: semantic.Style{"position": "absolute", "inset-block-end": "12px"},
				})
			}
			body = antgo.Group(
				themeButton("backtop-screens-reset", "默认断点", config.SetTheme("backtop-local-screens", theme.Config{})),
				themeButton("backtop-screens-custom", "自定义断点", config.SetTheme("backtop-local-screens", local)),
				pin("backtop-standard-position"),
				config.Provider(config.Props{ID: "backtop-local-screens", Theme: &local}, pin("backtop-local-position")),
			)
		case "window":
			body = antgo.Group(backtop.New(backtop.Props{ID: "backtop-window", Duration: option.Some(80.0), OnClick: click, Attrs: templ.Attributes{"data-proof": "window"}, Style: semantic.Style{"inset-inline-end": "24px", "inset-block-end": "24px"}}), element.New("div", element.Props{Style: semantic.Style{"height": "2200px"}}, antgo.Text("Window scroll extent")))
		case "container":
			controls := []templ.Component{}
			for _, version := range []string{"target", "remove"} {
				endpoint, err := event.NewEndpoint[button.Click]("/actions/backtop/"+version, func(context.Context, button.Click) (event.Result, error) {
					var next templ.Component = antgo.Text("removed")
					if version == "target" {
						next = backTopAuditContainer(click, true)
					}
					return event.Result{Fragments: []event.Fragment{event.Replace("backtop-audit-region", next)}}, nil
				}, event.WithRegions("backtop-audit-region"))
				if err != nil {
					return nil, err
				}
				mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
				controls = append(controls, button.New(button.Props{ID: "backtop-" + version, OnClick: endpoint.Binding()}, antgo.Text(version)))
			}
			body = antgo.Group(backTopAuditScroll("backtop-scroll-a"), backTopAuditScroll("backtop-scroll-b"), antgo.Region("backtop-audit-region", backTopAuditContainer(click, false)), antgo.Group(controls...))
		case "content":
			nodes := []templ.Component{}
			for _, entry := range []struct {
				id, prefix, class string
				child             content.Node
			}{
				{"backtop-text", "", "", content.Text("Text child")},
				{"backtop-zero", "", "", content.Number(0)},
				{"backtop-opaque", "", "", content.View(element.New("em", element.Props{ID: "backtop-opaque-node"}, antgo.Text("Go text")))},
				{"backtop-prefixed", "audit-backtop", "audit-backtop-css-var", content.Text("Prefixed")},
			} {
				nodes = append(nodes, backtop.New(backtop.Props{ID: entry.id, PrefixCls: entry.prefix, Class: entry.class, VisibilityHeight: option.Some(0.0), Duration: option.Some(0.0), Child: entry.child, Attrs: templ.Attributes{"data-proof": entry.id}, Style: semantic.Style{"position": "relative", "inset": "auto", "width": "160px", "margin-bottom": "12px"}}))
			}
			body = antgo.Group(nodes...)
		}
		provider := config.Props{ID: "backtop-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "backtop-audit"}}}
		if profile == "content" {
			provider.Direction = config.RTL
		}
		result = append(result, Scenario{ID: "backtop-" + profile + "-demo", Title: profile, Description: "Native BackTop scroll, contents and lifecycle", Content: config.Provider(provider, element.New("div", element.Props{ID: "backtop-audit-host"}, body)), Wide: true})
	}
	return result, nil
}
