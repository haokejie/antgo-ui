package demos

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/collapse"
	"github.com/haokejie/antgo-ui/components/input"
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
)

func collapseAuditBody(id string) content.Node {
	return content.View(input.New(input.Props{ID: id, DefaultValue: option.Some("draft")}))
}
func collapseAuditLayout() templ.Component {
	basic := collapse.New(collapse.Props{ID: "collapse-layout-basic", DefaultActiveKey: []any{1, "unknown", 1}, Items: []collapse.Item{{Key: key.Int(1), Label: content.Number(0), Body: content.Text("First"), Extra: content.Number(0)}, {Key: key.String("b"), Label: content.Bool(false), Body: content.Text("Forced"), ForceRender: true}}})
	modes := collapse.New(collapse.Props{ID: "collapse-layout-modes", Size: config.Small, ExpandIconPlacement: collapse.End, Ghost: true, Items: []collapse.Item{{Key: key.String("a"), Label: content.Text("Header"), Body: content.Text("A"), Collapsible: collapse.Header}, {Key: key.String("b"), Label: content.Text("Icon"), Body: content.Text("B"), Collapsible: collapse.Icon}, {Key: key.String("c"), Label: content.Text("Disabled"), Body: content.Text("C"), Collapsible: collapse.Disabled}, {Key: key.String("d"), Label: content.Text("No arrow"), Body: content.Text("D"), ShowArrow: option.Some(false), Collapsible: collapse.Icon}}})
	accordion := collapse.New(collapse.Props{ID: "collapse-layout-accordion", Accordion: true, DefaultActiveKey: []string{"unknown", "a"}, Bordered: option.Some(false), Items: []collapse.Item{{Key: key.String("a"), Label: content.Text("A"), Body: content.Text("A body")}, {Key: key.String("b"), Label: content.Text("B"), Body: content.Text("B body")}}})
	legacy := collapse.New(collapse.Props{ID: "collapse-layout-legacy", DefaultActiveKey: "old", ExpandIcon: func(info collapse.ExpandIconInfo) content.Node {
		symbol := "+"
		if info.IsActive {
			symbol = "-"
		}
		return info.Icon(element.HTML("b"), templ.Attributes{"class": "custom-expand"}, content.Text(symbol))
	}}, collapse.Panel(collapse.PanelProps{Item: collapse.Item{Key: key.String("old"), ShowArrow: option.Some(false)}, Header: content.Text("Legacy")}, antgo.Text("Old body")), collapse.Panel(collapse.PanelProps{Item: collapse.Item{Key: key.String("next")}, Header: content.Text("Next")}, antgo.Text("Next body")))
	prefixed := collapse.New(collapse.Props{
		ID: "collapse-layout-prefixed", PrefixCls: "shop-fold",
		Items: []collapse.Item{{Key: key.String("row"), Label: content.Text("Expand"), Body: content.Text("Body")}},
	})
	return antgo.Group(basic, modes, accordion, legacy, prefixed)
}
func collapseAuditInteraction(change event.Binding[collapse.Change], stop event.Binding[event.DOMEvent]) templ.Component {
	extra := element.New("button", element.Props{ID: "collapse-extra", Events: event.DOMEvents{{Type: "click", StopPropagation: true, Binding: stop}}}, antgo.Text("Extra"))
	return collapse.New(collapse.Props{ID: "collapse-interaction", DefaultActiveKey: "a", OnChange: change, Items: []collapse.Item{{Key: key.String("a"), Label: content.Text("Keep"), Body: collapseAuditBody("collapse-keep-input"), Extra: content.View(extra)}, {Key: key.String("b"), Label: content.Text("Destroy"), Body: collapseAuditBody("collapse-destroy-input"), DestroyOnHidden: option.Some(true)}, {Key: key.String("c"), Label: content.Text("Force"), Body: collapseAuditBody("collapse-force-input"), ForceRender: true, DestroyOnHidden: option.Some(true)}}})
}
func collapseAuditRegion(updated bool, model state.Ref[[]string], change event.Binding[collapse.Change]) templ.Component {
	label := "A"
	if updated {
		label = "Updated A"
	}
	return collapse.New(collapse.Props{ID: "collapse-region", Key: key.String("collapse-region"), Accordion: true, BindActiveKey: state.Bind(model), OnChange: change, Items: []collapse.Item{{Key: key.String("a"), Label: content.Text(label), Body: collapseAuditBody("collapse-model-input")}, {Key: key.String("b"), Label: content.Text("B"), Body: content.Text("Bound body")}}})
}
func CollapseAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scenes := []Scenario{}
	stop, err := event.NewEndpoint[event.DOMEvent]("/events/collapse/extra", func(context.Context, event.DOMEvent) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return nil, err
	}
	mux.Handle(stop.Path(), app.EventHandler(stop))
	for _, profile := range []string{"layout", "interaction", "region"} {
		change, err := event.NewEndpoint[collapse.Change]("/events/collapse/"+profile+"/change", func(context.Context, collapse.Change) (event.Result, error) { return event.Result{}, nil })
		if err != nil {
			return nil, err
		}
		mux.Handle(change.Path(), app.EventHandler(change))
		var body templ.Component
		switch profile {
		case "layout":
			body = collapseAuditLayout()
		case "interaction":
			body = collapseAuditInteraction(change.Binding(), stop.Binding())
		case "region":
			model := state.New("collapse-keys", []string{"a"})
			region := "collapse-audit-region"
			update, err := event.NewEndpoint[button.Click]("/actions/collapse/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace(region, collapseAuditRegion(true, model, change.Binding()))}}, nil
			}, event.WithRegions(region))
			if err != nil {
				return nil, err
			}
			mux.Handle(update.Path(), app.EventHandler(update))
			body = antgo.Group(antgo.Region(region, collapseAuditRegion(false, model, change.Binding())), button.New(button.Props{ID: "collapse-model-b", OnClick: event.Do[button.Click](state.Set(model, []string{"b"}))}, antgo.Text("Model B")), button.New(button.Props{ID: "collapse-region-refresh", OnClick: update.Binding()}, antgo.Text("Region")))
		}
		selected := theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "collapse-audit"}}
		provider := config.Props{ID: "collapse-" + profile + "-scope", Theme: &selected, Collapse: &config.CollapseConfig{Config: semantic.Config{Class: "collapse-provider", ClassNames: semantic.ClassNames{"title": "collapse-provider-title"}, Styles: semantic.Styles{"body": {"color": "rgb(13,92,62)"}}}}}
		if profile == "layout" {
			provider.Direction = config.RTL
			provider.ComponentDisabled = option.Some(true)
		}
		scenes = append(scenes, Scenario{ID: "collapse-" + profile + "-demo", Title: profile, Description: "Native Collapse " + profile + " audit", Content: config.Provider(provider, element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-direction": "column", "gap": "24px", "width": "480px", "max-width": "100%"}}, body)), Wide: true})
	}
	return scenes, nil
}
