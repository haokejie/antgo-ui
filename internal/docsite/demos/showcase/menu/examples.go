package menudemo

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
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
	"net/http"
	"slices"
	"strconv"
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

// Demo: inline-collapsed
func InlineCollapsed(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "menu-collapsed"
	var buttons [2]event.Binding[button.Click]
	render := func(i int) templ.Component {
		return flex.New(
			flex.Props{Orientation: flex.Vertical, Gap: "medium", Align: "start"},
			button.New(
				button.Props{Type: button.Primary, OnClick: buttons[1-i], Attrs: templ.Attributes{"aria-label": "Toggle menu"}},
				antgo.Text("☰"),
			),
			menu.New(menu.Props{
				Mode:                "inline",
				Theme:               "dark",
				DefaultOpenKeys:     option.Some([]string{"sub1"}),
				DefaultSelectedKeys: option.Some([]string{"1"}),
				InlineCollapsed:     option.Some(i == 1),
				Items:               collapsedItems(),
			}),
		)
	}
	for i := range 2 {
		binding, err := update(mux, app, id+strconv.Itoa(i), id, func(button.Click) templ.Component { return render(i) })
		if err != nil {
			return nil, err
		}
		buttons[i] = binding
	}
	return antgo.Region(id, render(0)), nil
}

// Demo: tooltip
func Tooltip(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type options struct {
		Collapsed bool `json:"collapsed"`
		Tooltip   bool `json:"tooltip"`
	}
	const id = "menu-tooltip"
	initial := options{Collapsed: false, Tooltip: true}
	preview := func(v options) templ.Component {
		var tip any = false
		if v.Tooltip {
			tip = tooltip.Props{Placement: "left"}
		}
		return menu.New(menu.Props{
			Mode:                "inline",
			Theme:               "dark",
			InlineCollapsed:     option.Some(v.Collapsed),
			Tooltip:             tip,
			DefaultSelectedKeys: option.Some([]string{"1"}),
			DefaultOpenKeys:     option.Some([]string{"sub1"}),
			Items:               collapsedItems(),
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
			form.Item(form.ItemProps{Name: form.Path("collapsed"), Label: "Collapse"}, switcher.New(switcher.Props{})),
			form.Item(
				form.ItemProps{Name: form.Path("tooltip"), Label: "Tooltip"},
				switcher.New(switcher.Props{CheckedChildren: antgo.Text("Tooltip On"), UncheckedChildren: antgo.Text("Tooltip Off")}),
			),
		),
		antgo.Region(id, preview(initial)),
	), nil
}

// Demo: sider-current
func SiderCurrent(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "menu-current"
	var changed event.Binding[menu.OpenChange]
	render := func(keys []string) templ.Component {
		return menu.New(menu.Props{
			Mode:                "inline",
			Style:               semantic.Style{"width": "256px"},
			DefaultSelectedKeys: option.Some([]string{"231"}),
			OpenKeys:            option.Some(keys),
			OnOpenChange:        changed,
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
		})
	}
	var err error
	changed, err = update(
		mux,
		app,
		id,
		id,
		func(keys menu.OpenChange) templ.Component {
			if len(keys) == 0 {
				return render([]string{})
			}
			last := keys[len(keys)-1]
			if last == "23" || last == "24" {
				return render([]string{"2", last})
			}
			return render([]string{last})
		},
	)
	if err != nil {
		return nil, err
	}
	return antgo.Region(id, render([]string{"2", "23"})), nil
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
