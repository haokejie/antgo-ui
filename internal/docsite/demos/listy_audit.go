package demos

import (
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/listy"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"net/http"

	"github.com/a-h/templ"
)

func ListyAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	var scenes []Scenario
	for _, profile := range []string{"basic", "groups", "virtual", "content-region"} {
		id := "ly-" + profile
		p := listyDemoProps(id, 12)
		p.Class, p.RootClass = id+"-root", id+"-owner"
		p.Style = semantic.Style{"width": "640px", "max-width": "100%"}
		provider := config.Props{ID: id + "-provider", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "listy-audit"}}}
		children := []templ.Component{button.New(button.Props{ID: id + "-outside"}, antgo.Text("Outside list"))}
		switch profile {
		case "basic":
			p.Items = p.Items[:4]
			p.ClassNames = semantic.ClassNames{"item": "local-item"}
			p.Styles = semantic.Styles{"item": {"color": "rgb(90, 60, 30)"}}
			provider.Listy = &semantic.Config{Class: "provider-listy", Style: semantic.Style{"letter-spacing": "0.15px"}, ClassNames: semantic.ClassNames{"root": "provider-root", "item": "provider-item", "groupHeader": "provider-group"}, Styles: semantic.Styles{"item": {"color": "rgb(30, 60, 90)"}}}
			children = append(children, listy.New(p))
			empty := listyDemoProps(id+"-empty", 0)
			empty.Class = id + "-empty-root"
			empty.Style = semantic.Style{"width": "640px", "max-width": "100%"}
			children = append(children, listy.New(empty))
		case "groups":
			p.Items = listyDemoRows(24)
			for i := range p.Items {
				p.Items[i].Group = string(rune('A' + i%3))
			}
			p.Height, p.Sticky, p.Group = option.Some(180.0), true, listyDemoGroup()
			children = append(children, button.New(button.Props{ID: id + "-group", OnClick: event.Do[button.Click](p.Ref.ScrollTo(listy.ScrollOptions{GroupKey: "B", Align: "top"}))}, antgo.Text("Group B")), button.New(button.Props{ID: id + "-item", OnClick: event.Do[button.Click](p.Ref.ScrollTo(listy.ScrollOptions{Key: "row-09", Align: "top"}))}, antgo.Text("Item 09")), button.New(button.Props{ID: id + "-top", OnClick: event.Do[button.Click](p.Ref.ScrollTo(0.0))}, antgo.Text("Top")), listy.New(p))
		case "virtual":
			p.Items, p.Height, p.Virtual, p.Sticky, p.Group = listyDemoRows(200), option.Some(240.0), option.Some(true), true, listyDemoGroup()
			children = append(children, button.New(button.Props{ID: id + "-item", OnClick: event.Do[button.Click](p.Ref.ScrollTo(listy.ScrollOptions{Key: "row-150", Align: "top", Offset: option.Some(0.0)}))}, antgo.Text("Item 150")), button.New(button.Props{ID: id + "-group", OnClick: event.Do[button.Click](p.Ref.ScrollTo(listy.ScrollOptions{GroupKey: "B", Align: "top"}))}, antgo.Text("Group B")), button.New(button.Props{ID: id + "-top", OnClick: event.Do[button.Click](p.Ref.ScrollTo(listy.ScrollOptions{Top: option.Some(0.0)}))}, antgo.Text("Top")), listy.New(p))
		case "content-region":
			changed, err := event.NewEndpoint[input.Change]("/events/listy/content-region/input", func(context.Context, input.Change) (event.Result, error) { return event.Result{}, nil })
			if err != nil {
				return nil, err
			}
			mux.Handle(changed.Path(), app.EventHandler(changed))
			p.Height, p.Virtual, p.Sticky, p.Group = option.Some(240.0), option.Some(true), true, listyGoGroup()
			p.ItemRender = listyGoItem(state.New("listy-audit-bound", "Bound seed"), changed.Binding())
			body := func(revision string) templ.Component {
				return datepickerNormalColumn(element.New("span", element.Props{ID: id + "-revision"}, antgo.Text(revision)), listy.New(p))
			}
			refresh, err := event.NewEndpoint[button.Click]("/actions/listy/content-region/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("listy-audit-region", body("1"))}}, nil
			}, event.WithRegions("listy-audit-region"))
			if err != nil {
				return nil, err
			}
			remove, err := event.NewEndpoint[button.Click]("/actions/listy/content-region/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("listy-audit-region", element.New("span", element.Props{ID: id + "-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions("listy-audit-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			mux.Handle(remove.Path(), app.EventHandler(remove))
			children = append(children, button.New(button.Props{ID: id + "-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh Region")), button.New(button.Props{ID: id + "-bottom", OnClick: event.Do[button.Click](p.Ref.ScrollTo(listy.ScrollOptions{Key: "row-11", Align: "bottom"}))}, antgo.Text("Last item")), button.New(button.Props{ID: id + "-top", OnClick: event.Do[button.Click](p.Ref.ScrollTo(0.0))}, antgo.Text("First item")), button.New(button.Props{ID: id + "-remove", OnClick: remove.Binding()}, antgo.Text("Remove Region")), element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}, antgo.Region("listy-audit-region", body("0"))))
		}
		host := element.New("div", element.Props{ID: "listy-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "16px", "width": "800px", "max-width": "100%", "min-width": "0"}}, children...)
		scenes = append(scenes, Scenario{ID: "listy-" + profile + "-demo", Title: profile, Description: "Native Listy " + profile + " audit", Wide: true, Content: config.Provider(provider, host)})
	}
	return scenes, nil
}
