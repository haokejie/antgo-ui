package demos

import (
	"context"
	"net/http"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/layout"
	"github.com/haokejie/antgo-ui/components/menu"
	"github.com/haokejie/antgo-ui/components/tooltip"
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

type menuAuditEvents struct {
	click, item, parent  event.Binding[menu.Info]
	selectItem, deselect event.Binding[menu.SelectInfo]
	open                 event.Binding[menu.OpenChange]
	title                event.Binding[menu.TitleInfo]
	key                  event.Binding[event.DOMEvent]
	tooltip              event.Binding[bool]
}

func menuAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T]("/events/menu/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func menuAuditBindings(mux *http.ServeMux, app *antgo.App, profile string) (menuAuditEvents, error) {
	var e menuAuditEvents
	var err error
	if e.click, err = menuAuditEndpoint[menu.Info](mux, app, profile, "click"); err != nil {
		return e, err
	}
	if e.item, err = menuAuditEndpoint[menu.Info](mux, app, profile, "item"); err != nil {
		return e, err
	}
	if e.parent, err = menuAuditEndpoint[menu.Info](mux, app, profile, "parent"); err != nil {
		return e, err
	}
	if e.selectItem, err = menuAuditEndpoint[menu.SelectInfo](mux, app, profile, "select"); err != nil {
		return e, err
	}
	if e.deselect, err = menuAuditEndpoint[menu.SelectInfo](mux, app, profile, "deselect"); err != nil {
		return e, err
	}
	if e.open, err = menuAuditEndpoint[menu.OpenChange](mux, app, profile, "open"); err != nil {
		return e, err
	}
	if e.title, err = menuAuditEndpoint[menu.TitleInfo](mux, app, profile, "title"); err != nil {
		return e, err
	}
	if e.key, err = menuAuditEndpoint[event.DOMEvent](mux, app, profile, "key"); err != nil {
		return e, err
	}
	if e.tooltip, err = menuAuditEndpoint[bool](mux, app, profile, "tooltip"); err != nil {
		return e, err
	}
	return e, nil
}

func (e menuAuditEvents) props(id string) menu.Props {
	return menu.Props{ID: id, OnClick: e.click, OnSelect: e.selectItem, OnDeselect: e.deselect, OnOpenChange: e.open, OnKeyDown: e.key}
}

func menuAuditItem(root, name, label string) menu.Item {
	return menu.Item{Key: key.String(name), Label: content.Text(label), Attrs: templ.Attributes{"id": root + "-" + name, "data-audit-key": name}}
}

func menuAuditDraft(id string) content.Node {
	return content.View(input.New(input.Props{ID: id, DefaultValue: option.Some("draft"), Style: semantic.Style{"width": "100px"}}))
}

func menuAuditInline(e menuAuditEvents, selected, opened state.Ref[[]string], changed bool) templ.Component {
	const id = "menu-inline"
	alpha, beta := menuAuditItem(id, "alpha", "Alpha"), menuAuditItem(id, "beta", "Beta")
	alpha.OnClick, beta.OnClick = e.item, e.item
	beta.Data = map[string]any{"business": "beta", "zero": 0, "nullable": nil}
	if changed {
		beta.Label = content.Text("Beta revised")
	}
	disabled := menuAuditItem(id, "disabled", "Disabled")
	disabled.Disabled = true
	disabled.OnClick = e.item
	gamma := menuAuditItem(id, "gamma", "Gamma")
	gamma.Danger, gamma.Extra, gamma.OnClick = true, content.Text("G"), e.item
	project := menuAuditItem(id, "projects", "Projects")
	project.OnClick, project.OnTitleClick = e.parent, e.title
	project.Children = []menu.Item{beta, disabled, {Type: menu.Group, Key: key.String("group"), Label: content.Text("Group"), Children: []menu.Item{gamma}}}
	draft := menuAuditItem(id, "draft", "")
	draft.Label = menuAuditDraft("menu-inline-input")
	p := e.props(id)
	p.Ref, p.ID, p.Key = menu.NewRef(id), "", key.String("inline")
	p.Mode, p.Multiple = menu.Inline, true
	p.BindSelectedKeys, p.BindOpenKeys = state.Bind(selected), state.Bind(opened)
	p.Items = []menu.Item{alpha, project, {Type: menu.Divider, Key: key.String("divider"), Dashed: true}, draft}
	p.Style = semantic.Style{"width": "280px"}
	p.ClassNames = semantic.ClassNames{"itemContent": "menu-local-content"}
	if changed {
		p.InlineIndent = option.Some(16.0)
	}
	controlled := e.props("menu-controlled")
	controlled.Mode, controlled.SelectedKeys = menu.Inline, option.Some([]string{"alpha"})
	controlled.Style = semantic.Style{"width": "280px"}
	controlled.Items = []menu.Item{menuAuditItem("menu-controlled", "alpha", "Alpha"), menuAuditItem("menu-controlled", "beta", "Beta")}
	return antgo.Group(menu.New(p), menu.New(controlled))
}

func menuAuditHorizontal(e menuAuditEvents) templ.Component {
	const id = "menu-horizontal"
	items := []menu.Item{}
	for _, entry := range []struct{ key, label string }{{"alpha", "Navigation one"}, {"beta", "Navigation two"}, {"gamma", "Navigation three"}, {"delta", "Navigation four"}, {"epsilon", "Navigation five"}, {"draft", ""}} {
		item := menuAuditItem(id, entry.key, entry.label)
		item.OnClick = e.item
		if entry.key == "draft" {
			item.Label = menuAuditDraft("menu-horizontal-input")
		}
		items = append(items, item)
	}
	p := e.props(id)
	p.Mode, p.Items = menu.Horizontal, items
	p.Style = semantic.Style{"width": "100%"}
	return element.New("div", element.Props{ID: "menu-horizontal-host", Style: semantic.Style{"width": "min(72vw, 1000px)"}}, menu.New(p))
}

func menuAuditPopup(e menuAuditEvents) templ.Component {
	nodes := []templ.Component{}
	for _, trigger := range []menu.Trigger{menu.Hover, menu.Click} {
		id := "menu-" + string(trigger)
		tools := menuAuditItem(id, "tools", "Tools")
		tools.OnClick, tools.OnTitleClick = e.parent, e.title
		download, remove := menuAuditItem(id, "download", "Download"), menuAuditItem(id, "remove", "Remove")
		download.OnClick, remove.OnClick, remove.Danger = e.item, e.item, true
		tools.Children = []menu.Item{download, remove}
		p := e.props(id)
		p.Mode, p.TriggerSubMenuAction = menu.Vertical, trigger
		p.Items = []menu.Item{menuAuditItem(id, "home", "Home"), tools}
		p.Style = semantic.Style{"width": "240px"}
		if trigger == menu.Click {
			p.Theme = menu.Dark
		}
		nodes = append(nodes, menu.New(p))
	}
	return antgo.Group(nodes...)
}

func menuAuditCollapsed(e menuAuditEvents, collapsed state.Ref[bool]) templ.Component {
	controlled := e.props("menu-collapsed-controlled")
	controlled.Mode, controlled.InlineCollapsed = menu.Inline, option.Some(false)
	controlled.Style = semantic.Style{"width": "100%"}
	controlled.Items = []menu.Item{menuAuditItem("menu-collapsed-controlled", "controlled", "Controlled title")}
	controlled.Tooltip = tooltip.Props{Open: option.Some(true), OnOpenChange: e.tooltip}
	ordinary := e.props("menu-collapsed-default")
	ordinary.Mode, ordinary.InlineCollapsed = menu.Inline, option.Some(false)
	ordinary.Style = semantic.Style{"width": "100%"}
	ordinary.Items = []menu.Item{menuAuditItem("menu-collapsed-default", "ordinary", "Default title")}
	ordinary.Tooltip = tooltip.Props{OnOpenChange: e.tooltip}
	return layout.New(layout.Props{ID: "menu-collapsed-layout", Style: semantic.Style{"width": "320px"}}, layout.Sider(layout.SiderProps{ID: "menu-collapsed-sider", Bind: state.Bind(collapsed), Width: 240, CollapsedWidth: 80, Theme: layout.Light}, menu.New(controlled), menu.New(ordinary)))
}

// MenuAudit 提供真实模型、父 Region 和单份 Go 内容的原生对照场景。
func MenuAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	result := []Scenario{}
	for _, profile := range []string{"inline", "horizontal", "popup", "collapsed", "touch"} {
		e, err := menuAuditBindings(mux, app, profile)
		if err != nil {
			return nil, err
		}
		controls := []templ.Component{}
		var body templ.Component
		switch profile {
		case "inline":
			selected, opened := state.New("menu-selected", []string{"alpha"}), state.New("menu-opened", []string{"projects"})
			refresh, err := event.NewEndpoint[button.Click]("/actions/menu/inline/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("menu-inline-region", menuAuditInline(e, selected, opened, true))}}, nil
			}, event.WithRegions("menu-inline-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			body = antgo.Region("menu-inline-region", menuAuditInline(e, selected, opened, false))
			controls = append(controls, button.New(button.Props{ID: "menu-inline-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh")), button.New(button.Props{ID: "menu-inline-value", OnClick: event.Do[button.Click](state.Set(selected, []string{"gamma"}))}, antgo.Text("Select Gamma")), button.New(button.Props{ID: "menu-inline-focus", OnClick: event.Do[button.Click](menu.NewRef("menu-inline").Focus())}, antgo.Text("Focus")))
		case "collapsed":
			collapsed := state.New("menu-sider-collapsed", false)
			refreshSibling, err := event.NewEndpoint[button.Click]("/actions/menu/collapsed/sibling", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("menu-collapsed-sibling", element.New("p", element.Props{ID: "menu-sibling-text"}, antgo.Text("Sibling updated")))}}, nil
			}, event.WithRegions("menu-collapsed-sibling"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refreshSibling.Path(), app.EventHandler(refreshSibling))
			body = antgo.Group(menuAuditCollapsed(e, collapsed), antgo.Region("menu-collapsed-sibling", element.New("p", element.Props{ID: "menu-sibling-text"}, antgo.Text("Sibling initial"))))
			controls = append(controls, button.New(button.Props{ID: "menu-sider-collapse", OnClick: event.Do[button.Click](state.Set(collapsed, true))}, antgo.Text("Collapse")), button.New(button.Props{ID: "menu-sider-expand", OnClick: event.Do[button.Click](state.Set(collapsed, false))}, antgo.Text("Expand")), button.New(button.Props{ID: "menu-refresh-sibling", OnClick: refreshSibling.Binding()}, antgo.Text("Refresh sibling")))
		case "touch":
			const id = "menu-touch"
			nested := menuAuditItem(id, "nested", "Nested")
			leaf := menuAuditItem(id, "leaf", "Export")
			leaf.OnClick = e.item
			nested.Children = []menu.Item{leaf}
			tools := menuAuditItem(id, "tools", "More actions")
			tools.Children = []menu.Item{nested, menuAuditItem(id, "settings", "Settings")}
			p := e.props(id)
			p.Mode, p.TriggerSubMenuAction = menu.Horizontal, menu.Click
			p.Items = []menu.Item{menuAuditItem(id, "home", "Navigation home"), menuAuditItem(id, "files", "Recent files"), menuAuditItem(id, "draft", "Draft items"), tools}
			p.Style = semantic.Style{"width": "100%"}
			body = element.New("div", element.Props{ID: id + "-host", Style: semantic.Style{"width": "min(72vw, 1000px)"}}, menu.New(p))
		case "horizontal":
			body = menuAuditHorizontal(e)
		case "popup":
			destroy, err := event.NewEndpoint[button.Click]("/actions/menu/popup/destroy", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("menu-popup-region", antgo.Text("removed"))}}, nil
			}, event.WithRegions("menu-popup-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(destroy.Path(), app.EventHandler(destroy))
			body = antgo.Region("menu-popup-region", menuAuditPopup(e))
			controls = append(controls, button.New(button.Props{ID: "menu-popup-destroy", OnClick: destroy.Binding()}, antgo.Text("Remove menus")))
		}
		provider := config.Props{ID: "menu-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "menu-audit"}}, Menu: &config.MenuConfig{Config: semantic.Config{Class: "menu-provider"}}}
		if profile == "popup" {
			provider.Direction = config.RTL
		}
		result = append(result, Scenario{ID: "menu-" + profile + "-demo", Title: profile, Description: "Menu native layout, input and ownership", Content: config.Provider(provider, element.New("div", element.Props{ID: "menu-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "gap": "24px", "align-items": "flex-start"}}, body, antgo.Group(controls...))), Wide: true})
	}
	return result, nil
}
