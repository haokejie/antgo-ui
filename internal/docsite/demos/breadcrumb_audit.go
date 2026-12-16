package demos

import (
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/breadcrumb"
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
	"github.com/haokejie/antgo-ui/theme"
	"net/http"

	"github.com/a-h/templ"
)

type breadcrumbAuditEvents struct {
	link       event.Binding[event.DOMEvent]
	item, menu event.Binding[menu.Info]
	open       event.Binding[dropdown.OpenChange]
}

func breadcrumbAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T]("/events/breadcrumb/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}
func breadcrumbAuditItem(label, path, name string, e breadcrumbAuditEvents) breadcrumb.ItemType {
	return breadcrumb.ItemType{Key: key.String(name), Title: label, Path: option.Some(path), Attrs: templ.Attributes{"data-audit-link": name}, OnClick: e.link, ClickOptions: breadcrumb.ClickOptions{PreventDefault: true}}
}
func breadcrumbAuditModern(e breadcrumbAuditEvents) templ.Component {
	items := []breadcrumb.ItemType{
		breadcrumbAuditItem("Home", "/home", "home", e),
		breadcrumbAuditItem("User :id / :zero", "/:id", "user", e),
		{Key: key.String("explicit"), Type: "separator", Separator: content.Text("•")},
		{Key: key.String("array"), Title: []any{"Array ", 0}, Path: option.Some(":tab"), Class: "record-link", Attrs: templ.Attributes{"data-audit-link": "array"}, OnClick: e.link, ClickOptions: breadcrumb.ClickOptions{PreventDefault: true}},
		{Key: key.String("end"), Title: "Finish", Href: option.Some(""), Attrs: templ.Attributes{"data-audit-link": "end"}, OnClick: e.link, ClickOptions: breadcrumb.ClickOptions{PreventDefault: true}},
	}
	return breadcrumb.New(breadcrumb.Props{ID: "breadcrumb-modern", PrefixCls: "local-crumb", Class: "caller-root", RootClass: "root-extra", Items: items, Params: map[string]any{"id": "Ada", "zero": 0, "tab": "details"}, ParamOrder: []string{"id", "zero", "tab"}, Separator: content.Text("|"), ClassNames: semantic.ClassNames{"root": "local-root", "item": "local-item", "separator": "local-separator"}, Styles: semantic.Styles{"root": {"color": "rgb(35, 45, 55)"}, "item": {"font-weight": "500"}, "separator": {"color": "rgb(125, 55, 95)"}}, Attrs: templ.Attributes{"aria-label": "Audit trail", "data-audit-root": "modern"}})
}
func breadcrumbAuditLegacy(e breadcrumbAuditEvents) templ.Component {
	legacy := breadcrumb.New(breadcrumb.Props{ID: "breadcrumb-legacy", Separator: content.Text("›")}, breadcrumb.Fragment(
		breadcrumb.Item(breadcrumb.ItemProps{Href: option.Some("#/legacy"), Attrs: templ.Attributes{"data-audit-link": "legacy"}, OnClick: e.link, ClickOptions: breadcrumb.ClickOptions{PreventDefault: true}}, antgo.Text("Legacy")),
		breadcrumb.Separator(breadcrumb.SeparatorProps{}, antgo.Text("+")),
		breadcrumb.Item(breadcrumb.ItemProps{Title: content.Number(0)}),
		breadcrumb.Item(breadcrumb.ItemProps{}, element.New("strong", element.Props{ID: "breadcrumb-current"}, antgo.Text("Current"))),
	))
	routes := breadcrumb.New(breadcrumb.Props{ID: "breadcrumb-routes", Params: map[string]any{"id": "Ada"}, Routes: []breadcrumb.ItemType{
		{Path: option.Some("/root"), BreadcrumbName: option.Some("Root"), Attrs: templ.Attributes{"data-audit-link": "route-root"}, OnClick: e.link, ClickOptions: breadcrumb.ClickOptions{PreventDefault: true}},
		{Path: option.Some(":id"), BreadcrumbName: option.Some("Old :id"), Title: "Modern title", Children: []breadcrumb.ItemType{{Key: key.String("nested"), Path: option.Some("/nested"), BreadcrumbName: option.Some("Nested")}}, DropdownProps: &dropdown.Props{Trigger: []dropdown.Trigger{dropdown.Click}, TransitionName: option.Some("")}},
	}})
	return antgo.Group(legacy, routes)
}
func breadcrumbAuditMenu(e breadcrumbAuditEvents, updated bool) templ.Component {
	label := "Orders"
	if updated {
		label = "Revised orders"
	}
	items := []breadcrumb.MenuItem{
		{Item: menu.Item{Key: key.String("download"), Label: content.Text("Download"), Attrs: templ.Attributes{"id": "breadcrumb-download", "data-audit-menu": "download"}, OnClick: e.item}, Title: content.Text("Ignored title"), Path: "/download"},
		{Item: menu.Item{Key: key.String("disabled"), Disabled: true, Attrs: templ.Attributes{"id": "breadcrumb-disabled", "data-audit-menu": "disabled"}}, Title: content.Text("Disabled")},
		{Item: menu.Item{Key: key.String("zero"), Label: content.Number(0), Attrs: templ.Attributes{"id": "breadcrumb-zero", "data-audit-menu": "zero"}, OnClick: e.item}, Title: content.Text("Ignored zero")},
	}
	return breadcrumb.New(breadcrumb.Props{ID: "breadcrumb-menu", Key: key.String("breadcrumb-menu"), Items: []breadcrumb.ItemType{
		breadcrumbAuditItem("Home", "/home", "menu-home", e),
		{Key: key.String("orders"), Title: label, Path: option.Some("orders"), Attrs: templ.Attributes{"data-audit-link": "orders"}, Menu: &breadcrumb.Menu{Props: menu.Props{ID: "breadcrumb-options", OnClick: e.menu}, Items: items}, DropdownProps: &dropdown.Props{ID: "breadcrumb-dropdown", Trigger: []dropdown.Trigger{dropdown.Click}, TransitionName: option.Some(""), OnOpenChange: e.open}},
		{Key: key.String("draft"), Title: content.View(input.New(input.Props{ID: "breadcrumb-draft", Key: key.String("breadcrumb-draft"), DefaultValue: option.Some("draft"), Style: semantic.Style{"width": "140px"}}))},
	}})
}

// BreadcrumbAudit集中验证链接、旧声明和真实Dropdown/Go输入组合。
func BreadcrumbAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scenes := []Scenario{}
	for _, profile := range []string{"modern", "legacy", "menu", "themed"} {
		var e breadcrumbAuditEvents
		var err error
		if e.link, err = breadcrumbAuditEndpoint[event.DOMEvent](mux, app, profile, "link"); err != nil {
			return nil, err
		}
		if e.item, err = breadcrumbAuditEndpoint[menu.Info](mux, app, profile, "item"); err != nil {
			return nil, err
		}
		if e.menu, err = breadcrumbAuditEndpoint[menu.Info](mux, app, profile, "menu"); err != nil {
			return nil, err
		}
		if e.open, err = breadcrumbAuditEndpoint[dropdown.OpenChange](mux, app, profile, "open"); err != nil {
			return nil, err
		}
		var body templ.Component
		switch profile {
		case "modern":
			body = breadcrumbAuditModern(e)
		case "legacy":
			body = breadcrumbAuditLegacy(e)
		case "themed":
			body = antgo.Group(
				breadcrumbAuditMenu(e, false),
				button.New(button.Props{ID: "breadcrumb-theme", OnClick: event.Do[button.Click](config.SetTheme("breadcrumb-themed-scope", theme.Config{
					Algorithm:  []theme.Algorithm{theme.DarkAlgorithm, theme.CompactAlgorithm},
					Components: map[string]theme.Component{"Breadcrumb": {Token: theme.Token{"linkColor": "#b37feb", "separatorColor": "#95de64"}}},
				}))}, antgo.Text("Change theme")),
			)
		case "menu":
			endpoint, err := event.NewEndpoint[button.Click]("/actions/breadcrumb/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("breadcrumb-audit-region", breadcrumbAuditMenu(e, true))}}, nil
			}, event.WithRegions("breadcrumb-audit-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
			body = antgo.Group(antgo.Region("breadcrumb-audit-region", breadcrumbAuditMenu(e, false)), button.New(button.Props{ID: "breadcrumb-refresh", OnClick: endpoint.Binding()}, antgo.Text("Refresh")))
		}
		provider := config.Props{ID: "breadcrumb-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "breadcrumb-audit"}}, Breadcrumb: &config.BreadcrumbConfig{Config: semantic.Config{Class: "breadcrumb-provider", ClassNames: semantic.ClassNames{"item": "provider-item"}, Styles: semantic.Styles{"separator": {"margin-inline": "10px"}}}, Separator: content.Text("/")}}
		if profile == "themed" {
			provider.PrefixCls = "local"
		}
		scenes = append(scenes, Scenario{ID: "breadcrumb-" + profile + "-demo", Title: profile, Description: "Breadcrumb链接、旧接口与菜单组合", Wide: true, Content: config.Provider(provider, element.New("div", element.Props{ID: "breadcrumb-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "gap": "20px", "width": "680px", "max-width": "100%"}}, body))})
	}
	return scenes, nil
}
