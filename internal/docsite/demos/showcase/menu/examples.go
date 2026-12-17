package menudemo

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/layout"
	"github.com/haokejie/antgo-ui/components/menu"
	"github.com/haokejie/antgo-ui/components/segmented"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/components/typography"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"slices"
)

// Demo: horizontal
func Horizontal() templ.Component {
	return menu.New(menu.Props{
		Mode:                "horizontal",
		DefaultSelectedKeys: option.Some([]string{"mail"}),
		Items: []menu.Item{
			{Label: content.Text("Navigation One"), Key: key.String("mail"), Icon: content.Text("✉")},
			{
				Label:    content.Text("Navigation Two"),
				Key:      key.String("app"),
				Icon:     content.Text("▦"),
				Disabled: true,
			},
			{
				Label: content.Text("Navigation Three - Submenu"),
				Key:   key.String("SubMenu"),
				Icon:  content.Text("⚙"),
				Children: []menu.Item{
					{
						Type:  "group",
						Label: content.Text("Item 1"),
						Children: []menu.Item{
							{Label: content.Text("Option 1"), Key: key.String("setting:1")},
							{Label: content.Text("Option 2"), Key: key.String("setting:2")},
						},
					},
					{
						Type:  "group",
						Label: content.Text("Item 2"),
						Children: []menu.Item{
							{Label: content.Text("Option 3"), Key: key.String("setting:3")},
							{Label: content.Text("Option 4"), Key: key.String("setting:4")},
						},
					},
				},
			},
			{
				Key: key.String("alipay"),
				Label: content.View(element.New(
					"a",
					element.Props{Attrs: templ.Attributes{"target": "_blank", "rel": "noopener noreferrer", "href": "https://ant.design"}},
					antgo.Text("Navigation Four - Link"),
				)),
			},
		},
	})
}

// Demo: inline
func Inline() templ.Component {
	return menu.New(menu.Props{
		Mode:                "inline",
		DefaultSelectedKeys: option.Some([]string{"1"}),
		DefaultOpenKeys:     option.Some([]string{"sub1"}),
		Style:               semantic.Style{"width": "256px"},
		Items: []menu.Item{
			{
				Key:   key.String("sub1"),
				Label: content.Text("Navigation One"),
				Icon:  content.Text("✉"),
				Children: []menu.Item{
					{
						Key:   key.String("g1"),
						Label: content.Text("Item 1"),
						Type:  "group",
						Children: []menu.Item{
							{Key: key.String("1"), Label: content.Text("Option 1")},
							{Key: key.String("2"), Label: content.Text("Option 2")},
						},
					},
					{
						Key:   key.String("g2"),
						Label: content.Text("Item 2"),
						Type:  "group",
						Children: []menu.Item{
							{Key: key.String("3"), Label: content.Text("Option 3")},
							{Key: key.String("4"), Label: content.Text("Option 4")},
						},
					},
				},
			},
			{
				Key:   key.String("sub2"),
				Label: content.Text("Navigation Two"),
				Icon:  content.Text("▦"),
				Children: []menu.Item{
					{Key: key.String("5"), Label: content.Text("Option 5")},
					{Key: key.String("6"), Label: content.Text("Option 6")},
					{
						Key:   key.String("sub3"),
						Label: content.Text("Submenu"),
						Children: []menu.Item{
							{Key: key.String("7"), Label: content.Text("Option 7")},
							{Key: key.String("8"), Label: content.Text("Option 8")},
						},
					},
				},
			},
			{Type: "divider"},
			{
				Key:   key.String("sub4"),
				Label: content.Text("Navigation Three"),
				Icon:  content.Text("⚙"),
				Children: []menu.Item{
					{Key: key.String("9"), Label: content.Text("Option 9")},
					{Key: key.String("10"), Label: content.Text("Option 10")},
					{Key: key.String("11"), Label: content.Text("Option 11")},
					{Key: key.String("12"), Label: content.Text("Option 12")},
				},
			},
			{
				Key:   key.String("grp"),
				Label: content.Text("Group"),
				Type:  "group",
				Children: []menu.Item{
					{Key: key.String("13"), Label: content.Text("Option 13")},
					{Key: key.String("14"), Label: content.Text("Option 14")},
				},
			},
		},
	})
}

// Demo: vertical
func Vertical() templ.Component {
	return menu.New(menu.Props{
		Mode:  "vertical",
		Style: semantic.Style{"width": "256px"},
		Items: []menu.Item{
			{
				Key:   key.String("sub1"),
				Icon:  content.Text("✉"),
				Label: content.Text("Navigation One"),
				Children: []menu.Item{
					{
						Key:   key.String("1-1"),
						Label: content.Text("Item 1"),
						Type:  "group",
						Children: []menu.Item{
							{Key: key.String("1"), Label: content.Text("Option 1")},
							{Key: key.String("2"), Label: content.Text("Option 2")},
						},
					},
					{
						Key:   key.String("1-2"),
						Label: content.Text("Item 2"),
						Type:  "group",
						Children: []menu.Item{
							{Key: key.String("3"), Label: content.Text("Option 3")},
							{Key: key.String("4"), Label: content.Text("Option 4")},
						},
					},
				},
			},
			{
				Key:   key.String("sub2"),
				Icon:  content.Text("▦"),
				Label: content.Text("Navigation Two"),
				Children: []menu.Item{
					{Key: key.String("5"), Label: content.Text("Option 5")},
					{Key: key.String("6"), Label: content.Text("Option 6")},
					{
						Key:   key.String("sub3"),
						Label: content.Text("Submenu"),
						Children: []menu.Item{
							{Key: key.String("7"), Label: content.Text("Option 7")},
							{Key: key.String("8"), Label: content.Text("Option 8")},
						},
					},
				},
			},
			{
				Key:   key.String("sub4"),
				Label: content.Text("Navigation Three"),
				Icon:  content.Text("⚙"),
				Children: []menu.Item{
					{Key: key.String("9"), Label: content.Text("Option 9")},
					{Key: key.String("10"), Label: content.Text("Option 10")},
					{Key: key.String("11"), Label: content.Text("Option 11")},
					{Key: key.String("12"), Label: content.Text("Option 12")},
				},
			},
		},
	})
}

func collapsedItems() []menu.Item {
	return []menu.Item{
		{Key: key.String("1"), Icon: content.Text("◔"), Label: content.Text("Option 1")},
		{Key: key.String("2"), Icon: content.Text("▣"), Label: content.Text("Option 2")},
		{Key: key.String("3"), Icon: content.Text("▤"), Label: content.Text("Option 3")},
		{
			Key:   key.String("sub1"),
			Label: content.Text("Navigation One"),
			Icon:  content.Text("✉"),
			Children: []menu.Item{
				{Key: key.String("5"), Label: content.Text("Option 5")},
				{Key: key.String("6"), Label: content.Text("Option 6")},
				{Key: key.String("7"), Label: content.Text("Option 7")},
				{Key: key.String("8"), Label: content.Text("Option 8")},
			},
		},
		{
			Key:   key.String("sub2"),
			Label: content.Text("Navigation Two"),
			Icon:  content.Text("▦"),
			Children: []menu.Item{
				{Key: key.String("9"), Label: content.Text("Option 9")},
				{Key: key.String("10"), Label: content.Text("Option 10")},
				{
					Key:   key.String("sub3"),
					Label: content.Text("Submenu"),
					Children: []menu.Item{
						{Key: key.String("11"), Label: content.Text("Option 11")},
						{Key: key.String("12"), Label: content.Text("Option 12")},
					},
				},
			},
		},
	}
}

func collapsible(id string, collapsed state.Ref[bool], tip any) templ.Component {
	return layout.Sider(layout.SiderProps{
		Width: 256, CollapsedWidth: 80, Collapsible: true, Trigger: content.Null(), Bind: state.Bind(collapsed),
	}, menu.New(menu.Props{
		ID: id, Mode: menu.Inline, Theme: menu.Dark, Tooltip: tip,
		DefaultOpenKeys: option.Some([]string{"sub1"}), DefaultSelectedKeys: option.Some([]string{"1"}), Items: collapsedItems(),
	}))
}

func toggleMenu(collapsed state.Ref[bool]) templ.Component {
	return button.New(button.Props{Type: button.Primary,
		OnClick: event.Do[button.Click](state.Toggle(collapsed)),
		Attrs:   templ.Attributes{"aria-label": "Toggle menu"},
	}, antgo.Text("☰"))
}

// Demo: inline-collapsed
func InlineCollapsed() templ.Component {
	collapsed := state.New("menu-collapsed", false)
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium", Align: "start"},
		toggleMenu(collapsed), collapsible("menu-collapsed-items", collapsed, nil))
}

// Demo: tooltip
func Tooltip(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "menu-tooltip"
	collapsed := state.New("menu-tooltip-collapse", false)
	render := func(enabled bool) templ.Component {
		var tip any = false
		if enabled {
			tip = tooltip.Props{Placement: "left"}
		}
		return collapsible("menu-tooltip-items", collapsed, tip)
	}
	change, err := update(mux, app, id, id, func(e switcher.Change) templ.Component { return render(e.Checked) })
	if err != nil {
		return nil, err
	}
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium", Align: "start"},
		flex.New(flex.Props{Gap: "small", Align: "center"}, toggleMenu(collapsed),
			switcher.New(switcher.Props{DefaultChecked: option.Some(true), OnChange: change, CheckedChildren: antgo.Text("Tooltip On"), UncheckedChildren: antgo.Text("Tooltip Off")})),
		antgo.Region(id, render(true))), nil
}

// Demo: sider-current
func SiderCurrent(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	open := state.New("menu-current-open", []string{"2", "23"})
	changed, err := event.NewEndpoint[menu.OpenChange]("/actions/showcase/menu-current", func(_ context.Context, keys menu.OpenChange) (event.Result, error) {
		if len(keys) < 2 {
			return event.Result{}, nil
		}
		last := keys[len(keys)-1]
		next := []string{last}
		if last == "23" || last == "24" {
			next = []string{"2", last}
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(open, next))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(changed.Path(), app.EventHandler(changed))
	return menu.New(menu.Props{
		Mode: menu.Inline, Style: semantic.Style{"width": "256px"},
		DefaultSelectedKeys: option.Some([]string{"231"}),
		BindOpenKeys:        state.Bind(open), OnOpenChange: changed.Binding(),
		Items: []menu.Item{
			{
				Key:   key.String("1"),
				Icon:  content.Text("✉"),
				Label: content.Text("Navigation One"),
				Children: []menu.Item{
					{Key: key.String("11"), Label: content.Text("Option 1")},
					{Key: key.String("12"), Label: content.Text("Option 2")},
					{Key: key.String("13"), Label: content.Text("Option 3")},
					{Key: key.String("14"), Label: content.Text("Option 4")},
				},
			},
			{
				Key:   key.String("2"),
				Icon:  content.Text("▦"),
				Label: content.Text("Navigation Two"),
				Children: []menu.Item{
					{Key: key.String("21"), Label: content.Text("Option 1")},
					{Key: key.String("22"), Label: content.Text("Option 2")},
					{
						Key:   key.String("23"),
						Label: content.Text("Submenu"),
						Children: []menu.Item{
							{Key: key.String("231"), Label: content.Text("Option 1")},
							{Key: key.String("232"), Label: content.Text("Option 2")},
							{Key: key.String("233"), Label: content.Text("Option 3")},
						},
					},
					{
						Key:   key.String("24"),
						Label: content.Text("Submenu 2"),
						Children: []menu.Item{
							{Key: key.String("241"), Label: content.Text("Option 1")},
							{Key: key.String("242"), Label: content.Text("Option 2")},
							{Key: key.String("243"), Label: content.Text("Option 3")},
						},
					},
				},
			},
			{
				Key:   key.String("3"),
				Icon:  content.Text("⚙"),
				Label: content.Text("Navigation Three"),
				Children: []menu.Item{
					{Key: key.String("31"), Label: content.Text("Option 1")},
					{Key: key.String("32"), Label: content.Text("Option 2")},
					{Key: key.String("33"), Label: content.Text("Option 3")},
					{Key: key.String("34"), Label: content.Text("Option 4")},
				},
			},
		},
	}), nil
}

// Demo: theme
func Theme(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return choose(
		mux,
		app,
		"menu-theme",
		[]string{"dark", "light"},
		func(value string) templ.Component {
			return menu.New(menu.Props{
				Mode:                "inline",
				Theme:               menu.Theme(value),
				DefaultSelectedKeys: option.Some([]string{"1"}),
				DefaultOpenKeys:     option.Some([]string{"sub1"}),
				Style:               semantic.Style{"width": "256px"},
				Items: []menu.Item{
					{
						Key:   key.String("sub1"),
						Label: content.Text("Navigation One"),
						Icon:  content.Text("✉"),
						Children: []menu.Item{
							{Key: key.String("1"), Label: content.Text("Option 1")},
							{Key: key.String("2"), Label: content.Text("Option 2")},
							{Key: key.String("3"), Label: content.Text("Option 3")},
							{Key: key.String("4"), Label: content.Text("Option 4")},
						},
					},
					{
						Key:   key.String("sub2"),
						Label: content.Text("Navigation Two"),
						Icon:  content.Text("▦"),
						Children: []menu.Item{
							{Key: key.String("5"), Label: content.Text("Option 5")},
							{Key: key.String("6"), Label: content.Text("Option 6")},
							{
								Key:   key.String("sub3"),
								Label: content.Text("Submenu"),
								Children: []menu.Item{
									{Key: key.String("7"), Label: content.Text("Option 7")},
									{Key: key.String("8"), Label: content.Text("Option 8")},
								},
							},
						},
					},
					{
						Key:   key.String("sub4"),
						Label: content.Text("Navigation Three"),
						Icon:  content.Text("⚙"),
						Children: []menu.Item{
							{Key: key.String("9"), Label: content.Text("Option 9")},
							{Key: key.String("10"), Label: content.Text("Option 10")},
							{Key: key.String("11"), Label: content.Text("Option 11")},
							{Key: key.String("12"), Label: content.Text("Option 12")},
						},
					},
				},
			})
		},
	)
}

// Demo: submenu-theme
func SubmenuTheme(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return choose(
		mux,
		app,
		"menu-subtheme",
		[]string{"light", "dark"},
		func(value string) templ.Component {
			list := []menu.Item{{
				Key:   key.String("sub1"),
				Label: content.Text("Navigation One"),
				Icon:  content.Text("✉"),
				Theme: menu.Theme(value),
				Children: []menu.Item{
					{Key: key.String("1"), Label: content.Text("Option 1")},
					{Key: key.String("2"), Label: content.Text("Option 2")},
					{Key: key.String("3"), Label: content.Text("Option 3")},
					{Key: key.String("4"), Label: content.Text("Option 4")},
				},
			}}
			return menu.New(menu.Props{Theme: "dark", Mode: "vertical", Style: semantic.Style{"width": "256px"}, Items: list})
		},
	)
}

// Demo: switch-mode
func SwitchMode(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type options struct {
		Mode  string `json:"mode"`
		Theme string `json:"theme"`
	}
	const id = "menu-switch"
	initial := options{Mode: "inline", Theme: "light"}
	preview := func(v options) templ.Component {
		return menu.New(menu.Props{
			Mode:                menu.Mode(v.Mode),
			Theme:               menu.Theme(v.Theme),
			DefaultOpenKeys:     option.Some([]string{"sub1"}),
			DefaultSelectedKeys: option.Some([]string{"1"}),
			Style:               semantic.Style{"width": "256px"},
			Items: []menu.Item{
				{Key: key.String("1"), Icon: content.Text("✉"), Label: content.Text("Navigation One")},
				{Key: key.String("2"), Icon: content.Text("◇"), Label: content.Text("Navigation Two")},
				{
					Key:   key.String("sub1"),
					Label: content.Text("Navigation Two"),
					Icon:  content.Text("▦"),
					Children: []menu.Item{
						{Key: key.String("3"), Label: content.Text("Option 3")},
						{Key: key.String("4"), Label: content.Text("Option 4")},
						{
							Key:   key.String("sub1-2"),
							Label: content.Text("Submenu"),
							Children: []menu.Item{
								{Key: key.String("5"), Label: content.Text("Option 5")},
								{Key: key.String("6"), Label: content.Text("Option 6")},
							},
						},
					},
				},
				{
					Key:   key.String("sub2"),
					Label: content.Text("Navigation Three"),
					Icon:  content.Text("⚙"),
					Children: []menu.Item{
						{Key: key.String("7"), Label: content.Text("Option 7")},
						{Key: key.String("8"), Label: content.Text("Option 8")},
						{Key: key.String("9"), Label: content.Text("Option 9")},
						{Key: key.String("10"), Label: content.Text("Option 10")},
					},
				},
				{
					Key:  key.String("link"),
					Icon: content.Text("◇"),
					Label: content.View(element.New(
						"a",
						element.Props{Attrs: templ.Attributes{"target": "_blank", "rel": "noopener noreferrer", "href": "https://ant.design"}},
						antgo.Text("Ant Design"),
					)),
				},
			},
		})
	}
	change, err := event.NewEndpoint[form.ValuesChange](
		"/actions/showcase/"+id,
		func(_ context.Context, e form.ValuesChange) (event.Result, error) {
			var values options
			if err := e.AllValues.Decode(&values); err != nil {
				return event.Result{}, err
			}
			return event.Result{Fragments: []event.Fragment{event.Replace(id, preview(values))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return antgo.Group(
		form.New(
			form.Props[options]{
				Layout:         "vertical",
				Ref:            form.NewRef(id+"-controls", option.Some(initial)),
				OnValuesChange: change.Binding(),
			},
			form.Item(
				form.ItemProps{Name: form.Path("mode"), Label: "Mode"},
				segmented.New(segmented.Props[string]{
					Style:   semantic.Style{"max-width": "100%", "overflow-x": "auto"},
					Options: []segmented.Option[string]{{Value: "inline", Label: content.Text("inline")}, {Value: "vertical", Label: content.Text("vertical")}},
				}),
			),
			form.Item(
				form.ItemProps{Name: form.Path("theme"), Label: "Theme"},
				segmented.New(segmented.Props[string]{
					Style:   semantic.Style{"max-width": "100%", "overflow-x": "auto"},
					Options: []segmented.Option[string]{{Value: "light", Label: content.Text("light")}, {Value: "dark", Label: content.Text("dark")}},
				}),
			),
		),
		antgo.Region(id, preview(initial)),
	), nil
}

// Demo: style-class
func StyleClass() templ.Component {
	list := []menu.Item{
		{
			Key:   key.String("SubMenu"),
			Label: content.Text("Navigation One"),
			Children: []menu.Item{
				{
					Key:   key.String("g1"),
					Label: content.Text("Item 1"),
					Type:  "group",
					Children: []menu.Item{
						{Key: key.String("1"), Label: content.Text("Option 1")},
						{Key: key.String("2"), Label: content.Text("Option 2")},
					},
				},
			},
		},
		{Key: key.String("mail"), Label: content.Text("Navigation Two")},
	}
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		menu.New(menu.Props{
			Items: list,
			Styles: semantic.Styles{
				"root": {"border": "1px solid #f0f0f0", "padding": "8px", "border-radius": "4px"},
				"item": {"color": "#1677ff"},
			},
		}),
		menu.New(menu.Props{
			Mode:  "inline",
			Items: list,
			ResolveSemantic: func(info semantic.Info) semantic.Slots {
				return semantic.Slots{Styles: semantic.Styles{"root": {"background-color": "rgba(240,249,255,.6)"}}}
			},
		}),
	)
}

// Demo: custom-popup-render
func CustomPopupRender() templ.Component {
	entry := func(label, description string) menu.Item {
		return menu.Item{
			Key: key.String(label),
			Label: content.View(flex.New(
				flex.Props{Orientation: flex.Vertical},
				antgo.Text(label),
				typography.Text(typography.TextProps{Type: "secondary"}, antgo.Text(description)),
			)),
		}
	}
	return menu.New(menu.Props{
		Mode: "horizontal",
		Items: []menu.Item{
			{Key: key.String("home"), Label: content.Text("Home")},
			{
				Key:   key.String("products"),
				Label: content.Text("Products"),
				Children: []menu.Item{
					entry("Getting Started", "Quick start guide and learn the basics."),
					entry("Components", "Explore our component library."),
					entry("Templates", "Ready-to-use template designs."),
				},
			},
			{
				Key:      key.String("resources"),
				Label:    content.Text("Resources"),
				Children: []menu.Item{entry("Blog", "Latest updates and articles."), entry("Community", "Join our developer community.")},
			},
		},
		PopupRender: func(origin content.Node, info menu.PopupInfo) content.Node {
			return content.View(element.New(
				"div",
				element.Props{Style: semantic.Style{
					"background": "var(--ant-color-bg-elevated)",
					"padding":    "16px",
					"box-shadow": "var(--ant-box-shadow-secondary)",
				}},
				typography.Title(typography.TitleProps{Level: option.Some(3.0)}, antgo.Text(info.Item.Label.TextValue())),
				origin.Component(),
			))
		},
	})
}

func choose(mux *http.ServeMux, app *antgo.App, id string, choices []string, render func(string) templ.Component) (templ.Component, error) {
	var options []segmented.Option[string]
	for _, label := range choices {
		options = append(options, segmented.Option[string]{Label: content.Text(label), Value: label})
	}
	change, err := event.NewEndpoint[string](
		"/actions/showcase/"+id,
		func(_ context.Context, value string) (event.Result, error) {
			if !slices.Contains(choices, value) {
				return event.Result{}, errors.New("unknown option")
			}
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(value))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		segmented.New(segmented.Props[string]{
			Options:  options,
			OnChange: change.Binding(),
			Style:    semantic.Style{"max-width": "100%", "overflow-x": "auto"},
		}),
		antgo.Region(id, render(choices[0])),
	), nil
}

func update[E any](mux *http.ServeMux, app *antgo.App, path, id string, render func(E) templ.Component) (event.Binding[E], error) {
	endpoint, err := event.NewEndpoint[E](
		"/actions/showcase/"+path,
		func(_ context.Context, e E) (event.Result, error) {
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(e))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return event.Binding[E]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}
