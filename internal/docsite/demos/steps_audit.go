package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/alert"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/progress"
	"github.com/haokejie/antgo-ui/components/steps"
	"github.com/haokejie/antgo-ui/config"
	nodes "github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"net/http"
	"strings"

	"github.com/a-h/templ"
)

func stepsAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, path string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T](path, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func stepsAuditTheme(updated bool) theme.Config {
	result := theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "steps-audit"}}
	if updated {
		result.Token = theme.Token{"colorPrimary": "#722ed1", "controlHeight": 40}
	}
	return result
}

func stepsAuditItems(prefix string, count int) []steps.Item {
	result := make([]steps.Item, count)
	for i := range result {
		result[i] = steps.Item{Key: key.Int(int64(i)), Title: nodes.Text(fmt.Sprintf("Step %d", i)), Content: nodes.Text(fmt.Sprintf("Details %d", i)), Attrs: templ.Attributes{"id": fmt.Sprintf("%s-item-%d", prefix, i)}}
	}
	return result
}

func stepsAuditTypes() templ.Component {
	children := []templ.Component{}
	for _, name := range []string{"standard", "navigation", "dot", "inline", "panel"} {
		id := "steps-types-" + name
		p := steps.Props{ID: id, Key: key.String(id), Current: option.Some(1.0), Percent: option.Some(60.0), Responsive: option.Some(false), Items: stepsAuditItems(id, 3)}
		p.Items[0].SubTitle = nodes.Number(0)
		p.Items[2].Title = nodes.Bool(false)
		p.Items[2].Content = nodes.Text("")
		p.Items[2].Status = steps.Error
		switch name {
		case "standard":
			p.ID = ""
			p.Ref = steps.NewRef(id)
		case "navigation":
			p.Type = steps.Navigation
			p.TitlePlacement = steps.TitleVertical
		case "dot":
			p.Type = steps.Dot
			p.Initial = 2
			p.Current = option.Some(3.0)
			p.IconRender = func(_ nodes.Node, info steps.IconRenderInfo) nodes.Node {
				return info.Icon(steps.IconProps{Content: nodes.Text(fmt.Sprint(info.Index)), Class: "custom-index", Attrs: templ.Attributes{"data-step-index": fmt.Sprint(info.Index), "data-step-active": fmt.Sprint(info.Active), "data-step-status": string(info.Item.Status)}})
			}
		case "inline":
			p.Type = steps.Inline
			p.Offset = 1.5
		case "panel":
			p.Type = steps.Panel
			p.Orientation = steps.Vertical
			p.Variant = config.Outlined
		}
		children = append(children, steps.New(p))
	}
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-direction": "column", "gap": "24px", "width": "720px", "max-width": "100%"}}, antgo.Group(children...))
}

func stepsAuditModel(version string, current state.Ref[float64], change event.Binding[float64]) templ.Component {
	id := "steps-model"
	p := steps.Props{ID: id, Key: key.String("steps-model-owner"), Bind: state.Bind(current), Initial: 10, MaxCount: option.Some(3.0), Percent: option.Some(35.0), Responsive: option.Some(false), Items: stepsAuditItems(id, 7), OnChange: change}
	if version != "initial" {
		p.Initial = 20
		p.MaxCount = option.Some(4.0)
		p.Orientation = steps.Vertical
		for i := range p.Items {
			p.Items[i].Title = nodes.Text(fmt.Sprintf("Updated %d", i))
		}
	}
	children := []templ.Component{steps.New(p), progress.New(progress.Props{ID: id + "-mirror", Bind: state.Bind(current), ShowInfo: option.Some(true)})}
	if version == "fail" {
		children = append(children, alert.New(alert.Props{ID: id + "-alert", Title: nodes.Text("Rejected resource"), Type: alert.Info, ShowIcon: option.Some(false)}))
	}
	return element.New("div", element.Props{Style: semantic.Style{"width": "720px", "max-width": "100%"}, Attrs: templ.Attributes{"data-steps-version": version}}, antgo.Group(children...))
}

func StepsAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	result := []Scenario{}
	for _, profile := range []string{"types", "events-cr", "events-ff", "responsive", "model", "item-only"} {
		id := "steps-" + profile
		provider := config.Props{ID: id + "-scope", Theme: func() *theme.Config { v := stepsAuditTheme(false); return &v }()}
		var body templ.Component
		switch {
		case profile == "types":
			body = stepsAuditTypes()
		case strings.HasPrefix(profile, "events-") || profile == "item-only":
			p := steps.Props{ID: id, Initial: 2, Current: option.Some(3.0), Responsive: option.Some(false), Items: stepsAuditItems(id, 4)}
			p.Items[2].Disabled = true
			for index := range p.Items {
				binding, err := stepsAuditEndpoint[event.DOMEvent](mux, app, fmt.Sprintf("/events/steps/%s/item/%d", profile, index))
				if err != nil {
					return nil, err
				}
				p.Items[index].OnClick = binding
			}
			if profile != "item-only" {
				binding, err := stepsAuditEndpoint[float64](mux, app, "/events/steps/"+profile+"/change")
				if err != nil {
					return nil, err
				}
				p.OnChange = binding
			}
			body = antgo.Group(element.HTML("button")(templ.Attributes{"id": id + "-before", "type": "button"}, antgo.Text("before")), element.New("div", element.Props{Style: semantic.Style{"width": "720px", "max-width": "100%"}}, steps.New(p)))
		case profile == "responsive":
			p := steps.Props{ID: id, Items: stepsAuditItems(id, 3), ResolveSemantic: func(info semantic.Info) semantic.Slots {
				props := info.Props.(steps.Props)
				return semantic.Slots{ClassNames: semantic.ClassNames{"root": "layout-" + string(props.Orientation)}}
			}}
			inline := steps.Props{ID: id + "-inline", Type: steps.Inline, Percent: option.Some(50.0), Offset: 1.5, Responsive: option.Some(false), Items: []steps.Item{{Title: nodes.Text("Inline"), Content: nodes.Text("Inline details")}, {Title: nodes.Text("Zero"), Content: nodes.Number(0)}, {Title: nodes.Text("False"), Content: nodes.Bool(false)}}}
			provider.Steps = &semantic.Config{ClassNames: semantic.ClassNames{"itemTitle": "provider-title"}, Styles: semantic.Styles{"itemTitle": {"color": "rgb(114, 46, 209)"}}}
			body = element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-direction": "column", "gap": "24px", "width": "720px", "max-width": "100%"}}, antgo.Group(steps.New(p), steps.New(inline), element.HTML("button")(templ.Attributes{"id": id + "-outside", "type": "button"}, antgo.Text("outside"))))
		case profile == "model":
			current := state.New("steps-model-current", 10.0)
			change, err := stepsAuditEndpoint[float64](mux, app, "/events/steps/model/change")
			if err != nil {
				return nil, err
			}
			region := "steps-model-region"
			children := []templ.Component{antgo.Region(region, stepsAuditModel("initial", current, change))}
			for _, version := range []string{"refresh", "fail"} {
				endpoint, err := event.NewEndpoint[button.Click]("/actions/steps/model/"+version, func(context.Context, button.Click) (event.Result, error) {
					response := event.Result{Fragments: []event.Fragment{event.Replace(region, stepsAuditModel(version, current, change))}}
					if version == "fail" {
						response.Commands = []event.Command{event.Send(state.Set(current, 999.0))}
					}
					return response, nil
				}, event.WithRegions(region))
				if err != nil {
					return nil, err
				}
				mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
				children = append(children, button.New(button.Props{ID: id + "-" + version, OnClick: endpoint.Binding()}, antgo.Text(version)))
			}
			children = append(children, button.New(button.Props{ID: id + "-theme", OnClick: event.Do[button.Click](config.SetTheme(id+"-scope", stepsAuditTheme(true)))}, antgo.Text("theme")))
			body = antgo.Group(children...)
		}
		result = append(result, Scenario{ID: id + "-demo", Title: profile, Description: "Native Steps layout, input and model audit", Content: config.Provider(provider, body), Wide: true})
	}
	return result, nil
}
