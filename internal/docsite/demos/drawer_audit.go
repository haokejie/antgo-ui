package demos

import (
	"context"
	"net/http"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/drawer"
	"github.com/haokejie/antgo-ui/components/dropdown"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

func drawerAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	e, err := event.NewEndpoint[T]("/events/drawer/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(e.Path(), app.EventHandler(e))
	return e.Binding(), nil
}
func drawerAuditButton(id, text string, click event.Binding[event.DOMEvent]) templ.Component {
	var events event.DOMEvents
	if click.IsSet() {
		events = event.DOMEvents{{Type: event.DOMType("click"), Binding: click}}
	}
	return element.New("button", element.Props{ID: id, Attrs: templ.Attributes{"type": "button"}, Events: events, Style: semantic.Style{"font": "inherit", "padding": "6px 12px", "border": "1px solid rgb(217, 217, 217)", "background": "rgb(255, 255, 255)"}}, antgo.Text(text))
}
func drawerAuditInput(id, initial string) templ.Component {
	return input.New(input.Props{ID: id, Key: key.String(id), DefaultValue: option.Some(initial), Style: semantic.Style{"width": "140px"}})
}
func drawerAuditProps(mux *http.ServeMux, app *antgo.App, profile, id string, open state.Ref[bool]) (drawer.Props, error) {
	close, err := drawerAuditEndpoint[drawer.Close](mux, app, profile, id+"/close")
	if err != nil {
		return drawer.Props{}, err
	}
	after, err := drawerAuditEndpoint[bool](mux, app, profile, id+"/after")
	if err != nil {
		return drawer.Props{}, err
	}
	return drawer.Props{ID: id, Key: key.String(id), RootClass: id + "-owner", Bind: state.Bind(open), Title: content.Text(id), DefaultSize: 320, OnClose: close, AfterOpenChange: after, Attrs: templ.Attributes{"data-audit-drawer": id}}, nil
}

func DrawerAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scenes := []Scenario{}
	for _, profile := range []string{"basic", "nested", "resize", "model"} {
		provider := config.Props{ID: "drawer-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "drawer-audit"}}, Drawer: &config.DrawerConfig{Config: semantic.Config{Class: "drawer-provider", Style: semantic.Style{"letter-spacing": "0.2px"}, ClassNames: semantic.ClassNames{"header": "drawer-provider-header", "body": "drawer-provider-body"}, Styles: semantic.Styles{"body": {"padding": "18px"}}}}}
		for _, part := range []string{"root", "mask", "header", "title", "extra", "section", "body", "footer", "wrapper", "dragger", "close", "content"} {
			provider.Drawer.ClassNames[part] = "drawer-provider-" + part
		}
		var body templ.Component
		switch profile {
		case "basic":
			model := state.New("drawer-basic-open", false)
			p, err := drawerAuditProps(mux, app, profile, "drawer-basic", model)
			if err != nil {
				return nil, err
			}
			p.Closable = drawer.ClosableConfig{Placement: "end"}
			p.CloseIcon = content.View(element.New("span", element.Props{ID: "drawer-basic-close-icon"}, antgo.Text("×")))
			p.Mask = drawer.MaskConfig{Enabled: option.Some(true), Blur: option.Some(true), Closable: option.Some(true)}
			p.Extra = content.Text("Extra")
			p.Footer = content.View(drawerAuditButton("drawer-basic-footer", "Footer", event.Binding[event.DOMEvent]{}))
			p.ClassNames = semantic.ClassNames{}
			for _, part := range []string{"root", "mask", "header", "title", "extra", "section", "body", "footer", "wrapper", "close"} {
				p.ClassNames[part] = "drawer-local-" + part
			}
			p.Styles = semantic.Styles{"header": {"padding": "14px 18px"}, "title": {"font-weight": "500"}, "extra": {"color": "rgb(80, 60, 100)"}, "body": {"padding": "22px"}, "footer": {"padding": "12px 18px"}, "close": {"color": "rgb(150, 50, 60)"}}
			body = antgo.Group(drawerAuditButton("drawer-basic-trigger", "Open", event.Do[event.DOMEvent](state.Set(model, true))), drawerAuditButton("drawer-basic-outside", "Outside", event.Binding[event.DOMEvent]{}), drawer.New(p, drawerAuditInput("drawer-basic-draft", "basic draft"), drawerAuditButton("drawer-basic-last", "Last", event.Binding[event.DOMEvent]{})))
		case "nested":
			parent, child := state.New("drawer-parent-open", false), state.New("drawer-child-open", false)
			p, err := drawerAuditProps(mux, app, profile, "drawer-parent", parent)
			if err != nil {
				return nil, err
			}
			q, err := drawerAuditProps(mux, app, profile, "drawer-child", child)
			if err != nil {
				return nil, err
			}
			p.DefaultSize, p.Push = 420, drawer.PushConfig{Distance: 96}
			q.DefaultSize = 300
			tip := tooltip.New(tooltip.Props{ID: "drawer-tip", Key: key.String("tip"), TriggerID: "drawer-tip-trigger", ContentID: "drawer-tip-content", RenderTrigger: element.HTML("button"), TriggerAttrs: templ.Attributes{"type": "button"}, Title: content.Text("Drawer tooltip"), Trigger: []string{"click"}}, antgo.Text("Tooltip"))
			menu := dropdown.New(dropdown.Props{ID: "drawer-dropdown", Key: key.String("dropdown"), TriggerID: "drawer-dropdown-trigger", RenderTrigger: element.HTML("button"), TriggerAttrs: templ.Attributes{"type": "button"}, Trigger: []dropdown.Trigger{dropdown.Click}, PopupRender: func(content.Node) content.Node {
				return content.View(element.New("div", element.Props{ID: "drawer-dropdown-content", Style: semantic.Style{"padding": "12px"}}, antgo.Text("Drawer action")))
			}}, antgo.Text("Dropdown"))
			body = antgo.Group(drawerAuditButton("drawer-parent-trigger", "Open parent", event.Do[event.DOMEvent](state.Set(parent, true))), drawer.New(p, drawerAuditButton("drawer-child-trigger", "Open child", event.Do[event.DOMEvent](state.Set(child, true))), drawer.New(q, tip, menu)))
		case "resize":
			controls, panels := []templ.Component{}, []templ.Component{}
			for _, placement := range []drawer.Placement{drawer.Left, drawer.Right, drawer.Top, drawer.Bottom} {
				id := "drawer-resize-" + string(placement)
				model := state.New(id+"-open", false)
				p, err := drawerAuditProps(mux, app, profile, id, model)
				if err != nil {
					return nil, err
				}
				start, err := drawerAuditEndpoint[float64](mux, app, profile, id+"/start")
				if err != nil {
					return nil, err
				}
				resize, err := drawerAuditEndpoint[float64](mux, app, profile, id+"/resize")
				if err != nil {
					return nil, err
				}
				end, err := drawerAuditEndpoint[float64](mux, app, profile, id+"/end")
				if err != nil {
					return nil, err
				}
				p.Placement, p.DefaultSize, p.MaxSize, p.Mask = placement, 160, option.Some(260.0), false
				p.GetContainer, p.RootStyle = container.Element("drawer-resize-container"), semantic.Style{"position": "absolute"}
				p.Resizable = drawer.ResizeConfig{OnResizeStart: start, OnResize: resize, OnResizeEnd: end}
				p.ClassNames, p.Styles = semantic.ClassNames{"dragger": "drawer-local-dragger"}, semantic.Styles{"dragger": {"background-color": "rgb(120, 150, 190)"}}
				controls = append(controls, drawerAuditButton(id+"-trigger", string(placement), event.Do[event.DOMEvent](state.Set(model, true))))
				panels = append(panels, drawer.New(p, antgo.Text("Resizable "+string(placement))))
			}
			body = antgo.Group(antgo.Group(controls...), element.New("div", element.Props{ID: "drawer-resize-container", Style: semantic.Style{"width": "640px", "height": "360px", "position": "relative", "overflow": "hidden", "border": "1px solid rgb(217, 217, 217)"}}, antgo.Group(panels...)))
		case "model":
			keep, destroy, loading := state.New("drawer-kept-open", false), state.New("drawer-destroyed-open", false), state.New("drawer-loading-open", false)
			p, err := drawerAuditProps(mux, app, profile, "drawer-kept", keep)
			if err != nil {
				return nil, err
			}
			q, err := drawerAuditProps(mux, app, profile, "drawer-destroyed", destroy)
			if err != nil {
				return nil, err
			}
			r, err := drawerAuditProps(mux, app, profile, "drawer-loading", loading)
			if err != nil {
				return nil, err
			}
			p.ForceRender, q.DestroyOnHidden, r.ForceRender, r.Loading = true, option.Some(true), true, true
			refresh, err := event.NewEndpoint[event.DOMEvent]("/actions/drawer/refresh", func(context.Context, event.DOMEvent) (event.Result, error) {
				updated := p
				updated.Title = content.Text("Updated kept drawer")
				return event.Result{Fragments: []event.Fragment{event.Replace("drawer-kept-region", drawer.New(updated, drawerAuditInput("drawer-kept-draft", "kept draft")))}}, nil
			}, event.WithRegions("drawer-kept-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			p.Footer = content.View(drawerAuditButton("drawer-refresh", "Refresh", refresh.Binding()))
			loaded, err := event.NewEndpoint[event.DOMEvent]("/actions/drawer/loaded", func(context.Context, event.DOMEvent) (event.Result, error) {
				updated := r
				updated.Loading = false
				return event.Result{Fragments: []event.Fragment{event.Replace("drawer-loading-region", drawer.New(updated, drawerAuditInput("drawer-loaded-draft", "loaded draft")))}}, nil
			}, event.WithRegions("drawer-loading-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(loaded.Path(), app.EventHandler(loaded))
			r.Footer = content.View(drawerAuditButton("drawer-loaded", "Loaded", loaded.Binding()))
			body = antgo.Group(drawerAuditButton("drawer-kept-trigger", "Kept", event.Do[event.DOMEvent](state.Set(keep, true))), drawerAuditButton("drawer-destroyed-trigger", "Destroyed", event.Do[event.DOMEvent](state.Set(destroy, true))), drawerAuditButton("drawer-loading-trigger", "Loading", event.Do[event.DOMEvent](state.Set(loading, true))), antgo.Region("drawer-kept-region", drawer.New(p, drawerAuditInput("drawer-kept-draft", "kept draft"))), drawer.New(q, drawerAuditInput("drawer-destroyed-draft", "destroyed draft")), antgo.Region("drawer-loading-region", drawer.New(r, drawerAuditInput("drawer-loading-hidden", "must not render"))))
		}
		scenes = append(scenes, Scenario{ID: "drawer-" + profile + "-demo", Title: profile, Description: "Native Drawer " + profile + " audit", Content: config.Provider(provider, element.New("div", element.Props{ID: "drawer-audit-host", Style: semantic.Style{"width": "640px"}}, body)), Wide: true})
	}
	return scenes, nil
}
