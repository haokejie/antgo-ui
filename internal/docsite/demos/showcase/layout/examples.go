package layoutdemo

import (
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/breadcrumb"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/layout"
	"github.com/haokejie/antgo-ui/components/menu"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"strconv"
	"time"
)

// Demo: basic
func Basic() templ.Component {
	header := layout.Header(
		layout.PartProps{Style: semantic.Style{
			"text-align":  "center",
			"background":  "#4096ff",
			"color":       "white",
			"height":      "64px",
			"line-height": "64px",
			"padding":     "0",
		}},
		antgo.Text("Header"),
	)
	body := layout.Content(
		layout.PartProps{Style: semantic.Style{
			"text-align":  "center",
			"background":  "#0958d9",
			"color":       "white",
			"min-height":  "120px",
			"line-height": "120px",
		}},
		antgo.Text("Content"),
	)
	footer := layout.Footer(
		layout.PartProps{Style: semantic.Style{"text-align": "center", "background": "#4096ff", "color": "white"}},
		antgo.Text("Footer"),
	)
	sider := layout.Sider(
		layout.SiderProps{
			Width: "25%",
			Style: semantic.Style{"text-align": "center", "background": "#1677ff", "color": "white", "line-height": "120px"},
		},
		antgo.Text("Sider"),
	)
	box := layout.Props{Style: semantic.Style{"border-radius": "8px", "overflow": "hidden", "flex": "1 1 42%", "min-width": "220px"}}
	return flex.New(
		flex.Props{Gap: "medium", Wrap: true},
		layout.New(box, header, body, footer),
		layout.New(box, header, layout.New(layout.Props{}, sider, body), footer),
		layout.New(box, header, layout.New(layout.Props{}, body, sider), footer),
		layout.New(box, sider, layout.New(layout.Props{}, header, body, footer)),
	)
}

func navigation(n int, mode menu.Mode) templ.Component {
	var items []menu.Item
	for i := range n {
		label := strconv.Itoa(i + 1)
		item := menu.Item{Key: key.String(label), Label: content.Text("nav " + label)}
		if mode == menu.Inline {
			item.Icon = content.View([]icons.Component{icons.UserOutlined, icons.VideoCameraOutlined, icons.UploadOutlined, icons.BarChartOutlined}[i%4]())
		}
		items = append(items, item)
	}
	return menu.New(menu.Props{Mode: mode, Theme: "dark", DefaultSelectedKeys: option.Some([]string{"2"}), Items: items})
}

func foot() templ.Component {
	return layout.Footer(
		layout.PartProps{Style: semantic.Style{"text-align": "center"}},
		antgo.Text(fmt.Sprintf("Ant Design ©%d Created by Ant UED", time.Now().Year())),
	)
}

func path() templ.Component {
	return breadcrumb.New(breadcrumb.Props{
		Style: semantic.Style{"margin": "16px 0"},
		Items: []breadcrumb.ItemType{{Title: "Home"}, {Title: "List"}, {Title: "App"}},
	})
}

func area(text string, height string) templ.Component {
	return layout.Content(
		layout.PartProps{Style: semantic.Style{
			"min-height":    height,
			"background":    "var(--ant-color-bg-container)",
			"padding":       "24px",
			"border-radius": "8px",
		}},
		antgo.Text(text),
	)
}

func head(count int) templ.Component {
	return layout.Header(
		layout.PartProps{Style: semantic.Style{"display": "flex", "align-items": "center", "padding-inline": "24px"}},
		element.New(
			"div",
			element.Props{Style: semantic.Style{
				"width":             "100px",
				"height":            "32px",
				"margin-inline-end": "16px",
				"background":        "#ffffff40",
				"border-radius":     "6px",
			}},
		),
		element.New("div", element.Props{Style: semantic.Style{"flex": "1", "min-width": "0"}}, navigation(count, menu.Horizontal)),
	)
}

// Demo: top
func Top() templ.Component {
	return layout.New(
		layout.Props{},
		head(15),
		layout.Content(layout.PartProps{Style: semantic.Style{"padding-inline": "24px"}}, path(), area("Content", "280px")),
		foot(),
	)
}

func subnav() templ.Component {
	var items []menu.Item
	for i := range 3 {
		var options []menu.Item
		for j := range 4 {
			label := fmt.Sprintf("option%d", 4*i+j+1)
			options = append(options, menu.Item{Key: key.String(label), Label: content.Text(label)})
		}
		label := "sub" + strconv.Itoa(i+1)
		items = append(items, menu.Item{
			Key:      key.String(label),
			Label:    content.Text(label),
			Icon:     content.View([]icons.Component{icons.UserOutlined, icons.LaptopOutlined, icons.NotificationOutlined}[i]()),
			Children: options,
		})
	}
	return layout.Sider(
		layout.SiderProps{Theme: "light", Width: 200},
		menu.New(menu.Props{
			Mode:                "inline",
			Items:               items,
			DefaultOpenKeys:     option.Some([]string{"sub1"}),
			DefaultSelectedKeys: option.Some([]string{"option1"}),
		}),
	)
}

// Demo: top-side
func TopSide() templ.Component {
	return layout.New(
		layout.Props{},
		head(3),
		layout.Content(
			layout.PartProps{Style: semantic.Style{"padding-inline": "24px"}},
			path(),
			layout.New(layout.Props{}, subnav(), area("Content", "280px")),
		),
		foot(),
	)
}

// Demo: top-side-2
func TopSide2() templ.Component {
	return layout.New(
		layout.Props{},
		head(3),
		layout.New(
			layout.Props{},
			subnav(),
			layout.New(layout.Props{Style: semantic.Style{"padding": "0 24px 24px"}}, path(), area("Content", "280px")),
		),
	)
}

// Demo: side
func Side() templ.Component {
	items := []menu.Item{
		{Key: key.String("1"), Icon: content.View(icons.PieChartOutlined()), Label: content.Text("Option 1")},
		{Key: key.String("2"), Icon: content.View(icons.DesktopOutlined()), Label: content.Text("Option 2")},
	}
	for _, group := range [][]string{{"User", "Tom", "Bill", "Alex"}, {"Team", "Team 1", "Team 2"}, {"Files"}} {
		item := menu.Item{Key: key.String(group[0]), Icon: content.View(icons.FileOutlined()), Label: content.Text(group[0])}
		for _, name := range group[1:] {
			item.Children = append(item.Children, menu.Item{Key: key.String(name), Label: content.Text(name)})
		}
		items = append(items, item)
	}
	return layout.New(
		layout.Props{},
		layout.Sider(
			layout.SiderProps{Collapsible: true},
			menu.New(menu.Props{Mode: "inline", Theme: "dark", Items: items, DefaultSelectedKeys: option.Some([]string{"1"})}),
		),
		layout.New(
			layout.Props{Style: semantic.Style{"padding": "16px"}},
			breadcrumb.New(breadcrumb.Props{Items: []breadcrumb.ItemType{{Title: "User"}, {Title: "Bill"}}}),
			area("Bill is a cat.", "300px"),
			foot(),
		),
	)
}

// Demo: custom-trigger
func CustomTrigger() templ.Component {
	collapsed := state.New("layout-collapse", false)
	return layout.New(
		layout.Props{},
		layout.Sider(
			layout.SiderProps{Bind: state.Bind(collapsed), Collapsible: true, Trigger: content.Null()},
			navigation(3, menu.Inline),
		),
		layout.New(
			layout.Props{},
			layout.Header(
				layout.PartProps{Style: semantic.Style{"padding": "0", "background": "var(--ant-color-bg-container)"}},
				button.New(
					button.Props{
						Type:    button.Text,
						OnClick: event.Do[button.Click](state.Toggle(collapsed)),
						Attrs:   templ.Attributes{"aria-label": "Toggle sider"},
					},
					antgo.ShowWhen(state.Truth(collapsed), icons.MenuUnfoldOutlined()), antgo.ShowWhen(state.Not(collapsed), icons.MenuFoldOutlined()),
				),
			),
			area("Content", "280px"),
		),
	)
}

// Demo: collapsible-overlay
func CollapsibleOverlay() templ.Component {
	return layout.New(
		layout.Props{Style: semantic.Style{"position": "relative", "min-height": "360px"}},
		layout.Sider(
			layout.SiderProps{
				Collapsible:    true,
				CollapsedWidth: 0,
				Style:          semantic.Style{"position": "absolute", "inset": "0 auto 0 0", "z-index": "10"},
			},
			navigation(4, menu.Inline),
		),
		layout.New(
			layout.Props{Style: semantic.Style{"padding": "24px 16px 0"}},
			area("Content keeps its full width when the sider overlays it.", "240px"),
			foot(),
		),
	)
}

// Demo: responsive
func Responsive() templ.Component {
	return layout.New(
		layout.Props{},
		layout.Sider(layout.SiderProps{Breakpoint: layout.LG, CollapsedWidth: 0}, navigation(4, menu.Inline)),
		layout.New(layout.Props{}, layout.Header(layout.PartProps{}), area("Content", "360px"), foot()),
	)
}

// Demo: fixed
func Fixed() templ.Component {
	return layout.New(
		layout.Props{Style: semantic.Style{"height": "380px", "overflow": "auto"}},
		layout.Header(
			layout.PartProps{Style: semantic.Style{"position": "sticky", "top": "0", "z-index": "1"}},
			navigation(3, menu.Horizontal),
		),
		path(),
		area("Content", "1200px"),
		foot(),
	)
}

// Demo: fixed-sider
func FixedSider() templ.Component {
	return layout.New(
		layout.Props{HasSider: option.Some(true), Style: semantic.Style{"height": "380px", "overflow": "auto"}},
		layout.Sider(
			layout.SiderProps{Style: semantic.Style{"overflow": "auto", "position": "sticky", "top": "0", "height": "380px"}},
			navigation(8, menu.Inline),
		),
		layout.New(layout.Props{}, layout.Header(layout.PartProps{}), area("Content", "1200px"), foot()),
	)
}
