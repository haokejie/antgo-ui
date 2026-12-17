package dropdowndemo

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/dropdown"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/menu"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/components/statistic"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"strconv"
	"time"
)

func link(label string, p dropdown.Props) templ.Component {
	p.Child = content.Text(label + " ⌄")
	p.RenderTrigger = dropdown.ButtonTrigger(button.Props{Type: button.Link})
	return dropdown.New(p)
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
				Icon:     content.Text("☺"),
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
				Icon:  content.Text("⚙"),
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
		TriggerClass:  "showcase-context-menu",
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

// Demo: dropdown-button
func DropdownButton() templ.Component {
	list := &menu.Props{
		Items: []menu.Item{
			{Label: content.Text("1st menu item"), Key: key.String("1"), Icon: content.Text("♙")},
			{Label: content.Text("2nd menu item"), Key: key.String("2"), Icon: content.Text("♙")},
			{Label: content.Text("3rd menu item"), Key: key.String("3"), Icon: content.Text("♙"), Danger: true},
			{
				Label:    content.Text("4rd menu item"),
				Key:      key.String("4"),
				Icon:     content.Text("♙"),
				Danger:   true,
				Disabled: true,
			},
		},
		OnClick: event.Do[menu.Info](message.Info("Click on menu item")),
	}
	var groups []templ.Component
	for _, p := range []button.Props{{}, {Type: button.Primary}, {Disabled: option.Some(true)}, {Danger: true}} {
		p.OnClick = event.Do[button.Click](message.Info("Click on left button"))
		trigger := p
		trigger.OnClick = event.Binding[button.Click]{}
		groups = append(
			groups,
			space.Compact(
				space.CompactProps{},
				button.New(p, antgo.Text("Dropdown")),
				dropdown.New(dropdown.Props{
					Menu:          list,
					RenderTrigger: dropdown.ButtonTrigger(trigger),
					Child:         content.Text("•••"),
					Disabled:      p.Disabled,
				}),
			),
		)
	}
	return flex.New(flex.Props{Wrap: true, Gap: "small"}, groups...)
}

// Demo: loading
func Loading(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "dropdown-submit"
	list := &menu.Props{Items: []menu.Item{
		{Label: content.Text("Submit and continue"), Key: key.String("1")},
	}}
	var controls []templ.Component
	for i := range 4 {
		region := id + strconv.Itoa(i)
		var click event.Binding[button.Click]
		show := func(active bool) templ.Component {
			p := button.Props{Type: button.Primary}
			if i == 3 {
				p.Type = button.Default
			}
			trigger := dropdown.New(dropdown.Props{Menu: list, RenderTrigger: dropdown.ButtonTrigger(p), Child: content.Text("•••")})
			p.OnClick = click
			p.Loading = button.LoadingConfig{Active: active}
			compact := space.CompactProps{}
			if i == 1 {
				compact.Size = "small"
			}
			return space.Compact(compact, button.New(p, antgo.Text("Submit")), trigger)
		}
		if i < 2 {
			controls = append(controls, show(true))
			continue
		}
		done, err := update(mux, app, region+"-done", region, func(struct{}) templ.Component { return show(false) })
		if err != nil {
			return nil, err
		}
		click, err = update(
			mux,
			app,
			region,
			region,
			func(button.Click) templ.Component {
				return antgo.Group(
					show(true),
					statistic.Timer(statistic.TimerProps{
						Props:    statistic.Props{Value: time.Now().Add(6 * time.Second).UnixMilli(), Style: semantic.Style{"display": "none"}},
						Type:     statistic.CountDown,
						OnFinish: done,
					}),
				)
			},
		)
		if err != nil {
			return nil, err
		}
		controls = append(controls, antgo.Region(region, show(false)))
	}
	return flex.New(flex.Props{Orientation: flex.Vertical, Align: "start", Gap: "small"}, controls...), nil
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
		list = append(list, menu.Item{Key: key.String(label), Class: "showcase-selection-action", Label: content.Text(label)})
	}
	return antgo.Group(
		dropdown.New(dropdown.Props{
			Trigger:       []dropdown.Trigger{dropdown.Click},
			Placement:     "bottom",
			TriggerClass:  "showcase-selection-trigger",
			RenderTrigger: element.HTML("span"),
			Child:         content.Text(" "),
			Menu:          &menu.Props{Items: list},
		}),
		element.New(
			"div",
			element.Props{
				Class: "showcase-selection",
				Style: semantic.Style{
					"padding":       "24px",
					"background":    "var(--ant-color-bg-layout)",
					"border-radius": "8px",
					"user-select":   "text",
				},
			},
			antgo.Text("Select any text in this paragraph to open a Dropdown menu near the selection. This is useful for actions such as masking sensitive words, marking entities, or searching the selected keyword. Example data: Alice, phone 13800138000, ID 110101199001011234."),
		),
		element.New("div", element.Props{Class: "showcase-selection-result", Attrs: templ.Attributes{"aria-live": "polite"}}),
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	list := &menu.Props{Items: []menu.Item{
		{Key: key.String("1"), Label: content.Text("Profile")},
		{Key: key.String("2"), Label: content.Text("Settings"), Icon: content.Text("⚙")},
		{Type: "divider"},
		{Key: key.String("3"), Label: content.Text("Logout"), Icon: content.Text("◇"), Danger: true},
	}}
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Align: "start", Gap: "large"},
		dropdown.New(dropdown.Props{
			Placement:     "bottomLeft",
			Menu:          list,
			RenderTrigger: dropdown.ButtonTrigger(button.Props{}),
			Child:         content.Text("Object Style ⌄"),
			Styles:        semantic.Styles{"root": {"border": "1px solid #ccc", "padding": "8px"}},
		}),
		dropdown.New(dropdown.Props{
			Placement:     "bottomLeft",
			Menu:          list,
			Trigger:       []dropdown.Trigger{dropdown.Click},
			RenderTrigger: dropdown.ButtonTrigger(button.Props{Type: button.Primary}),
			Child:         content.Text("Function Style ⌄"),
			ResolveSemantic: func(info semantic.Info) semantic.Slots {
				return semantic.Slots{Styles: semantic.Styles{"root": {"border": "1px solid #1890ff", "border-radius": "8px"}}}
			},
		}),
	)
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
