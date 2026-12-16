package demos

import (
	"context"
	"net/http"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/dropdown"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/menu"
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

type dropdownAuditEvents struct {
	open               event.Binding[dropdown.OpenChange]
	item, click        event.Binding[menu.Info]
	selectItem, remove event.Binding[menu.SelectInfo]
	trigger, button    event.Binding[button.Click]
}

func dropdownAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T]("/events/dropdown/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func dropdownAuditBindings(mux *http.ServeMux, app *antgo.App, profile string) (dropdownAuditEvents, error) {
	var e dropdownAuditEvents
	var err error
	if e.open, err = dropdownAuditEndpoint[dropdown.OpenChange](mux, app, profile, "open"); err != nil {
		return e, err
	}
	if e.item, err = dropdownAuditEndpoint[menu.Info](mux, app, profile, "item"); err != nil {
		return e, err
	}
	if e.click, err = dropdownAuditEndpoint[menu.Info](mux, app, profile, "click"); err != nil {
		return e, err
	}
	if e.selectItem, err = dropdownAuditEndpoint[menu.SelectInfo](mux, app, profile, "select"); err != nil {
		return e, err
	}
	if e.remove, err = dropdownAuditEndpoint[menu.SelectInfo](mux, app, profile, "deselect"); err != nil {
		return e, err
	}
	if e.trigger, err = dropdownAuditEndpoint[button.Click](mux, app, profile, "trigger"); err != nil {
		return e, err
	}
	if e.button, err = dropdownAuditEndpoint[button.Click](mux, app, profile, "button"); err != nil {
		return e, err
	}
	return e, nil
}

func dropdownAuditItem(root, name, label string, e dropdownAuditEvents) menu.Item {
	return menu.Item{Key: key.String(name), Label: content.Text(label), Attrs: templ.Attributes{"id": root + "-" + name, "data-audit-key": name}, OnClick: e.item}
}

func dropdownAuditMenu(id string, e dropdownAuditEvents, changed bool) *menu.Props {
	first := dropdownAuditItem(id, "first", "First", e)
	if changed {
		first.Label = content.Text("First revised")
	}
	first.Data = map[string]any{"business": "first", "zero": 0, "nullable": nil}
	disabled := dropdownAuditItem(id, "disabled", "Disabled", e)
	disabled.Disabled = true
	tools := dropdownAuditItem(id, "tools", "Tools", e)
	tools.Children = []menu.Item{dropdownAuditItem(id, "download", "Download", e), dropdownAuditItem(id, "remove", "Remove", e)}
	tools.Children[1].Danger = true
	props := &menu.Props{ID: id, Items: []menu.Item{first, disabled, {Type: menu.Divider, Key: key.String("divider")}, tools}, OnClick: e.click, OnSelect: e.selectItem, OnDeselect: e.remove, SubMenuOpenDelay: option.Some(0.0)}
	// Moving from the title to its portal crosses two hover targets. Keep the
	// native close delay for the two scenarios that click the nested item.
	if id != "dropdown-normal-menu" && id != "dropdown-context-menu" {
		props.SubMenuCloseDelay = option.Some(0.0)
	}
	return props
}

func dropdownAuditProps(id string, e dropdownAuditEvents, changed bool) dropdown.Props {
	return dropdown.Props{ID: id, Key: key.String(id), Menu: dropdownAuditMenu(id+"-menu", e, changed), Trigger: []dropdown.Trigger{dropdown.Click}, OnOpenChange: e.open, Arrow: option.Some(true), PointAtCenter: true, Placement: dropdown.BottomLeft, ClassNames: semantic.ClassNames{"root": "dropdown-popup-" + id, "itemContent": "dropdown-local-content"}, Styles: semantic.Styles{"root": {"border": "1px solid rgb(217, 217, 217)"}}, TriggerAttrs: templ.Attributes{"data-audit-trigger": id}, Child: content.Text("Open menu"), RenderTrigger: dropdown.ButtonTrigger(button.Props{OnClick: e.trigger})}
}

func dropdownAuditContext(e dropdownAuditEvents, changed bool) templ.Component {
	p := dropdownAuditProps("dropdown-context", e, changed)
	p.Trigger, p.Placement, p.RenderTrigger = []dropdown.Trigger{dropdown.ContextMenu}, dropdown.BottomRight, element.HTML("div")
	p.Child = content.View(antgo.Group(element.New("span", element.Props{ID: "dropdown-context-label"}, antgo.Text("Right click here")), input.New(input.Props{ID: "dropdown-trigger-input", Key: key.String("trigger-input"), DefaultValue: option.Some("trigger draft"), Style: semantic.Style{"width": "120px"}})))
	p.TriggerAttrs = templ.Attributes{"data-audit-trigger": "dropdown-context", "tabindex": "0"}
	// The wrapper and input are real popup content; the menu origin is rendered once.
	p.PopupRender = func(origin content.Node) content.Node {
		return content.View(element.New("div", element.Props{ID: "dropdown-custom-popup", Style: semantic.Style{"background-color": "rgb(250, 250, 250)", "padding": "6px"}}, origin.Component(), input.New(input.Props{ID: "dropdown-footer-input", Key: key.String("footer"), DefaultValue: option.Some("footer draft"), Style: semantic.Style{"width": "130px"}})))
	}
	return dropdown.New(p)
}

// DropdownAudit keeps native menu records and real Go trigger/popup ownership observable.
func DropdownAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scenes := []Scenario{}
	for _, profile := range []string{"normal", "context", "controlled", "destroy"} {
		e, err := dropdownAuditBindings(mux, app, profile)
		if err != nil {
			return nil, err
		}
		var body templ.Component
		switch profile {
		case "normal":
			p := dropdownAuditProps("dropdown-normal", e, false)
			p.Menu.Multiple, p.Menu.Selectable = true, option.Some(true)
			p.AutoFocus, p.DestroyOnHidden = true, option.Some(true)
			body = dropdown.New(p)
		case "destroy":
			p := dropdownAuditProps("dropdown-destroy", e, false)
			p.TransitionName, p.DestroyOnHidden = option.Some(""), option.Some(true)
			p.Menu.Selectable, p.Menu.Multiple = option.Some(true), false
			p.PopupRender = func(origin content.Node) content.Node {
				return content.View(config.Provider(config.Props{ID: "dropdown-destroy-inner"}, antgo.Region("dropdown-destroy-menu-region", origin.Component())))
			}
			body = dropdown.New(p)
		case "context":
			controls := []templ.Component{}
			for _, action := range []string{"refresh", "remove"} {
				endpoint, err := event.NewEndpoint[button.Click]("/actions/dropdown/"+action, func(context.Context, button.Click) (event.Result, error) {
					var next templ.Component = antgo.Text("removed")
					if action == "refresh" {
						next = dropdownAuditContext(e, true)
					}
					return event.Result{Fragments: []event.Fragment{event.Replace("dropdown-audit-region", next)}}, nil
				}, event.WithRegions("dropdown-audit-region"))
				if err != nil {
					return nil, err
				}
				mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
				controls = append(controls, button.New(button.Props{ID: "dropdown-" + action, OnClick: endpoint.Binding()}, antgo.Text(action)))
			}
			body = antgo.Group(antgo.Region("dropdown-audit-region", dropdownAuditContext(e, false)), antgo.Group(controls...))
		case "controlled":
			locked := dropdownAuditProps("dropdown-locked", e, false)
			locked.Open = option.Some(false)
			model := state.New("dropdown-open", false)
			bound := dropdownAuditProps("dropdown-button", e, false)
			bound.Bind, bound.Arrow = state.Bind(model), option.Some(false)
			bound.Child, bound.ClassNames, bound.Styles = content.Node{}, nil, nil
			bound.Class = "dropdown-audit-button"
			buttons := dropdown.Button(dropdown.ButtonProps{Props: bound, Type: button.Primary, OnClick: e.button, Attrs: templ.Attributes{"id": "dropdown-button-group"}, ButtonsRender: func(buttons []templ.Component) []templ.Component {
				return []templ.Component{button.New(button.Props{ID: "dropdown-button-action", Type: button.Primary, OnClick: e.button}, antgo.Text("Run action")), buttons[1]}
			}}, antgo.Text("Run action"))
			body = antgo.Group(dropdown.New(locked), buttons, button.New(button.Props{ID: "dropdown-model-open", OnClick: event.Do[button.Click](state.Set(model, true))}, antgo.Text("Open by model")), button.New(button.Props{ID: "dropdown-model-close", OnClick: event.Do[button.Click](state.Set(model, false))}, antgo.Text("Close by model")))
		}
		provider := config.Props{ID: "dropdown-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "dropdown-audit"}, Components: map[string]theme.Component{"Dropdown": {Token: theme.Token{"paddingBlock": 7}}, "Menu": {Token: theme.Token{"itemHeight": 44}}}}, Dropdown: &semantic.Config{Class: "dropdown-provider", ClassNames: semantic.ClassNames{"itemTitle": "dropdown-provider-title"}}, Menu: &config.MenuConfig{Config: semantic.Config{Class: "dropdown-menu-provider"}}}
		if profile == "context" {
			provider.Direction = config.RTL
		}
		scenes = append(scenes, Scenario{ID: "dropdown-" + profile + "-demo", Title: profile, Description: "Dropdown native menu, trigger and popup ownership", Content: config.Provider(provider, element.New("div", element.Props{ID: "dropdown-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "gap": "20px", "align-items": "flex-start"}}, body)), Wide: true})
	}
	return scenes, nil
}
