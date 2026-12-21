package menudemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/layout"
	"github.com/haokejie/antgo-ui/components/menu"
	"github.com/haokejie/antgo-ui/components/segmented"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/components/typography"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

// Demo: horizontal
func Horizontal() templ.Component {
	return menu.New(menu.Props{
		Mode:                "horizontal",
		DefaultSelectedKeys: option.Some([]string{"mail"}),
		Items: []menu.Item{
			{Label: content.Text("Navigation One"), Key: key.String("mail"), Icon: content.View(icons.MailOutlined())},
			{
				Label:    content.Text("Navigation Two"),
				Key:      key.String("app"),
				Icon:     content.View(icons.AppstoreOutlined()),
				Disabled: true,
			},
			{
				Label: content.Text("Navigation Three - Submenu"),
				Key:   key.String("SubMenu"),
				Icon:  content.View(icons.SettingOutlined()),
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
				Icon:  content.View(icons.MailOutlined()),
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
				Icon:  content.View(icons.AppstoreOutlined()),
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
				Icon:  content.View(icons.SettingOutlined()),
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
				Icon:  content.View(icons.MailOutlined()),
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
				Icon:  content.View(icons.AppstoreOutlined()),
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
				Icon:  content.View(icons.SettingOutlined()),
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
		{Key: key.String("1"), Icon: content.View(icons.PieChartOutlined()), Label: content.Text("Option 1")},
		{Key: key.String("2"), Icon: content.View(icons.DesktopOutlined()), Label: content.Text("Option 2")},
		{Key: key.String("3"), Icon: content.View(icons.ContainerOutlined()), Label: content.Text("Option 3")},
		{
			Key:   key.String("sub1"),
			Label: content.Text("Navigation One"),
			Icon:  content.View(icons.MailOutlined()),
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
			Icon:  content.View(icons.AppstoreOutlined()),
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

func collapsibleSider(collapsed state.Ref[bool], children ...templ.Component) templ.Component {
	return layout.Sider(layout.SiderProps{
		Width: 256, CollapsedWidth: 80, Collapsible: true, Trigger: content.Null(), Bind: state.Bind(collapsed),
	}, children...)
}

func toggleMenu(collapsed state.Ref[bool]) templ.Component {
	return button.New(button.Props{Type: button.Primary,
		OnClick: event.Do[button.Click](state.Toggle(collapsed)),
		Attrs:   templ.Attributes{"aria-label": "Toggle menu"},
	}, antgo.ShowWhen(state.Truth(collapsed), icons.MenuUnfoldOutlined()), antgo.ShowWhen(state.Not(collapsed), icons.MenuFoldOutlined()))
}

// Demo: inline-collapsed
func InlineCollapsed() templ.Component {
	collapsed := state.New("menu-collapsed", false)
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium", Align: "start"},
		toggleMenu(collapsed),
		collapsibleSider(collapsed, menu.New(menu.Props{
			ID: "menu-collapsed-items", Mode: menu.Inline, Theme: menu.Dark, Items: collapsedItems(),
			DefaultOpenKeys:     option.Some([]string{"sub1"}),
			DefaultSelectedKeys: option.Some([]string{"1"}),
		})))
}

// Demo: tooltip
func Tooltip() templ.Component {
	collapsed := state.New("menu-tooltip-collapse", false)
	enabled := state.New("menu-tooltip-enabled", true)
	selected := state.New("menu-tooltip-selected", []string{"1"})
	open := state.New("menu-tooltip-open", []string{"sub1"})
	preview := func(id string, tip any) templ.Component {
		return menu.New(menu.Props{
			ID: id, Mode: menu.Inline, Theme: menu.Dark, Items: collapsedItems(), Tooltip: tip,
			BindSelectedKeys: state.Bind(selected),
			BindOpenKeys:     state.Bind(open),
		})
	}
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium", Align: "start"},
		flex.New(flex.Props{Gap: "small", Align: "center"}, toggleMenu(collapsed),
			switcher.New(switcher.Props{Bind: state.Bind(enabled), CheckedChildren: antgo.Text("Tooltip On"), UncheckedChildren: antgo.Text("Tooltip Off")})),
		collapsibleSider(collapsed,
			antgo.ShowWhen(state.Truth(enabled), preview("menu-tooltip-items", tooltip.Props{Placement: tooltip.Left})),
			antgo.ShowWhen(state.Not(enabled), preview("menu-tooltip-off", false))))
}

// Demo: sider-current
func SiderCurrent() templ.Component {
	open := state.New("menu-current-open", []string{"2", "23"})
	keys := expr.Values()
	length := expr.Call("length", keys)
	last := expr.Get(keys, expr.Call("subtract", length, expr.Literal(1)))
	nested := expr.Call("includes", expr.Literal([]string{"23", "24"}), last)
	next := expr.If(expr.Call("less", length, expr.Literal(2)), keys, expr.If(nested, expr.Array(expr.Literal("2"), last), expr.Array(last)))
	changed := event.Do[menu.OpenChange](state.Update(open, next))
	return menu.New(menu.Props{
		Mode: menu.Inline, Style: semantic.Style{"width": "256px"},
		DefaultSelectedKeys: option.Some([]string{"231"}),
		BindOpenKeys:        state.Bind(open), OnOpenChange: changed,
		Items: []menu.Item{
			{
				Key:   key.String("1"),
				Icon:  content.View(icons.MailOutlined()),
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
				Icon:  content.View(icons.AppstoreOutlined()),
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
				Icon:  content.View(icons.SettingOutlined()),
				Label: content.Text("Navigation Three"),
				Children: []menu.Item{
					{Key: key.String("31"), Label: content.Text("Option 1")},
					{Key: key.String("32"), Label: content.Text("Option 2")},
					{Key: key.String("33"), Label: content.Text("Option 3")},
					{Key: key.String("34"), Label: content.Text("Option 4")},
				},
			},
		},
	})
}

// Demo: theme
func Theme() templ.Component {
	selected := state.New("menu-theme-selected", []string{"1"})
	open := state.New("menu-theme-open", []string{"sub1"})
	return choose(
		"menu-theme",
		[]string{"dark", "light"},
		func(value string) templ.Component {
			return menu.New(menu.Props{BindSelectedKeys: state.Bind(selected),
				Mode:  "inline",
				Theme: menu.Theme(value),

				BindOpenKeys: state.Bind(open),
				Style:        semantic.Style{"width": "256px"},
				Items: []menu.Item{
					{
						Key:   key.String("sub1"),
						Label: content.Text("Navigation One"),
						Icon:  content.View(icons.MailOutlined()),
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
						Icon:  content.View(icons.AppstoreOutlined()),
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
						Icon:  content.View(icons.SettingOutlined()),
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
func SubmenuTheme() templ.Component {
	selected := state.New("menu-subtheme-selected", []string{"1"})
	return choose(
		"menu-subtheme",
		[]string{"light", "dark"},
		func(value string) templ.Component {
			list := []menu.Item{{
				Key:   key.String("sub1"),
				Label: content.Text("Navigation One"),
				Icon:  content.View(icons.MailOutlined()),
				Theme: menu.Theme(value),
				Children: []menu.Item{
					{Key: key.String("1"), Label: content.Text("Option 1")},
					{Key: key.String("2"), Label: content.Text("Option 2")},
					{Key: key.String("3"), Label: content.Text("Option 3")},
					{Key: key.String("4"), Label: content.Text("Option 4")},
				},
			}}
			return menu.New(menu.Props{BindSelectedKeys: state.Bind(selected), Theme: "dark", Mode: "vertical", Style: semantic.Style{"width": "256px"}, Items: list})
		},
	)
}

// Demo: switch-mode
func SwitchMode() templ.Component {
	mode := state.New("menu-switch-mode", "inline")
	theme := state.New("menu-switch-theme", "light")
	selected := state.New("menu-switch-selected", []string{"1"})
	preview := func(layout, appearance string) templ.Component {
		return menu.New(menu.Props{
			Mode:             menu.Mode(layout),
			Theme:            menu.Theme(appearance),
			DefaultOpenKeys:  option.Some([]string{"sub1"}),
			BindSelectedKeys: state.Bind(selected),
			Style:            semantic.Style{"width": "256px"},
			Items: []menu.Item{
				{Key: key.String("1"), Icon: content.View(icons.MailOutlined()), Label: content.Text("Navigation One")},
				{Key: key.String("2"), Icon: content.View(icons.AppstoreOutlined()), Label: content.Text("Navigation Two")},
				{
					Key:   key.String("sub1"),
					Label: content.Text("Navigation Two"),
					Icon:  content.View(icons.AppstoreOutlined()),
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
					Icon:  content.View(icons.SettingOutlined()),
					Children: []menu.Item{
						{Key: key.String("7"), Label: content.Text("Option 7")},
						{Key: key.String("8"), Label: content.Text("Option 8")},
						{Key: key.String("9"), Label: content.Text("Option 9")},
						{Key: key.String("10"), Label: content.Text("Option 10")},
					},
				},
				{
					Key:  key.String("link"),
					Icon: content.View(icons.AppstoreOutlined()),
					Label: content.View(element.New(
						"a",
						element.Props{Attrs: templ.Attributes{"target": "_blank", "rel": "noopener noreferrer", "href": "https://ant.design"}},
						antgo.Text("Ant Design"),
					)),
				},
			},
		})
	}
	modes, themes := []string{"inline", "vertical"}, []string{"light", "dark"}
	list := []templ.Component{antgo.Text("Mode"), segmented.New(segmented.Props[string]{Bind: state.Bind(mode), Options: segmented.Values(modes...)}), antgo.Text("Theme"), segmented.New(segmented.Props[string]{Bind: state.Bind(theme), Options: segmented.Values(themes...)})}
	for _, layout := range modes {
		for _, appearance := range themes {
			match := state.All(state.Is(mode, layout), state.Is(theme, appearance))
			list = append(list, antgo.ShowWhen(match, preview(layout, appearance)))
		}
	}
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "small", Align: "start"}, list...)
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
			Style: semantic.Style{
				"height":        "auto",
				"line-height":   "var(--ant-line-height)",
				"padding-block": "var(--ant-padding-xs)",
				"white-space":   "normal",
			},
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

func choose(id string, choices []string, render func(string) templ.Component) templ.Component {
	selected := state.New(id, choices[0])
	controls := segmented.New(segmented.Props[string]{Options: segmented.Values(choices...), Bind: state.Bind(selected), Style: semantic.Style{"max-width": "100%", "overflow-x": "auto"}})
	list := []templ.Component{controls}
	for _, choice := range choices {
		list = append(list, antgo.ShowWhen(state.Is(selected, choice), render(choice)))
	}
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium", Align: "start"}, list...)
}
