package dropdowndemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/dropdown"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/menu"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/space"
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

func link(label string, p dropdown.Props) templ.Component {
	p.Child = content.View(antgo.Group(antgo.Text(label+" "), icons.DownOutlined()))
	p.RenderTrigger = dropdown.ButtonTrigger(button.Props{Type: button.Link})
	return dropdown.New(p)
}

func menuIcon(icon icons.Component) content.Node {
	return menu.Icon(icons.Renderer(icon), menu.IconProps{})
}

// Demo: basic
func Basic() templ.Component {
	return link(
		"Hover me",
		dropdown.Props{Menu: &menu.Props{Items: []menu.Item{
			{
				Key: key.String("1"),
				Label: content.View(element.New(
					"a",
					element.Props{Attrs: templ.Attributes{"target": "_blank", "rel": "noopener noreferrer", "href": "https://www.antgroup.com"}},
					antgo.Text("1st menu item"),
				)),
			},
			{
				Key: key.String("2"),
				Label: content.View(element.New(
					"a",
					element.Props{Attrs: templ.Attributes{"target": "_blank", "rel": "noopener noreferrer", "href": "https://www.aliyun.com"}},
					antgo.Text("2nd menu item (disabled)"),
				)),
				Icon:     menuIcon(icons.SmileOutlined),
				Disabled: true,
			},
			{
				Key: key.String("3"),
				Label: content.View(element.New(
					"a",
					element.Props{Attrs: templ.Attributes{"target": "_blank", "rel": "noopener noreferrer", "href": "https://www.luohanacademy.com"}},
					antgo.Text("3rd menu item (disabled)"),
				)),
				Disabled: true,
			},
			{Key: key.String("4"), Danger: true, Label: content.Text("a danger item")},
		}}},
	)
}

// Demo: extra
func Extra() templ.Component {
	return link(
		"Hover me",
		dropdown.Props{Menu: &menu.Props{Items: []menu.Item{
			{Key: key.String("1"), Label: content.Text("My Account"), Disabled: true},
			{Type: "divider"},
			{Key: key.String("2"), Label: content.Text("Profile"), Extra: content.Text("⌘P")},
			{Key: key.String("3"), Label: content.Text("Billing"), Extra: content.Text("⌘B")},
			{
				Key:   key.String("4"),
				Label: content.Text("Settings"),
				Icon:  menuIcon(icons.SettingOutlined),
				Extra: content.Text("⌘S"),
			},
		}}},
	)
}

// Demo: item
func Item() templ.Component {
	return link(
		"Hover me",
		dropdown.Props{Menu: &menu.Props{Items: []menu.Item{
			{
				Label: content.View(element.New(
					"a",
					element.Props{Attrs: templ.Attributes{"target": "_blank", "rel": "noopener noreferrer", "href": "https://www.antgroup.com"}},
					antgo.Text("1st menu item"),
				)),
				Key: key.String("0"),
			},
			{
				Label: content.View(element.New(
					"a",
					element.Props{Attrs: templ.Attributes{"target": "_blank", "rel": "noopener noreferrer", "href": "https://www.aliyun.com"}},
					antgo.Text("2nd menu item"),
				)),
				Key: key.String("1"),
			},
			{Type: "divider"},
			{Label: content.Text("3rd menu item（disabled）"), Key: key.String("3"), Disabled: true},
		}}},
	)
}

// Demo: trigger
func Trigger() templ.Component {
	return link(
		"Click me",
		dropdown.Props{
			Trigger: []dropdown.Trigger{dropdown.Click},
			Menu: &menu.Props{Items: []menu.Item{
				{
					Label: content.View(element.New(
						"a",
						element.Props{Attrs: templ.Attributes{"target": "_blank", "rel": "noopener noreferrer", "href": "https://www.antgroup.com"}},
						antgo.Text("1st menu item"),
					)),
					Key: key.String("0"),
				},
				{
					Label: content.View(element.New(
						"a",
						element.Props{Attrs: templ.Attributes{"target": "_blank", "rel": "noopener noreferrer", "href": "https://www.aliyun.com"}},
						antgo.Text("2nd menu item"),
					)),
					Key: key.String("1"),
				},
				{Type: "divider"},
				{Label: content.Text("3rd menu item"), Key: key.String("3")},
			}},
		},
	)
}

// Demo: sub-menu
func SubMenu() templ.Component {
	return link(
		"Cascading menu",
		dropdown.Props{Menu: &menu.Props{Items: []menu.Item{
			{
				Key:   key.String("1"),
				Type:  "group",
				Label: content.Text("Group title"),
				Children: []menu.Item{
					{Key: key.String("1-1"), Label: content.Text("1st menu item")},
					{Key: key.String("1-2"), Label: content.Text("2nd menu item")},
				},
			},
			{
				Key:   key.String("2"),
				Label: content.Text("sub menu"),
				Children: []menu.Item{
					{Key: key.String("2-1"), Label: content.Text("3rd menu item")},
					{Key: key.String("2-2"), Label: content.Text("4th menu item")},
				},
			},
			{
				Key:      key.String("3"),
				Label:    content.Text("disabled sub menu"),
				Disabled: true,
				Children: []menu.Item{
					{Key: key.String("3-1"), Label: content.Text("5d menu item")},
					{Key: key.String("3-2"), Label: content.Text("6th menu item")},
				},
			},
		}}},
	)
}

// Demo: selectable
func Selectable() templ.Component {
	return link(
		"Selectable",
		dropdown.Props{Menu: &menu.Props{
			Selectable:          option.Some(true),
			DefaultSelectedKeys: option.Some([]string{"3"}),
			Items: []menu.Item{
				{Key: key.String("1"), Label: content.Text("Item 1")},
				{Key: key.String("2"), Label: content.Text("Item 2")},
				{Key: key.String("3"), Label: content.Text("Item 3")},
			},
		}},
	)
}

// Demo: event
func Event() templ.Component {
	return link(
		"Hover me, Click menu item",
		dropdown.Props{Menu: &menu.Props{
			OnClick: event.Do[menu.Info](message.Info("Click on menu item")),
			Items: []menu.Item{
				{Label: content.Text("1st menu item"), Key: key.String("1")},
				{Label: content.Text("2nd menu item"), Key: key.String("2")},
				{Label: content.Text("3rd menu item"), Key: key.String("3")},
			},
		}},
	)
}

func placements(arrow, center bool) templ.Component {
	list := []menu.Item{
		{
			Key: key.String("1"),
			Label: content.View(element.New(
				"a",
				element.Props{Attrs: templ.Attributes{"target": "_blank", "rel": "noopener noreferrer", "href": "https://www.antgroup.com"}},
				antgo.Text("1st menu item"),
			)),
		},
		{
			Key: key.String("2"),
			Label: content.View(element.New(
				"a",
				element.Props{Attrs: templ.Attributes{"target": "_blank", "rel": "noopener noreferrer", "href": "https://www.aliyun.com"}},
				antgo.Text("2nd menu item"),
			)),
		},
		{
			Key: key.String("3"),
			Label: content.View(element.New(
				"a",
				element.Props{Attrs: templ.Attributes{"target": "_blank", "rel": "noopener noreferrer", "href": "https://www.luohanacademy.com"}},
				antgo.Text("3rd menu item"),
			)),
		},
	}
	positions := []dropdown.Placement{"bottomLeft", "bottom", "bottomRight", "topLeft", "top", "topRight"}
	if !arrow {
		positions = append(positions, "leftTop", "left", "leftBottom", "rightTop", "right", "rightBottom")
	}
	var buttons []templ.Component
	for _, position := range positions {
		buttons = append(
			buttons,
			dropdown.New(dropdown.Props{
				Menu:          &menu.Props{Items: list},
				Placement:     position,
				Arrow:         option.Some(arrow),
				PointAtCenter: center,
				RenderTrigger: dropdown.ButtonTrigger(button.Props{}),
				Child:         content.Text(string(position)),
			}),
		)
	}
	return element.New("div", element.Props{Style: semantic.Style{
		"display":               "grid",
		"grid-template-columns": "repeat(3,minmax(0,1fr))",
		"gap":                   "8px",
		"max-width":             "390px",
	}}, buttons...)
}

// Demo: placement
func Placement() templ.Component {
	return placements(false, false)
}

// Demo: arrow
func Arrow() templ.Component {
	return placements(true, false)
}

// Demo: arrow-center
func ArrowCenter() templ.Component {
	return placements(true, true)
}

// Demo: context-menu
func ContextMenu() templ.Component {
	return dropdown.New(dropdown.Props{
		Trigger:       []dropdown.Trigger{dropdown.ContextMenu},
		TriggerClass:  "demo-dropdown-context-menu",
		RenderTrigger: element.HTML("div"),
		Child:         content.Text("Right Click on here"),
		Menu: &menu.Props{Items: []menu.Item{
			{Label: content.Text("1st menu item"), Key: key.String("1")},
			{Label: content.Text("2nd menu item"), Key: key.String("2")},
			{Label: content.Text("3rd menu item"), Key: key.String("3")},
		}},
	})
}

// Demo: custom-dropdown
func CustomDropdown() templ.Component {
	return link(
		"Hover me",
		dropdown.Props{
			Menu: &menu.Props{Items: []menu.Item{
				{
					Key: key.String("1"),
					Label: content.View(element.New(
						"a",
						element.Props{Attrs: templ.Attributes{"target": "_blank", "rel": "noopener noreferrer", "href": "https://www.antgroup.com"}},
						antgo.Text("1st menu item"),
					)),
				},
				{
					Key: key.String("2"),
					Label: content.View(element.New(
						"a",
						element.Props{Attrs: templ.Attributes{"target": "_blank", "rel": "noopener noreferrer", "href": "https://www.aliyun.com"}},
						antgo.Text("2nd menu item (disabled)"),
					)),
					Disabled: true,
				},
				{
					Key: key.String("3"),
					Label: content.View(element.New(
						"a",
						element.Props{Attrs: templ.Attributes{"target": "_blank", "rel": "noopener noreferrer", "href": "https://www.luohanacademy.com"}},
						antgo.Text("3rd menu item (disabled)"),
					)),
					Disabled: true,
				},
			}},
			PopupRender: func(origin content.Node) content.Node {
				return content.View(element.New(
					"div",
					element.Props{Style: semantic.Style{
						"background":    "var(--ant-color-bg-elevated)",
						"box-shadow":    "var(--ant-box-shadow-secondary)",
						"border-radius": "8px",
					}},
					origin.Component(),
					divider.New(divider.Props{Style: semantic.Style{"margin": "0"}}),
					button.New(button.Props{Type: button.Primary, Style: semantic.Style{"margin": "8px"}}, antgo.Text("Click me!")),
				))
			},
		},
	)
}

func moreActions(p button.Props, list *menu.Props) templ.Component {
	return dropdown.New(dropdown.Props{
		Menu:     list,
		Disabled: p.Disabled,
		RenderTrigger: dropdown.ButtonTrigger(button.Props{
			Type:   p.Type,
			Danger: p.Danger,
			Icon:   icons.EllipsisOutlined(),
			Attrs:  templ.Attributes{"aria-label": "More actions"},
		}),
	})
}

// Demo: dropdown-button
func DropdownButton() templ.Component {
	list := &menu.Props{
		Items: []menu.Item{
			{Label: content.Text("1st menu item"), Key: key.String("1"), Icon: menuIcon(icons.UserOutlined)},
			{Label: content.Text("2nd menu item"), Key: key.String("2"), Icon: menuIcon(icons.UserOutlined)},
			{Label: content.Text("3rd menu item"), Key: key.String("3"), Icon: menuIcon(icons.UserOutlined), Danger: true},
			{
				Label:    content.Text("4rd menu item"),
				Key:      key.String("4"),
				Icon:     menuIcon(icons.UserOutlined),
				Danger:   true,
				Disabled: true,
			},
		},
		OnClick: event.Do[menu.Info](message.Info("Click on menu item")),
	}
	var groups []templ.Component
	for _, p := range []button.Props{{}, {Type: button.Primary}, {Disabled: option.Some(true)}, {Danger: true}} {
		p.OnClick = event.Do[button.Click](message.Info("Click on left button"))
		groups = append(groups, space.Compact(space.CompactProps{},
			button.New(p, antgo.Text("Dropdown")), moreActions(p, list)))
	}
	return flex.New(flex.Props{Wrap: true, Gap: "small"}, groups...)
}

// Demo: loading
func Loading() templ.Component {
	const id = "dropdown-submit"
	list := &menu.Props{Items: []menu.Item{
		{Label: content.Text("Submit and continue"), Key: key.String("1")},
	}}
	var controls []templ.Component
	for i := range 4 {
		region := id + strconv.Itoa(i)
		p := button.Props{Type: button.Primary}
		if i == 3 {
			p.Type = button.Default
		}
		if i < 2 {
			p.Loading.Active = true
		} else {
			active := state.New(region, false)
			p.LoadingWhen = state.Truth(active)
			p.OnClick = event.Do[button.Click](state.Set(active, true), event.After(6*time.Second, state.Set(active, false)))
		}
		compact := space.CompactProps{}
		if i == 1 {
			compact.Size = "small"
		}
		controls = append(controls, space.Compact(compact, button.New(p, antgo.Text("Submit")), moreActions(p, list)))
	}
	return flex.New(flex.Props{Orientation: flex.Vertical, Align: "start", Gap: "small"}, controls...)
}

// Demo: overlay-open
func OverlayOpen() templ.Component {
	open := state.New("dropdown-open", false)
	return link(
		"Hover me",
		dropdown.Props{
			Bind: state.Bind(open),
			Menu: &menu.Props{
				Multiple:     true,
				Selectable:   option.Some(true),
				SelectedKeys: option.Some([]string{}),
				Items: []menu.Item{
					{
						Key:     key.String("1"),
						Label:   content.Text("Clicking me will not close the menu."),
						OnClick: event.Do[menu.Info](state.Set(open, true)),
					},
					{
						Key:     key.String("2"),
						Label:   content.Text("Clicking me will not close the menu also."),
						OnClick: event.Do[menu.Info](state.Set(open, true)),
					},
					{
						Key:     key.String("3"),
						Label:   content.Text("Clicking me will close the menu."),
						OnClick: event.Do[menu.Info](state.Set(open, false)),
					},
				},
			},
		},
	)
}

// Demo: selection
func Selection() templ.Component {
	var list []menu.Item
	for _, label := range []string{"Mask keyword", "Mark keyword", "Search keyword"} {
		list = append(list, menu.Item{Key: key.String(label), Class: "demo-dropdown-selection-action", Label: content.Text(label)})
	}
	return antgo.Group(
		dropdown.New(dropdown.Props{
			Trigger:       []dropdown.Trigger{dropdown.Click},
			Placement:     "bottom",
			TriggerClass:  "demo-dropdown-selection-trigger",
			RenderTrigger: element.HTML("span"),
			Child:         content.Text(" "),
			Menu:          &menu.Props{Items: list},
		}),
		element.New(
			"div",
			element.Props{
				Class: "demo-dropdown-selection",
				Style: semantic.Style{
					"padding":       "24px",
					"background":    "var(--ant-color-bg-layout)",
					"border-radius": "8px",
					"user-select":   "text",
				},
			},
			antgo.Text("Select any text in this paragraph to open a Dropdown menu near the selection. This is useful for actions such as masking sensitive words, marking entities, or searching the selected keyword. Example data: Alice, phone 13800138000, ID 110101199001011234."),
		),
		element.New("div", element.Props{Class: "demo-dropdown-selection-result", Attrs: templ.Attributes{"aria-live": "polite"}}),
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	list := &menu.Props{Items: []menu.Item{
		{Key: key.String("1"), Label: content.Text("Profile")},
		{Key: key.String("2"), Label: content.Text("Settings"), Icon: menuIcon(icons.SettingOutlined)},
		{Type: "divider"},
		{Key: key.String("3"), Label: content.Text("Logout"), Icon: menuIcon(icons.LogoutOutlined), Danger: true},
	}}
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Align: "start", Gap: "large"},
		dropdown.New(dropdown.Props{
			Placement:     "bottomLeft",
			Menu:          list,
			RenderTrigger: dropdown.ButtonTrigger(button.Props{}),
			Child:         content.View(antgo.Group(antgo.Text("Object Style "), icons.DownOutlined())),
			Styles:        semantic.Styles{"root": {"border": "1px solid #ccc", "padding": "8px"}},
		}),
		dropdown.New(dropdown.Props{
			Placement:     "bottomLeft",
			Menu:          list,
			Trigger:       []dropdown.Trigger{dropdown.Click},
			RenderTrigger: dropdown.ButtonTrigger(button.Props{Type: button.Primary}),
			Child:         content.View(antgo.Group(antgo.Text("Function Style "), icons.DownOutlined())),
			ResolveSemantic: func(info semantic.Info) semantic.Slots {
				return semantic.Slots{Styles: semantic.Styles{"root": {"border": "1px solid #1890ff", "border-radius": "8px"}}}
			},
		}),
	)
}
